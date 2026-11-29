import { describe, expect, it } from "vitest";
import { buildStructuredRepairPrompt } from "@/lib/ai/repair";

describe("structured response repair", () => {
  it("sends the invalid response and validation error to the repair model", () => {
    const prompt = buildStructuredRepairPrompt('{"estado":"respuesta"}', "Missing field: recomendaciones");
    expect(prompt).toContain('{"estado":"respuesta"}');
    expect(prompt).toContain("Missing field: recomendaciones");
  });
});
