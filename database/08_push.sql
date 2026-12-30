begin;
create extension if not exists pg_net with schema extensions;
-- Keep browser subscriptions in the existing private, RLS-protected table.
alter table public.token_secrets add column subscription jsonb, add column push_job uuid unique;

create function queue_private.set_token_push(p_token uuid,p_secret uuid,p_subscription jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_subscription is not null and (length(p_subscription::text)>4096
    or coalesce(p_subscription->>'endpoint','') not like 'https://%'
    or p_subscription#>>'{keys,auth}' is null or p_subscription#>>'{keys,p256dh}' is null)
    then raise exception 'Invalid subscription'; end if;
  perform 1 from public.tokens t join public.token_secrets k on k.token_id=t.id
    where t.id=p_token and k.secret=p_secret and not t.is_demo
    and (p_subscription is null or t.status in ('waiting','called') or
      (t.status='no_show' and t.queue_date=(now() at time zone 'Asia/Kolkata')::date))
    for update of t;
  if not found then raise exception 'Token unavailable'; end if;
  update public.token_secrets set subscription=p_subscription, push_job=null
    where token_id=p_token and secret=p_secret;
end;
$$;
create function public.set_token_push(p_token uuid,p_secret uuid,p_subscription jsonb)
returns void language sql set search_path = '' as $$ select queue_private.set_token_push($1,$2,$3) $$;

-- Only the server may initialize or retrieve the VAPID key pair.
create function queue_private.push_keys(p_initial jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare keys jsonb;
begin
  perform pg_advisory_xact_lock(781032);
  select decrypted_secret::jsonb into keys from vault.decrypted_secrets where name='queue_web_push';
  if keys is null and p_initial is not null then
    perform vault.create_secret(p_initial::text,'queue_web_push');
    keys := p_initial;
  end if;
  return keys;
end;
$$;
create function public.push_keys(p_initial jsonb) returns jsonb
language sql set search_path = '' as $$ select queue_private.push_keys($1) $$;

-- Redeem a job once, only while the call is current.
create function queue_private.claim_push(p_job uuid) returns jsonb
language sql security definer set search_path = '' as $$
  update public.token_secrets k set push_job=null
  from public.tokens t join public.services s on t.service_id=s.id
    join public.counters c on t.counter_id=c.id
  where k.token_id=t.id and k.push_job=p_job and t.status='called'
    and not t.is_demo and t.called_at>now()-interval '2 minutes'
  returning jsonb_build_object('subscription',k.subscription,'id',t.id,
    'token',s.prefix||'-'||lpad(t.number::text,greatest(3,length(t.number::text)),'0'),
    'counter',c.name,'calledAt',t.called_at)
$$;
create function public.claim_push(p_job uuid) returns jsonb
language sql set search_path = '' as $$ select queue_private.claim_push($1) $$;

create function queue_private.send_call_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare job uuid;
begin
  if new.status in ('cancelled','serving','completed') then
    update public.token_secrets set subscription=null,push_job=null
      where token_id=new.id and subscription is not null;
  elsif new.status='called' and new.called_at is distinct from old.called_at then
    update public.token_secrets set push_job=gen_random_uuid()
      where token_id=new.id and subscription is not null returning push_job into job;
    if found then
      -- pg_net sends after commit. Change the URL for another installation.
      perform net.http_post(url:='https://jbywcnexmtcjvpvgntda.supabase.co/functions/v1/token-push',
        body:=jsonb_build_object('job',job),timeout_milliseconds:=15000);
    end if;
  end if;
  return new;
exception when others then
  -- A notification outage must never prevent a staff call.
  raise warning 'Push delivery could not be queued (%)',sqlstate;
  return new;
end;
$$;
create trigger send_call_push after update of status,called_at on public.tokens
  for each row when (not new.is_demo) execute function queue_private.send_call_push();

revoke execute on function public.set_token_push,queue_private.set_token_push,
  public.push_keys,queue_private.push_keys,public.claim_push,queue_private.claim_push,
  queue_private.send_call_push from public,anon,authenticated;
grant execute on function public.set_token_push,queue_private.set_token_push to anon,authenticated;
grant usage on schema queue_private to service_role;
grant execute on function public.push_keys,queue_private.push_keys,public.claim_push,
  queue_private.claim_push to service_role;
commit;
