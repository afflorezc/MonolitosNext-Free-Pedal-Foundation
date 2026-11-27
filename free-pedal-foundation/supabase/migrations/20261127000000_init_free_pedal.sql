-- Free Pedal base schema: authentication, active ownership, and atomic chat turns.

create type public.user_role as enum ('USER', 'ADMIN');
create type public.message_role as enum ('user', 'assistant');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 80),
  role public.user_role not null default 'USER',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  client_message_id uuid,
  role public.message_role not null,
  content text not null check (char_length(btrim(content)) between 1 and 20000),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.assistant_settings (
  id smallint primary key default 1 check (id = 1),
  model text not null check (char_length(btrim(model)) between 1 and 120),
  system_prompt text not null check (char_length(btrim(system_prompt)) >= 20),
  temperature numeric(3, 2) not null default 0.20 check (temperature between 0 and 2),
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create index conversations_user_updated_idx
  on public.conversations (user_id, updated_at desc);
create index messages_conversation_created_idx
  on public.messages (conversation_id, created_at, id);
create unique index messages_user_client_message_idx
  on public.messages (conversation_id, client_message_id)
  where role = 'user' and client_message_id is not null;
create unique index messages_assistant_client_message_idx
  on public.messages (conversation_id, client_message_id)
  where role = 'assistant' and client_message_id is not null;

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(new.email, '@', 1), ''),
      'Ciclista'
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute procedure public.set_updated_at();

create trigger assistant_settings_set_updated_at
  before update on public.assistant_settings
  for each row execute procedure public.set_updated_at();

-- Security definer avoids recursive profiles RLS while checking the JWT owner.
create function public.is_active_profile()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_active = true
  );
$$;

insert into public.assistant_settings (id, model, system_prompt, temperature, enabled)
values (
  1,
  'llama3.1',
  'Sos Free Pedal Coach, un entrenador de ciclismo amateur. Respondé en español con recomendaciones prácticas sobre entrenamiento, FTP, TSS, zonas, recuperación, nutrición, equipamiento y seguridad. No inventes datos, no des diagnósticos médicos, no promuevas dopaje y rechazá consultas fuera del ciclismo.',
  0.20,
  true
)
on conflict (id) do nothing;

alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.assistant_settings enable row level security;

create policy "Users can read own profile"
  on public.profiles for select to authenticated
  using (auth.uid() = id);

create policy "Active users can read own conversations"
  on public.conversations for select to authenticated
  using (public.is_active_profile() and auth.uid() = user_id);

create policy "Active users can create own conversations"
  on public.conversations for insert to authenticated
  with check (public.is_active_profile() and auth.uid() = user_id);

create policy "Active users can update own conversations"
  on public.conversations for update to authenticated
  using (public.is_active_profile() and auth.uid() = user_id)
  with check (public.is_active_profile() and auth.uid() = user_id);

create policy "Active users can delete own conversations"
  on public.conversations for delete to authenticated
  using (public.is_active_profile() and auth.uid() = user_id);

create policy "Active users can read messages from own conversations"
  on public.messages for select to authenticated
  using (
    public.is_active_profile()
    and exists (
      select 1 from public.conversations
      where conversations.id = messages.conversation_id
        and conversations.user_id = auth.uid()
    )
  );

create policy "Active users can create user messages in own conversations"
  on public.messages for insert to authenticated
  with check (
    role = 'user'
    and public.is_active_profile()
    and exists (
      select 1 from public.conversations
      where conversations.id = messages.conversation_id
        and conversations.user_id = auth.uid()
    )
  );

create policy "Active users can read assistant settings"
  on public.assistant_settings for select to authenticated
  using (public.is_active_profile());

-- Atomic and idempotent turn append. Inference happens before this RPC is called.
create function public.append_chat_turn(
  p_user_id uuid,
  p_conversation_id uuid,
  p_client_message_id uuid,
  p_user_content text,
  p_assistant_content text,
  p_metadata jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_message public.messages;
  v_assistant_message public.messages;
begin
  -- Serialize all turns for this conversation until the RPC transaction ends.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_conversation_id::text, 0)
  );

  if not exists (
    select 1 from public.profiles
    where id = p_user_id
      and is_active = true
  ) then
    raise exception 'Active owner required.' using errcode = '42501';
  end if;
  if p_client_message_id is null then
    raise exception 'client_message_id is required.' using errcode = '22004';
  end if;
  if not exists (
    select 1 from public.conversations
    where id = p_conversation_id
      and user_id = p_user_id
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

  insert into public.messages (
    conversation_id, client_message_id, role, content
  )
  values (
    p_conversation_id, p_client_message_id, 'user', p_user_content
  )
  on conflict do nothing;

  insert into public.messages (
    conversation_id, client_message_id, role, content, metadata
  )
  values (
    p_conversation_id, p_client_message_id, 'assistant', p_assistant_content, p_metadata
  )
  on conflict do nothing;

  select * into v_user_message
  from public.messages
  where conversation_id = p_conversation_id
    and client_message_id = p_client_message_id
    and role = 'user';

  select * into v_assistant_message
  from public.messages
  where conversation_id = p_conversation_id
    and client_message_id = p_client_message_id
    and role = 'assistant';

  if v_user_message.id is null or v_assistant_message.id is null then
    raise exception 'Chat turn could not be persisted.' using errcode = '50000';
  end if;

  update public.conversations
  set updated_at = now()
  where id = p_conversation_id
    and user_id = p_user_id;

  return jsonb_build_object(
    'user_message', to_jsonb(v_user_message),
    'assistant_message', to_jsonb(v_assistant_message)
  );
end;
$$;

revoke all on function public.is_active_profile() from public;
grant execute on function public.is_active_profile() to authenticated;
revoke all on function public.append_chat_turn(uuid, uuid, uuid, text, text, jsonb) from public;
revoke all on function public.append_chat_turn(uuid, uuid, uuid, text, text, jsonb) from authenticated;
grant execute on function public.append_chat_turn(uuid, uuid, uuid, text, text, jsonb) to service_role;

-- Team work: add administrator-only profile/settings policies and role guards later.
