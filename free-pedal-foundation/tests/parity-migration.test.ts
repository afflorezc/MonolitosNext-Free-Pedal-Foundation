import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(new URL("../supabase/migrations/20261128100000_python_parity.sql", import.meta.url), "utf8");
const providerMigration = readFileSync(new URL("../supabase/migrations/20261128120000_ai_provider_deepseek.sql", import.meta.url), "utf8");
const openaiProviderMigration = readFileSync(new URL("../supabase/migrations/20261128130000_openai_compatible_provider.sql", import.meta.url), "utf8");
const auditTest = readFileSync(new URL("../supabase/tests/admin_audit_atomic.sql", import.meta.url), "utf8");
const assistantAuditTest = readFileSync(new URL("../supabase/tests/assistant_settings_audit_atomic.sql", import.meta.url), "utf8");

describe("Python parity migration", () => {
  it("creates rider profiles and extends conversation/message runtime fields", () => {
    expect(sql).toContain("create table public.rider_profiles");
    expect(sql).toContain("profile_snapshot jsonb");
    expect(sql).toContain("summary_until_sequence integer");
    expect(sql).toContain("structured jsonb");
    expect(sql).toContain("uq_messages_conversation_sequence");
  });

  it("replaces append_chat_turn with structured atomic persistence", () => {
    expect(sql).toContain("p_structured jsonb default null");
    expect(sql).toContain("p_tool_calls jsonb default null");
    expect(sql).toContain("v_last_sequence + 2");
    expect(sql).toContain("message_count = message_count + 2");
  });

  it("adds admin audit/stats and last-admin enforcement", () => {
    expect(sql).toContain("create table public.admin_audit_log");
    expect(sql).toContain("create or replace function public.admin_stats");
    expect(sql).toContain("create trigger profiles_enforce_last_admin");
  });

  it("revokes direct privileged writes and provides transactional RPCs", () => {
    expect(sql).toContain("revoke insert, update, delete on public.messages from authenticated");
    expect(sql).toContain("revoke insert, update, delete on public.rider_profiles from authenticated");
    expect(sql).toContain("revoke insert, update, delete on public.admin_audit_log from authenticated");
    expect(sql).toContain("grant update (title, status) on public.conversations to authenticated");
    expect(sql).toContain("public.admin_update_user_rpc");
    expect(sql).toContain("public.admin_import_test_profiles_rpc");
    expect(sql).toContain("public.admin_update_assistant_settings_rpc");
    expect(sql).toContain("revoke update on public.assistant_settings from authenticated");
    expect(sql).toContain("create trigger conversations_validate_insert");
    expect(sql).toContain("and kind = 'test'");
    expect(sql).toContain("grant update (last_login_at) on public.profiles to authenticated");
  });

  it("backfills legacy profile links and restores the null idempotency guard", () => {
    expect(sql).toContain("with profile_candidates as (");
    expect(sql).toContain("last_message_at = counts.last_message_at");
    expect(sql).toContain("if p_client_message_id is null then");
    expect(sql).not.toContain("token_version");
  });

  it("adds provider-aware settings without overwriting existing rows", () => {
    expect(providerMigration).toContain("add column if not exists provider text not null default 'ollama'");
    expect(providerMigration).toContain("check (provider in ('ollama', 'deepseek'))");
    expect(providerMigration).toContain("on conflict (id) do nothing");
    expect(providerMigration).toContain("v_provider not in ('ollama', 'deepseek')");
    expect(providerMigration).toContain("v_model !~ '^deepseek-[a-z0-9][a-z0-9._-]*$'");
    expect(providerMigration).toContain("provider = v_provider");
  });

  it("adds the generic OpenAI-compatible provider without restricting model IDs", () => {
    expect(openaiProviderMigration).toContain("check (provider in ('ollama', 'deepseek', 'openai'))");
    expect(openaiProviderMigration).toContain("v_provider not in ('ollama', 'deepseek', 'openai')");
    expect(openaiProviderMigration).not.toContain("v_model !~");
    expect(openaiProviderMigration).toContain("provider = v_provider");
  });

  it("includes a failure-injection assertion for atomic audit rollback", () => {
    expect(auditTest).toContain("injected audit failure");
    expect(auditTest).toContain("Admin mutation did not roll back");
    expect(assistantAuditTest).toContain("injected assistant audit failure");
    expect(assistantAuditTest).toContain("Assistant settings did not roll back");
  });
});
