import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { preserveExistingSeedState, shouldInitializeAdminTestDefault, shouldInitializeSeedProfile } from "@/lib/seed/plan";

const seedSource = readFileSync(new URL("../scripts/seed.mts", import.meta.url), "utf8");

describe("non-destructive seed behavior", () => {
  it("never replaces existing role or active state", () => {
    const existing = { id: "user", role: "USER" as const, is_active: false };
    const desired = { id: "user", role: "ADMIN" as const, is_active: true };
    expect(preserveExistingSeedState<{ id: string; role: "USER" | "ADMIN"; is_active: boolean }>(existing, desired)).toEqual(existing);
  });

  it("initializes only profiles created by the current seed run", () => {
    expect(shouldInitializeSeedProfile({ onboarding_completed: false }, true)).toBe(true);
    expect(shouldInitializeSeedProfile({ onboarding_completed: false }, false)).toBe(false);
    expect(shouldInitializeSeedProfile({ onboarding_completed: true }, true)).toBe(false);
  });

  it("preserves an existing custom ADMIN default test profile on rerun", () => {
    expect(shouldInitializeAdminTestDefault({ adminCreated: false, hasDefault: true })).toBe(false);
    expect(shouldInitializeAdminTestDefault({ adminCreated: false, hasDefault: false })).toBe(true);
    expect(shouldInitializeAdminTestDefault({ adminCreated: true, hasDefault: false })).toBe(true);
    expect(seedSource).not.toContain('update({ is_default: false }).eq("owner_user_id", admin.id)');
    expect(seedSource).toContain("shouldInitializeAdminTestDefault");
  });

  it("does not upsert over existing profiles or assistant settings", () => {
    expect(seedSource).not.toContain('from("profiles").upsert');
    expect(seedSource).not.toContain('from("assistant_settings").upsert');
    expect(seedSource).toContain("if (userWasCreated)");
    expect(seedSource).toContain('provider: "ollama"');
  });
});
