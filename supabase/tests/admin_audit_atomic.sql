\set ON_ERROR_STOP on

\if :{?admin_id}
\else
  \echo 'Missing required psql variable admin_id'
  \quit 1
\endif

\if :{?test_user_id}
\else
  \echo 'Missing required psql variable test_user_id'
  \quit 1
\endif

begin;

create or replace function pg_temp.fail_admin_audit()
returns trigger
language plpgsql
as $$
begin
  raise exception 'injected audit failure';
end;
$$;

create trigger fail_admin_audit_trigger
before insert on public.admin_audit_log
for each row execute procedure pg_temp.fail_admin_audit();

do $test$
declare
  v_before boolean;
begin
  select is_active into v_before from public.profiles where id = :'test_user_id'::uuid;

  begin
    perform public.admin_update_user_rpc(
      :'admin_id'::uuid,
      :'test_user_id'::uuid,
      'USER',
      false,
      '{}'::jsonb
    );
    raise exception 'Expected the audit failure to abort the RPC.';
  exception when others then
    if sqlerrm not like '%injected audit failure%' then
      raise;
    end if;
  end;

  if not exists (
    select 1 from public.profiles
    where id = :'test_user_id'::uuid and is_active = v_before
  ) then
    raise exception 'Admin mutation did not roll back after audit failure.';
  end if;
end;
$test$;

rollback;
\echo 'Atomic admin audit rollback: passed'
