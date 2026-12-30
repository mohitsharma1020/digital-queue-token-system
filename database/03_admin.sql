begin;
create function queue_private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = auth.uid() and role = 'admin')
$$;

-- Staff see their own assignment. Admins can also see the full assignment list.
drop policy own_assignment on public.staff;
create policy read_assignments on public.staff for select to authenticated
  using (user_id = (select auth.uid()) or (select queue_private.is_admin()));

create function queue_private.save_service(p_id uuid, p_name text, p_prefix text,
  p_minutes integer, p_open boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if not queue_private.is_admin() then raise exception 'Admin only'; end if;
  if p_id is null then
    insert into public.services(name, prefix, default_service_minutes, is_open)
      values (trim(p_name), upper(trim(p_prefix)), p_minutes, p_open) returning id into p_id;
  else
    update public.services set name = trim(p_name), prefix = upper(trim(p_prefix)),
      default_service_minutes = p_minutes, is_open = p_open where id = p_id;
    if not found then raise exception 'Unknown service'; end if;
  end if;
  return p_id;
end;
$$;

create function queue_private.save_counter(p_id uuid, p_name text, p_service uuid, p_open boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  previous_service uuid;
begin
  if not queue_private.is_admin() then raise exception 'Admin only'; end if;
  if p_id is null then
    insert into public.counters(name, service_id, is_open)
      values (trim(p_name), p_service, p_open) returning id into p_id;
  else
    select service_id into previous_service from public.counters where id = p_id for update;
    if not found then raise exception 'Unknown counter'; end if;
    if previous_service <> p_service and exists (
      select 1 from public.tokens where counter_id = p_id and status in ('called','serving')
    ) then raise exception 'Finish the current token before changing service'; end if;
    update public.counters set name = trim(p_name), service_id = p_service, is_open = p_open
      where id = p_id;
  end if;
  return p_id;
end;
$$;

-- Accounts are created privately in Supabase Auth. An assignment never grants admin.
create function queue_private.assign_staff(p_user uuid, p_counter uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not queue_private.is_admin() then raise exception 'Admin only'; end if;
  insert into public.staff(user_id, role, counter_id) values (p_user, 'staff', p_counter)
    on conflict (user_id) do update set counter_id = excluded.counter_id
    where staff.role = 'staff';
  if not found then raise exception 'Cannot assign an admin'; end if;
end;
$$;

create function public.save_service(p_id uuid, p_name text, p_prefix text,
  p_minutes integer, p_open boolean) returns uuid
language sql set search_path = '' as $$ select queue_private.save_service($1,$2,$3,$4,$5) $$;
create function public.save_counter(p_id uuid, p_name text, p_service uuid, p_open boolean)
returns uuid language sql set search_path = '' as $$ select queue_private.save_counter($1,$2,$3,$4) $$;
create function public.assign_staff(p_user uuid, p_counter uuid) returns void
language sql set search_path = '' as $$ select queue_private.assign_staff($1,$2) $$;

revoke execute on function public.save_service, public.save_counter, public.assign_staff,
  queue_private.is_admin, queue_private.save_service, queue_private.save_counter,
  queue_private.assign_staff from public, anon, authenticated;
grant execute on function public.save_service, public.save_counter, public.assign_staff,
  queue_private.is_admin, queue_private.save_service, queue_private.save_counter,
  queue_private.assign_staff to authenticated;
commit;
