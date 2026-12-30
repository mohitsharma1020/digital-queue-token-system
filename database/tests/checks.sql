-- SQL Editor test. Everything, including the temporary accounts, rolls back.
begin;
do $$
declare
  manager uuid := gen_random_uuid();
  worker uuid := gen_random_uuid();
  service uuid;
  desk uuid;
begin
  insert into auth.users(id) values (manager), (worker);
  insert into public.staff(user_id, role) values (manager, 'admin');
  perform set_config('request.jwt.claim.sub', manager::text, true);
  service := public.save_service(null, 'Test service', 'TEST', 4, true);
  desk := public.save_counter(null, 'Test desk', service, true);
  perform public.assign_staff(worker, desk);
  if not exists (select 1 from public.staff where user_id = worker and counter_id = desk)
    then raise exception 'FAIL: admin assignment'; end if;
  perform public.list_staff_accounts();
  perform set_config('test.worker', worker::text, true);
  perform set_config('test.manager', manager::text, true);
  perform set_config('test.service', service::text, true);
  perform set_config('request.jwt.claim.sub', '', true);
end;
$$;

set local role anon;
do $$
declare
  service uuid := current_setting('test.service')::uuid;
  device uuid := gen_random_uuid();
  a record;
  b record;
begin
  perform 1 from public.services;
  perform 1 from public.counters;
  perform 1 from public.tokens;
  begin
    perform 1 from public.token_secrets;
    raise exception 'FAIL: secret table exposed';
  exception when insufficient_privilege then null; end;
  begin
    update public.tokens set status = 'cancelled';
    raise exception 'FAIL: direct update allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.call_next();
    raise exception 'FAIL: anonymous call';
  exception when insufficient_privilege then null; end;

  select * into a from public.issue_token(service, device);
  select * into b from public.issue_token(service, gen_random_uuid());
  if a.number <> 1 or b.number <> 2 then raise exception 'FAIL: numbering'; end if;
  begin
    perform public.issue_token(service, device);
    raise exception 'FAIL: duplicate device';
  exception when raise_exception then
    if sqlerrm <> 'Device already has an active token' then raise; end if;
  end;
  begin
    perform public.cancel_token(a.token_id, b.secret);
    raise exception 'FAIL: another visitor cancelled a token';
  exception when raise_exception then
    if sqlerrm <> 'Cannot cancel this token' then raise; end if;
  end;
  perform public.cancel_token(b.token_id, b.secret);
  if not exists (select 1 from public.tokens where id = b.token_id and status = 'cancelled')
    then raise exception 'FAIL: valid cancellation'; end if;
end;
$$;

reset role;
do $$
begin
  begin
    update public.tokens set status = 'completed'
      where service_id = current_setting('test.service')::uuid and status = 'waiting';
    raise exception 'FAIL: waiting to completed allowed';
  exception when raise_exception then
    if sqlerrm <> 'Invalid token transition: waiting to completed' then raise; end if;
  end;
  update public.services set is_open = false where id = current_setting('test.service')::uuid;
  perform set_config('request.jwt.claim.sub', current_setting('test.worker'), true);
end;
$$;

set local role authenticated;
do $$
declare
  service uuid := current_setting('test.service')::uuid;
  first_ticket public.tokens;
begin
  begin
    perform public.list_staff_accounts();
    raise exception 'FAIL: staff read account list';
  exception when raise_exception then
    if sqlerrm <> 'Admin only' then raise; end if;
  end;
  begin
    perform public.save_service(service, 'Changed', 'BAD', 2, true);
    raise exception 'FAIL: staff changed settings';
  exception when raise_exception then
    if sqlerrm <> 'Admin only' then raise; end if;
  end;
  begin
    perform public.issue_token(service, null);
    raise exception 'FAIL: closed service issued token';
  exception when raise_exception then
    if sqlerrm <> 'Service closed or missing' then raise; end if;
  end;
  begin
    perform public.issue_token((select id from public.services where prefix = 'C'), null);
    raise exception 'FAIL: staff issued for another service';
  exception when raise_exception then
    if sqlerrm <> 'Wrong service' then raise; end if;
  end;
  perform public.set_counter_open(false);
  begin
    perform public.call_next();
    raise exception 'FAIL: closed counter called';
  exception when raise_exception then
    if sqlerrm <> 'Counter closed' then raise; end if;
  end;
  perform public.set_counter_open(true);
  first_ticket := public.call_next();
  if first_ticket.number is distinct from 1 then raise exception 'FAIL: queue order'; end if;
  begin
    perform public.call_next();
    raise exception 'FAIL: busy counter called';
  exception when raise_exception then
    if sqlerrm <> 'Counter busy' then raise; end if;
  end;
  perform public.token_action(first_ticket.id,'again');
  begin
    perform public.archive_setting('counter', first_ticket.counter_id, 'Test desk');
    raise exception 'FAIL: staff deleted counter';
  exception when raise_exception then
    if sqlerrm <> 'Admin only' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', current_setting('test.manager'), true);
  begin
    perform public.archive_setting('counter', first_ticket.counter_id, 'Test desk');
    raise exception 'FAIL: deleted busy counter';
  exception when raise_exception then
    if sqlerrm not like 'Finish the current token%' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', current_setting('test.worker'), true);
  perform public.token_action(first_ticket.id,'no_show');
  perform public.token_action(first_ticket.id,'recall');
  perform public.token_action(first_ticket.id,'start');
  perform public.token_action(first_ticket.id,'complete');
  if not exists (select 1 from public.tokens where id = first_ticket.id and status = 'completed')
    then raise exception 'FAIL: service flow'; end if;
  perform set_config('request.jwt.claim.sub', current_setting('test.manager'), true);
  begin
    perform public.archive_setting('service', service, 'Test service');
    raise exception 'FAIL: deleted linked service';
  exception when raise_exception then
    if sqlerrm not like 'Move or delete%' then raise; end if;
  end;
  perform public.archive_setting('counter', first_ticket.counter_id, 'Test desk');
  perform public.archive_setting('service', service, 'Test service');
  if not exists (select 1 from public.staff where user_id = current_setting('test.worker')::uuid
      and counter_id is null) then raise exception 'FAIL: staff unassignment'; end if;
  if not exists (select 1 from public.tokens t join public.services s on s.id = t.service_id
      join public.counters c on c.id = t.counter_id where t.id = first_ticket.id
      and t.status = 'completed' and s.archived and c.archived and not s.is_open and not c.is_open
      and s.prefix = 'TEST' and c.name = 'Test desk') then raise exception 'FAIL: token history'; end if;
  begin
    perform public.assign_staff(current_setting('test.worker')::uuid, first_ticket.counter_id);
    raise exception 'FAIL: assigned archived counter';
  exception when raise_exception then
    if sqlerrm <> 'Counter unavailable' then raise; end if;
  end;
end;
$$;
select 'PASS - permissions, transitions, cancellation, roles and queue flow' as result;
rollback;
