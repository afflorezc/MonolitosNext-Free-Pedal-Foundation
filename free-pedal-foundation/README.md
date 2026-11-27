# Free Pedal

A Spanish-language cycling coach built with Next.js 16, React 19, Supabase, and Ollama. The app combines persistent conversations with deterministic power-zone, TSS, and weekly-plan calculations, rich assistant artifacts, and a saved training calendar.

## Stack

- Next.js 16 App Router and Route Handlers
- React 19, TypeScript, Tailwind CSS 4
- Supabase Auth/PostgreSQL with cookie sessions and RLS
- Ollama, server-side only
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

3. Create a Supabase project and apply the migrations in order:

   ```text
   supabase/migrations/20261127000000_init_free_pedal.sql
   supabase/migrations/20261127130000_training_sessions.sql
   ```

4. Configure Supabase Auth allowed URLs, including `http://localhost:3000`.

5. Start Ollama and pull the model seeded in `assistant_settings` (`llama3.1` by default):

   ```bash
   ollama pull llama3.1
   ollama serve
   ```

6. Start Next.js:

   ```bash
   npm run dev
   ```

Open `http://localhost:3000`.

## Environment

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anonymous key; RLS protects data. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for the atomic chat-turn RPC. |
| `OLLAMA_BASE_URL` | Server-side Ollama URL. |
| `OLLAMA_TIMEOUT` | Request timeout in milliseconds. |
| `OLLAMA_NUM_CTX` | Context window size. |
| `OLLAMA_NUM_PREDICT` | Maximum generated tokens. |
| `OLLAMA_THINK` | `true` or `false` for compatible models. |
| `OLLAMA_KEEP_ALIVE` | How long the model stays loaded. |

Build, lint, typecheck, and unit tests do not require live credentials.

## Pages

- `/` — landing page with local cycling imagery and a labeled synthetic product preview.
- `/login`, `/register` — authentication.
- `/chat` — conversation list.
- `/chat/[id]` — rich assistant conversation.
- `/calendar` — saved training sessions, week navigation, agenda/grid, editing, status, and notes.
- `/tools` — deterministic FTP-zone, TSS, and weekly-plan calculators.

## Rich assistant artifacts

Assistant prose remains Markdown. Validated deterministic tool results are also persisted in `messages.metadata.artifacts` and rendered as:

- `metric_grid`
- `chart` (`bar`, `line`, or `area`)
- `data_table`
- `checklist`
- `calendar_plan`

Every artifact has `schemaVersion`, stable `id`, `title`, and `source`. Invalid or legacy metadata fails closed to prose. Charts expose an accessible name, description, and equivalent data table. Recharts is loaded only when a chart is rendered.

Ollama never authors arbitrary HTML, SVG, or artifact JSON.

## Calendar persistence

`training_sessions` stores editable calendar state separately from immutable message artifact snapshots.

Key properties:

- Owner/active-profile RLS.
- `UNIQUE (user_id, source_key)` for idempotent plan saves.
- `(user_id, session_date)` index.
- Date-only `YYYY-MM-DD` values.
- Monday-based weeks and explicit IANA time zone.
- Conversation cascade and source-message `SET NULL`.

Routes:

```text
GET    /api/calendar?week=YYYY-MM-DD
POST   /api/plans/save
PATCH  /api/calendar/[id]
DELETE /api/calendar/[id]
POST   /api/tools/calculate
```

## Request limits and rate limiting

- JSON request bodies are capped at 64 KiB by `readJson`, using both `Content-Length` and streamed byte counts. Oversized bodies return `413 PAYLOAD_TOO_LARGE` before schema parsing.
- Message POST uses an in-memory per-user fixed window of 10 requests per 60 seconds and at most 2 concurrent requests. Limited requests return `429` with `Retry-After`.
- This limiter is per process/instance. Production should add a distributed rate/spend budget shared across instances.

## Architecture

- `app/api/`: auth, conversations/messages, calendar, plans, and tools Route Handlers.
- `lib/artifacts/`: contracts, validation, deterministic builders, and safe metadata normalization.
- `lib/calendar/`: date-only arithmetic and timezone helpers.
- `lib/data/`: Supabase queries for conversations, messages, and training sessions.
- `lib/ai/`: prompts, scope validation, deterministic tools, and bounded tool loop.
- `components/artifacts/`: accessible artifact renderers.
- `components/calendar/`: week grid, mobile agenda, and session dialog.
- `components/tools/`: deterministic calculator workspace.
- `proxy.ts`: Supabase session refresh; Next.js 16 uses `proxy.ts` instead of `middleware.ts`.

The browser never receives a service-role key or direct Ollama access. Chat history is loaded from Supabase using the latest 200 messages. Assistant model and temperature come from `assistant_settings`.

## Verification

Run in this order:

```bash
npm run lint
npm run typecheck
npm test
npm run build
git diff --check
bash -n supabase/tests/chat_turn_concurrency.sh
```

Unit tests cover deterministic tools, artifact schemas/builders, malformed metadata fallback, calendar dates, validation, message idempotency, history ordering, and agent bounds.

### Playwright

```bash
npx playwright install chromium
npm run build
E2E_PREVIEW=true E2E_PREVIEW_SECRET='local-secret' npm run test:e2e
```

Playwright starts local production servers on ports 3100 and 3101 and runs mobile (375), tablet (768), and desktop (1440) projects. The suite covers landing imagery/layout, long-string wrapping, rich chat fixtures, chart table fallback, follow-ups, idempotent plan saving, calendar editing, tools, preview guards, reduced motion, console errors, and axe serious/critical violations.

`E2E_PREVIEW=true` plus a non-empty `E2E_PREVIEW_SECRET` and matching `x-e2e-preview-secret` request header are required for the test-only preview page and fixture API branches. The disabled server verifies real 404/401 behavior. Do not enable preview mode in production.

### Supabase integration

```bash
DATABASE_URL='postgresql://...' \
TEST_USER_ID='...' \
supabase/tests/chat_turn_concurrency.sh
```

This requires a disposable database with the migrations applied and a role that can assume `service_role`.

## Intentional deferred scope

Strava/Garmin import, historical ride trends, drag-and-drop rescheduling, recurring plans, dark mode, admin tooling, and deployment are outside this iteration.
