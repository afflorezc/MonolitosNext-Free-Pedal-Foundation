import { describe, expect, it } from "vitest";
import {
  calculatePowerZones,
  calculateTss,
  executeTool,
  generateWeeklyPlan,
} from "@/lib/ai/tools";

describe("deterministic cycling tools", () => {
  it("calculates the seven Coggan power zones from FTP", () => {
    const result = calculatePowerZones({ ftpWatts: 200 });
    expect(result.ftpWatts).toBe(200);
    expect(result.zones).toHaveLength(7);
    expect(result.zones[0]?.rangeWatts).toBe("< 110 W");
    expect(result.zones[3]?.rangeWatts).toBe("182-210 W");
    expect(result.zones[6]?.rangeWatts).toBe("> 302 W");
  });

  it("rejects FTP values outside the supported range", () => {
    expect(() => calculatePowerZones({ ftpWatts: 49 })).toThrow();
    expect(() => calculatePowerZones({ ftpWatts: 2001 })).toThrow();
  });

  it("calculates TSS from duration and intensity percentage", () => {
    const result = calculateTss({
      duracionMinutos: 90,
      ftpWatts: 250,
      intensidadPct: 90,
    });
    expect(result.normalizedPowerWatts).toBe(225);
    expect(result.intensityFtpPct).toBe(90);
    expect(result.tss).toBe(121.5);
    expect(result.interpretation).toContain("Carga alta");
  });

  it("requires intensity or normalized power for TSS", () => {
    expect(() => calculateTss({ duracionMinutos: 60, ftpWatts: 250 })).toThrow();
  });

  it("builds a beginner weekly plan with deterministic session load", () => {
    const result = generateWeeklyPlan({
      nivel: "principiante",
      diasDisponibles: 3,
      objetivo: "general",
      horasSemanales: 4,
    });
    expect(result.plan.map((session) => session.day)).toEqual(["Martes", "Jueves", "Sábado"]);
    expect(result.plan.map((session) => session.durationMinutes)).toEqual([64, 54, 102]);
    expect(result.estimatedWeeklyTss).toBe(214);
    expect(result.recommendations[0]).toContain("constancia");
  });

  it("normalizes a dated weekly plan to its Monday-based week", () => {
    const result = generateWeeklyPlan({
      nivel: "principiante",
      diasDisponibles: 3,
      objetivo: "general",
      weekStart: "2026-11-29",
    });
    expect(result.weekStart).toBe("2026-11-23");
    expect(result.plan[0]?.date).toBe("2026-11-24");
  });

  it("supports the expert level with Python-parity defaults", () => {
    const result = generateWeeklyPlan({ nivel: "experto", diasDisponibles: 3, objetivo: "potencia" });
    expect(result.level).toBe("experto");
    expect(result.weeklyHours).toBe(10);
  });

  it("adapts snake_case Ollama tool arguments and returns validation errors safely", () => {
    const zones = executeTool("calcular_zonas_potencia", { ftp_watts: 250 });
    expect(zones.ftpWatts).toBe(250);
    expect(executeTool("calcular_tss", { duracion_minutos: 60, ftp_watts: 250 })).toHaveProperty("error");
    expect(executeTool("herramienta_desconocida", {})).toHaveProperty("error");
  });
});
