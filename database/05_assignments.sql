begin;
-- Only an admin can see account emails. No auth credentials reach the app.
create function queue_private.list_staff_accounts()
returns table(user_id uuid, email text, counter_id uuid)
language plpgsql security definer set search_path = '' as $$
begin
  if not queue_private.is_admin() then raise exception 'Admin only'; end if;
  return query
    select u.id, u.email::text, s.counter_id
    from auth.users u left join public.staff s on s.user_id = u.id
    where u.email is not null and (s.role is null or s.role = 'staff')
    order by u.email;
end;
$$;

create function public.list_staff_accounts()
returns table(user_id uuid, email text, counter_id uuid)
language sql set search_path = '' as $$ select * from queue_private.list_staff_accounts() $$;

revoke execute on function public.list_staff_accounts, queue_private.list_staff_accounts
  from public, anon, authenticated;
grant execute on function public.list_staff_accounts, queue_private.list_staff_accounts
  to authenticated;

-- Existing staff RLS restricts Realtime to the viewer's own assignment or an admin.
alter publication supabase_realtime add table public.staff;
commit;
