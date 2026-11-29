import { z } from "zod";

export const riderLevelSchema = z.enum(["principiante", "intermedio", "avanzado", "experto"]);
export const modalitySchema = z.enum(["ruta", "mtb", "gravel", "indoor"]);
export const goalSchema = z.enum(["fondo", "resistencia", "potencia", "velocidad", "general", "salud"]);
export const ftpStatusSchema = z.enum(["measured", "estimated", "unknown"]);
export const confidenceSchema = z.enum(["low", "medium", "high"]);
export const levelSourceSchema = z.enum(["derived", "self_reported", "admin"]);
export const trainingBasisSchema = z.enum(["power", "heart_rate", "rpe"]);

const nullableText = (max: number) => z.string().trim().max(max).nullable().optional();
const jsonObject = z.record(z.string(), z.unknown());

export const profileFieldsSchema = z.strictObject({
  ftpWatts: z.number().int().min(50).max(2000).nullable().optional(),
  ftpStatus: ftpStatusSchema.nullable().optional(),
  ftpEstimatedWatts: z.number().int().min(50).max(2000).nullable().optional(),
  ftpEstimatedMinWatts: z.number().int().min(50).max(2000).nullable().optional(),
  ftpEstimatedMaxWatts: z.number().int().min(50).max(2000).nullable().optional(),
  ftpConfidence: confidenceSchema.nullable().optional(),
  weightKg: z.number().min(30).max(200).nullable().optional(),
  level: riderLevelSchema.nullable().optional(),
  levelSource: levelSourceSchema.nullable().optional(),
  levelConfidence: confidenceSchema.nullable().optional(),
  modality: modalitySchema.nullable().optional(),
  goal: goalSchema.nullable().optional(),
  availableDays: z.number().int().min(1).max(7).nullable().optional(),
  weeklyHours: z.number().min(1).max(40).nullable().optional(),
  weeklyRides: z.number().int().min(0).max(14).nullable().optional(),
  avgRideMinutes: z.number().int().min(10).max(600).nullable().optional(),
  trainingBasis: trainingBasisSchema.nullable().optional(),
  experienceMonths: z.number().int().min(0).max(960).nullable().optional(),
  limitations: nullableText(5000),
  equipment: jsonObject.nullable().optional(),
  preferences: jsonObject.nullable().optional(),
  units: z.string().trim().min(1).max(10).nullable().optional(),
});

export const profileUpdateSchema = profileFieldsSchema.refine(
  (value) => Object.keys(value).length > 0,
  "Indica al menos un cambio.",
);

export const profileOnboardingSchema = z.strictObject({
  modality: modalitySchema,
  goal: goalSchema,
  availableDays: z.number().int().min(1).max(7),
  weeklyRides: z.number().int().min(0).max(14),
  avgRideMinutes: z.number().int().min(10).max(600),
  weightKg: z.number().min(30).max(200).nullable().optional(),
  weeklyHours: z.number().min(1).max(40).nullable().optional(),
  experienceMonths: z.number().int().min(0).max(960),
  limitations: nullableText(5000),
  equipment: jsonObject.optional().default({}),
  preferences: jsonObject.optional().default({}),
  units: z.string().trim().min(1).max(10).default("metric"),
  knownFtpWatts: z.number().int().min(50).max(2000).nullable().optional(),
  estimateFtp: z.boolean().default(false),
  trainingBasis: trainingBasisSchema.nullable().optional(),
});

export const testProfileCreateSchema = profileFieldsSchema.extend({
  label: z.string().trim().min(1).max(80),
  isDefault: z.boolean().default(false),
});

export const testProfileUpdateSchema = profileFieldsSchema.extend({
  label: z.string().trim().min(1).max(80).optional(),
  isDefault: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0, "Indica al menos un cambio.");

export const testProfileImportSchema = z.strictObject({
  profiles: z.array(testProfileCreateSchema).min(1).max(100),
});
