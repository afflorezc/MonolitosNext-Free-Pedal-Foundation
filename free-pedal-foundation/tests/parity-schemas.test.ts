import { describe, expect, it } from "vitest";
import { uniqueSeedLabels, upsertByKey } from "@/lib/seed/plan";
import { profileOnboardingSchema, testProfileCreateSchema } from "@/lib/profiles/schemas";
import { adminUserUpdateSchema, assistantSettingsUpdateSchema } from "@/lib/validation/schemas";

describe("seed and parity schemas", () => {
  it("upserts by stable key and removes duplicate seed labels", () => {
    expect(upsertByKey([{ id: "a", value: 1 }], { id: "a", value: 2 }, (item) => item.id)).toEqual([{ id: "a", value: 2 }]);
    expect(uniqueSeedLabels(["Perfil", "perfil", "Otro"])).toEqual(["Perfil", "Otro"]);
  });

  it("validates provider-specific assistant models", () => {
    const base = { temperature: 0.2, numPredict: 700, numCtx: 8192, systemPrompt: "s", scopePrompt: "c", scopeCheck: true, enabled: true };
    expect(assistantSettingsUpdateSchema.safeParse({ ...base, provider: "deepseek", model: "deepseek-flash" }).success).toBe(true);
    expect(assistantSettingsUpdateSchema.safeParse({ ...base, provider: "deepseek", model: "llama3.1" }).success).toBe(true);
    expect(assistantSettingsUpdateSchema.safeParse({ ...base, provider: "openai", model: "beam-free" }).success).toBe(true);
    expect(assistantSettingsUpdateSchema.safeParse({ ...base, provider: "ollama", model: "llama3.1:latest" }).success).toBe(true);
    expect(assistantSettingsUpdateSchema.safeParse({ ...base, model: "llama3.1" }).success).toBe(false);
  });

  it("validates onboarding and test-profile bounds", () => {
    expect(profileOnboardingSchema.safeParse({ modality: "ruta", goal: "salud", availableDays: 2, weeklyRides: 2, avgRideMinutes: 45, experienceMonths: 12 }).success).toBe(true);
    expect(testProfileCreateSchema.safeParse({ label: "Perfil", ftpWatts: 49 }).success).toBe(false);
    expect(assistantSettingsUpdateSchema.safeParse({ provider: "ollama", model: "m", temperature: 0.2, numPredict: 700, numCtx: 8192, systemPrompt: "s", scopePrompt: "c", scopeCheck: true, enabled: true }).success).toBe(true);
    expect(adminUserUpdateSchema.safeParse({}).success).toBe(false);
  });
});
