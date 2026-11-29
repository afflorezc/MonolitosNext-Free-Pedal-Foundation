import { describe, expect, it } from "vitest";
import { buildSummaryPrompt, renderSummary, shouldUpdateSummary, summaryCutoff } from "@/lib/conversations/summary";

describe("conversation summaries", () => {
  it("updates only at incremental trigger boundaries", () => {
    expect(shouldUpdateSummary(10)).toBe(false);
    expect(shouldUpdateSummary(12)).toBe(true);
    expect(shouldUpdateSummary(24)).toBe(true);
    expect(shouldUpdateSummary(25)).toBe(false);
  });

  it("keeps recent history outside the summary cutoff", () => {
    expect(summaryCutoff(12, 8)).toBe(4);
    expect(summaryCutoff(6, 8)).toBe(0);
  });

  it("renders and truncates summary context without dropping structure", () => {
    const prompt = buildSummaryPrompt("Resumen previo", [{ role: "user", content: "x".repeat(1600) }]);
    expect(prompt).toContain("Resumen previo");
    expect(prompt).toContain("...");
    expect(renderSummary({ resumen: "Base aeróbica", objetivo_actual: "Resistencia", decisiones_tomadas: ["Z2"], restricciones: [], temas_pendientes: [], datos_relevantes: [] })).toContain("Decisiones tomadas:\n- Z2");
  });
});
