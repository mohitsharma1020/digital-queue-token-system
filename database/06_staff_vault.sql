begin;

-- Store only a Vault reference on the staff side, never a password in a public table.
create table queue_private.staff_secrets (
  user_id uuid primary key references public.staff(user_id) on delete cascade,
  secret_id uuid not null unique references vault.secrets(id) on delete cascade
);
alter table queue_private.staff_secrets enable row level security;
revoke all on queue_private.staff_secrets from public, anon, authenticated;

create function queue_private.remove_staff_secret() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from vault.secrets where id = old.secret_id;
  return old;
end;
$$;
create trigger remove_staff_secret after delete on queue_private.staff_secrets
for each row execute function queue_private.remove_staff_secret();

-- Invalidate the saved copy even when a password changes outside this app.
create function queue_private.forget_staff_password() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from queue_private.staff_secrets where user_id = new.id;
  return new;
end;
$$;
create trigger queue_password_changed after update of encrypted_password on auth.users
for each row when (old.encrypted_password is distinct from new.encrypted_password)
execute function queue_private.forget_staff_password();

create function queue_private.staff_password(p_user uuid, p_password text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
  verifier text;
begin
  if not queue_private.is_admin() then raise exception 'Admin only'; end if;
  select u.encrypted_password into verifier from auth.users u
    join public.staff s on s.user_id = u.id
    where u.id = p_user and s.role = 'staff' for update of u;
  if not found then raise exception 'Staff account required'; end if;

  select secret_id into saved from queue_private.staff_secrets where user_id = p_user;
  if p_password is null then
    return (select decrypted_secret from vault.decrypted_secrets where id = saved);
  end if;

  -- Check that the supplied copy still matches Supabase Auth before saving it.
  if verifier is null or extensions.crypt(p_password, verifier) is distinct from verifier then
    raise exception 'Password has changed';
  end if;
  if saved is null then
    insert into queue_private.staff_secrets(user_id,secret_id)
      values (p_user, vault.create_secret(p_password));
  else
    perform vault.update_secret(saved, p_password);
  end if;
  return null;
end;
$$;

create function public.staff_password(p_user uuid, p_password text default null) returns text
language sql volatile set search_path = '' as $$ select queue_private.staff_password($1,$2) $$;
revoke execute on function queue_private.remove_staff_secret(), queue_private.forget_staff_password(),
  public.staff_password(uuid,text), queue_private.staff_password(uuid,text) from public, anon, authenticated;
grant execute on function public.staff_password(uuid,text), queue_private.staff_password(uuid,text) to authenticated;
commit;
