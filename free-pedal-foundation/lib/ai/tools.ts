import type { ProviderTool } from "@/lib/ai/contracts";
import { z } from "zod";
import { addDaysToDateOnly, startOfWeek } from "@/lib/calendar/dates";

const normalizedLevel = z.string().trim().toLowerCase().pipe(z.enum(["principiante", "intermedio", "avanzado", "experto"]));
const normalizedGoal = z.string().trim().toLowerCase().pipe(z.enum(["resistencia", "potencia", "velocidad", "fondo", "general"]));

export const powerZonesInputSchema = z.strictObject({
  ftpWatts: z.number().int().min(50).max(2000),
});

export const tssInputSchema = z
  .strictObject({
    duracionMinutos: z.number().positive().max(1440),
    ftpWatts: z.number().positive().max(2000),
    npWatts: z.number().positive().max(3000).optional(),
    intensidadPct: z.number().positive().max(300).optional(),
  })
  .refine((value) => value.npWatts !== undefined || value.intensidadPct !== undefined, {
    message: "Indica npWatts o intensidadPct.",
  });

export const weeklyPlanInputSchema = z.strictObject({
  nivel: normalizedLevel,
  diasDisponibles: z.number().int().min(1).max(7),
  objetivo: normalizedGoal,
  horasSemanales: z.number().positive().max(30).optional(),
  weekStart: z.iso.date().optional(),
});

const ZONES = [
  ["Z1", "Recuperación activa", 0, 55, "Recuperación y pedaleo suave", "30-90 min"],
  ["Z2", "Resistencia aeróbica", 56, 75, "Base aeróbica y fondo", "1-5 h"],
  ["Z3", "Tempo", 76, 90, "Ritmo sostenido y economía", "20-90 min en bloques"],
  ["Z4", "Umbral láctico", 91, 105, "Mejora del FTP y del umbral", "8-30 min en bloques"],
  ["Z5", "VO2max", 106, 120, "Potencia aeróbica máxima", "3-8 min por serie"],
  ["Z6", "Capacidad anaeróbica", 121, 150, "Ataques y esfuerzos cortos", "30 s-3 min por serie"],
  ["Z7", "Neuromuscular", 151, null, "Sprints máximos", "5-20 s por sprint"],
] as const;

const SESSIONS = {
  Z1: ["Recuperación activa", "Z1", 0.45, "Pedaleo muy suave, sin presión, para favorecer la recuperación."],
  Z2: ["Resistencia aeróbica", "Z2", 0.68, "Rodaje continuo a intensidad conversacional para construir base."],
  Z2_largo: ["Fondo largo", "Z2", 0.68, "Salida larga a ritmo cómodo, cuidando la hidratación y la alimentación."],
  Z3: ["Tempo", "Z3", 0.83, "Bloques sostenidos a ritmo cómodamente duro."],
  Z4: ["Umbral", "Z4", 0.98, "Intervalos de 8-15 min cerca del FTP con recuperación entre bloques."],
  Z5: ["VO2max", "Z5", 1.12, "Series de 3-5 min a intensidad alta con recuperación completa."],
  Z6: ["Anaeróbico", "Z6", 1.35, "Repeticiones cortas e intensas de 30 s a 2 min."],
  Z7: ["Sprint", "Z7", 1.6, "Sprints máximos de 5-15 s con recuperación amplia."],
  tecnica: ["Técnica y cadencia", "Z2", 0.65, "Trabajo de cadencia, posición y manejo de la bici."],
} as const;

const TEMPLATES = {
  general: ["Z2", "Z4", "Z2_largo", "Z5", "Z1", "Z3", "Z6"],
  resistencia: ["Z2", "Z3", "Z4", "Z2_largo", "Z1", "Z5", "tecnica"],
  fondo: ["Z2", "Z2_largo", "Z3", "Z4", "Z1", "Z5", "tecnica"],
  potencia: ["Z4", "Z5", "Z2", "Z6", "Z1", "Z3", "Z2_largo"],
  velocidad: ["Z6", "Z5", "Z2", "Z7", "Z1", "Z4", "Z3"],
} as const;

const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;
const DISTRIBUTION: Record<number, number[]> = {
  1: [2],
  2: [1, 5],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 5, 6],
  6: [1, 2, 3, 4, 5, 6],
  7: [0, 1, 2, 3, 4, 5, 6],
};
const LEVEL_FACTOR = { principiante: 0.8, intermedio: 1, avanzado: 1.2, experto: 1.35 } as const;
const DURATION_FACTOR: Record<string, number> = {
  Z1: 0.7,
  Z2: 1,
  Z2_largo: 1.6,
  Z3: 0.9,
  Z4: 0.85,
  Z5: 0.8,
  Z6: 0.75,
  Z7: 0.7,
  tecnica: 0.9,
};

function round(value: number, decimals = 1) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function calculatePowerZones(input: z.infer<typeof powerZonesInputSchema>) {
  const parsed = powerZonesInputSchema.parse(input);
  const ftp = parsed.ftpWatts;
  const zones = ZONES.map(([code, name, min, max, purpose, duration]) => {
    const range = max === null
      ? `> ${round(ftp * min / 100, 0)} W`
      : min === 0
        ? `< ${round(ftp * max / 100, 0)} W`
        : `${round(ftp * min / 100, 0)}-${round(ftp * max / 100, 0)} W`;
    const percentage = max === null ? `>${min}%` : min === 0 ? `<${max}%` : `${min}-${max}%`;
    return {
      zone: code,
      name,
      rangeWatts: range,
      percentageFtp: percentage,
      purpose,
      typicalDuration: duration,
    };
  });

  return {
    ftpWatts: ftp,
    zones,
    note: "Zonas basadas en el modelo de 7 zonas de Coggan. Ajusta los rangos según tu respuesta individual.",
  };
}

export function calculateTss(input: z.infer<typeof tssInputSchema>) {
  const parsed = tssInputSchema.parse(input);
  const normalizedPower = parsed.npWatts ?? parsed.ftpWatts * (parsed.intensidadPct ?? 0) / 100;
  const intensity = normalizedPower / parsed.ftpWatts;
  const tss = (parsed.duracionMinutos * 60 * intensity ** 2) / 3600 * 100;
  const interpretation = tss < 50
    ? "Carga baja: sesión de recuperación o rodaje suave."
    : tss < 100
      ? "Carga moderada: sesión sostenible con buena recuperación."
      : tss < 150
        ? "Carga alta: sesión exigente; vigila la recuperación."
        : tss < 250
          ? "Carga muy alta: propia de entrenamientos clave o salidas largas."
          : "Carga extrema: reservada para eventos o bloques muy específicos.";

  return {
    durationMinutes: round(parsed.duracionMinutos),
    ftpWatts: round(parsed.ftpWatts),
    normalizedPowerWatts: round(normalizedPower),
    intensityFtpPct: round(intensity * 100),
    tss: round(tss),
    interpretation,
  };
}

export function generateWeeklyPlan(input: z.infer<typeof weeklyPlanInputSchema>) {
  const parsed = weeklyPlanInputSchema.parse(input);
  const defaultHours = { principiante: 4, intermedio: 6, avanzado: 8, experto: 10 } as const;
  const hours = parsed.horasSemanales ?? defaultHours[parsed.nivel];
  const weekStart = parsed.weekStart ? startOfWeek(parsed.weekStart) : null;
  const base = (hours * 60 / parsed.diasDisponibles) * LEVEL_FACTOR[parsed.nivel];
  const trainingDays = DISTRIBUTION[parsed.diasDisponibles] ?? [];
  const keys = TEMPLATES[parsed.objetivo].slice(0, parsed.diasDisponibles);
  let totalTss = 0;

  const plan = trainingDays.map((dayIndex, index) => {
    const key = keys[index] ?? "Z2";
    const [name, zone, intensity, description] = SESSIONS[key];
    let duration = Math.max(30, round(base * (DURATION_FACTOR[key] ?? 1), 0));
    if (key === "Z2_largo") duration = Math.max(duration, 90);
    const tss = duration / 60 * intensity ** 2 * 100;
    totalTss += tss;
    return {
      day: DAYS[dayIndex] ?? "Día libre",
      date: weekStart ? addDaysToDateOnly(weekStart, dayIndex) : null,
      session: name,
      zone,
      durationMinutes: duration,
      intensityFtpPct: round(intensity * 100, 0),
      description,
      estimatedTss: round(tss, 0),
    };
  });

  const recommendations = [
    "Progresa la carga semanal de forma gradual, sin aumentos bruscos.",
    "Incluye al menos un día de descanso completo si entrenas cinco días o más.",
    "Ajusta la intensidad según tu fatiga, sueño y sensaciones, no solo según el plan.",
    "Usa el TSS como referencia de carga, no como un objetivo rígido.",
  ];
  if (parsed.nivel === "principiante") {
    recommendations.unshift("Prioriza la constancia, la técnica y la recuperación antes de buscar intensidad alta.");
  } else if (parsed.nivel === "avanzado") {
    recommendations.unshift("Separa las sesiones intensas y planifica semanas de descarga cada 3-4 semanas.");
  }

  return {
    level: parsed.nivel,
    goal: parsed.objetivo,
    availableDays: parsed.diasDisponibles,
    weeklyHours: round(hours),
    weekStart,
    plan,
    estimatedWeeklyTss: round(totalTss, 0),
    recommendations,
  };
}

const powerZoneParameters = {
  type: "object",
  properties: { ftp_watts: { type: "integer", minimum: 50, maximum: 2000 } },
  required: ["ftp_watts"],
};

const tssParameters = {
  type: "object",
  properties: {
    duracion_minutos: { type: "number" },
    ftp_watts: { type: "number" },
    np_watts: { type: "number" },
    intensidad_pct: { type: "number" },
  },
  required: ["duracion_minutos", "ftp_watts"],
};

const weeklyPlanParameters = {
  type: "object",
  properties: {
    nivel: { type: "string", enum: ["principiante", "intermedio", "avanzado", "experto"] },
    dias_disponibles: { type: "integer", minimum: 1, maximum: 7 },
    objetivo: { type: "string", enum: ["resistencia", "potencia", "velocidad", "fondo", "general"] },
    horas_semanales: { type: "number", minimum: 1, maximum: 30 },
    fecha_inicio_semana: { type: "string", format: "date" },
  },
  required: ["nivel", "dias_disponibles", "objetivo"],
};

export const TOOL_SPECS = [
  {
    type: "function",
    function: {
      name: "calcular_zonas_potencia",
      description: "Calcula las 7 zonas de potencia de ciclismo (modelo de Coggan) a partir del FTP en vatios.",
      parameters: powerZoneParameters,
    },
  },
  {
    type: "function",
    function: {
      name: "calcular_tss",
      description: "Estima el TSS de una sesión a partir de su duración y del FTP.",
      parameters: tssParameters,
    },
  },
  {
    type: "function",
    function: {
      name: "generar_plan_semanal",
      description: "Genera una rutina semanal adaptada al nivel, los días disponibles y el objetivo.",
      parameters: weeklyPlanParameters,
    },
  },
] satisfies ProviderTool[];

export function executeTool(name: string, input: unknown): Record<string, unknown> {
  const raw = z.record(z.string(), z.unknown()).safeParse(input);
  if (!raw.success) return { error: "Los argumentos deben ser un objeto JSON." };

  try {
    switch (name) {
      case "calcular_zonas_potencia":
        return calculatePowerZones(powerZonesInputSchema.parse({ ftpWatts: raw.data.ftp_watts }));
      case "calcular_tss":
        return calculateTss(tssInputSchema.parse({
          duracionMinutos: raw.data.duracion_minutos,
          ftpWatts: raw.data.ftp_watts,
          ...(raw.data.np_watts !== undefined ? { npWatts: raw.data.np_watts } : {}),
          ...(raw.data.intensidad_pct !== undefined ? { intensidadPct: raw.data.intensidad_pct } : {}),
        }));
      case "generar_plan_semanal":
        return generateWeeklyPlan(weeklyPlanInputSchema.parse({
          nivel: raw.data.nivel,
          diasDisponibles: raw.data.dias_disponibles,
          objetivo: raw.data.objetivo,
          ...(raw.data.horas_semanales !== undefined ? { horasSemanales: raw.data.horas_semanales } : {}),
          ...(raw.data.fecha_inicio_semana !== undefined ? { weekStart: raw.data.fecha_inicio_semana } : {}),
        }));
      default:
        return { error: `Herramienta desconocida: ${name}` };
    }
  } catch (error) {
    return {
      error: error instanceof z.ZodError
        ? error.issues.map((issue) => issue.message).join(" ")
        : "No se pudo ejecutar la herramienta.",
    };
  }
}
