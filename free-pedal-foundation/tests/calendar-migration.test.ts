import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  new URL("../supabase/migrations/20261127130000_training_sessions.sql", import.meta.url),
  "utf8",
);

describe("training session ownership migration", () => {
  it("keeps the idempotency key and date index", () => {
    expect(sql).toContain("unique (user_id, source_key)");
    expect(sql).toContain("training_sessions_user_date_idx");
  });

  it("checks conversation ownership on insert and update", () => {
    expect(sql.match(/c\.id = training_sessions\.conversation_id/g)).toHaveLength(2);
    expect(sql.match(/c\.user_id = auth\.uid\(\)/g)).toHaveLength(4);
  });

  it("requires source messages to belong to the same owned conversation", () => {
    expect(sql.match(/m\.id = training_sessions\.source_message_id/g)).toHaveLength(2);
    expect(sql.match(/m\.conversation_id = training_sessions\.conversation_id/g)).toHaveLength(2);
    expect(sql).toContain("conversation_id is not null");
  });
});
