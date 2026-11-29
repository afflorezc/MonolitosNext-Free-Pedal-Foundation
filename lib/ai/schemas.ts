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
    confidence: z.number().min(0).max(1).default(0.5),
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
    confidence: { type: "number", minimum: 0, maximum: 1, default: 0.5 },
  },
  required: ["in_scope", "category"],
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
  provider: z.enum(["ollama", "deepseek", "openai"]),
  model: z.string().min(1),
  elapsedSeconds: z.number().nonnegative(),
  toolIterations: z.number().int().nonnegative(),
  usage: tokenUsageSchema,
});

export const weeklyPlanDaySchema = z.strictObject({
  dia: z.string().trim().min(1).max(30),
  sesion: z.string().trim().min(1).max(120),
  zona: z.string().trim().max(20).nullable(),
  duracion_minutos: z.number().int().min(1).max(600).nullable(),
  intensidad_ftp_pct: z.number().int().min(0).max(200).nullable(),
  descripcion: z.string().trim().max(500).nullable(),
  tss_estimado: z.number().int().min(0).max(1000).nullable(),
});

export const structuredCoachResponseSchema = z.strictObject({
  estado: z.enum(["respuesta", "aclaracion"]),
  respuesta_directa: z.string().trim().min(1).max(1200),
  recomendaciones: z.array(z.string().trim().min(1).max(1000)).max(7),
  plan_semanal: z.array(weeklyPlanDaySchema).max(7).nullable(),
  justificacion: z.array(z.string().trim().min(1).max(1000)).max(4),
  supuestos: z.array(z.string().trim().min(1).max(1000)).max(4),
  advertencias: z.array(z.string().trim().min(1).max(1000)).max(4),
  preguntas_seguimiento: z.array(z.string().trim().min(1).max(240)).max(2),
  fuentes: z.array(z.string().trim().min(1).max(120)).max(10),
});

export const COACH_RESPONSE_JSON_SCHEMA = {
  type: "object",
  properties: {
    estado: { type: "string", enum: ["respuesta", "aclaracion"] },
    respuesta_directa: { type: "string", minLength: 1, maxLength: 1200 },
    recomendaciones: { type: "array", maxItems: 7, items: { type: "string" } },
    plan_semanal: {
      type: ["array", "null"],
      maxItems: 7,
      items: {
        type: "object",
        properties: {
          dia: { type: "string" },
          sesion: { type: "string" },
          zona: { type: ["string", "null"] },
          duracion_minutos: { type: ["integer", "null"] },
          intensidad_ftp_pct: { type: ["integer", "null"] },
          descripcion: { type: ["string", "null"] },
          tss_estimado: { type: ["integer", "null"] },
        },
        required: ["dia", "sesion", "zona", "duracion_minutos", "intensidad_ftp_pct", "descripcion", "tss_estimado"],
        additionalProperties: false,
      },
    },
    justificacion: { type: "array", maxItems: 4, items: { type: "string" } },
    supuestos: { type: "array", maxItems: 4, items: { type: "string" } },
    advertencias: { type: "array", maxItems: 4, items: { type: "string" } },
    preguntas_seguimiento: { type: "array", maxItems: 2, items: { type: "string" } },
    fuentes: { type: "array", maxItems: 10, items: { type: "string" } },
  },
  required: ["estado", "respuesta_directa", "recomendaciones", "plan_semanal", "justificacion", "supuestos", "advertencias", "preguntas_seguimiento", "fuentes"],
  additionalProperties: false,
} as const;

export const agentResponseSchema = z.strictObject({
  scope: scopeSchema,
  answer: z.string().trim().min(1).max(20000),
  structured: structuredCoachResponseSchema.nullable().optional(),
  followUpQuestions: z.array(z.string().min(1).max(240)).max(3),
  disclaimer: z.string().min(1).max(1000),
  toolsUsed: z.array(toolTraceSchema).max(12),
  meta: agentMetadataSchema,
});

export type ScopeClassification = z.infer<typeof scopeSchema>;
export type StructuredCoachResponse = z.infer<typeof structuredCoachResponseSchema>;
export type AgentResponse = z.infer<typeof agentResponseSchema>;
