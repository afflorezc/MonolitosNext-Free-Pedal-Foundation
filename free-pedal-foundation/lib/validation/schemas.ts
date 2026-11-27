import { z } from "zod";
import { isValidDateOnly, isValidTimeZone } from "@/lib/calendar/dates";

export const uuidSchema = z.string().uuid();

export const registerSchema = z.strictObject({
  fullName: z.string({ error: "Ingresá tu nombre completo." }).trim().min(2, "Ingresá tu nombre completo.").max(80),
  email: z.email("Ingresá un correo válido.").max(254),
  password: z.string({ error: "Ingresá una contraseña." }).min(8, "La contraseña debe tener al menos 8 caracteres.").max(72),
});

export const loginSchema = z.strictObject({
  email: z.email("Ingresá un correo válido.").max(254),
  password: z.string({ error: "Ingresá tu contraseña." }).min(1, "Ingresá tu contraseña.").max(72),
});

export const createConversationSchema = z.strictObject({
  title: z.string().trim().min(1).max(120).optional(),
});

export const updateConversationSchema = z.strictObject({
  title: z.string().trim().min(1, "El título no puede estar vacío.").max(120),
});

export const sendMessageSchema = z.strictObject({
  content: z.string().trim().min(1, "Escribí un mensaje.").max(8000),
  clientMessageId: uuidSchema,
});

export const appendChatTurnSchema = z.strictObject({
  userId: uuidSchema,
  conversationId: uuidSchema,
  clientMessageId: uuidSchema,
  userContent: z.string().trim().min(1).max(8000),
  assistantContent: z.string().trim().min(1).max(20000),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const dateOnlySchema = z.string().refine(isValidDateOnly, "Usá una fecha válida.");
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
  .refine((value) => Object.keys(value).length > 0, "Indicá al menos un cambio.");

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
        message: "Indicá potencia normalizada o intensidad.",
      }),
  }),
  z.strictObject({
    tool: z.literal("weekly_plan"),
    input: z.strictObject({
      level: z.enum(["principiante", "intermedio", "avanzado"]),
      availableDays: z.number().int().min(1).max(7),
      goal: z.enum(["resistencia", "potencia", "velocidad", "fondo", "general"]),
      weeklyHours: z.number().positive().max(30).optional(),
      weekStart: dateOnlySchema,
      timeZone: timeZoneSchema,
    }),
  }),
]);

