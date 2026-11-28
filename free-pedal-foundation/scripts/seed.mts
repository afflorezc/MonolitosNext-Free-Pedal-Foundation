import { createClient } from "@supabase/supabase-js";
import { getSupabaseServiceConfig } from "../lib/env";
import type { Database } from "../lib/supabase/types";
import { seedEmails, shouldInitializeAdminTestDefault, shouldInitializeSeedProfile } from "../lib/seed/plan";

const adminPassword = process.env.SEED_ADMIN_PASSWORD;
const userPassword = process.env.SEED_USER_PASSWORD;
if (!adminPassword || !userPassword) {
  throw new Error("Define SEED_ADMIN_PASSWORD and SEED_USER_PASSWORD before running the seed.");
}

const { url, serviceRoleKey } = getSupabaseServiceConfig();
const supabase = createClient<Database>(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const { data: listed, error: listError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (listError) throw listError;
const usersByEmail = new Map((listed?.users ?? []).map((user) => [user.email?.toLowerCase(), user]));

async function getOrCreateUser(email: string, fullName: string, password: string) {
  const existing = usersByEmail.get(email);
  if (existing) return { user: existing, created: false };
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error || !data.user) throw error ?? new Error(`No se pudo crear ${email}`);
  usersByEmail.set(email, data.user);
  return { user: data.user, created: true };
}

async function ensureProfile(userId: string, email: string, fullName: string, role: "USER" | "ADMIN", userWasCreated: boolean) {
  const { data: existing } = await supabase.from("profiles").select("id, role, is_active").eq("id", userId).maybeSingle();
  if (existing) {
    if (userWasCreated) {
      const { error } = await supabase.from("profiles").update({ email, full_name: fullName, role, is_active: true }).eq("id", userId);
      if (error) throw error;
    }
    return;
  }
  const { error } = await supabase.from("profiles").insert({ id: userId, email, full_name: fullName, role, is_active: true });
  if (error) throw error;
}

async function ensureRiderProfile(ownerUserId: string, label: string, kind: "personal" | "test", values: Database["public"]["Tables"]["rider_profiles"]["Update"], userWasCreated: boolean, makeDefault = false) {
  const { data: existing } = await supabase.from("rider_profiles").select("id, onboarding_completed").eq("owner_user_id", ownerUserId).eq("label", label).maybeSingle();
  if (existing) {
    if (makeDefault) {
      const { error } = await supabase.from("rider_profiles").update({ is_default: true }).eq("id", existing.id);
      if (error) throw error;
    }
    if (kind === "personal" && shouldInitializeSeedProfile(existing, userWasCreated)) {
      const { error } = await supabase.from("rider_profiles").update(values).eq("id", existing.id);
      if (error) throw error;
    }
    return;
  }
  const { error } = await supabase.from("rider_profiles").insert({ owner_user_id: ownerUserId, label, kind, ...values, ...(makeDefault ? { is_default: true } : {}) });
  if (error) throw error;
}

const { user: admin, created: adminCreated } = await getOrCreateUser(seedEmails.admin, "Administrador de Prueba", adminPassword);
const { user: beginner, created: beginnerCreated } = await getOrCreateUser(seedEmails.beginner, "María José de la Cruz", userPassword);
const { user: intermediate, created: intermediateCreated } = await getOrCreateUser(seedEmails.intermediate, "Carlos Andrés Intermedio", userPassword);

await ensureProfile(admin.id, seedEmails.admin, "Administrador de Prueba", "ADMIN", adminCreated);
await ensureProfile(beginner.id, seedEmails.beginner, "María José de la Cruz", "USER", beginnerCreated);
await ensureProfile(intermediate.id, seedEmails.intermediate, "Carlos Andrés Intermedio", "USER", intermediateCreated);

await ensureRiderProfile(beginner.id, "Mi perfil", "personal", {
  is_default: true, level: "principiante", level_source: "admin", level_confidence: "high", modality: "ruta", goal: "salud",
  available_days: 2, weekly_hours: 3, weekly_rides: 2, avg_ride_minutes: 45, training_basis: "rpe", ftp_status: "unknown",
  experience_months: 12, onboarding_completed: true, units: "metric",
}, beginnerCreated);
await ensureRiderProfile(intermediate.id, "Mi perfil", "personal", {
  is_default: true, level: "intermedio", level_source: "admin", level_confidence: "high", modality: "ruta", goal: "resistencia",
  available_days: 4, weekly_hours: 8, weekly_rides: 3, avg_ride_minutes: 90, training_basis: "power", ftp_status: "measured",
  ftp_watts: 220, ftp_confidence: "medium", experience_months: 48, onboarding_completed: true, units: "metric",
  equipment: { has_power_meter: true, has_heart_rate_monitor: true, bike_type: "ruta", other: [] },
}, intermediateCreated);

await ensureRiderProfile(admin.id, "Perfil genérico", "test", { ftp_status: "unknown", training_basis: "rpe", onboarding_completed: true }, adminCreated);
await ensureRiderProfile(admin.id, "Principiante sin FTP", "test", {
  level: "principiante", level_source: "admin", level_confidence: "high", modality: "ruta", goal: "salud", available_days: 2,
  weekly_hours: 3, weekly_rides: 2, avg_ride_minutes: 45, training_basis: "rpe", ftp_status: "unknown", experience_months: 12, onboarding_completed: true,
}, adminCreated);
await ensureRiderProfile(admin.id, "Intermedio con FTP 220", "test", {
  level: "intermedio", level_source: "admin", level_confidence: "high", modality: "ruta", goal: "resistencia", available_days: 4,
  weekly_hours: 8, weekly_rides: 3, avg_ride_minutes: 90, training_basis: "power", ftp_status: "measured", ftp_watts: 220,
  ftp_confidence: "medium", experience_months: 48, onboarding_completed: true,
  equipment: { has_power_meter: true, has_heart_rate_monitor: true, bike_type: "ruta", other: [] },
}, adminCreated);
const { data: existingAdminDefault, error: adminDefaultError } = await supabase
  .from("rider_profiles")
  .select("id")
  .eq("owner_user_id", admin.id)
  .eq("kind", "test")
  .eq("is_default", true)
  .maybeSingle();
if (adminDefaultError) throw adminDefaultError;
const makeExpertDefault = shouldInitializeAdminTestDefault({
  adminCreated,
  hasDefault: existingAdminDefault !== null,
});
await ensureRiderProfile(admin.id, "Experto con potenciómetro", "test", {
  level: "experto", level_source: "admin", level_confidence: "high", modality: "ruta", goal: "potencia",
  available_days: 5, weekly_hours: 10, weekly_rides: 5, avg_ride_minutes: 120, training_basis: "power", ftp_status: "measured",
  ftp_watts: 340, ftp_confidence: "high", weight_kg: 78, experience_months: 120, onboarding_completed: true,
  equipment: { has_power_meter: true, has_heart_rate_monitor: true, has_smart_trainer: true, has_bike_computer: true, bike_type: "ruta", trainer_type: "smart", other: [] },
  preferences: { indoor_outdoor: "mixed", preferred_time: "mañana", coaching_style: "progresivo", language: "es" },
}, adminCreated, makeExpertDefault);

const { data: existingSettings } = await supabase.from("assistant_settings").select("id").eq("id", 1).maybeSingle();
if (!existingSettings) {
  const { error: settingsError } = await supabase.from("assistant_settings").insert({
    id: 1,
    provider: "ollama",
    model: process.env.OLLAMA_MODEL ?? "llama3.1",
    temperature: 0.2,
    num_predict: 1024,
    num_ctx: 8192,
    system_prompt: "Sos Free Pedal Coach, un entrenador de ciclismo amateur. Respondé en español con recomendaciones prácticas y no inventes datos.",
    scope_prompt: "Clasificá si la consulta pertenece al entrenamiento de ciclismo amateur. Devolvé JSON con in_scope, category y confidence.",
    summary_prompt: "Resumí solo la información presente sin inventar datos ni recomendaciones.",
    scope_check: true,
    enabled: true,
    updated_by: admin.id,
  });
  if (settingsError) throw settingsError;
}

console.log("Seed completado: admin, dos USER, perfiles personales, perfiles de prueba y configuración del asistente.");
