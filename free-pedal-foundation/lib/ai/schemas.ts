import { z } from "zod";

export const scopeCategorySchema = z.enum([
  "entrenamiento",
  "nutricion",
  "terminologia",
  "rutina",
  "recuperacion",
  "equipamiento",
  "seguridad",
  "fuera_de_alcance",
]);

export const scopeSchema = z
  .strictObject({
    in_scope: z.boolean(),
    category: scopeCategorySchema,
    confidence: z.number().min(0).max(1),
  })
  .superRefine((value, context) => {
    if (value.in_scope && value.category === "fuera_de_alcance") {
      context.addIssue({
        code: "custom",
        path: ["category"],
        message: "Una consulta dentro del alcance no puede usar fuera_de_alcance.",
      });
    }
    if (!value.in_scope && value.category !== "fuera_de_alcance") {
      context.addIssue({
        code: "custom",
        path: ["category"],
        message: "Una consulta fuera del alcance debe usar fuera_de_alcance.",
      });
    }
  });

export const SCOPE_JSON_SCHEMA = {
  type: "object",
  properties: {
    in_scope: { type: "boolean" },
    category: {
      type: "string",
      enum: [
        "entrenamiento",
        "nutricion",
        "terminologia",
        "rutina",
        "recuperacion",
        "equipamiento",
        "seguridad",
        "fuera_de_alcance",
      ],
    },
    confidence: { type: "number", minimum: 0, maximum: 1 },
  },
  required: ["in_scope", "category", "confidence"],
  additionalProperties: false,
} as const;

export const toolTraceSchema = z.strictObject({
  name: z.string().min(1),
  arguments: z.record(z.string(), z.unknown()),
  result: z.unknown(),
});

export const tokenUsageSchema = z.strictObject({
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
});

export const agentMetadataSchema = z.strictObject({
  model: z.string().min(1),
  elapsedSeconds: z.number().nonnegative(),
  toolIterations: z.number().int().nonnegative(),
  usage: tokenUsageSchema,
});

export const agentResponseSchema = z.strictObject({
  scope: scopeSchema,
  answer: z.string().trim().min(1).max(20000),
  followUpQuestions: z.array(z.string().min(1).max(240)).max(3),
  disclaimer: z.string().min(1).max(1000),
  toolsUsed: z.array(toolTraceSchema).max(12),
  meta: agentMetadataSchema,
});

export type ScopeClassification = z.infer<typeof scopeSchema>;
export type AgentResponse = z.infer<typeof agentResponseSchema>;
