import type { z } from "zod";
import type { RiderLevel, RiderProfile, TrainingBasis } from "@/lib/types";
import type { profileFieldsSchema, profileOnboardingSchema, testProfileCreateSchema } from "./schemas";

type ProfileFields = z.infer<typeof profileFieldsSchema>;
type OnboardingInput = z.infer<typeof profileOnboardingSchema>;
type TestProfileCreateInput = z.infer<typeof testProfileCreateSchema>;

const FTP_W_PER_KG_RANGE: Record<RiderLevel, [number, number]> = {
  principiante: [1.5, 2.0],
  intermedio: [2.2, 2.8],
  avanzado: [2.9, 3.5],
  experto: [3.6, 4.5],
};

function roundHalfEven(value: number): number {
  const floor = Math.floor(value);
  const fraction = value - floor;
  if (fraction < 0.5) return floor;
  if (fraction > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

export function deriveWeeklyHours(weeklyRides: number | null, avgRideMinutes: number | null): number | null {
  if (weeklyRides === null || avgRideMinutes === null) return null;
  const hours = weeklyRides * avgRideMinutes / 60;
  if (hours < 1) return null;
  return Math.min(40, Math.round(hours * 10) / 10);
}

export function deriveLevel(weeklyHours: number | null, experienceMonths: number | null): RiderLevel {
  const hours = weeklyHours ?? 0;
  const months = experienceMonths ?? 0;
  if (months < 6 || hours < 2) return "principiante";
  if (months < 24 || hours < 5) return "intermedio";
  if (months < 60 || hours < 8) return "avanzado";
  return "experto";
}

export function estimateFtpRange(weightKg: number | null, level: RiderLevel | null): [number, number, number] | null {
  if (weightKg === null || level === null) return null;
  const [minFactor, maxFactor] = FTP_W_PER_KG_RANGE[level];
  let minimum = Math.max(50, Math.min(2000, roundHalfEven(weightKg * minFactor)));
  let maximum = Math.max(50, Math.min(2000, roundHalfEven(weightKg * maxFactor)));
  if (minimum > maximum) [minimum, maximum] = [maximum, minimum];
  return [minimum, maximum, roundHalfEven((minimum + maximum) / 2)];
}

export function determineTrainingBasis(
  ftpStatus: RiderProfile["ftpStatus"],
  equipment: Record<string, unknown> | null,
): TrainingBasis {
  if ((ftpStatus === "measured" || ftpStatus === "estimated") && Boolean(equipment?.has_power_meter)) {
    return "power";
  }
  if (Boolean(equipment?.has_heart_rate_monitor)) return "heart_rate";
  return "rpe";
}

function applyEstimatedFtp(profile: RiderProfile): RiderProfile {
  const estimate = estimateFtpRange(profile.weightKg, profile.level);
  if (!estimate) {
    return {
      ...profile,
      ftpStatus: "unknown",
      ftpEstimatedWatts: null,
      ftpEstimatedMinWatts: null,
      ftpEstimatedMaxWatts: null,
      ftpConfidence: null,
    };
  }
  const [minimum, maximum, midpoint] = estimate;
  return {
    ...profile,
    ftpStatus: "estimated",
    ftpEstimatedWatts: midpoint,
    ftpEstimatedMinWatts: minimum,
    ftpEstimatedMaxWatts: maximum,
    ftpConfidence: "low",
  };
}

function applyFields(profile: RiderProfile, data: ProfileFields): RiderProfile {
  const next = { ...profile };
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if ((key === "equipment" || key === "preferences" || key === "units") && value === null) continue;
    Object.assign(next, { [key]: value });
  }

  if (data.ftpWatts !== undefined && data.ftpStatus === undefined) {
    if (next.ftpWatts !== null) {
      next.ftpStatus = "measured";
      next.ftpEstimatedWatts = null;
      next.ftpEstimatedMinWatts = null;
      next.ftpEstimatedMaxWatts = null;
      if (data.ftpConfidence === undefined && next.ftpConfidence === null) next.ftpConfidence = "medium";
    } else {
      next.ftpStatus = "unknown";
      next.ftpEstimatedWatts = null;
      next.ftpEstimatedMinWatts = null;
      next.ftpEstimatedMaxWatts = null;
      next.ftpConfidence = null;
    }
  }

  if (data.ftpEstimatedWatts !== undefined && data.ftpEstimatedWatts !== null && data.ftpStatus === undefined) {
    next.ftpStatus = "estimated";
    next.ftpEstimatedMinWatts = null;
    next.ftpEstimatedMaxWatts = null;
    if (data.ftpConfidence === undefined) next.ftpConfidence = "low";
  }

  if (data.ftpStatus === "unknown") {
    next.ftpWatts = null;
    next.ftpEstimatedWatts = null;
    next.ftpEstimatedMinWatts = null;
    next.ftpEstimatedMaxWatts = null;
    next.ftpConfidence = null;
  }

  if (data.weeklyHours === undefined && (data.weeklyRides !== undefined || data.avgRideMinutes !== undefined)) {
    next.weeklyHours = deriveWeeklyHours(next.weeklyRides, next.avgRideMinutes);
  }

  if (data.trainingBasis === undefined) {
    next.trainingBasis = determineTrainingBasis(next.ftpStatus, next.equipment);
  }
  return next;
}

export function buildOnboardedProfile(profile: RiderProfile, input: OnboardingInput): RiderProfile {
  const weeklyHours = input.weeklyHours ?? deriveWeeklyHours(input.weeklyRides, input.avgRideMinutes);
  const level = deriveLevel(weeklyHours, input.experienceMonths);
  const next: RiderProfile = {
    ...profile,
    modality: input.modality,
    goal: input.goal,
    availableDays: input.availableDays,
    weeklyRides: input.weeklyRides,
    avgRideMinutes: input.avgRideMinutes,
    weightKg: input.weightKg ?? null,
    experienceMonths: input.experienceMonths,
    limitations: input.limitations ?? null,
    equipment: input.equipment,
    preferences: input.preferences,
    units: input.units,
    weeklyHours,
    level,
    levelSource: "derived",
    levelConfidence: "medium",
    onboardingCompleted: true,
    ftpWatts: null,
    ftpEstimatedWatts: null,
    ftpEstimatedMinWatts: null,
    ftpEstimatedMaxWatts: null,
    ftpConfidence: null,
  };

  if (input.knownFtpWatts !== null && input.knownFtpWatts !== undefined) {
    next.ftpWatts = input.knownFtpWatts;
    next.ftpStatus = "measured";
    next.ftpConfidence = "medium";
  } else if (input.estimateFtp) {
    const estimate = estimateFtpRange(input.weightKg ?? null, level);
    if (estimate) {
      const [minimum, maximum, midpoint] = estimate;
      next.ftpEstimatedMinWatts = minimum;
      next.ftpEstimatedMaxWatts = maximum;
      next.ftpEstimatedWatts = midpoint;
      next.ftpStatus = "estimated";
      next.ftpConfidence = "low";
    } else {
      next.ftpStatus = "unknown";
    }
  } else {
    next.ftpStatus = "unknown";
  }

  next.trainingBasis = input.trainingBasis ?? determineTrainingBasis(next.ftpStatus, next.equipment);
  return next;
}

export function applyProfileUpdate(profile: RiderProfile, input: ProfileFields): RiderProfile {
  let next = applyFields(profile, input);
  let levelChanged = false;
  if (input.level !== undefined && input.level !== null) {
    next.levelSource = "self_reported";
    next.levelConfidence = "medium";
    levelChanged = next.level !== profile.level;
  } else if (
    input.experienceMonths !== undefined
    || input.weeklyRides !== undefined
    || input.avgRideMinutes !== undefined
    || input.weeklyHours !== undefined
  ) {
    const derived = deriveLevel(next.weeklyHours, next.experienceMonths);
    levelChanged = derived !== next.level;
    next.level = derived;
    next.levelSource = "derived";
    next.levelConfidence = "medium";
  }

  const ftpChanged = input.ftpWatts !== undefined || input.ftpEstimatedWatts !== undefined || input.ftpStatus !== undefined;
  if (next.ftpStatus === "estimated" && !ftpChanged && (levelChanged || input.weightKg !== undefined)) {
    next = applyEstimatedFtp(next);
    if (input.trainingBasis === undefined) {
      next.trainingBasis = determineTrainingBasis(next.ftpStatus, next.equipment);
    }
  }
  return next;
}

export function normalizeTestProfileCreate(input: TestProfileCreateInput): RiderProfile {
  const base: RiderProfile = {
    id: "",
    ownerUserId: "",
    label: input.label,
    kind: "test",
    isDefault: input.isDefault,
    ftpWatts: null,
    ftpStatus: "unknown",
    ftpEstimatedWatts: null,
    ftpEstimatedMinWatts: null,
    ftpEstimatedMaxWatts: null,
    ftpConfidence: null,
    weightKg: null,
    level: null,
    levelSource: null,
    levelConfidence: null,
    modality: null,
    goal: null,
    availableDays: null,
    weeklyHours: null,
    weeklyRides: null,
    avgRideMinutes: null,
    trainingBasis: "rpe",
    experienceMonths: null,
    onboardingCompleted: true,
    limitations: null,
    equipment: {},
    preferences: {},
    units: "metric",
    createdAt: "",
    updatedAt: "",
  };
  const next = applyFields(base, input);
  if (next.level !== null) {
    next.levelSource = input.levelSource ?? "admin";
    next.levelConfidence = input.levelConfidence ?? "high";
  }
  return next;
}
