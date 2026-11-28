# Free Pedal

A Spanish-language cycling coach built with Next.js 16, React 19, Supabase, and a provider-abstracted AI runtime with Ollama, DeepSeek, and generic OpenAI-compatible providers such as OpenCode. It includes rider onboarding/profiles, persistent structured conversations, rich assistant artifacts, a training calendar, deterministic tools, and a complete admin surface.

## Stack

- Next.js 16 App Router and Route Handlers
- React 19, TypeScript, Tailwind CSS 4
- Supabase Auth/PostgreSQL with cookie sessions and RLS
- Ollama, DeepSeek, and OpenCode/OpenAI-compatible providers behind a server-only abstraction
- Zod validation
- Recharts, dynamically loaded for chart artifacts
- Vitest and Playwright/axe

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the environment template:

   ```bash
   cp .env.example .env.local
   ```

3. Apply migrations in order:

   ```text
   supabase/migrations/20261127000000_init_free_pedal.sql
   supabase/migrations/20261127130000_training_sessions.sql
   supabase/migrations/20261128100000_python_parity.sql
   supabase/migrations/20261128110000_fix_admin_user_role_cast.sql
   supabase/migrations/20261128120000_ai_provider_deepseek.sql
   supabase/migrations/20261128130000_openai_compatible_provider.sql
   ```

4. Configure Supabase Auth allowed URLs, including `http://localhost:3000`.

5. Keep Ollama as the default provider, or configure DeepSeek:

   ```bash
   ollama pull llama3.1
   ollama serve
   ```

   For DeepSeek, set `DEEPSEEK_API_KEY` in `.env.local`. `DEEPSEEK_BASE_URL` defaults to `https://api.deepseek.com`, and `DEEPSEEK_MODEL` defaults to `deepseek-flash`.

   For OpenCode or any OpenAI-compatible endpoint, configure:

   ```env
   OPENCODE_API_KEY=...
   OPENAI_BASE_URL=https://opencode.ai/inference/go/openai/v1
   OPENAI_MODELS_URL=https://opencode.ai/inference/go/v1/models
   OPENAI_MODEL=beam-free
   OPENAI_TIMEOUT=300000
   ```

   `OPENCODE_API_KEY` has priority over `OPENAI_API_KEY`. The client also falls back to `/v1/models` when the chat base URL ends in `/openai/v1`, retries without tools or JSON mode when a model rejects them, and omits DeepSeek-only parameters. Select the provider and its model in `/admin/assistant`; switching providers suggests a default model but never changes the saved model silently.

6. Start Next.js:

   ```bash
   npm run dev
   ```

Open `http://localhost:3000`.

## Optional seed

The seed is manual and idempotent. It requires explicit passwords and never runs automatically:

```bash
SEED_ADMIN_PASSWORD='...' \
SEED_USER_PASSWORD='...' \
npm run seed
```

It creates or reuses a demo ADMIN, two USER accounts, personal/test rider profiles, and assistant settings. Do not use real credentials.

## Pages

- `/` — landing page with local cycling imagery and a labeled synthetic preview.
- `/login`, `/register` — authentication; registration continues to onboarding.
- `/onboarding`, `/profile` — rider setup and editing.
- `/chat`, `/chat/[id]` — structured, artifact-rich conversations.
- `/calendar` — saved training sessions and week planning.
- `/tools` — deterministic FTP-zone, TSS, and weekly-plan calculators.
- `/admin`, `/admin/users`, `/admin/test-profiles` — administration.
- `/admin/assistant`, `/admin/stats`, `/admin/audit` — runtime, aggregates, and audit history.

## Domain model

- `rider_profiles`: personal/test profiles, FTP state, equipment, preferences, onboarding.
- `conversations`: profile snapshot, real/test flag, status, incremental summary, model, message count.
- `messages`: sequence, structured coach response, scope, tool calls, usage, legacy metadata/artifacts.
- `training_sessions`: editable calendar state with idempotent `source_key`.
- `assistant_settings`: provider, provider-specific model, temperature, token/context limits, prompts, scope/summary controls.
- `admin_audit_log`: sensitive admin actions.

The parity migration also adds owner/admin RLS and an admin-only `admin_stats(group, days)` aggregate function.

## Agent flow

1. Classify scope with the configured prompt.
2. Load profile snapshot, summary, and recent messages.
3. Run deterministic cycling tools with a bounded loop.
4. Synthesize a validated structured coach response.
5. Render Markdown plus artifacts.
6. Atomically persist sequence, structured data, scope, tools, usage, and metadata.
7. Incrementally update the conversation summary at trigger boundaries; summary failure never discards the saved turn.

AI providers never author arbitrary HTML, SVG, or artifact JSON. DeepSeek and OpenAI-compatible requests use non-streaming chat completions, bounded timeouts, cancellation, function-calling fallback, and JSON-mode fallback. DeepSeek-only parameters are not sent to OpenAI-compatible endpoints.

## API highlights

```text
PATCH /api/auth/password
GET/PUT/PATCH /api/profile/me
POST /api/profile/me/onboarding

GET/POST /api/admin/users
GET/PATCH /api/admin/users/[id]
POST /api/admin/users/[id]/reset-password

GET/POST /api/admin/test-profiles
POST /api/admin/test-profiles/import
GET/PATCH/DELETE /api/admin/test-profiles/[id]
POST /api/admin/test-profiles/[id]/duplicate

GET/PUT /api/admin/assistant
GET /api/admin/audit-log
GET /api/admin/stats/[group]
```

## Security behavior

- Password changes, admin password resets, role changes, and active-state changes revoke all refresh sessions through Supabase Admin API with `global` scope.
- Revocation by user ID uses an admin-generated magic link, server-side verification, and the resulting JWT; it does not delete the user or change their password.
- The current client receives local sign-out when its own session is revoked. Existing access-token JWTs remain valid until expiry.
- Personal profiles cannot be deleted. New conversations require an owned profile, matching role/kind, and a matching snapshot.
- Direct authenticated writes are revoked for messages, rider profiles, and audit logs. User/test-profile admin mutations and audit inserts run in transactional service-role RPCs.
- Assistant settings updates use a transactional RPC with server-side provider/model/range/prompt validation and an atomic audit insert; direct authenticated UPDATE is revoked.
- Provider credentials (`DEEPSEEK_API_KEY`, `OPENCODE_API_KEY`, `OPENAI_API_KEY`) are server-only and are never returned by settings, health, logs, or API errors. Provider failures are mapped to safe typed codes for authentication, rate limits, timeouts, and upstream failures.
- Choosing DeepSeek or an OpenAI-compatible provider sends prompts, recent conversation context, profile snapshots, and tool results to the configured endpoint. Use Ollama when that data must remain on a self-hosted runtime, and review the provider/data policy before enabling it.
- Password resets use a durable audit outbox: a `pending` row is written before the Auth mutation, then finalized as `completed` or `failed`. If finalization fails after Auth succeeds, the pending row remains visible for reconciliation and the API returns `AUDIT_FINALIZATION_FAILED`.
- Conversation owners can directly update only `title` and `status`; model, snapshot, counters, summary, and test flags are immutable.
- The seed creates missing records only and never overwrites existing role, active state, completed profiles, assistant settings, or an existing ADMIN default test-profile selection.

## Request and spend limits

- JSON bodies are capped at 64 KiB; oversized requests return `413`.
- Message POST allows 10 requests per user per 60 seconds and 2 concurrent requests.
- `429` responses include `Retry-After`.
- The limiter is per process/instance; production needs a distributed implementation.

### Paid-provider cost controls

Paid providers bill input and output tokens. A chat turn can make up to eight agent model calls: scope classification with a retry, the bounded tool loop, structured synthesis, and a repair attempt. Tool-result messages, retries, and repair prompts also consume tokens. Incremental summary generation can add one model call every 12 messages and sits outside the eight-call agent budget.

Request and concurrency limits are not monetary spend caps. Operators must configure monetary spend limits separately and use provider budgets or alerts where available.

Remote-provider operator checklist:

1. Monitor provider usage and spend regularly; investigate unexpected growth before it reaches quota.
2. Set a monetary spend limit and budget alerts where the provider offers them.
3. Cap `Máximo de tokens` in `/admin/assistant` (`num_predict` for Ollama, `max_tokens` for DeepSeek and OpenAI-compatible providers).
4. Keep the per-user rate/concurrency limits enabled and move them to a distributed limiter in production.
5. If quota is exhausted, disable the assistant or switch providers instead of allowing unrestricted retries.

Consult the provider documentation for current pricing and usage details; this project does not assume provider-specific billing features.

## Verification

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
git diff --check
bash -n supabase/tests/chat_turn_concurrency.sh
```

Unit tests cover deterministic tools, artifact contracts, profile/FTP derivation, summary logic, admin rules, stats mappings, seed preservation, session revocation, structured repair, provider selection, OpenAI-compatible mapping/fallbacks/errors/cancellation, provider-aware settings, health, schemas, idempotency, and request limits.

Playwright starts local production servers with preview enabled and disabled. It covers landing, long strings, rich chat, calendar, tools, onboarding, profile, test profiles, admin users/provider-settings/stats/audit, accessibility, reduced motion, and preview guards without remote Supabase, Ollama, or remote provider calls.

`E2E_PREVIEW=true`, `E2E_PREVIEW_SECRET`, and the `x-e2e-preview-secret` header are required for preview routes and fixture API branches. Never enable preview mode in production.

## Intentional deferred scope

Strava/Garmin import, historical ride trends, drag-and-drop rescheduling, recurring plans, dark mode, and deployment remain outside this iteration.
