import { z } from "zod";
import { DEFAULT_TIME_ZONE } from "@/lib/calendar/dates";
import { artifactsSchema, type AssistantArtifact } from "./schemas";
import { buildArtifactId, canonicalStringify } from "./identity";

interface ToolResultTrace {
  name: string;
  arguments: Record<string, unknown>;
  result: unknown;
}

const powerZonesResultSchema = z.object({
  ftpWatts: z.number().positive().max(2000),
  zones: z.array(
    z.object({
      zone: z.string().min(1).max(24),
      name: z.string().min(1).max(160),
      rangeWatts: z.string().min(1).max(80),
      percentageFtp: z.string().min(1).max(80),
      purpose: z.string().min(1).max(500),
      typicalDuration: z.string().min(1).max(160),
    }),
  ).min(1).max(7),
});

const tssResultSchema = z.object({
  durationMinutes: z.number().positive().max(1440),
  ftpWatts: z.number().positive().max(2000),
  normalizedPowerWatts: z.number().positive().max(3000),
  intensityFtpPct: z.number().positive().max(300),
  tss: z.number().nonnegative().max(10000),
  interpretation: z.string().min(1).max(500),
});

const weeklyPlanResultSchema = z.object({
  level: z.string().min(1).max(40),
  goal: z.string().min(1).max(40),
  availableDays: z.number().int().min(1).max(7),
  weeklyHours: z.number().positive().max(100),
  weekStart: z.iso.date().nullable().optional(),
  plan: z.array(
    z.object({
      day: z.string().min(1).max(40),
      date: z.iso.date().nullable().optional(),
      session: z.string().min(1).max(160),
      zone: z.string().min(1).max(24),
      durationMinutes: z.number().int().min(1).max(1440),
      intensityFtpPct: z.number().min(0).max(300),
      description: z.string().min(1).max(1000),
      estimatedTss: z.number().nonnegative().max(10000),
    }),
  ).min(1).max(7),
  estimatedWeeklyTss: z.number().nonnegative().max(100000),
  recommendations: z.array(z.string().min(1).max(280)).max(10),
});

const ZONE_CEILING_PCT: Record<string, number> = {
  Z1: 55,
  Z2: 75,
  Z3: 90,
  Z4: 105,
  Z5: 120,
  Z6: 150,
  Z7: 151,
};

export function buildPowerZoneArtifacts(result: unknown, args: Record<string, unknown> = {}): AssistantArtifact[] {
  const parsed = powerZonesResultSchema.safeParse(result);
  if (!parsed.success) return [];
  const { ftpWatts, zones } = parsed.data;
  const id = buildArtifactId("calcular_zonas_potencia", args, "main");

  return [
    {
      schemaVersion: 1,
      id: `${id}-metrics`,
      type: "metric_grid",
      title: "Tu FTP de referencia",
      source: "calcular_zonas_potencia",
      data: {
        metrics: [
          {
            key: "ftp",
            label: "FTP",
            value: ftpWatts,
            unit: "W",
            precision: 0,
            description: "Valor usado para calcular las siete zonas.",
            tone: "info",
          },
          {
            key: "zone-count",
            label: "Zonas",
            value: zones.length,
            precision: 0,
            description: "Modelo de siete zonas de Coggan.",
            tone: "neutral",
          },
        ],
      },
    },
    {
      schemaVersion: 1,
      id: `${id}-chart`,
      type: "chart",
      title: "Techo de potencia por zona",
      source: "calcular_zonas_potencia",
      data: {
        chartType: "bar",
        xLabel: "Zona",
        yLabel: "Potencia",
        unit: "W",
        description: "Límite superior orientativo de cada zona calculado desde tu FTP.",
        series: [
          {
            key: "ceiling",
            label: "Techo de zona",
            points: zones.map((zone) => ({
              x: zone.zone,
              y: Math.round(ftpWatts * (ZONE_CEILING_PCT[zone.zone] ?? 100) / 100),
              label: zone.name,
            })),
          },
        ],
      },
    },
    {
      schemaVersion: 1,
      id: `${id}-table`,
      type: "data_table",
      title: "Detalle de zonas",
      source: "calcular_zonas_potencia",
      data: {
        caption: "Zonas de potencia calculadas desde FTP",
        columns: [
          { key: "zone", label: "Zona" },
          { key: "name", label: "Nombre" },
          { key: "rangeWatts", label: "Rango", align: "right" },
          { key: "percentageFtp", label: "% FTP", align: "right" },
          { key: "purpose", label: "Propósito" },
          { key: "typicalDuration", label: "Duración típica" },
        ],
        rows: zones.map((zone) => ({
          zone: zone.zone,
          name: zone.name,
          rangeWatts: zone.rangeWatts,
          percentageFtp: zone.percentageFtp,
          purpose: zone.purpose,
          typicalDuration: zone.typicalDuration,
        })),
      },
    },
  ];
}

export function buildTssArtifacts(result: unknown, args: Record<string, unknown> = {}): AssistantArtifact[] {
  const parsed = tssResultSchema.safeParse(result);
  if (!parsed.success) return [];
  const value = parsed.data;
  const id = buildArtifactId("calcular_tss", args, "main");
  const tone = value.tss < 50 ? "success" : value.tss < 100 ? "info" : value.tss < 250 ? "warning" : "danger";

  return [
    {
      schemaVersion: 1,
      id: `${id}-metrics`,
      type: "metric_grid",
      title: "Carga estimada de la sesión",
      source: "calcular_tss",
      data: {
        metrics: [
          {
            key: "tss",
            label: "TSS estimado",
            value: value.tss,
            precision: 0,
            description: value.interpretation,
            tone,
            progress: Math.min(value.tss / 250, 1),
            progressLabel: "Escala visual de referencia hasta 250 TSS",
          },
          {
            key: "np",
            label: "Potencia normalizada",
            value: value.normalizedPowerWatts,
            unit: "W",
            precision: 0,
            tone: "neutral",
          },
          {
            key: "intensity",
            label: "Intensidad",
            value: value.intensityFtpPct,
            unit: "% FTP",
            precision: 0,
            tone: "neutral",
          },
          {
            key: "duration",
            label: "Duración",
            value: value.durationMinutes,
            unit: "min",
            precision: 0,
            tone: "neutral",
          },
        ],
      },
    },
  ];
}

export function buildWeeklyPlanArtifacts(
  result: unknown,
  args: Record<string, unknown> = {},
  options: { timeZone?: string } = {},
): AssistantArtifact[] {
  const parsed = weeklyPlanResultSchema.safeParse(result);
  if (!parsed.success) return [];
  const value = parsed.data;
  const timeZone = options.timeZone ?? DEFAULT_TIME_ZONE;
  const id = buildArtifactId("generar_plan_semanal", args, "main");
  const artifacts: AssistantArtifact[] = [
    {
      schemaVersion: 1,
      id: `${id}-metrics`,
      type: "metric_grid",
      title: "Resumen de la semana",
      source: "generar_plan_semanal",
      data: {
        metrics: [
          {
            key: "weekly-tss",
            label: "TSS semanal",
            value: value.estimatedWeeklyTss,
            precision: 0,
            tone: "info",
          },
          {
            key: "weekly-hours",
            label: "Horas planificadas",
            value: value.weeklyHours,
            unit: "h",
            precision: 1,
            tone: "neutral",
          },
          {
            key: "sessions",
            label: "Sesiones",
            value: value.plan.length,
            precision: 0,
            tone: "neutral",
          },
        ],
      },
    },
    {
      schemaVersion: 1,
      id: `${id}-chart`,
      type: "chart",
      title: "Carga por día",
      source: "generar_plan_semanal",
      data: {
        chartType: "bar",
        xLabel: "Día",
        yLabel: "Carga",
        unit: "TSS",
        description: "Distribución estimada de TSS entre las sesiones de la semana.",
        series: [
          {
            key: "tss",
            label: "TSS estimado",
            points: value.plan.map((session) => ({
              x: session.day,
              y: session.estimatedTss,
              label: session.session,
            })),
          },
        ],
      },
    },
    {
      schemaVersion: 1,
      id: `${id}-checklist`,
      type: "checklist",
      title: "Ajustes antes de empezar",
      source: "generar_plan_semanal",
      data: {
        items: value.recommendations.map((recommendation, index) => ({
          id: `recommendation-${index + 1}`,
          label: recommendation,
          checked: false,
        })),
        note: "Esta lista es personal y no modifica el plan guardado.",
      },
    },
  ];

  if (value.weekStart) {
    const sessions = value.plan.flatMap((session, index) => session.date ? [{
      key: `${session.date}-${index + 1}`,
      date: session.date,
      dayLabel: session.day,
      title: session.session,
      zone: session.zone,
      durationMinutes: session.durationMinutes,
      intensityFtpPct: session.intensityFtpPct,
      estimatedTss: session.estimatedTss,
      description: session.description,
    }] : []);

    if (sessions.length > 0) {
      artifacts.push({
        schemaVersion: 1,
        id: `${id}-calendar`,
        type: "calendar_plan",
        title: "Plan de la semana",
        source: "generar_plan_semanal",
        data: {
          weekStart: value.weekStart,
          timeZone,
          weeklyHours: value.weeklyHours,
          estimatedWeeklyTss: value.estimatedWeeklyTss,
          sessions,
          recommendations: value.recommendations,
        },
      });
    }
  }

  return artifacts;
}

export function buildArtifactsFromToolResults(
  toolsUsed: ToolResultTrace[],
  options: { timeZone?: string } = {},
): AssistantArtifact[] {
  const artifacts: AssistantArtifact[] = [];
  const seen = new Set<string>();

  for (const tool of toolsUsed.slice(0, 12)) {
    const dedupeKey = `${tool.name}:${canonicalStringify(tool.arguments)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const built = tool.name === "calcular_zonas_potencia"
      ? buildPowerZoneArtifacts(tool.result, tool.arguments)
      : tool.name === "calcular_tss"
        ? buildTssArtifacts(tool.result, tool.arguments)
        : tool.name === "generar_plan_semanal"
          ? buildWeeklyPlanArtifacts(tool.result, tool.arguments, options)
          : [];

    artifacts.push(...built);
    if (artifacts.length >= 6) break;
  }

  const parsed = artifactsSchema.safeParse(artifacts.slice(0, 6));
  return parsed.success ? parsed.data : [];
}
