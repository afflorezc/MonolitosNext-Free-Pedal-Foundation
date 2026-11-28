import { describe, expect, it } from "vitest";
import { extractJson } from "@/lib/ai/json";
import { SCOPE_JSON_SCHEMA, agentResponseSchema, scopeSchema } from "@/lib/ai/schemas";

describe("AI scope and response schemas", () => {
  it("accepts an in-scope cycling classification", () => {
    expect(scopeSchema.parse({
      in_scope: true,
      category: "entrenamiento",
      confidence: 0.92,
    })).toEqual({
      in_scope: true,
      category: "entrenamiento",
      confidence: 0.92,
    });
  });

  it("defaults missing confidence to a conservative 0.5", () => {
    expect(scopeSchema.parse({ in_scope: true, category: "entrenamiento" })).toEqual({
      in_scope: true,
      category: "entrenamiento",
      confidence: 0.5,
    });
    expect(SCOPE_JSON_SCHEMA.required).toEqual(["in_scope", "category"]);
    expect(SCOPE_JSON_SCHEMA.properties.confidence).toMatchObject({ type: "number", minimum: 0, maximum: 1, default: 0.5 });
  });

  it("accepts a consistent out-of-scope refusal classification", () => {
    expect(scopeSchema.safeParse({
      in_scope: false,
      category: "fuera_de_alcance",
      confidence: 0.99,
    }).success).toBe(true);
  });

  it("rejects impossible scope/category combinations", () => {
    expect(scopeSchema.safeParse({
      in_scope: true,
      category: "fuera_de_alcance",
      confidence: 0.8,
    }).success).toBe(false);
    expect(scopeSchema.safeParse({
      in_scope: false,
      category: "nutricion",
      confidence: 0.8,
    }).success).toBe(false);
  });

  it("rejects invalid confidence and unknown categories", () => {
    expect(scopeSchema.safeParse({
      in_scope: true,
      category: "entrenamiento",
      confidence: 1.2,
    }).success).toBe(false);
    expect(scopeSchema.safeParse({
      in_scope: true,
      category: "entrenamiento",
      confidence: -0.1,
    }).success).toBe(false);
    expect(scopeSchema.safeParse({
      in_scope: true,
      category: "programacion",
      confidence: 0.8,
    }).success).toBe(false);
    expect(scopeSchema.safeParse({
      in_scope: true,
      category: "entrenamiento",
      confidence: 0.8,
      unexpected: true,
    }).success).toBe(false);
  });

  it("validates the complete agent response contract", () => {
    const response = agentResponseSchema.parse({
      scope: { in_scope: true, category: "terminologia", confidence: 0.9 },
      answer: "El TSS estima la carga de una sesión.",
      followUpQuestions: ["¿Querés calcular el TSS de tu última salida?"],
      disclaimer: "Información orientativa.",
      toolsUsed: [],
      meta: {
        provider: "ollama",
        model: "llama3.1",
        elapsedSeconds: 1.2,
        toolIterations: 0,
        usage: { promptTokens: 120, completionTokens: 24 },
      },
    });
    expect(response.answer).toContain("TSS");
    expect(response.meta.usage.promptTokens).toBe(120);
  });

  it("extracts JSON from fenced or surrounded model output", () => {
    expect(extractJson('```json\n{"in_scope":true}\n```')).toEqual({ in_scope: true });
    expect(extractJson('Respuesta: {"in_scope":false} fin')).toEqual({ in_scope: false });
    expect(extractJson("no json")).toBeNull();
  });
});
