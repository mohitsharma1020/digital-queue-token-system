begin;
-- An early warning has a separate ID so it can never replace a counter call.
alter table public.token_secrets add column next_job uuid unique;

create function queue_private.warn_next() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  candidate public.tokens;
  job uuid;
begin
  -- Only the second waiting visitor now has exactly one person ahead.
  select * into candidate from public.tokens
    where service_id=new.service_id and status='waiting' and not is_demo
    order by queue_date,number offset 1 limit 1;
  if not found or (old.queue_date,old.number) > (candidate.queue_date,candidate.number)
    then return new; end if;

  -- Older service workers only understand actual calls.
  update public.token_secrets set next_job=gen_random_uuid()
    where token_id=candidate.id and next_job is null and subscription->>'nextAlert'='true'
    returning next_job into job;
  if found then
    perform net.http_post(url:='https://jbywcnexmtcjvpvgntda.supabase.co/functions/v1/token-push',
      body:=jsonb_build_object('job',job), timeout_milliseconds:=15000);
  end if;
  return new;
exception when others then
  raise warning 'Could not queue early alert (%)',sqlstate;
  return new;
end;
$$;
revoke execute on function queue_private.warn_next from public,anon,authenticated;
create trigger warn_next after update of status on public.tokens for each row
  when (not new.is_demo and old.status='waiting' and new.status in ('called','cancelled'))
  execute function queue_private.warn_next();

-- Keep the existing service-role-only RPC. Recheck position at delivery time.
create or replace function queue_private.claim_push(p_job uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare message jsonb;
begin
  update public.token_secrets k set next_job=null
  from public.tokens t join public.services s on s.id=t.service_id
  where k.token_id=t.id and k.next_job=p_job and t.status='waiting'
    and not t.is_demo and k.subscription->>'nextAlert'='true'
    and 1=(select count(*) from public.tokens a where a.service_id=t.service_id
      and a.status='waiting' and not a.is_demo and (a.queue_date,a.number)<(t.queue_date,t.number))
  returning jsonb_build_object('subscription',k.subscription-'nextAlert','id',t.id,'kind','next',
    'token',s.prefix||'-'||lpad(t.number::text,greatest(3,length(t.number::text)),'0')) into message;
  if found then return message; end if;

  update public.token_secrets k set push_job=null
  from public.tokens t join public.services s on t.service_id=s.id
    join public.counters c on t.counter_id=c.id
  where k.token_id=t.id and k.push_job=p_job and t.status='called'
    and not t.is_demo and t.called_at>now()-interval '2 minutes'
  returning jsonb_build_object('subscription',k.subscription-'nextAlert','id',t.id,
    'token',s.prefix||'-'||lpad(t.number::text,greatest(3,length(t.number::text)),'0'),
    'counter',c.name,'calledAt',t.called_at) into message;
  return message;
end;
$$;
commit;
