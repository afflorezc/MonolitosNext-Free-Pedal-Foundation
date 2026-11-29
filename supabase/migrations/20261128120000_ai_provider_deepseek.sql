-- Add provider-aware assistant runtime settings without changing existing choices.
alter table public.assistant_settings
  add column if not exists provider text not null default 'ollama';

alter table public.assistant_settings
  drop constraint if exists assistant_settings_provider_check;

alter table public.assistant_settings
  add constraint assistant_settings_provider_check
  check (provider in ('ollama', 'deepseek'));

insert into public.assistant_settings (id, provider, model, system_prompt)
values (
  1,
  'ollama',
  'llama3.1',
  'Sos Free Pedal Coach, un entrenador de ciclismo amateur. Respondé en español con recomendaciones prácticas y no inventes datos.'
)
on conflict (id) do nothing;

create or replace function public.admin_update_assistant_settings_rpc(
  p_admin_id uuid,
  p_values jsonb,
  p_details jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.assistant_settings;
  v_provider text;
  v_model text;
  v_temperature numeric;
  v_num_predict integer;
  v_num_ctx integer;
  v_system_prompt text;
  v_scope_prompt text;
  v_summary_prompt text;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_admin_id and role = 'ADMIN' and is_active = true
  ) then
    raise exception 'Active ADMIN required.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.assistant_settings where id = 1) then
    raise exception 'Assistant settings not found.' using errcode = '42501';
  end if;

  v_provider := p_values ->> 'provider';
  v_model := p_values ->> 'model';
  v_temperature := (p_values ->> 'temperature')::numeric;
  v_num_predict := (p_values ->> 'num_predict')::integer;
  v_num_ctx := (p_values ->> 'num_ctx')::integer;
  v_system_prompt := p_values ->> 'system_prompt';
  v_scope_prompt := p_values ->> 'scope_prompt';
  v_summary_prompt := p_values ->> 'summary_prompt';

  if v_provider is null
    or jsonb_typeof(p_values -> 'provider') <> 'string'
    or v_provider not in ('ollama', 'deepseek') then
    raise exception 'Invalid assistant provider.' using errcode = '23514';
  end if;
  if v_model is null or char_length(btrim(v_model)) not between 1 and 80 then
    raise exception 'Invalid assistant model.' using errcode = '23514';
  end if;
  if v_provider = 'deepseek' and v_model !~ '^deepseek-[a-z0-9][a-z0-9._-]*$' then
    raise exception 'Invalid DeepSeek model.' using errcode = '23514';
  end if;
  if jsonb_typeof(p_values -> 'temperature') <> 'number'
    or v_temperature not between 0 and 2 then
    raise exception 'Invalid assistant temperature.' using errcode = '23514';
  end if;
  if jsonb_typeof(p_values -> 'num_predict') <> 'number'
    or v_num_predict not between 1 and 8192 then
    raise exception 'Invalid num_predict.' using errcode = '23514';
  end if;
  if jsonb_typeof(p_values -> 'num_ctx') <> 'number'
    or v_num_ctx not between 512 and 32768 then
    raise exception 'Invalid num_ctx.' using errcode = '23514';
  end if;
  if v_system_prompt is null or char_length(btrim(v_system_prompt)) not between 1 and 50000 then
    raise exception 'Invalid system prompt.' using errcode = '23514';
  end if;
  if v_scope_prompt is null or char_length(btrim(v_scope_prompt)) not between 1 and 50000 then
    raise exception 'Invalid scope prompt.' using errcode = '23514';
  end if;
  if v_summary_prompt is not null and char_length(btrim(v_summary_prompt)) not between 1 and 50000 then
    raise exception 'Invalid summary prompt.' using errcode = '23514';
  end if;
  if jsonb_typeof(p_values -> 'scope_check') <> 'boolean'
    or jsonb_typeof(p_values -> 'enabled') <> 'boolean' then
    raise exception 'Invalid assistant flags.' using errcode = '23514';
  end if;

  update public.assistant_settings set
    provider = v_provider,
    model = v_model,
    temperature = v_temperature,
    num_predict = v_num_predict,
    num_ctx = v_num_ctx,
    system_prompt = v_system_prompt,
    scope_prompt = v_scope_prompt,
    summary_prompt = v_summary_prompt,
    scope_check = (p_values ->> 'scope_check')::boolean,
    enabled = (p_values ->> 'enabled')::boolean,
    updated_by = p_admin_id
  where id = 1
  returning * into v_settings;

  insert into public.admin_audit_log (admin_user_id, action, target_type, target_id, details)
  values (p_admin_id, 'assistant_settings.updated', 'assistant_settings', '1', p_details);
  return to_jsonb(v_settings);
end;
$$;

revoke all on function public.admin_update_assistant_settings_rpc(uuid, jsonb, jsonb) from public;
revoke all on function public.admin_update_assistant_settings_rpc(uuid, jsonb, jsonb) from authenticated;
grant execute on function public.admin_update_assistant_settings_rpc(uuid, jsonb, jsonb) to service_role;
