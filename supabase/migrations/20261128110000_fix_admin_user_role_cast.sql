create or replace function public.admin_update_user_rpc(
  p_admin_id uuid,
  p_user_id uuid,
  p_role text,
  p_is_active boolean,
  p_details jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin public.profiles;
  v_user public.profiles;
begin
  select * into v_admin from public.profiles where id = p_admin_id;
  if v_admin.id is null or v_admin.role <> 'ADMIN' or not v_admin.is_active then
    raise exception 'Active ADMIN required.' using errcode = '42501';
  end if;

  select * into v_user from public.profiles where id = p_user_id for update;
  if v_user.id is null then
    raise exception 'User not found.' using errcode = '42501';
  end if;
  if p_role not in ('USER', 'ADMIN') then
    raise exception 'Invalid role.' using errcode = '23514';
  end if;
  if p_admin_id = p_user_id and (p_role <> 'ADMIN' or p_is_active = false) then
    raise exception 'Admins cannot demote or deactivate themselves.' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('free_pedal_last_admin', 0)
  );
  if v_user.role = 'ADMIN' and v_user.is_active and (p_role <> 'ADMIN' or p_is_active = false)
    and not exists (
      select 1 from public.profiles
      where id <> p_user_id and role = 'ADMIN' and is_active = true
    ) then
    raise exception 'Cannot remove the last active admin.' using errcode = '23514';
  end if;

  update public.profiles
  set role = p_role::public.user_role,
      is_active = p_is_active
  where id = p_user_id
  returning * into v_user;

  insert into public.admin_audit_log (admin_user_id, action, target_type, target_id, details)
  values (p_admin_id, 'user.updated', 'user', p_user_id::text, p_details);

  return to_jsonb(v_user);
end;
$$;
