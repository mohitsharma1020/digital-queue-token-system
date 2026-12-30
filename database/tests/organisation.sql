begin;
do $$
begin
  if has_table_privilege('anon','public.organisation','update') or
     has_any_column_privilege('anon','public.organisation','update') then
    raise exception 'Visitor can edit'; end if;
  perform set_config('test.manager',(select user_id::text from public.staff where role='admin' limit 1),true);
  perform set_config('request.jwt.claim.sub',(select user_id::text from public.staff where role='staff' limit 1),true);
end;
$$;
set local role authenticated;
do $$
begin
  update public.organisation set name='Not permitted';
  if found then raise exception 'Staff can edit'; end if;
  perform set_config('request.jwt.claim.sub',current_setting('test.manager'),true);
  update public.organisation set name='Test College',address='College Road',logo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2NkYGD4DwABBAEAHnOcQAAAAABJRU5ErkJggg==';
  if not found then raise exception 'Admin update failed'; end if;
  begin
    update public.organisation set logo='https://example.org/bad.svg';
    raise exception 'Unsafe logo accepted';
  exception when check_violation then null; end;
end;
$$;
select 'PASS visitor, staff, admin and logo constraints' as result;
rollback;
