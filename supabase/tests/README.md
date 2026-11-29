# Supabase integration tests

These scripts require a real Postgres database with the Free Pedal migration applied. They are not part of `npm test` and were not run against a live database.

## Chat-turn idempotency and concurrency

Prerequisites:

- `psql` on `PATH`.
- A disposable Supabase Postgres connection string in `DATABASE_URL`.
- An existing active test profile UUID in `TEST_USER_ID`.
- A connection role that can `set role service_role`, such as the local `postgres` role.

Run:

```bash
DATABASE_URL='postgresql://...' \
TEST_USER_ID='00000000-0000-4000-8000-000000000000' \
supabase/tests/chat_turn_concurrency.sh
```

The script creates a dedicated conversation, verifies sequential same-key idempotency, races two same-key/different-content RPC calls, verifies that exactly one call wins with SQLSTATE `23505` for the loser, checks that no mixed turn was stored, and deletes the test conversation on exit.

`chat_turn_concurrency.sql` contains the sequential assertion and can also be invoked directly with psql variables `test_user_id`, `test_conversation_id`, and `client_message_id`.
