import "server-only";

import type { z } from "zod";
import { AppError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { Database } from "@/lib/supabase/types";
import type { RiderProfile } from "@/lib/types";
import { assertUniqueLabels } from "@/lib/admin/rules";
import { applyProfileUpdate, buildOnboardedProfile, estimateFtpRange, normalizeTestProfileCreate } from "@/lib/profiles/derivation";
import type {
  profileOnboardingSchema,
  profileUpdateSchema,
  testProfileCreateSchema,
  testProfileImportSchema,
  testProfileUpdateSchema,
} from "@/lib/profiles/schemas";

type RiderProfileRow = Database["public"]["Tables"]["rider_profiles"]["Row"];
type OnboardingInput = z.infer<typeof profileOnboardingSchema>;
type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
type TestProfileCreateInput = z.infer<typeof testProfileCreateSchema>;
type TestProfileUpdateInput = z.infer<typeof testProfileUpdateSchema>;
type TestProfileImportInput = z.infer<typeof testProfileImportSchema>;

export function mapRiderProfile(row: RiderProfileRow): RiderProfile {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id,
    label: row.label,
    kind: row.kind,
    isDefault: row.is_default,
    ftpWatts: row.ftp_watts,
    ftpStatus: row.ftp_status,
    ftpEstimatedWatts: row.ftp_estimated_watts,
    ftpEstimatedMinWatts: row.ftp_estimated_min_watts,
    ftpEstimatedMaxWatts: row.ftp_estimated_max_watts,
    ftpConfidence: row.ftp_confidence,
    weightKg: row.weight_kg,
    level: row.level,
    levelSource: row.level_source,
    levelConfidence: row.level_confidence,
    modality: row.modality,
    goal: row.goal,
    availableDays: row.available_days,
    weeklyHours: row.weekly_hours,
    weeklyRides: row.weekly_rides,
    avgRideMinutes: row.avg_ride_minutes,
    trainingBasis: row.training_basis,
    experienceMonths: row.experience_months,
    onboardingCompleted: row.onboarding_completed,
    limitations: row.limitations,
    equipment: row.equipment,
    preferences: row.preferences,
    units: row.units,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function riderProfileSnapshot(profile: RiderProfile): Record<string, unknown> {
  return {
    owner_user_id: profile.ownerUserId,
    label: profile.label,
    kind: profile.kind,
    is_default: profile.isDefault,
    ftp_watts: profile.ftpWatts,
    ftp_status: profile.ftpStatus,
    ftp_estimated_watts: profile.ftpEstimatedWatts,
    ftp_estimated_min_watts: profile.ftpEstimatedMinWatts,
    ftp_estimated_max_watts: profile.ftpEstimatedMaxWatts,
    ftp_confidence: profile.ftpConfidence,
    weight_kg: profile.weightKg,
    level: profile.level,
    level_source: profile.levelSource,
    level_confidence: profile.levelConfidence,
    modality: profile.modality,
    goal: profile.goal,
    available_days: profile.availableDays,
    weekly_hours: profile.weeklyHours,
    weekly_rides: profile.weeklyRides,
    avg_ride_minutes: profile.avgRideMinutes,
    training_basis: profile.trainingBasis,
    experience_months: profile.experienceMonths,
    onboarding_completed: profile.onboardingCompleted,
    limitations: profile.limitations,
    equipment: profile.equipment,
    preferences: profile.preferences,
    units: profile.units,
  };
}

function updateValues(profile: RiderProfile): Database["public"]["Tables"]["rider_profiles"]["Update"] {
  return {
    label: profile.label,
    is_default: profile.isDefault,
    ftp_watts: profile.ftpWatts,
    ftp_status: profile.ftpStatus,
    ftp_estimated_watts: profile.ftpEstimatedWatts,
    ftp_estimated_min_watts: profile.ftpEstimatedMinWatts,
    ftp_estimated_max_watts: profile.ftpEstimatedMaxWatts,
    ftp_confidence: profile.ftpConfidence,
    weight_kg: profile.weightKg,
    level: profile.level,
    level_source: profile.levelSource,
    level_confidence: profile.levelConfidence,
    modality: profile.modality,
    goal: profile.goal,
    available_days: profile.availableDays,
    weekly_hours: profile.weeklyHours,
    weekly_rides: profile.weeklyRides,
    avg_ride_minutes: profile.avgRideMinutes,
    training_basis: profile.trainingBasis,
    experience_months: profile.experienceMonths,
    onboarding_completed: profile.onboardingCompleted,
    limitations: profile.limitations,
    equipment: profile.equipment,
    preferences: profile.preferences,
    units: profile.units,
  };
}

export async function getPersonalProfile(userId: string): Promise<RiderProfile> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("rider_profiles").select("*").eq("owner_user_id", userId).eq("kind", "personal").maybeSingle();
  if (error) throw new AppError("No se pudo cargar el perfil.", 500, "DATABASE_ERROR");
  if (!data) throw new AppError("Perfil personal no encontrado.", 404, "PROFILE_NOT_FOUND");
  return mapRiderProfile(data);
}

export async function onboardPersonalProfile(userId: string, input: OnboardingInput): Promise<RiderProfile> {
  const current = await getPersonalProfile(userId);
  const next = buildOnboardedProfile(current, input);
  const service = createServiceClient();
  const { data, error } = await service.rpc("update_personal_profile_rpc", {
    p_user_id: userId,
    p_profile_id: current.id,
    p_values: updateValues(next),
  });
  if (error || !data) throw new AppError("No se pudo completar el onboarding.", 500, "DATABASE_ERROR");
  return mapRiderProfile(data as RiderProfileRow);
}

export async function updatePersonalProfile(userId: string, input: ProfileUpdateInput): Promise<RiderProfile> {
  if (input.levelSource !== undefined || input.levelConfidence !== undefined) {
    throw new AppError("No podés definir la fuente ni la confianza del nivel.", 400, "FORBIDDEN_LEVEL_METADATA");
  }
  const current = await getPersonalProfile(userId);
  let normalized: ProfileUpdateInput = { ...input };

  if (input.ftpStatus === "estimated") {
    const estimate = estimateFtpRange(input.weightKg ?? current.weightKg, input.level ?? current.level);
    if (!estimate) {
      throw new AppError("Para estimar el FTP necesitás peso y nivel.", 400, "FTP_ESTIMATE_REQUIRES_WEIGHT_LEVEL");
    }
    const [minimum, maximum, midpoint] = estimate;
    normalized = {
      ...normalized,
      ftpStatus: "estimated",
      ftpWatts: null,
      ftpEstimatedWatts: midpoint,
      ftpEstimatedMinWatts: minimum,
      ftpEstimatedMaxWatts: maximum,
      ftpConfidence: "low",
    };
  } else if (input.ftpStatus === "measured") {
    if (input.ftpWatts == null) {
      throw new AppError("Ingresá un FTP medido válido.", 400, "FTP_REQUIRED");
    }
    normalized = {
      ...normalized,
      ftpEstimatedWatts: null,
      ftpEstimatedMinWatts: null,
      ftpEstimatedMaxWatts: null,
      ftpConfidence: input.ftpConfidence ?? "medium",
    };
  } else if (input.ftpStatus === "unknown") {
    normalized = {
      ...normalized,
      ftpWatts: null,
      ftpEstimatedWatts: null,
      ftpEstimatedMinWatts: null,
      ftpEstimatedMaxWatts: null,
      ftpConfidence: null,
    };
  }

  const next = applyProfileUpdate(current, normalized);
  const service = createServiceClient();
  const { data, error } = await service.rpc("update_personal_profile_rpc", {
    p_user_id: userId,
    p_profile_id: current.id,
    p_values: updateValues(next),
  });
  if (error || !data) throw new AppError("No se pudo actualizar el perfil.", 500, "DATABASE_ERROR");
  return mapRiderProfile(data as RiderProfileRow);
}

export async function getOwnedTestProfile(adminId: string, id: string): Promise<RiderProfile> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("rider_profiles").select("*").eq("id", id).eq("owner_user_id", adminId).eq("kind", "test").maybeSingle();
  if (error) throw new AppError("No se pudo cargar el perfil de prueba.", 500, "DATABASE_ERROR");
  if (!data) throw new AppError("Perfil de prueba no encontrado.", 404, "PROFILE_NOT_FOUND");
  return mapRiderProfile(data);
}

export async function listTestProfiles(adminId: string): Promise<RiderProfile[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("rider_profiles").select("*").eq("owner_user_id", adminId).eq("kind", "test").order("is_default", { ascending: false }).order("label");
  if (error) throw new AppError("No se pudieron cargar los perfiles de prueba.", 500, "DATABASE_ERROR");
  return data.map(mapRiderProfile);
}

async function listOwnedProfileLabels(adminId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("rider_profiles").select("label").eq("owner_user_id", adminId);
  if (error) throw new AppError("No se pudieron validar las etiquetas.", 500, "DATABASE_ERROR");
  return data.map((profile) => profile.label);
}

function insertValues(adminId: string, input: TestProfileCreateInput): Database["public"]["Tables"]["rider_profiles"]["Insert"] {
  const profile = normalizeTestProfileCreate(input);
  return {
    ...updateValues(profile),
    owner_user_id: adminId,
    label: profile.label,
    kind: "test",
  };
}

export async function createTestProfile(adminId: string, input: TestProfileCreateInput): Promise<RiderProfile> {
  const existingLabels = await listOwnedProfileLabels(adminId);
  assertUniqueLabels([input.label], existingLabels);
  const normalized = normalizeTestProfileCreate(input);
  const service = createServiceClient();
  const { data, error } = await service.rpc("admin_create_test_profile_rpc", {
    p_admin_id: adminId,
    p_profile: insertValues(adminId, input),
    p_details: { label: normalized.label, level: normalized.level, ftpStatus: normalized.ftpStatus, isDefault: normalized.isDefault },
  });
  if (error || !data) {
    if (error?.code === "23505") throw new AppError("Ya existe un perfil con esa etiqueta.", 409, "PROFILE_LABEL_EXISTS");
    throw new AppError("No se pudo crear el perfil de prueba.", 500, "DATABASE_ERROR");
  }
  return mapRiderProfile(data as RiderProfileRow);
}

export async function updateTestProfile(adminId: string, id: string, input: TestProfileUpdateInput): Promise<RiderProfile> {
  const current = await getOwnedTestProfile(adminId, id);
  if (input.label && input.label !== current.label) {
    const existingLabels = await listOwnedProfileLabels(adminId);
    assertUniqueLabels([input.label], existingLabels);
  }
  const next = applyProfileUpdate({ ...current, label: input.label ?? current.label, isDefault: input.isDefault ?? current.isDefault }, input);
  if (input.level !== undefined && input.level !== null) {
    next.levelSource = input.levelSource ?? "admin";
    next.levelConfidence = input.levelConfidence ?? "high";
  } else {
    if (input.levelSource !== undefined) next.levelSource = input.levelSource;
    if (input.levelConfidence !== undefined) next.levelConfidence = input.levelConfidence;
  }
  const service = createServiceClient();
  const { data, error } = await service.rpc("admin_update_test_profile_rpc", {
    p_admin_id: adminId,
    p_profile_id: id,
    p_values: updateValues(next),
    p_details: { label: next.label, changes: input },
  });
  if (error || !data) {
    if (error?.code === "23505") throw new AppError("Ya existe un perfil con esa etiqueta.", 409, "PROFILE_LABEL_EXISTS");
    throw new AppError("No se pudo actualizar el perfil de prueba.", 500, "DATABASE_ERROR");
  }
  return mapRiderProfile(data as RiderProfileRow);
}

export async function deleteTestProfile(adminId: string, id: string): Promise<void> {
  const current = await getOwnedTestProfile(adminId, id);
  const service = createServiceClient();
  const { error } = await service.rpc("admin_delete_test_profile_rpc", {
    p_admin_id: adminId,
    p_profile_id: id,
    p_details: { label: current.label, wasDefault: current.isDefault },
  });
  if (error) throw new AppError("No se pudo eliminar el perfil de prueba.", 500, "DATABASE_ERROR");
}

export async function duplicateTestProfile(adminId: string, id: string): Promise<RiderProfile> {
  const source = await getOwnedTestProfile(adminId, id);
  const labels = new Set(await listOwnedProfileLabels(adminId));
  let label = `${source.label} (copia)`;
  let index = 2;
  while (labels.has(label)) {
    label = `${source.label} (copia ${index})`;
    index += 1;
  }
  const service = createServiceClient();
  const { data, error } = await service.rpc("admin_duplicate_test_profile_rpc", {
    p_admin_id: adminId,
    p_profile_id: id,
    p_label: label,
    p_details: { sourceId: source.id, sourceLabel: source.label, newLabel: label },
  });
  if (error || !data) {
    if (error?.code === "23505") throw new AppError("Ya existe un perfil con esa etiqueta.", 409, "PROFILE_LABEL_EXISTS");
    throw new AppError("No se pudo duplicar el perfil.", 500, "DATABASE_ERROR");
  }
  return mapRiderProfile(data as RiderProfileRow);
}

export async function importTestProfiles(adminId: string, input: TestProfileImportInput): Promise<RiderProfile[]> {
  const existingLabels = await listOwnedProfileLabels(adminId);
  assertUniqueLabels(input.profiles.map((profile) => profile.label), existingLabels);
  const defaultIndex = input.profiles.findIndex((profile) => profile.isDefault);
  const rows = input.profiles.map((profile, index) => insertValues(adminId, { ...profile, isDefault: index === defaultIndex }));
  const service = createServiceClient();
  const { data, error } = await service.rpc("admin_import_test_profiles_rpc", {
    p_admin_id: adminId,
    p_profiles: rows,
    p_details: { count: rows.length, labels: rows.map((profile) => profile.label) },
  });
  if (error || !data) {
    if (error?.code === "23505") throw new AppError("Hay etiquetas duplicadas o ya existentes.", 409, "PROFILE_LABEL_EXISTS");
    throw new AppError("No se pudieron importar los perfiles.", 500, "DATABASE_ERROR");
  }
  return data.map((row) => mapRiderProfile(row as RiderProfileRow));
}
