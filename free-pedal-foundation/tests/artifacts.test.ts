import { describe, expect, it } from "vitest";
import { buildArtifactsFromToolResults, buildPowerZoneArtifacts, buildTssArtifacts, buildWeeklyPlanArtifacts } from "@/lib/artifacts/builders";
import { assistantArtifactSchema, normalizeMessageMetadata, parseArtifacts } from "@/lib/artifacts";
import { buildArtifactId, buildToolSourceKey } from "@/lib/artifacts/identity";
import { calculatePowerZones, calculateTss, generateWeeklyPlan } from "@/lib/ai/tools";

describe("assistant artifacts", () => {
  it("builds power-zone metrics, chart, and accessible table data", () => {
    const result = calculatePowerZones({ ftpWatts: 250 });
    const artifacts = buildPowerZoneArtifacts(result, { ftp_watts: 250 });
    expect(artifacts.map((artifact) => artifact.type)).toEqual(["metric_grid", "chart", "data_table"]);
    expect(artifacts[1]?.data).toMatchObject({
      chartType: "bar",
      series: [{ points: expect.arrayContaining([expect.objectContaining({ x: "Z4", y: 263 })]) }],
    });
    expect(artifacts[2]?.data).toMatchObject({ rows: expect.any(Array) });
  });

  it("builds TSS metrics with a bounded visual progress value", () => {
    const result = calculateTss({ duracionMinutos: 90, ftpWatts: 250, intensidadPct: 90 });
    const [artifact] = buildTssArtifacts(result, { duracion_minutos: 90 });
    expect(artifact?.type).toBe("metric_grid");
    if (artifact?.type === "metric_grid") {
      expect(artifact.data.metrics[0]).toMatchObject({ key: "tss", value: 121.5, tone: "warning" });
      expect(artifact.data.metrics[0]?.progress).toBeLessThanOrEqual(1);
    }
  });

  it("adds a dated calendar plan only when a week start is provided", () => {
    const args = { nivel: "principiante", dias_disponibles: 3, objetivo: "general", horas_semanales: 4 };
    const undated = generateWeeklyPlan({ nivel: "principiante", diasDisponibles: 3, objetivo: "general", horasSemanales: 4 });
    const dated = generateWeeklyPlan({
      nivel: "principiante",
      diasDisponibles: 3,
      objetivo: "general",
      horasSemanales: 4,
      weekStart: "2026-11-23",
    });
    expect(buildWeeklyPlanArtifacts(undated, args).map((artifact) => artifact.type)).not.toContain("calendar_plan");
    const artifacts = buildWeeklyPlanArtifacts(dated, { ...args, fecha_inicio_semana: "2026-11-23" });
    const calendar = artifacts.find((artifact) => artifact.type === "calendar_plan");
    expect(calendar?.type).toBe("calendar_plan");
    if (calendar?.type === "calendar_plan") {
      expect(calendar.data.weekStart).toBe("2026-11-23");
      expect(calendar.data.sessions.map((session) => session.date)).toEqual(["2026-11-24", "2026-11-26", "2026-11-28"]);
    }
  });

  it("deduplicates repeated tool calls and caps the artifact payload", () => {
    const result = calculatePowerZones({ ftpWatts: 200 });
    const trace = { name: "calcular_zonas_potencia", arguments: { ftp_watts: 200 }, result };
    const artifacts = buildArtifactsFromToolResults([trace, trace]);
    expect(artifacts).toHaveLength(3);
  });

  it("fails closed for malformed tool results and malformed artifact arrays", () => {
    expect(buildPowerZoneArtifacts({ error: "invalid" })).toEqual([]);
    expect(parseArtifacts([{ type: "unknown" }])).toEqual([]);
    expect(() => assistantArtifactSchema.parse({
      schemaVersion: 1,
      id: "bad",
      title: "Bad",
      source: "test",
      type: "metric_grid",
      data: { metrics: [] },
    })).toThrow();
  });

  it("canonicalizes object key order for artifact ids and tool source keys", () => {
    const left = { ftpWatts: 250, options: { level: "principiante", days: 3 } };
    const right = { options: { days: 3, level: "principiante" }, ftpWatts: 250 };
    expect(buildArtifactId("tool", left, "main")).toBe(buildArtifactId("tool", right, "main"));
    expect(buildToolSourceKey("weekly_plan", left)).toBe(buildToolSourceKey("weekly_plan", right));
    expect(buildToolSourceKey("weekly_plan", left)).not.toBe(buildToolSourceKey("weekly_plan", { ...left, ftpWatts: 251 }));
  });

  it("accepts schema-valid 240-character display strings", () => {
    const value = "W".repeat(240);
    expect(assistantArtifactSchema.safeParse({
      schemaVersion: 1,
      id: "long",
      title: value,
      source: "fixture",
      type: "metric_grid",
      data: { metrics: [{ key: "label", label: value, value: 1 }] },
    }).success).toBe(true);
  });

  it("drops calendar artifacts with invalid legacy time zones", () => {
    const result = normalizeMessageMetadata({
      model: "llama3.1",
      artifactVersion: 1,
      artifacts: [{
        schemaVersion: 1,
        id: "bad-zone",
        title: "Plan",
        source: "fixture",
        type: "calendar_plan",
        data: {
          weekStart: "2026-11-23",
          timeZone: "Not/AZone",
          sessions: [{
            key: "one",
            date: "2026-11-24",
            dayLabel: "Martes",
            title: "Sesión",
            durationMinutes: 60,
            intensityFtpPct: 68,
            estimatedTss: 51,
            description: "Fixture",
          }],
        },
      }],
    });
    expect(result).toEqual({ model: "llama3.1" });
  });

  it("preserves legacy metadata while dropping malformed artifacts", () => {
    expect(normalizeMessageMetadata({ model: "llama3.1", followUpQuestions: ["¿Seguimos?"] })).toEqual({
      model: "llama3.1",
      followUpQuestions: ["¿Seguimos?"],
    });
    expect(normalizeMessageMetadata({ provider: "deepseek", model: "deepseek-flash" })).toEqual({
      provider: "deepseek",
      model: "deepseek-flash",
    });
    expect(normalizeMessageMetadata({ provider: "openai", model: "beam-free" })).toEqual({
      provider: "openai",
      model: "beam-free",
    });
    expect(normalizeMessageMetadata({
      model: "llama3.1",
      artifactVersion: 1,
      artifacts: [{ type: "unknown" }],
    })).toEqual({ model: "llama3.1" });
    expect(normalizeMessageMetadata("invalid")).toBeNull();
  });
});
