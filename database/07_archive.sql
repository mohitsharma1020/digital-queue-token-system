begin;
-- Preserve the IDs and labels used by old tickets, reports and the display.
alter table public.services add column archived boolean not null default false;
alter table public.counters add column archived boolean not null default false;

-- A stale edit or assignment form must not bring back a deleted setting.
create function queue_private.check_setting() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'staff' then
    if new.counter_id is not null then
      perform 1 from public.counters where id = new.counter_id and not archived for share;
      if not found then raise exception 'Counter unavailable'; end if;
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and old.archived then raise exception 'Already deleted'; end if;
  if tg_table_name = 'counters' and not new.archived then
    perform 1 from public.services where id = new.service_id and not archived for share;
    if not found then raise exception 'Service unavailable'; end if;
  end if;
  return new;
end;
$$;
create trigger check_setting before update on public.services
  for each row execute function queue_private.check_setting();
create trigger check_setting before insert or update on public.counters
  for each row execute function queue_private.check_setting();
create trigger check_setting before insert or update of counter_id on public.staff
  for each row execute function queue_private.check_setting();

create function queue_private.archive_setting(p_kind text, p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not queue_private.is_admin() then raise exception 'Admin only'; end if;
  -- Use the same locks as issue_token and call_next before checking the queue.
  if p_kind = 'service' then
    perform 1 from public.services where id = p_id and name = p_name and not archived for update;
    if not found then raise exception 'Service changed or already deleted. Refresh and retry.'; end if;
    if exists (select 1 from public.tokens where service_id = p_id and not is_demo
        and status in ('waiting','called','serving')) then
      raise exception 'Finish the queue before deleting this service.';
    end if;
    if exists (select 1 from public.counters where service_id = p_id and not archived) then
      raise exception 'Move or delete the counters assigned to this service first.';
    end if;
    update public.services set archived = true, is_open = false where id = p_id;
  elsif p_kind = 'counter' then
    perform 1 from public.counters where id = p_id and name = p_name and not archived for update;
    if not found then raise exception 'Counter changed or already deleted. Refresh and retry.'; end if;
    if exists (select 1 from public.tokens where counter_id = p_id and not is_demo
        and status in ('called','serving')) then
      raise exception 'Finish the current token before deleting this counter.';
    end if;
    update public.staff set counter_id = null where counter_id = p_id;
    update public.counters set archived = true, is_open = false where id = p_id;
  else
    raise exception 'Unknown setting';
  end if;
end;
$$;
create function public.archive_setting(p_kind text, p_id uuid, p_name text) returns void
language sql set search_path = '' as $$ select queue_private.archive_setting($1,$2,$3) $$;
revoke execute on function queue_private.check_setting, queue_private.archive_setting,
  public.archive_setting from public, anon, authenticated;
grant execute on function queue_private.archive_setting, public.archive_setting to authenticated;
commit;
