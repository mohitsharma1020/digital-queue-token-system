begin;
-- All privileged code stays outside the exposed public schema.
-- Only the public wrappers at the end are called by the web app.
create function queue_private.my_counter() returns public.counters
language plpgsql set search_path = '' as $$
declare
  desk public.counters;
begin
  select c.* into desk from public.staff s join public.counters c on c.id = s.counter_id
  where s.user_id = auth.uid() and s.role = 'staff'
  for update of c for share of s;
  if not found then raise exception 'Assigned staff only'; end if;
  return desk;
end;
$$;

create function queue_private.issue_token(p_service uuid, p_device uuid)
returns table(token_id uuid, number integer, secret uuid)
language plpgsql security definer set search_path = '' as $$
declare
  issued timestamptz;
  today date;
  next_number integer;
  ticket uuid;
  key_value uuid;
  desk public.counters;
begin
  -- A null device means a walk-in. Only assigned staff may issue those.
  if p_device is null then
    desk := queue_private.my_counter();
    if desk.service_id <> p_service then raise exception 'Wrong service'; end if;
  end if;

  -- Lock just this service until both the ticket and secret have been saved.
  perform 1 from public.services where id = p_service and is_open for update;
  if not found then raise exception 'Service closed or missing'; end if;

  if exists (
    select 1 from public.tokens t join public.token_secrets k on k.token_id = t.id
    where k.device_id = p_device and t.service_id = p_service and not t.is_demo
      and t.status in ('waiting','called','serving')
  ) then raise exception 'Device already has an active token'; end if;

  issued := clock_timestamp();
  today := (issued at time zone 'Asia/Kolkata')::date;
  select coalesce(max(t.number),0) + 1 into next_number from public.tokens t
    where t.service_id = p_service and t.queue_date = today and not t.is_demo;
  insert into public.tokens(service_id, queue_date, number, created_at)
    values (p_service, today, next_number, issued) returning id into ticket;

  if p_device is not null then
    insert into public.token_secrets(token_id, device_id) values (ticket, p_device)
      returning token_secrets.secret into key_value;
  end if;
  return query select ticket, next_number, key_value;
end;
$$;

create function queue_private.cancel_token(p_token uuid, p_secret uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.tokens t set status = 'cancelled', finished_at = clock_timestamp()
  from public.token_secrets k
  where t.id = p_token and k.token_id = t.id and k.secret = p_secret
    and t.status = 'waiting' and not t.is_demo;
  if not found then raise exception 'Cannot cancel this token'; end if;
end;
$$;

create function queue_private.call_next() returns public.tokens
language plpgsql security definer set search_path = '' as $$
declare
  desk public.counters := queue_private.my_counter();
  ticket public.tokens;
begin
  if not desk.is_open then raise exception 'Counter closed'; end if;
  if exists (select 1 from public.tokens where counter_id = desk.id
             and status in ('called','serving')) then raise exception 'Counter busy'; end if;

  -- Drain existing queues even after closing admissions or crossing midnight.
  select * into ticket from public.tokens
    where service_id = desk.service_id and status = 'waiting' and not is_demo
    order by queue_date, number limit 1 for update skip locked;
  if not found then return null; end if;

  update public.tokens set status = 'called', counter_id = desk.id, called_at = clock_timestamp()
    where id = ticket.id returning * into ticket;
  return ticket;
end;
$$;

create function queue_private.token_action(p_token uuid, p_action text) returns public.tokens
language plpgsql security definer set search_path = '' as $$
declare
  desk public.counters := queue_private.my_counter();
  ticket public.tokens;
begin
  if p_action = 'recall' then
    if not desk.is_open then raise exception 'Counter closed'; end if;
    -- Share the issuance lock so recall cannot create two active device tokens.
    perform 1 from public.services where id = desk.service_id for update;
    if exists (
      select 1 from public.token_secrets original
      join public.token_secrets other on other.device_id = original.device_id
      join public.tokens t on t.id = other.token_id
      where original.token_id = p_token and t.service_id = desk.service_id
        and not t.is_demo and t.status in ('waiting','called','serving')
    ) then raise exception 'Device already has an active token'; end if;

    update public.tokens set status = 'called', called_at = clock_timestamp(),
      counter_id = desk.id, finished_at = null
    where id = p_token and service_id = desk.service_id and not is_demo
      and status = 'no_show' and queue_date = (clock_timestamp() at time zone 'Asia/Kolkata')::date
    returning * into ticket;
  else
    select * into ticket from public.tokens where id = p_token and counter_id = desk.id
      and service_id = desk.service_id and not is_demo for update;
    if p_action = 'again' and ticket.status = 'called' then
      update public.tokens set called_at = clock_timestamp() where id = p_token returning * into ticket;
    elsif p_action = 'start' and ticket.status = 'called' then
      update public.tokens set status = 'serving', started_at = clock_timestamp()
        where id = p_token returning * into ticket;
    elsif p_action = 'complete' and ticket.status = 'serving' then
      update public.tokens set status = 'completed', finished_at = clock_timestamp()
        where id = p_token returning * into ticket;
    elsif p_action = 'no_show' and ticket.status = 'called' then
      update public.tokens set status = 'no_show', finished_at = clock_timestamp()
        where id = p_token returning * into ticket;
    else
      raise exception 'Action unavailable at this counter';
    end if;
  end if;
  if ticket.id is null then raise exception 'Token unavailable'; end if;
  return ticket;
end;
$$;

create function queue_private.set_counter_open(p_open boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  desk public.counters := queue_private.my_counter();
begin
  update public.counters set is_open = p_open where id = desk.id;
end;
$$;

create function public.issue_token(p_service uuid, p_device uuid)
returns table(token_id uuid, number integer, secret uuid)
language sql set search_path = '' as $$ select * from queue_private.issue_token($1,$2) $$;
create function public.cancel_token(p_token uuid, p_secret uuid) returns void
language sql set search_path = '' as $$ select queue_private.cancel_token($1,$2) $$;
create function public.call_next() returns public.tokens
language sql set search_path = '' as $$ select queue_private.call_next() $$;
create function public.token_action(p_token uuid, p_action text) returns public.tokens
language sql set search_path = '' as $$ select queue_private.token_action($1,$2) $$;
create function public.set_counter_open(p_open boolean) returns void
language sql set search_path = '' as $$ select queue_private.set_counter_open($1) $$;

revoke execute on all functions in schema queue_private from public, anon, authenticated;
revoke execute on function public.issue_token, public.cancel_token, public.call_next,
  public.token_action, public.set_counter_open from public, anon, authenticated;
grant execute on function public.issue_token, public.cancel_token,
  queue_private.issue_token, queue_private.cancel_token to anon, authenticated;
grant execute on function public.call_next, public.token_action, public.set_counter_open,
  queue_private.call_next, queue_private.token_action, queue_private.set_counter_open
  to authenticated;
commit;
