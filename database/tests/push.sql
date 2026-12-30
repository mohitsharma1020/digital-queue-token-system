begin;
do $$
declare
  s uuid; c uuid; a record; b record; j uuid; msg jsonb;
  sub jsonb := '{"endpoint":"https://invalid.example","keys":{"auth":"test","p256dh":"test"}}';
begin
  if has_function_privilege('anon','public.push_keys(jsonb)','execute') or
    has_function_privilege('authenticated','public.claim_push(uuid)','execute')
    then raise exception 'server RPC exposed'; end if;
  insert into public.services(name,prefix,default_service_minutes) values ('Push test','ZZZY',3) returning id into s;
  insert into public.counters(name,service_id) values ('Push test',s) returning id into c;
  select * into a from public.issue_token(s,gen_random_uuid());
  select * into b from public.issue_token(s,gen_random_uuid());
  begin
    perform public.set_token_push(a.token_id,b.secret,sub);
    raise exception 'wrong secret allowed';
  exception when raise_exception then
    if sqlerrm <> 'Token unavailable' then raise; end if;
  end;
  perform public.set_token_push(a.token_id,a.secret,sub);
  perform public.set_token_push(b.token_id,b.secret,sub);
  perform public.set_token_push(b.token_id,b.secret,null);
  update public.tokens set status='called',counter_id=c,called_at=clock_timestamp() where id=a.token_id;
  select push_job into j from public.token_secrets where token_id=a.token_id;
  msg:=public.claim_push(j);
  if msg->>'token' is distinct from 'ZZZY-001' or public.claim_push(j) is not null
    then raise exception 'job failure'; end if;
  update public.tokens set called_at=clock_timestamp() where id=a.token_id;
  if not exists (select 1 from public.token_secrets where token_id=a.token_id and push_job<>j)
    then raise exception 'repeat failed'; end if;
  update public.tokens set status='serving',started_at=clock_timestamp() where id=a.token_id;
  if exists(select 1 from public.token_secrets where token_id in(a.token_id,b.token_id) and subscription is not null)
    then raise exception 'cleanup failed'; end if;
end;
$$;
select 'PASS ownership, single use, repeat and cleanup' as result;
rollback;
