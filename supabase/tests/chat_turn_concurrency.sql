\set ON_ERROR_STOP on

\if :{?test_user_id}
\else
  \echo 'Missing required psql variable: test_user_id'
  \quit 1
\endif
\if :{?test_conversation_id}
\else
  \echo 'Missing required psql variable: test_conversation_id'
  \quit 1
\endif
\if :{?client_message_id}
\else
  \echo 'Missing required psql variable: client_message_id'
  \quit 1
\endif

begin;
select set_config('free_pedal.test_user_id', :'test_user_id', true);
select set_config('free_pedal.test_conversation_id', :'test_conversation_id', true);
select set_config('free_pedal.client_message_id', :'client_message_id', true);
set local role service_role;

do $test$
declare
  first_turn jsonb;
  second_turn jsonb;
  stored_count integer;
begin
  first_turn := public.append_chat_turn(
    current_setting('free_pedal.test_user_id')::uuid,
    current_setting('free_pedal.test_conversation_id')::uuid,
    current_setting('free_pedal.client_message_id')::uuid,
    'same user content',
    'same assistant content',
    '{}'::jsonb
  );
  second_turn := public.append_chat_turn(
    current_setting('free_pedal.test_user_id')::uuid,
    current_setting('free_pedal.test_conversation_id')::uuid,
    current_setting('free_pedal.client_message_id')::uuid,
    'same user content',
    'same assistant content',
    '{}'::jsonb
  );

  if first_turn -> 'user_message' ->> 'id' <> second_turn -> 'user_message' ->> 'id'
    or first_turn -> 'assistant_message' ->> 'id' <> second_turn -> 'assistant_message' ->> 'id'
  then
    raise exception 'Sequential idempotency returned different message ids.';
  end if;

  select count(*) into stored_count
  from public.messages
  where conversation_id = current_setting('free_pedal.test_conversation_id')::uuid
    and client_message_id = current_setting('free_pedal.client_message_id')::uuid;

  if stored_count <> 2 then
    raise exception 'Sequential idempotency stored % rows instead of 2.', stored_count;
  end if;
end;
$test$;

rollback;
\echo 'Sequential idempotency: passed'
