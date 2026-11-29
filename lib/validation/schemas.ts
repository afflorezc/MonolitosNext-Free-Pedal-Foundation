import { z } from "zod";
import { isValidDateOnly, isValidTimeZone } from "@/lib/calendar/dates";
import { isValidModelForProvider } from "@/lib/ai/models";
import { scopeSchema, structuredCoachResponseSchema } from "@/lib/ai/schemas";

export const uuidSchema = z.string().uuid();

export const registerSchema = z.strictObject({
  fullName: z.string({ error: "Ingresa tu nombre completo." }).trim().min(2, "Ingresa tu nombre completo.").max(80),
  email: z.email("Ingresa un correo electrónico válido.").max(254),
  password: z.string({ error: "Ingresa una contraseña." }).min(8, "La contraseña debe tener al menos 8 caracteres.").max(128),
});

export const loginSchema = z.strictObject({
  email: z.email("Ingresa un correo electrónico válido.").max(254),
  password: z.string({ error: "Ingresa tu contraseña." }).min(1, "Ingresa tu contraseña.").max(72),
});

export const createConversationSchema = z.strictObject({
  title: z.string().trim().min(1).max(120).optional(),
  riderProfileId: uuidSchema.optional(),
});

export const updateConversationSchema = z.strictObject({
  title: z.string().trim().min(1, "El título no puede estar vacío.").max(120).optional(),
  status: z.enum(["active", "archived"]).optional(),
}).refine((value) => value.title !== undefined || value.status !== undefined, "Indica al menos un cambio.");

export const sendMessageSchema = z.strictObject({
  content: z.string().trim().min(1, "Escribe un mensaje.").max(8000),
  clientMessageId: uuidSchema,
});

const appendToolCallSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  arguments: z.record(z.string(), z.unknown()),
  result: z.unknown(),
});

const appendUsageSchema = z.strictObject({
  prompt_tokens: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  completion_tokens: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
});

export const appendChatTurnSchema = z.strictObject({
  userId: uuidSchema,
  conversationId: uuidSchema,
  clientMessageId: uuidSchema,
  userContent: z.string().trim().min(1).max(8000),
  assistantContent: z.string().trim().min(1).max(20000),
  metadata: z.record(z.string(), z.unknown()).optional(),
  structured: structuredCoachResponseSchema.nullable().optional(),
  scope: scopeSchema.nullable().optional(),
  toolCalls: z.array(appendToolCallSchema).max(12).nullable().optional(),
  usage: appendUsageSchema.nullable().optional(),
});

export const dateOnlySchema = z.string().refine(isValidDateOnly, "Usa una fecha válida.");
export const timeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .refine(isValidTimeZone, "La zona horaria no es válida.");

const nullableText = (max: number) => z.string().trim().max(max).nullable().optional();

export const savePlanSessionSchema = z.strictObject({
  sourceKey: z.string().regex(/^[a-zA-Z0-9:_-]{1,80}$/, "La clave de origen no es válida."),
  sessionDate: dateOnlySchema,
  title: z.string().trim().min(2, "El título es demasiado corto.").max(240),
  zone: z.string().trim().min(1).max(24).nullable().optional(),
  description: nullableText(1000),
  durationMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  intensityFtpPct: z.number().min(0).max(300).nullable().optional(),
  estimatedTss: z.number().min(0).max(10000).nullable().optional(),
});

export const savePlanSchema = z
  .strictObject({
    sourceKey: z.string().regex(/^[a-zA-Z0-9:_-]{1,80}$/, "La clave de origen no es válida."),
    conversationId: uuidSchema.optional(),
    sourceMessageId: uuidSchema.optional(),
    timeZone: timeZoneSchema,
    sessions: z.array(savePlanSessionSchema).min(1).max(31),
  })
  .superRefine((value, context) => {
    if (Boolean(value.conversationId) !== Boolean(value.sourceMessageId)) {
      context.addIssue({
        code: "custom",
        message: "La conversación y el mensaje de origen deben enviarse juntos.",
      });
    }
  });

export const updateTrainingSessionSchema = z
  .strictObject({
    sessionDate: dateOnlySchema.optional(),
    title: z.string().trim().min(2).max(240).optional(),
    zone: z.string().trim().min(1).max(24).nullable().optional(),
    description: nullableText(1000),
    durationMinutes: z.number().int().min(1).max(1440).nullable().optional(),
    intensityFtpPct: z.number().min(0).max(300).nullable().optional(),
    estimatedTss: z.number().min(0).max(10000).nullable().optional(),
    status: z.enum(["planned", "completed", "skipped"]).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "Indica al menos un cambio.");

export const toolCalculateSchema = z.discriminatedUnion("tool", [
  z.strictObject({
    tool: z.literal("power_zones"),
    input: z.strictObject({ ftpWatts: z.number().int().min(50).max(2000) }),
  }),
  z.strictObject({
    tool: z.literal("tss"),
    input: z
      .strictObject({
        durationMinutes: z.number().positive().max(1440),
        ftpWatts: z.number().positive().max(2000),
        normalizedPowerWatts: z.number().positive().max(3000).optional(),
        intensityFtpPct: z.number().positive().max(300).optional(),
      })
      .refine((value) => value.normalizedPowerWatts !== undefined || value.intensityFtpPct !== undefined, {
        message: "Indica potencia normalizada o intensidad.",
      }),
  }),
  z.strictObject({
    tool: z.literal("weekly_plan"),
    input: z.strictObject({
      level: z.enum(["principiante", "intermedio", "avanzado", "experto"]),
      availableDays: z.number().int().min(1).max(7),
      goal: z.enum(["resistencia", "potencia", "velocidad", "fondo", "general"]),
      weeklyHours: z.number().positive().max(30).optional(),
      weekStart: dateOnlySchema,
      timeZone: timeZoneSchema,
    }),
  }),
]);

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

export const adminUserUpdateSchema = z.strictObject({
  role: z.enum(["USER", "ADMIN"]).optional(),
  isActive: z.boolean().optional(),
}).refine((value) => value.role !== undefined || value.isActive !== undefined, "Indica al menos un cambio.");

export const adminPasswordResetSchema = z.strictObject({
  newPassword: z.string().min(8).max(128),
});

export const assistantSettingsUpdateSchema = z.strictObject({
  provider: z.enum(["ollama", "deepseek", "openai"]),
  model: z.string().trim().min(1).max(80),
  temperature: z.number().min(0).max(2),
  numPredict: z.number().int().min(1).max(8192),
  numCtx: z.number().int().min(512).max(32768),
  systemPrompt: z.string().trim().min(1).max(50000),
  scopePrompt: z.string().trim().min(1).max(50000),
  summaryPrompt: z.string().trim().min(1).max(50000).nullable().optional(),
  scopeCheck: z.boolean(),
  enabled: z.boolean(),
}).refine((value) => isValidModelForProvider(value.provider, value.model), {
  message: "El modelo no corresponde al proveedor seleccionado.",
  path: ["model"],
});

export const adminListQuerySchema = z.strictObject({
  search: z.string().trim().max(120).optional(),
  role: z.enum(["USER", "ADMIN"]).optional(),
  isActive: z.boolean().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const auditListQuerySchema = z.strictObject({
  action: z.string().trim().max(80).optional(),
  adminUserId: uuidSchema.optional(),
  targetType: z.string().trim().max(40).optional(),
  targetId: z.string().trim().max(64).optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const statsQuerySchema = z.strictObject({
  days: z.coerce.number().int().min(1).max(365).default(30),
});

