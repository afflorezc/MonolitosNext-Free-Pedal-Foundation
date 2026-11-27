import { describe, expect, it } from "vitest";
import { savePlanSchema, toolCalculateSchema, updateTrainingSessionSchema } from "@/lib/validation/schemas";

const session = {
  sourceKey: "2026-11-24-1",
  sessionDate: "2026-11-24",
  title: "Resistencia aeróbica",
  zone: "Z2",
  description: "Rodaje continuo",
  durationMinutes: 60,
  intensityFtpPct: 68,
  estimatedTss: 77,
};

describe("calendar and tools validation", () => {
  it("accepts a saveable plan with explicit date and timezone", () => {
    expect(savePlanSchema.parse({
      sourceKey: "message:123:plan",
      timeZone: "America/Argentina/Buenos_Aires",
      sessions: [session],
    }).sessions).toHaveLength(1);
  });

  it("requires conversation and source message together", () => {
    expect(savePlanSchema.safeParse({
      sourceKey: "message:123:plan",
      conversationId: "11111111-1111-4111-8111-111111111111",
      timeZone: "UTC",
      sessions: [session],
    }).success).toBe(false);
  });

  it("rejects empty updates and impossible dates", () => {
    expect(updateTrainingSessionSchema.safeParse({}).success).toBe(false);
    expect(updateTrainingSessionSchema.safeParse({ sessionDate: "2026-02-30" }).success).toBe(false);
  });

  it("validates all deterministic tool contracts", () => {
    expect(toolCalculateSchema.safeParse({ tool: "power_zones", input: { ftpWatts: 250 } }).success).toBe(true);
    expect(toolCalculateSchema.safeParse({ tool: "tss", input: { durationMinutes: 60, ftpWatts: 250 } }).success).toBe(false);
    expect(toolCalculateSchema.safeParse({
      tool: "weekly_plan",
      input: {
        level: "principiante",
        availableDays: 3,
        goal: "general",
        weekStart: "2026-11-23",
        timeZone: "UTC",
      },
    }).success).toBe(true);
  });
});
