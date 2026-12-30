begin;
do $$
declare
  s uuid; c uuid; a record; b record; d record; e record; job uuid; msg jsonb;
  sub jsonb := '{"nextAlert":true,"endpoint":"https://example.invalid","keys":{"auth":"test","p256dh":"test"}}';
begin
  insert into public.services(name,prefix,default_service_minutes) values ('Progress test','ZZNX',3) returning id into s;
  insert into public.counters(name,service_id) values ('Progress test',s) returning id into c;
  select * into a from public.issue_token(s,gen_random_uuid());
  select * into b from public.issue_token(s,gen_random_uuid());
  select * into d from public.issue_token(s,gen_random_uuid());
  select * into e from public.issue_token(s,gen_random_uuid());
  perform public.set_token_push(b.token_id,b.secret,sub);
  perform public.set_token_push(d.token_id,d.secret,sub);
  perform public.cancel_token(e.token_id,e.secret);
  if exists(select 1 from public.token_secrets where token_id=b.token_id and next_job is not null)
    then raise exception 'cancellation behind visitor triggered alert'; end if;
  perform public.cancel_token(a.token_id,a.secret);
  select next_job into job from public.token_secrets where token_id=d.token_id;
  msg:=public.claim_push(job);
  if msg->>'kind' is distinct from 'next' or msg->>'token' is distinct from 'ZZNX-003'
      or public.claim_push(job) is not null then raise exception 'early job failed'; end if;
  select * into e from public.issue_token(s,gen_random_uuid());
  perform public.set_token_push(e.token_id,e.secret,sub);
  update public.tokens set status='called',counter_id=c,called_at=clock_timestamp() where id=b.token_id;
  select next_job into job from public.token_secrets where token_id=e.token_id;
  if job is null then raise exception 'missing next after call'; end if;
  perform public.cancel_token(d.token_id,d.secret);
  if public.claim_push(job) is not null then raise exception 'stale warning'; end if;
  msg:=public.claim_push((select push_job from public.token_secrets where token_id=b.token_id));
  if msg->>'counter' is distinct from 'Progress test' then raise exception 'missing actual call'; end if;
end;
$$;
select 'PASS early, cancellation, call, stale and duplicate protection' as result;
rollback;
