-- Saved training plans and calendar sessions owned by active users.

create table public.training_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade,
  source_message_id uuid references public.messages(id) on delete set null,
  source_key text not null check (char_length(source_key) between 1 and 200),
  session_date date not null,
  title text not null check (char_length(btrim(title)) between 2 and 240),
  zone text check (char_length(zone) between 1 and 24),
  description text check (char_length(description) <= 1000),
  duration_minutes integer check (duration_minutes between 1 and 1440),
  intensity_ftp_pct numeric(5, 1) check (intensity_ftp_pct between 0 and 300),
  estimated_tss numeric(8, 1) check (estimated_tss between 0 and 10000),
  status text not null default 'planned' check (status in ('planned', 'completed', 'skipped')),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, source_key)
);

create index training_sessions_user_date_idx
  on public.training_sessions (user_id, session_date);

create trigger training_sessions_set_updated_at
  before update on public.training_sessions
  for each row execute procedure public.set_updated_at();

alter table public.training_sessions enable row level security;

create policy "Active users can read own training sessions"
  on public.training_sessions for select to authenticated
  using (public.is_active_profile() and auth.uid() = user_id);

create policy "Active users can create own training sessions"
  on public.training_sessions for insert to authenticated
  with check (
    public.is_active_profile()
    and auth.uid() = user_id
    and (
      conversation_id is null
      or exists (
        select 1 from public.conversations as c
        where c.id = training_sessions.conversation_id
          and c.user_id = auth.uid()
      )
    )
    and (
      source_message_id is null
      or (
        conversation_id is not null
        and exists (
          select 1 from public.messages as m
          join public.conversations as c on c.id = m.conversation_id
          where m.id = training_sessions.source_message_id
            and m.conversation_id = training_sessions.conversation_id
            and c.user_id = auth.uid()
        )
      )
    )
  );

create policy "Active users can update own training sessions"
  on public.training_sessions for update to authenticated
  using (public.is_active_profile() and auth.uid() = user_id)
  with check (
    public.is_active_profile()
    and auth.uid() = user_id
    and (
      conversation_id is null
      or exists (
        select 1 from public.conversations as c
        where c.id = training_sessions.conversation_id
          and c.user_id = auth.uid()
      )
    )
    and (
      source_message_id is null
      or (
        conversation_id is not null
        and exists (
          select 1 from public.messages as m
          join public.conversations as c on c.id = m.conversation_id
          where m.id = training_sessions.source_message_id
            and m.conversation_id = training_sessions.conversation_id
            and c.user_id = auth.uid()
        )
      )
    )
  );

create policy "Active users can delete own training sessions"
  on public.training_sessions for delete to authenticated
  using (public.is_active_profile() and auth.uid() = user_id);

grant select, insert, update, delete on public.training_sessions to authenticated;
