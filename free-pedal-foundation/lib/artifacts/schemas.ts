import { z } from "zod";
import { isValidTimeZone } from "@/lib/calendar/dates";
import { structuredCoachResponseSchema } from "@/lib/ai/schemas";

export const ARTIFACT_SCHEMA_VERSION = 1 as const;

const shortText = z.string().trim().min(1).max(240);
const longText = z.string().trim().min(1).max(1000);
const artifactId = z.string().regex(/^[a-zA-Z0-9:_-]{1,120}$/);
const dateOnly = z.iso.date();

const metricSchema = z.strictObject({
  key: z.string().regex(/^[a-zA-Z0-9:_-]{1,80}$/),
  label: shortText,
  value: z.number().finite(),
  unit: z.string().trim().max(24).optional(),
  precision: z.number().int().min(0).max(3).optional(),
  description: z.string().trim().max(280).optional(),
  tone: z.enum(["neutral", "info", "success", "warning", "danger"]).optional(),
  progress: z.number().min(0).max(1).optional(),
  progressLabel: z.string().trim().max(120).optional(),
});

const metricGridDataSchema = z.strictObject({
  metrics: z.array(metricSchema).min(1).max(6),
});

const chartPointSchema = z.strictObject({
  x: z.union([z.string().max(80), z.number().finite()]),
  y: z.number().finite(),
  label: z.string().trim().max(160).optional(),
});

const chartSeriesSchema = z.strictObject({
  key: z.string().regex(/^[a-zA-Z0-9:_-]{1,80}$/),
  label: shortText,
  points: z.array(chartPointSchema).min(1).max(52),
});

const chartDataSchema = z.strictObject({
  chartType: z.enum(["bar", "line", "area"]),
  xLabel: z.string().trim().max(120).optional(),
  yLabel: z.string().trim().max(120).optional(),
  unit: z.string().trim().max(24).optional(),
  description: z.string().trim().max(500).optional(),
  series: z.array(chartSeriesSchema).min(1).max(4),
});

const tableCellSchema = z.union([
  z.string().max(1000),
  z.number().finite(),
  z.boolean(),
  z.null(),
]);

const tableColumnSchema = z.strictObject({
  key: z.string().regex(/^[a-zA-Z0-9:_-]{1,80}$/),
  label: shortText,
  align: z.enum(["left", "center", "right"]).optional(),
  format: z.enum(["text", "number", "boolean"]).optional(),
});

const dataTableDataSchema = z
  .strictObject({
    caption: shortText,
    columns: z.array(tableColumnSchema).min(1).max(12),
    rows: z.array(z.record(z.string(), tableCellSchema)).max(100),
  })
  .superRefine((value, context) => {
    const keys = new Set(value.columns.map((column) => column.key));
    if (keys.size !== value.columns.length) {
      context.addIssue({ code: "custom", message: "Table column keys must be unique." });
    }
    for (const row of value.rows) {
      for (const key of keys) {
        if (!(key in row)) {
          context.addIssue({ code: "custom", message: `Missing table cell: ${key}` });
          break;
        }
      }
    }
  });

const checklistItemSchema = z.strictObject({
  id: z.string().regex(/^[a-zA-Z0-9:_-]{1,80}$/),
  label: shortText,
  detail: z.string().trim().max(500).optional(),
  checked: z.boolean().optional(),
});

const checklistDataSchema = z.strictObject({
  items: z.array(checklistItemSchema).min(1).max(30),
  note: z.string().trim().max(280).optional(),
});

const calendarSessionSchema = z.strictObject({
  key: z.string().regex(/^[a-zA-Z0-9:_-]{1,120}$/),
  date: dateOnly,
  dayLabel: shortText,
  title: shortText,
  zone: z.string().trim().max(24).optional(),
  durationMinutes: z.number().int().min(1).max(1440),
  intensityFtpPct: z.number().min(0).max(300),
  estimatedTss: z.number().min(0).max(10000),
  description: longText,
});

const calendarPlanDataSchema = z
  .strictObject({
    weekStart: dateOnly,
    timeZone: z.string().trim().min(1).max(80).refine(isValidTimeZone, "Zona horaria inválida."),
    weeklyHours: z.number().min(0).max(100).optional(),
    estimatedWeeklyTss: z.number().min(0).max(100000).optional(),
    sessions: z.array(calendarSessionSchema).min(1).max(31),
    recommendations: z.array(z.string().trim().min(1).max(280)).max(10).optional(),
  })
  .superRefine((value, context) => {
    const keys = new Set(value.sessions.map((session) => session.key));
    if (keys.size !== value.sessions.length) {
      context.addIssue({ code: "custom", message: "Calendar session keys must be unique." });
    }
  });

const artifactBase = {
  schemaVersion: z.literal(ARTIFACT_SCHEMA_VERSION),
  id: artifactId,
  title: shortText,
  source: z.string().trim().min(1).max(80),
};

export const assistantArtifactSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...artifactBase, type: z.literal("metric_grid"), data: metricGridDataSchema }),
  z.strictObject({ ...artifactBase, type: z.literal("chart"), data: chartDataSchema }),
  z.strictObject({ ...artifactBase, type: z.literal("data_table"), data: dataTableDataSchema }),
  z.strictObject({ ...artifactBase, type: z.literal("checklist"), data: checklistDataSchema }),
  z.strictObject({ ...artifactBase, type: z.literal("calendar_plan"), data: calendarPlanDataSchema }),
]);

export const artifactsSchema = z.array(assistantArtifactSchema).max(6);

export const metadataBaseSchema = z
  .strictObject({
    followUpQuestions: z.array(z.string().min(1).max(240)).max(3).optional(),
    disclaimer: z.string().min(1).max(1000).optional(),
    scope: z
      .strictObject({
        inScope: z.boolean(),
        category: z.string().min(1).max(80),
        confidence: z.number().min(0).max(1),
      })
      .optional(),
    toolsUsed: z
      .array(
        z.strictObject({
          name: z.string().min(1).max(80),
          arguments: z.record(z.string(), z.unknown()),
          result: z.unknown(),
        }),
      )
      .max(12)
      .optional(),
    provider: z.enum(["ollama", "deepseek", "openai"]).optional(),
    model: z.string().min(1).max(120).optional(),
    elapsedSeconds: z.number().nonnegative().optional(),
    toolIterations: z.number().int().nonnegative().optional(),
    usage: z
      .strictObject({
        promptTokens: z.number().int().nonnegative(),
        completionTokens: z.number().int().nonnegative(),
      })
      .optional(),
    artifactVersion: z.unknown().optional(),
    artifacts: z.unknown().optional(),
    structured: structuredCoachResponseSchema.optional(),
  })
  .passthrough();

export type MetricGridData = z.infer<typeof metricGridDataSchema>;
export type ChartData = z.infer<typeof chartDataSchema>;
export type DataTableData = z.infer<typeof dataTableDataSchema>;
export type ChecklistData = z.infer<typeof checklistDataSchema>;
export type CalendarPlanData = z.infer<typeof calendarPlanDataSchema>;
export type AssistantArtifact = z.infer<typeof assistantArtifactSchema>;
export type MetricGridArtifact = Extract<AssistantArtifact, { type: "metric_grid" }>;
export type ChartArtifactData = Extract<AssistantArtifact, { type: "chart" }>;
export type DataTableArtifact = Extract<AssistantArtifact, { type: "data_table" }>;
export type ChecklistArtifact = Extract<AssistantArtifact, { type: "checklist" }>;
export type CalendarPlanArtifactData = Extract<AssistantArtifact, { type: "calendar_plan" }>;
export type MessageMetadataBase = z.infer<typeof metadataBaseSchema>;
