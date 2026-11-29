#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to a disposable Supabase Postgres connection string.}"
: "${TEST_USER_ID:?Set TEST_USER_ID to an existing active test profile UUID.}"

command -v psql >/dev/null || {
  echo "psql is required." >&2
  exit 1
}

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
psql_cmd=(psql "$DATABASE_URL" -X -q --set=ON_ERROR_STOP=1)
tmp_dir=""
conversation_id=""

cleanup() {
  if [[ -n "$conversation_id" ]]; then
    "${psql_cmd[@]}" \
      --set=conversation_id="$conversation_id" \
      --command="delete from public.conversations where id = '${conversation_id}'::uuid;" \
      >/dev/null 2>&1 || true
  fi
  if [[ -n "$tmp_dir" ]]; then
    rm -rf "$tmp_dir"
  fi
}
trap cleanup EXIT

if [[ ! "$TEST_USER_ID" =~ ^[0-9a-fA-F-]{36}$ ]]; then
  echo "TEST_USER_ID must be a UUID." >&2
  exit 1
fi

conversation_id="$("${psql_cmd[@]}" \
  --set=test_user_id="$TEST_USER_ID" \
  --tuples-only --no-align <<'SQL'
insert into public.conversations (user_id, title)
select id, '__chat_turn_concurrency_test__'
from public.profiles
where id = :'test_user_id'::uuid
  and is_active = true
returning id;
SQL
)"

if [[ -z "$conversation_id" ]]; then
  echo "TEST_USER_ID does not identify an active profile." >&2
  exit 1
fi

sequential_key="$("${psql_cmd[@]}" --tuples-only --no-align --command="select gen_random_uuid();")"
"${psql_cmd[@]}" \
  --set=test_user_id="$TEST_USER_ID" \
  --set=test_conversation_id="$conversation_id" \
  --set=client_message_id="$sequential_key" \
  --file="$script_dir/chat_turn_concurrency.sql"

concurrent_key="$("${psql_cmd[@]}" --tuples-only --no-align --command="select gen_random_uuid();")"
tmp_dir="$(mktemp -d "${TMPDIR:-/tmp}/free-pedal-chat-test.XXXXXX")"

"${psql_cmd[@]}" \
  --set=test_user_id="$TEST_USER_ID" \
  --set=test_conversation_id="$conversation_id" \
  --set=client_message_id="$concurrent_key" \
  >"$tmp_dir/a.out" 2>"$tmp_dir/a.err" <<'SQL' &
set role service_role;
select public.append_chat_turn(
  :'test_user_id'::uuid,
  :'test_conversation_id'::uuid,
  :'client_message_id'::uuid,
  'user-a',
  'assistant-a',
  '{}'::jsonb
);
SQL
pid_a=$!

"${psql_cmd[@]}" \
  --set=test_user_id="$TEST_USER_ID" \
  --set=test_conversation_id="$conversation_id" \
  --set=client_message_id="$concurrent_key" \
  >"$tmp_dir/b.out" 2>"$tmp_dir/b.err" <<'SQL' &
set role service_role;
select public.append_chat_turn(
  :'test_user_id'::uuid,
  :'test_conversation_id'::uuid,
  :'client_message_id'::uuid,
  'user-b',
  'assistant-b',
  '{}'::jsonb
);
SQL
pid_b=$!

set +e
wait "$pid_a"
status_a=$?
wait "$pid_b"
status_b=$?
set -e

if { [[ "$status_a" -eq 0 ]] && [[ "$status_b" -eq 0 ]]; } ||
   { [[ "$status_a" -ne 0 ]] && [[ "$status_b" -ne 0 ]]; }; then
  echo "Expected exactly one concurrent call to succeed; got statuses $status_a and $status_b." >&2
  cat "$tmp_dir/a.err" "$tmp_dir/b.err" >&2
  exit 1
fi

if [[ "$status_a" -eq 0 ]]; then
  failed_error="$tmp_dir/b.err"
else
  failed_error="$tmp_dir/a.err"
fi

if ! grep -Eqi '23505|Idempotency key already used with different content' "$failed_error"; then
  echo "The losing concurrent call did not report the expected idempotency conflict." >&2
  cat "$failed_error" >&2
  exit 1
fi

"${psql_cmd[@]}" \
  --set=test_conversation_id="$conversation_id" \
  --set=client_message_id="$concurrent_key" <<'SQL'
begin;
select set_config('free_pedal.test_conversation_id', :'test_conversation_id', true);
select set_config('free_pedal.client_message_id', :'client_message_id', true);
set local role service_role;
do $verify$
declare
  stored_count integer;
  user_content text;
  assistant_content text;
begin
  select count(*) into stored_count
  from public.messages
  where conversation_id = current_setting('free_pedal.test_conversation_id')::uuid
    and client_message_id = current_setting('free_pedal.client_message_id')::uuid;

  if stored_count <> 2 then
    raise exception 'Concurrent same-key calls stored % rows instead of 2.', stored_count;
  end if;

  select content into user_content
  from public.messages
  where conversation_id = current_setting('free_pedal.test_conversation_id')::uuid
    and client_message_id = current_setting('free_pedal.client_message_id')::uuid
    and role = 'user';

  select content into assistant_content
  from public.messages
  where conversation_id = current_setting('free_pedal.test_conversation_id')::uuid
    and client_message_id = current_setting('free_pedal.client_message_id')::uuid
    and role = 'assistant';

  if not (
    (user_content = 'user-a' and assistant_content = 'assistant-a')
    or (user_content = 'user-b' and assistant_content = 'assistant-b')
  ) then
    raise exception 'Concurrent same-key calls produced mixed user/assistant rows.';
  end if;
end;
$verify$;
rollback;
SQL

echo "Concurrent same-key/different-content idempotency: passed"
