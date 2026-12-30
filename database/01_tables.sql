-- Run the numbered scripts in order on an empty Supabase project.
begin;
create schema queue_private;
revoke all on schema queue_private from public;
grant usage on schema queue_private to anon, authenticated;
alter default privileges in schema queue_private revoke execute on functions from public;

create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text unique not null check (trim(name) <> ''),
  prefix text unique not null check (prefix ~ '^[A-Z]{1,4}$'),
  default_service_minutes integer not null check (default_service_minutes > 0),
  is_open boolean not null default true
);

create table public.counters (
  id uuid primary key default gen_random_uuid(),
  name text unique not null check (trim(name) <> ''),
  service_id uuid not null references public.services,
  is_open boolean not null default true
);

create table public.staff (
  user_id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('staff', 'admin')),
  counter_id uuid references public.counters,
  check (role = 'staff' or counter_id is null)
);

create table public.tokens (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services,
  counter_id uuid references public.counters,
  number integer not null check (number > 0),
  queue_date date not null,
  status text not null default 'waiting' check (status in
    ('waiting','called','serving','completed','cancelled','no_show')),
  created_at timestamptz not null default clock_timestamp(),
  called_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  is_demo boolean not null default false,
  unique (service_id, queue_date, number, is_demo),
  check (queue_date = (created_at at time zone 'Asia/Kolkata')::date),
  check ((status in ('waiting','cancelled')) = (counter_id is null)),
  check ((called_at is not null) = (counter_id is not null)),
  check ((started_at is not null) = (status in ('serving','completed'))),
  check ((finished_at is not null) = (status in ('completed','cancelled','no_show'))),
  check (called_at >= created_at and started_at >= called_at
         and finished_at >= coalesce(started_at, called_at, created_at))
);

create table public.token_secrets (
  token_id uuid primary key references public.tokens on delete cascade,
  secret uuid not null default gen_random_uuid(),
  device_id uuid not null
);

create index device_lookup on public.token_secrets(device_id);
create index counter_service on public.counters(service_id);
create index staff_counter on public.staff(counter_id);
create index token_counter on public.tokens(counter_id);
create index daily_report on public.tokens(is_demo, queue_date, service_id);
create index waiting_line on public.tokens(service_id, queue_date, number)
  where status = 'waiting' and not is_demo;
create unique index one_active_per_counter on public.tokens(counter_id)
  where status in ('called','serving');

alter table public.services enable row level security;
alter table public.counters enable row level security;
alter table public.staff enable row level security;
alter table public.tokens enable row level security;
alter table public.token_secrets enable row level security;

revoke all on public.services, public.counters, public.staff, public.tokens,
  public.token_secrets from public, anon, authenticated;
grant select on public.services, public.counters, public.tokens to anon, authenticated;
grant select on public.staff to authenticated;
create policy read_services on public.services for select to anon, authenticated using (true);
create policy read_counters on public.counters for select to anon, authenticated using (true);
create policy read_tokens on public.tokens for select to anon, authenticated using (true);
create policy own_assignment on public.staff for select to authenticated
  using (user_id = (select auth.uid()));
-- No policies or grants on token_secrets. Only trusted functions access it.

alter publication supabase_realtime add table public.services, public.counters, public.tokens;

create function queue_private.check_transition() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'waiting' then raise exception 'Tokens must start waiting'; end if;
  elsif not (
    (old.status = 'waiting' and new.status in ('called','cancelled')) or
    (old.status = 'called' and new.status in ('serving','no_show')) or
    (old.status = 'serving' and new.status = 'completed') or
    (old.status = 'no_show' and new.status = 'called')
  ) then
    raise exception 'Invalid token transition: % to %', old.status, new.status;
  end if;
  return new;
end;
$$;
create trigger validate_state before insert or update of status on public.tokens
for each row execute function queue_private.check_transition();
revoke all on function queue_private.check_transition() from public, anon, authenticated;
commit;
