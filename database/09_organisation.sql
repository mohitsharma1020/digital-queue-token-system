begin;
-- A boolean primary key restricted to true permits just one organisation.
create table public.organisation (
  id boolean primary key default true check (id),
  name text not null check (length(btrim(name)) between 1 and 80),
  address text not null default '' check (length(address) <= 160),
  logo text check (length(logo) <= 100000 and logo ~ '^data:image/(webp|png);base64,[A-Za-z0-9+/]+=*$')
);
insert into public.organisation(name) values ('Digital Queue Token System');
alter table public.organisation enable row level security;
revoke all on public.organisation from public, anon, authenticated;
grant select on public.organisation to anon, authenticated;
grant update(name,address,logo) on public.organisation to authenticated;
create policy read_organisation on public.organisation for select to anon, authenticated using (true);
create policy admin_branding on public.organisation for update to authenticated
  using ((select queue_private.is_admin())) with check ((select queue_private.is_admin()));
alter publication supabase_realtime add table public.organisation;
commit;
