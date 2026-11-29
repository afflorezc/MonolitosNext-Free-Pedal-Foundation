-- Python-backend parity: rider profiles, structured conversations, admin audit and stats.

alter table public.profiles
  add column if not exists email text,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists last_login_at timestamptz;

update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id and p.email is null;

create table public.rider_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.profiles(id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 80),
  kind text not null check (kind in ('personal', 'test')),
  is_default boolean not null default false,
  ftp_watts smallint check (ftp_watts between 50 and 2000),
  ftp_status text not null default 'unknown' check (ftp_status in ('measured', 'estimated', 'unknown')),
  ftp_estimated_watts smallint check (ftp_estimated_watts between 50 and 2000),
  ftp_estimated_min_watts smallint check (ftp_estimated_min_watts between 50 and 2000),
  ftp_estimated_max_watts smallint check (ftp_estimated_max_watts between 50 and 2000),
  ftp_confidence text check (ftp_confidence in ('low', 'medium', 'high')),
  weight_kg numeric(4, 1) check (weight_kg between 30 and 200),
  level text check (level in ('principiante', 'intermedio', 'avanzado', 'experto')),
  level_source text check (level_source in ('derived', 'self_reported', 'admin')),
  level_confidence text check (level_confidence in ('low', 'medium', 'high')),
  modality text check (modality in ('ruta', 'mtb', 'gravel', 'indoor')),
  goal text check (goal in ('fondo', 'resistencia', 'potencia', 'velocidad', 'general', 'salud')),
  available_days smallint check (available_days between 1 and 7),
  weekly_hours numeric(4, 1) check (weekly_hours between 1 and 40),
  weekly_rides smallint check (weekly_rides between 0 and 14),
  avg_ride_minutes smallint check (avg_ride_minutes between 10 and 600),
  training_basis text not null default 'rpe' check (training_basis in ('power', 'heart_rate', 'rpe')),
  experience_months smallint check (experience_months between 0 and 960),
  onboarding_completed boolean not null default false,
  limitations text,
  equipment jsonb not null default '{}'::jsonb,
  preferences jsonb not null default '{}'::jsonb,
  units text not null default 'metric' check (char_length(units) between 1 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_rider_profiles_owner_label unique (owner_user_id, label),
  constraint ck_rider_profiles_ftp_estimated_range check (
    ftp_estimated_min_watts is null
    or ftp_estimated_max_watts is null
    or ftp_estimated_min_watts <= ftp_estimated_max_watts
  )
);

create unique index uq_rider_profiles_owner_personal
  on public.rider_profiles (owner_user_id)
  where kind = 'personal';

create unique index uq_rider_profiles_owner_default
  on public.rider_profiles (owner_user_id)
  where is_default = true;

create index ix_rider_profiles_owner_kind
  on public.rider_profiles (owner_user_id, kind);

create trigger rider_profiles_set_updated_at
  before update on public.rider_profiles
  for each row execute procedure public.set_updated_at();

insert into public.rider_profiles (owner_user_id, label, kind, is_default)
select id, 'Mi perfil', 'personal', true
from public.profiles
where role = 'USER'
on conflict do nothing;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(new.email, '@', 1), ''),
      'Ciclista'
    ),
    new.email
  );

  if exists (select 1 from public.profiles where id = new.id and role = 'USER') then
    insert into public.rider_profiles (owner_user_id, label, kind, is_default)
    values (new.id, 'Mi perfil', 'personal', true)
    on conflict do nothing;
  end if;
  return new;
end;
$$;

alter table public.conversations
  add column if not exists rider_profile_id uuid references public.rider_profiles(id) on delete set null,
  add column if not exists profile_snapshot jsonb,
  add column if not exists is_test boolean not null default false,
  add column if not exists status text not null default 'active' check (status in ('active', 'archived')),
  add column if not exists summary text,
  add column if not exists summary_until_sequence integer not null default 0 check (summary_until_sequence >= 0),
  add column if not exists summary_updated_at timestamptz,
  add column if not exists model text not null default 'llama3.1',
  add column if not exists message_count integer not null default 0 check (message_count >= 0),
  add column if not exists last_message_at timestamptz;

update public.conversations
set model = coalesce((select model from public.assistant_settings where id = 1), 'llama3.1');

update public.conversations c
set message_count = counts.total,
    last_message_at = counts.last_message_at
from (
  select conversation_id, count(*)::integer as total, max(created_at) as last_message_at
  from public.messages
  group by conversation_id
) counts
where counts.conversation_id = c.id;

update public.conversations c
set is_test = (p.role = 'ADMIN')
from public.profiles p
where p.id = c.user_id;

with profile_candidates as (
  select
    c.id as conversation_id,
    rp.id as profile_id,
    (to_jsonb(rp) - 'id' - 'created_at' - 'updated_at') as snapshot,
    row_number() over (
      partition by c.id
      order by rp.is_default desc, rp.created_at asc, rp.label asc
    ) as candidate_rank
  from public.conversations c
  join public.profiles p on p.id = c.user_id
  join public.rider_profiles rp
    on rp.owner_user_id = c.user_id
    and rp.kind = case when p.role = 'ADMIN' then 'test' else 'personal' end
)
update public.conversations c
set rider_profile_id = candidates.profile_id,
    profile_snapshot = candidates.snapshot
from profile_candidates candidates
where candidates.conversation_id = c.id
  and candidates.candidate_rank = 1
  and c.rider_profile_id is null;

create index ix_conversations_user_status_updated
  on public.conversations (user_id, status, updated_at desc);
create index ix_conversations_is_test_created
  on public.conversations (is_test, created_at);

alter table public.messages
  add column if not exists sequence integer,
  add column if not exists structured jsonb,
  add column if not exists scope jsonb,
  add column if not exists tool_calls jsonb,
  add column if not exists usage jsonb;

with numbered as (
  select id, row_number() over (partition by conversation_id order by created_at, id)::integer as sequence
  from public.messages
)
update public.messages m
set sequence = numbered.sequence
from numbered
where numbered.id = m.id;

alter table public.messages alter column sequence set not null;
alter table public.messages add constraint uq_messages_conversation_sequence unique (conversation_id, sequence);
alter table public.messages add constraint ck_messages_sequence check (sequence >= 1);

alter table public.assistant_settings
  add column if not exists num_predict integer not null default 700 check (num_predict > 0),
  add column if not exists num_ctx integer not null default 8192 check (num_ctx > 0),
  add column if not exists scope_prompt text not null default 'Clasificá si la consulta pertenece al entrenamiento de ciclismo amateur.',
  add column if not exists summary_prompt text,
  add column if not exists scope_check boolean not null default true,
  add column if not exists updated_by uuid references public.profiles(id) on delete set null;

create table public.admin_audit_log (
  id bigserial primary key,
  admin_user_id uuid references public.profiles(id) on delete set null,
  action text not null check (char_length(action) between 1 and 80),
  target_type text check (char_length(target_type) between 1 and 40),
  target_id text check (char_length(target_id) between 1 and 64),
  details jsonb not null default '{}'::jsonb,
  status text not null default 'completed' check (status in ('pending', 'completed', 'failed')),
  error_code text check (char_length(error_code) between 1 and 80),
  error_message text check (char_length(error_message) between 1 and 1000),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index ix_admin_audit_log_created_at
  on public.admin_audit_log (created_at desc, id desc);
create index ix_admin_audit_log_status
  on public.admin_audit_log (status, created_at desc);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'ADMIN'
      and is_active = true
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create or replace function public.enforce_last_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'ADMIN' and old.is_active and (new.role <> 'ADMIN' or new.is_active = false) then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('free_pedal_last_admin', 0)
    );
    if not exists (
      select 1 from public.profiles
      where id <> old.id and role = 'ADMIN' and is_active = true
    ) then
      raise exception 'Cannot remove the last active admin.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_enforce_last_admin
  before update on public.profiles
  for each row execute procedure public.enforce_last_admin();

alter table public.rider_profiles enable row level security;
alter table public.admin_audit_log enable row level security;

create policy "Active users can read own rider profiles"
  on public.rider_profiles for select to authenticated
  using (public.is_active_profile() and auth.uid() = owner_user_id);

create policy "Active users can create own rider profiles"
  on public.rider_profiles for insert to authenticated
  with check (
    public.is_active_profile()
    and auth.uid() = owner_user_id
    and (kind = 'personal' or (kind = 'test' and public.is_admin()))
  );

create policy "Active users can update own rider profiles"
  on public.rider_profiles for update to authenticated
  using (public.is_active_profile() and auth.uid() = owner_user_id)
  with check (
    public.is_active_profile()
    and auth.uid() = owner_user_id
    and (kind = 'personal' or (kind = 'test' and public.is_admin()))
  );

create policy "Admins can delete owned test rider profiles"
  on public.rider_profiles for delete to authenticated
  using (
    public.is_active_profile()
    and public.is_admin()
    and auth.uid() = owner_user_id
    and kind = 'test'
  );

create policy "Admins can read profiles for administration"
  on public.profiles for select to authenticated
  using (public.is_admin());

create policy "Users can update own last login"
  on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Admins can update profiles for administration"
  on public.profiles for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy "Active users can create own conversations" on public.conversations;
create policy "Active users can create valid owned conversations"
  on public.conversations for insert to authenticated
  with check (
    public.is_active_profile()
    and auth.uid() = user_id
    and rider_profile_id is not null
    and jsonb_typeof(profile_snapshot) = 'object'
    and (
      (
        is_test = true
        and public.is_admin()
        and exists (
          select 1 from public.rider_profiles rp
          join public.profiles p on p.id = auth.uid()
          where rp.id = rider_profile_id
            and rp.owner_user_id = auth.uid()
            and rp.kind = 'test'
            and p.role = 'ADMIN'
        )
      )
      or (
        is_test = false
        and exists (
          select 1 from public.rider_profiles rp
          join public.profiles p on p.id = auth.uid()
          where rp.id = rider_profile_id
            and rp.owner_user_id = auth.uid()
            and rp.kind = 'personal'
            and p.role = 'USER'
        )
      )
    )
  );

create or replace function public.validate_conversation_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.rider_profiles;
  v_owner public.profiles;
begin
  select * into v_profile from public.rider_profiles where id = new.rider_profile_id;
  if v_profile.id is null then
    raise exception 'A valid rider profile is required.' using errcode = '23514';
  end if;
  select * into v_owner from public.profiles where id = new.user_id;
  if v_owner.id is null or new.user_id <> v_profile.owner_user_id then
    raise exception 'Conversation profile ownership mismatch.' using errcode = '23514';
  end if;
  if new.is_test <> (v_profile.kind = 'test') then
    raise exception 'Conversation test flag does not match profile kind.' using errcode = '23514';
  end if;
  if (v_profile.kind = 'test' and v_owner.role <> 'ADMIN')
    or (v_profile.kind = 'personal' and v_owner.role <> 'USER') then
    raise exception 'Conversation role does not match profile kind.' using errcode = '23514';
  end if;
  if new.profile_snapshot is null or jsonb_typeof(new.profile_snapshot) <> 'object' then
    raise exception 'A profile snapshot object is required.' using errcode = '23514';
  end if;
  if new.profile_snapshot ->> 'owner_user_id' <> v_profile.owner_user_id::text
    or new.profile_snapshot ->> 'kind' <> v_profile.kind then
    raise exception 'Profile snapshot does not match rider profile.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger conversations_validate_insert
  before insert on public.conversations
  for each row execute procedure public.validate_conversation_insert();

create policy "Admins can update assistant settings"
  on public.assistant_settings for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can read audit log"
  on public.admin_audit_log for select to authenticated
  using (public.is_admin());

drop policy if exists "Admins can write audit log" on public.admin_audit_log;

drop function if exists public.append_chat_turn(uuid, uuid, uuid, text, text, jsonb);

create function public.append_chat_turn(
  p_user_id uuid,
  p_conversation_id uuid,
  p_client_message_id uuid,
  p_user_content text,
  p_assistant_content text,
  p_metadata jsonb default '{}'::jsonb,
  p_structured jsonb default null,
  p_scope jsonb default null,
  p_tool_calls jsonb default null,
  p_usage jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_message public.messages;
  v_assistant_message public.messages;
  v_last_sequence integer;
  v_message_count integer;
  v_title text;
begin
  if p_client_message_id is null then
    raise exception 'client_message_id is required.' using errcode = '22004';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_conversation_id::text, 0)
  );

  if not exists (
    select 1 from public.profiles
    where id = p_user_id and is_active = true
  ) then
    raise exception 'Active owner required.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.conversations
    where id = p_conversation_id and user_id = p_user_id
  ) then
    raise exception 'Conversation not found.' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.messages
    where conversation_id = p_conversation_id
      and client_message_id = p_client_message_id
      and role = 'user'
      and btrim(content) <> btrim(p_user_content)
  ) then
    raise exception 'Idempotency key already used with different content.' using errcode = '23505';
  end if;

  select * into v_user_message
  from public.messages
  where conversation_id = p_conversation_id
    and client_message_id = p_client_message_id
    and role = 'user';

  if v_user_message.id is not null then
    select * into v_assistant_message
    from public.messages
    where conversation_id = p_conversation_id
      and client_message_id = p_client_message_id
      and role = 'assistant';
    if v_assistant_message.id is null then
      raise exception 'Chat turn could not be persisted.' using errcode = '50000';
    end if;
    return jsonb_build_object(
      'user_message', to_jsonb(v_user_message),
      'assistant_message', to_jsonb(v_assistant_message)
    );
  end if;

  select coalesce(max(sequence), 0), count(*)::integer
  into v_last_sequence, v_message_count
  from public.messages
  where conversation_id = p_conversation_id;

  select title into v_title from public.conversations where id = p_conversation_id;

  insert into public.messages (
    conversation_id, client_message_id, sequence, role, content, scope
  ) values (
    p_conversation_id, p_client_message_id, v_last_sequence + 1, 'user', p_user_content, p_scope
  ) returning * into v_user_message;

  insert into public.messages (
    conversation_id, client_message_id, sequence, role, content, metadata,
    structured, scope, tool_calls, usage
  ) values (
    p_conversation_id, p_client_message_id, v_last_sequence + 2, 'assistant', p_assistant_content,
    p_metadata, p_structured, p_scope, p_tool_calls, p_usage
  ) returning * into v_assistant_message;

  update public.conversations
  set title = case when message_count = 0 then left(btrim(p_user_content), 60) else title end,
      message_count = message_count + 2,
      last_message_at = now(),
      updated_at = now()
  where id = p_conversation_id and user_id = p_user_id;

  return jsonb_build_object(
    'user_message', to_jsonb(v_user_message),
    'assistant_message', to_jsonb(v_assistant_message)
  );
end;
$$;

revoke all on function public.append_chat_turn(uuid, uuid, uuid, text, text, jsonb, jsonb, jsonb, jsonb, jsonb) from public;
revoke all on function public.append_chat_turn(uuid, uuid, uuid, text, text, jsonb, jsonb, jsonb, jsonb, jsonb) from authenticated;
grant execute on function public.append_chat_turn(uuid, uuid, uuid, text, text, jsonb, jsonb, jsonb, jsonb, jsonb) to service_role;

create or replace function public.admin_stats(p_group text, p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_end timestamptz := now();
  v_start timestamptz := now() - make_interval(days => p_days);
begin
  if not public.is_admin() then
    raise exception 'Admin required.' using errcode = '42501';
  end if;

  if p_group = 'users' then
    return (
      select jsonb_build_object(
        'generatedAt', v_end,
        'period', jsonb_build_object('days', p_days, 'start', v_start, 'end', v_end),
        'totalUsers', count(*),
        'activeUsers', count(*) filter (where is_active),
        'inactiveUsers', count(*) filter (where not is_active),
        'adminUsers', count(*) filter (where role = 'ADMIN'),
        'regularUsers', count(*) filter (where role = 'USER'),
        'newUsersInPeriod', count(*) filter (where created_at between v_start and v_end),
        'usersWithActivityInPeriod', coalesce((
          select count(distinct user_id) from public.conversations
          where is_test = false and updated_at between v_start and v_end
        ), 0),
        'neverLoggedIn', count(*) filter (where last_login_at is null)
      )
      from public.profiles
    );
  end if;

  if p_group = 'profiles' then
    return (
      select jsonb_build_object(
        'generatedAt', v_end,
        'period', jsonb_build_object('days', p_days, 'start', v_start, 'end', v_end),
        'totalPersonalProfiles', count(*),
        'onboardingCompleted', count(*) filter (where onboarding_completed),
        'onboardingIncomplete', count(*) filter (where not onboarding_completed),
        'ftpMeasured', count(*) filter (where ftp_status = 'measured'),
        'ftpEstimated', count(*) filter (where ftp_status = 'estimated'),
        'ftpUnknown', count(*) filter (where ftp_status = 'unknown'),
        'levels', coalesce((
          select jsonb_object_agg(level, total) from (
            select level, count(*) as total from public.rider_profiles
            where kind = 'personal' and level is not null group by level
          ) levels
        ), '{}'::jsonb)
      )
      from public.rider_profiles
      where kind = 'personal'
    );
  end if;

  if p_group = 'conversations' then
    return jsonb_build_object(
      'generatedAt', v_end,
      'period', jsonb_build_object('days', p_days, 'start', v_start, 'end', v_end),
      'real', (
        select jsonb_build_object(
          'total', count(*),
          'active', count(*) filter (where status = 'active'),
          'archived', count(*) filter (where status = 'archived'),
          'createdInPeriod', count(*) filter (where created_at between v_start and v_end),
          'averageMessages', coalesce(round(avg(message_count)::numeric, 2), 0)
        ) from public.conversations where is_test = false
      ),
      'test', (
        select jsonb_build_object(
          'total', count(*),
          'active', count(*) filter (where status = 'active'),
          'archived', count(*) filter (where status = 'archived'),
          'createdInPeriod', count(*) filter (where created_at between v_start and v_end),
          'averageMessages', coalesce(round(avg(message_count)::numeric, 2), 0)
        ) from public.conversations where is_test = true
      )
    );
  end if;

  if p_group = 'messages' then
    return jsonb_build_object(
      'generatedAt', v_end,
      'period', jsonb_build_object('days', p_days, 'start', v_start, 'end', v_end),
      'real', (
        select jsonb_build_object(
          'total', count(*),
          'user', count(*) filter (where m.role = 'user'),
          'assistant', count(*) filter (where m.role = 'assistant'),
          'inPeriod', count(*) filter (where m.created_at between v_start and v_end)
        ) from public.messages m join public.conversations c on c.id = m.conversation_id
        where c.is_test = false
      ),
      'test', (
        select jsonb_build_object(
          'total', count(*),
          'user', count(*) filter (where m.role = 'user'),
          'assistant', count(*) filter (where m.role = 'assistant'),
          'inPeriod', count(*) filter (where m.created_at between v_start and v_end)
        ) from public.messages m join public.conversations c on c.id = m.conversation_id
        where c.is_test = true
      )
    );
  end if;

  if p_group = 'scope' then
    return (
      select jsonb_build_object(
        'generatedAt', v_end,
        'period', jsonb_build_object('days', p_days, 'start', v_start, 'end', v_end),
        'totalScopedMessages', count(*),
        'inScope', count(*) filter (where jsonb_extract_path_text(m.scope, 'in_scope') = 'true'),
        'outOfScope', count(*) filter (where jsonb_extract_path_text(m.scope, 'in_scope') = 'false'),
        'outOfScopeRate', case when count(*) = 0 then 0 else round(
          count(*) filter (where jsonb_extract_path_text(m.scope, 'in_scope') = 'false')::numeric / count(*), 4
        ) end,
        'categories', coalesce((
          select jsonb_object_agg(category, total) from (
            select jsonb_extract_path_text(m.scope, 'category') as category, count(*) as total
            from public.messages m join public.conversations c on c.id = m.conversation_id
            where c.is_test = false and m.role = 'user' and m.scope is not null
              and m.created_at between v_start and v_end
              and jsonb_extract_path_text(m.scope, 'category') is not null
            group by 1
          ) categories
        ), '{}'::jsonb)
      )
      from public.messages m join public.conversations c on c.id = m.conversation_id
      where c.is_test = false and m.role = 'user' and m.scope is not null
        and m.created_at between v_start and v_end
    );
  end if;

  raise exception 'Unknown stats group.' using errcode = '22023';
end;
$$;

revoke all on function public.admin_stats(text, integer) from public;
grant execute on function public.admin_stats(text, integer) to authenticated;

-- Direct table writes are not trusted for security-sensitive state.
drop policy "Active users can create user messages in own conversations" on public.messages;
revoke insert, update, delete on public.messages from authenticated;
revoke insert, update, delete on public.rider_profiles from authenticated;
revoke insert, update, delete on public.admin_audit_log from authenticated;
grant insert, update, delete on public.admin_audit_log to service_role;
revoke update on public.profiles from authenticated;
grant update (last_login_at) on public.profiles to authenticated;
revoke update on public.conversations from authenticated;
grant update (title, status) on public.conversations to authenticated;
revoke update on public.assistant_settings from authenticated;
grant update on public.assistant_settings to service_role;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();

create or replace function public.update_personal_profile_rpc(
  p_user_id uuid,
  p_profile_id uuid,
  p_values jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.rider_profiles;
  v_next public.rider_profiles;
  v_allowed jsonb;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_user_id and is_active = true and role = 'USER'
  ) then
    raise exception 'Active USER required.' using errcode = '42501';
  end if;

  select * into v_profile
  from public.rider_profiles
  where id = p_profile_id and owner_user_id = p_user_id and kind = 'personal'
  for update;
  if v_profile.id is null then
    raise exception 'Personal profile not found.' using errcode = '42501';
  end if;

  v_allowed := p_values - array['id', 'owner_user_id', 'kind', 'created_at', 'updated_at'];
  v_next := jsonb_populate_record(null::public.rider_profiles, to_jsonb(v_profile) || v_allowed);

  update public.rider_profiles set
    label = v_next.label,
    is_default = v_next.is_default,
    ftp_watts = v_next.ftp_watts,
    ftp_status = v_next.ftp_status,
    ftp_estimated_watts = v_next.ftp_estimated_watts,
    ftp_estimated_min_watts = v_next.ftp_estimated_min_watts,
    ftp_estimated_max_watts = v_next.ftp_estimated_max_watts,
    ftp_confidence = v_next.ftp_confidence,
    weight_kg = v_next.weight_kg,
    level = v_next.level,
    level_source = v_next.level_source,
    level_confidence = v_next.level_confidence,
    modality = v_next.modality,
    goal = v_next.goal,
    available_days = v_next.available_days,
    weekly_hours = v_next.weekly_hours,
    weekly_rides = v_next.weekly_rides,
    avg_ride_minutes = v_next.avg_ride_minutes,
    training_basis = v_next.training_basis,
    experience_months = v_next.experience_months,
    onboarding_completed = v_next.onboarding_completed,
    limitations = v_next.limitations,
    equipment = v_next.equipment,
    preferences = v_next.preferences,
    units = v_next.units
  where id = p_profile_id
  returning * into v_profile;

  return to_jsonb(v_profile);
end;
$$;

revoke all on function public.update_personal_profile_rpc(uuid, uuid, jsonb) from public;
revoke all on function public.update_personal_profile_rpc(uuid, uuid, jsonb) from authenticated;
grant execute on function public.update_personal_profile_rpc(uuid, uuid, jsonb) to service_role;

create or replace function public.admin_create_test_profile_rpc(
  p_admin_id uuid,
  p_profile jsonb,
  p_details jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.rider_profiles;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_admin_id and role = 'ADMIN' and is_active = true
  ) then
    raise exception 'Active ADMIN required.' using errcode = '42501';
  end if;

  v_profile := jsonb_populate_record(null::public.rider_profiles, p_profile);
  if v_profile.owner_user_id <> p_admin_id or v_profile.kind <> 'test' then
    raise exception 'Test profile ownership mismatch.' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.rider_profiles
    where owner_user_id = p_admin_id and label = v_profile.label
  ) then
    raise exception 'Profile label already exists.' using errcode = '23505';
  end if;
  if v_profile.is_default then
    update public.rider_profiles set is_default = false
    where owner_user_id = p_admin_id and kind = 'test';
  end if;

  v_profile.id := gen_random_uuid();
  v_profile.created_at := now();
  v_profile.updated_at := now();
  insert into public.rider_profiles select v_profile.*;
  insert into public.admin_audit_log (admin_user_id, action, target_type, target_id, details)
  values (p_admin_id, 'test_profile.created', 'test_profile', v_profile.id::text, p_details);
  return to_jsonb(v_profile);
end;
$$;

create or replace function public.admin_update_test_profile_rpc(
  p_admin_id uuid,
  p_profile_id uuid,
  p_values jsonb,
  p_details jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.rider_profiles;
  v_next public.rider_profiles;
  v_allowed jsonb;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_admin_id and role = 'ADMIN' and is_active = true
  ) then
    raise exception 'Active ADMIN required.' using errcode = '42501';
  end if;

  select * into v_profile
  from public.rider_profiles
  where id = p_profile_id and owner_user_id = p_admin_id and kind = 'test'
  for update;
  if v_profile.id is null then
    raise exception 'Test profile not found.' using errcode = '42501';
  end if;

  v_allowed := p_values - array['id', 'owner_user_id', 'kind', 'created_at', 'updated_at'];
  v_next := jsonb_populate_record(null::public.rider_profiles, to_jsonb(v_profile) || v_allowed);
  if exists (
    select 1 from public.rider_profiles
    where owner_user_id = p_admin_id and label = v_next.label and id <> p_profile_id
  ) then
    raise exception 'Profile label already exists.' using errcode = '23505';
  end if;
  if v_next.is_default and not v_profile.is_default then
    update public.rider_profiles set is_default = false
    where owner_user_id = p_admin_id and kind = 'test' and id <> p_profile_id;
  end if;

  update public.rider_profiles set
    label = v_next.label,
    is_default = v_next.is_default,
    ftp_watts = v_next.ftp_watts,
    ftp_status = v_next.ftp_status,
    ftp_estimated_watts = v_next.ftp_estimated_watts,
    ftp_estimated_min_watts = v_next.ftp_estimated_min_watts,
    ftp_estimated_max_watts = v_next.ftp_estimated_max_watts,
    ftp_confidence = v_next.ftp_confidence,
    weight_kg = v_next.weight_kg,
    level = v_next.level,
    level_source = v_next.level_source,
    level_confidence = v_next.level_confidence,
    modality = v_next.modality,
    goal = v_next.goal,
    available_days = v_next.available_days,
    weekly_hours = v_next.weekly_hours,
    weekly_rides = v_next.weekly_rides,
    avg_ride_minutes = v_next.avg_ride_minutes,
    training_basis = v_next.training_basis,
    experience_months = v_next.experience_months,
    onboarding_completed = v_next.onboarding_completed,
    limitations = v_next.limitations,
    equipment = v_next.equipment,
    preferences = v_next.preferences,
    units = v_next.units
  where id = p_profile_id
  returning * into v_profile;

  insert into public.admin_audit_log (admin_user_id, action, target_type, target_id, details)
  values (p_admin_id, 'test_profile.updated', 'test_profile', p_profile_id::text, p_details);
  return to_jsonb(v_profile);
end;
$$;

create or replace function public.admin_delete_test_profile_rpc(
  p_admin_id uuid,
  p_profile_id uuid,
  p_details jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.rider_profiles;
  v_replacement public.rider_profiles;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_admin_id and role = 'ADMIN' and is_active = true
  ) then
    raise exception 'Active ADMIN required.' using errcode = '42501';
  end if;

  select * into v_profile
  from public.rider_profiles
  where id = p_profile_id and owner_user_id = p_admin_id and kind = 'test'
  for update;
  if v_profile.id is null then
    raise exception 'Test profile not found.' using errcode = '42501';
  end if;

  delete from public.rider_profiles where id = p_profile_id;
  if v_profile.is_default then
    select * into v_replacement
    from public.rider_profiles
    where owner_user_id = p_admin_id and kind = 'test'
    order by label asc
    limit 1;
    if v_replacement.id is not null then
      update public.rider_profiles set is_default = true where id = v_replacement.id;
    end if;
  end if;

  insert into public.admin_audit_log (admin_user_id, action, target_type, target_id, details)
  values (p_admin_id, 'test_profile.deleted', 'test_profile', p_profile_id::text, p_details);
end;
$$;

create or replace function public.admin_duplicate_test_profile_rpc(
  p_admin_id uuid,
  p_profile_id uuid,
  p_label text,
  p_details jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source public.rider_profiles;
  v_copy public.rider_profiles;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_admin_id and role = 'ADMIN' and is_active = true
  ) then
    raise exception 'Active ADMIN required.' using errcode = '42501';
  end if;

  select * into v_source
  from public.rider_profiles
  where id = p_profile_id and owner_user_id = p_admin_id and kind = 'test'
  for update;
  if v_source.id is null then
    raise exception 'Test profile not found.' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.rider_profiles
    where owner_user_id = p_admin_id and label = p_label
  ) then
    raise exception 'Profile label already exists.' using errcode = '23505';
  end if;

  v_copy := jsonb_populate_record(
    null::public.rider_profiles,
    to_jsonb(v_source) || jsonb_build_object(
      'id', gen_random_uuid(),
      'label', p_label,
      'is_default', false,
      'created_at', now(),
      'updated_at', now()
    )
  );
  insert into public.rider_profiles select v_copy.*;
  insert into public.admin_audit_log (admin_user_id, action, target_type, target_id, details)
  values (p_admin_id, 'test_profile.duplicated', 'test_profile', v_copy.id::text, p_details);
  return to_jsonb(v_copy);
end;
$$;

create or replace function public.admin_import_test_profiles_rpc(
  p_admin_id uuid,
  p_profiles jsonb,
  p_details jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_profile public.rider_profiles;
  v_result jsonb := '[]'::jsonb;
  v_has_default boolean := false;
begin
  if not exists (
    select 1 from public.profiles
    where id = p_admin_id and role = 'ADMIN' and is_active = true
  ) then
    raise exception 'Active ADMIN required.' using errcode = '42501';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_profiles) item
    where item ->> 'is_default' = 'true'
  ) then
    update public.rider_profiles set is_default = false
    where owner_user_id = p_admin_id and kind = 'test';
  end if;

  for v_item in select value from jsonb_array_elements(p_profiles) loop
    v_profile := jsonb_populate_record(null::public.rider_profiles, v_item);
    if v_profile.owner_user_id <> p_admin_id or v_profile.kind <> 'test' then
      raise exception 'Test profile ownership mismatch.' using errcode = '42501';
    end if;
    if exists (
      select 1 from public.rider_profiles
      where owner_user_id = p_admin_id and label = v_profile.label
    ) then
      raise exception 'Profile label already exists.' using errcode = '23505';
    end if;
    if v_profile.is_default then
      if v_has_default then
        raise exception 'Only one default test profile is allowed.' using errcode = '23514';
      end if;
      v_has_default := true;
    end if;
    v_profile.id := gen_random_uuid();
    v_profile.created_at := now();
    v_profile.updated_at := now();
    insert into public.rider_profiles select v_profile.*;
    v_result := v_result || jsonb_build_array(to_jsonb(v_profile));
  end loop;

  insert into public.admin_audit_log (admin_user_id, action, target_type, target_id, details)
  values (p_admin_id, 'test_profile.imported', 'test_profile', 'batch', p_details);
  return v_result;
end;
$$;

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

  update public.profiles set role = p_role, is_active = p_is_active
  where id = p_user_id
  returning * into v_user;
  insert into public.admin_audit_log (admin_user_id, action, target_type, target_id, details)
  values (p_admin_id, 'user.updated', 'user', p_user_id::text, p_details);
  return to_jsonb(v_user);
end;
$$;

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

  v_model := p_values ->> 'model';
  v_temperature := (p_values ->> 'temperature')::numeric;
  v_num_predict := (p_values ->> 'num_predict')::integer;
  v_num_ctx := (p_values ->> 'num_ctx')::integer;
  v_system_prompt := p_values ->> 'system_prompt';
  v_scope_prompt := p_values ->> 'scope_prompt';
  v_summary_prompt := p_values ->> 'summary_prompt';

  if v_model is null or char_length(btrim(v_model)) not between 1 and 80 then
    raise exception 'Invalid assistant model.' using errcode = '23514';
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

revoke all on function public.admin_create_test_profile_rpc(uuid, jsonb, jsonb) from public;
revoke all on function public.admin_update_test_profile_rpc(uuid, uuid, jsonb, jsonb) from public;
revoke all on function public.admin_delete_test_profile_rpc(uuid, uuid, jsonb) from public;
revoke all on function public.admin_duplicate_test_profile_rpc(uuid, uuid, text, jsonb) from public;
revoke all on function public.admin_import_test_profiles_rpc(uuid, jsonb, jsonb) from public;
revoke all on function public.admin_update_user_rpc(uuid, uuid, text, boolean, jsonb) from public;
revoke all on function public.admin_create_test_profile_rpc(uuid, jsonb, jsonb) from authenticated;
revoke all on function public.admin_update_test_profile_rpc(uuid, uuid, jsonb, jsonb) from authenticated;
revoke all on function public.admin_delete_test_profile_rpc(uuid, uuid, jsonb) from authenticated;
revoke all on function public.admin_duplicate_test_profile_rpc(uuid, uuid, text, jsonb) from authenticated;
revoke all on function public.admin_import_test_profiles_rpc(uuid, jsonb, jsonb) from authenticated;
revoke all on function public.admin_update_user_rpc(uuid, uuid, text, boolean, jsonb) from authenticated;
revoke all on function public.admin_update_assistant_settings_rpc(uuid, jsonb, jsonb) from public;
revoke all on function public.admin_update_assistant_settings_rpc(uuid, jsonb, jsonb) from authenticated;
grant execute on function public.admin_create_test_profile_rpc(uuid, jsonb, jsonb) to service_role;
grant execute on function public.admin_update_test_profile_rpc(uuid, uuid, jsonb, jsonb) to service_role;
grant execute on function public.admin_delete_test_profile_rpc(uuid, uuid, jsonb) to service_role;
grant execute on function public.admin_duplicate_test_profile_rpc(uuid, uuid, text, jsonb) to service_role;
grant execute on function public.admin_import_test_profiles_rpc(uuid, jsonb, jsonb) to service_role;
grant execute on function public.admin_update_user_rpc(uuid, uuid, text, boolean, jsonb) to service_role;
grant execute on function public.admin_update_assistant_settings_rpc(uuid, jsonb, jsonb) to service_role;
