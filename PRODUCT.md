# Free Pedal

## Product truth

Free Pedal is a Spanish-language cycling coach for amateur riders. It combines persistent conversations, deterministic power-zone/TSS/weekly-plan calculations, rich visual artifacts, rider profiles, onboarding, a training calendar, and administrator tooling.

Primary users arrive to understand training load, prepare a realistic week, and keep a usable record of their plans. Administrators use owned test profiles to evaluate coaching behavior without mixing test and real statistics.

## Product boundaries

- Cycling training, terminology, recovery, nutrition, equipment, and safety only.
- No diagnosis, treatment, doping advice, or invented physiological data.
- Assistant prose remains the explanation; validated tool outputs become visual artifacts.
- Saved calendar sessions belong to the authenticated owner.
- USER conversations use a personal rider profile; ADMIN conversations require an owned test profile.
- Password, role, and active-state changes revoke all refresh sessions; direct privileged table writes are restricted to server-side RPCs.
- Password-reset audits are durable pending/completed/failed records, and assistant settings updates are atomic with their audit entry.
- Ollama, DeepSeek, and generic OpenAI-compatible providers such as OpenCode are selectable; Ollama remains the default and each provider keeps its own model setting semantics.
- AI provider and Supabase credentials remain server-side. Provider failures return safe errors without exposing keys or upstream response bodies.

## Cost and operational boundaries

- Paid AI providers bill tokens; retries, tool results, structured repair, and incremental summaries can increase cost beyond the visible answer.
- A chat turn can make up to eight agent model calls, with an additional summary call every 12 messages.
- Per-instance request/concurrency limits do not cap monetary spend. Production operation requires explicit spend limits, usage monitoring, and provider budgets/alerts where available.
- Operators must cap max tokens, retain rate/concurrency controls, and disable the assistant or switch providers if quota is exhausted.

## Experience priorities

1. Complete onboarding with measured, estimated, or unknown FTP.
2. Understand the answer through prose plus metrics, charts, tables, checklists, and calendar plans.
3. Save a plan and adjust it without losing the source conversation.
4. Let administrators manage users, test profiles, assistant runtime, audit history, and aggregate stats.
5. Use the product on a phone before, during, or after a ride.
