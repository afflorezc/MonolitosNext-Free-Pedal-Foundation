\set ON_ERROR_STOP on

\if :{?admin_id}
\else
  \echo 'Missing required psql variable admin_id'
  \quit 1
\endif

begin;

create or replace function pg_temp.fail_assistant_audit()
returns trigger
language plpgsql
as $$
begin
  raise exception 'injected assistant audit failure';
end;
$$;

create trigger fail_assistant_audit_trigger
before insert on public.admin_audit_log
for each row execute procedure pg_temp.fail_assistant_audit();

do $test$
declare
  v_before public.assistant_settings;
begin
  select * into v_before from public.assistant_settings where id = 1;

  begin
    perform public.admin_update_assistant_settings_rpc(
      :'admin_id'::uuid,
      jsonb_build_object(
        'provider', 'ollama',
        'model', 'changed-model',
        'temperature', 0.7,
        'num_predict', 800,
        'num_ctx', 8192,
        'system_prompt', 'Updated system prompt',
        'scope_prompt', 'Updated scope prompt',
        'summary_prompt', null,
        'scope_check', true,
        'enabled', true
      ),
      '{}'::jsonb
    );
    raise exception 'Expected the audit failure to abort the RPC.';
  exception when others then
    if sqlerrm not like '%injected assistant audit failure%' then
      raise;
    end if;
  end;

  if not exists (
    select 1 from public.assistant_settings
    where id = 1
      and model = v_before.model
      and temperature = v_before.temperature
      and system_prompt = v_before.system_prompt
  ) then
    raise exception 'Assistant settings did not roll back after audit failure.';
  end if;
end;
$test$;

rollback;
\echo 'Atomic assistant settings audit rollback: passed'
