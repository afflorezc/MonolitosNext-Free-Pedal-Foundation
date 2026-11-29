import "server-only";

import type { z } from "zod";
import { AppError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";
import type { TrainingSession } from "@/lib/types";
import { getOwnedConversation } from "@/lib/data/conversations";
import { addDaysToDateOnly, startOfWeek } from "@/lib/calendar/dates";
import type { savePlanSchema, updateTrainingSessionSchema } from "@/lib/validation/schemas";

type TrainingSessionRow = Database["public"]["Tables"]["training_sessions"]["Row"];
type SavePlanInput = z.infer<typeof savePlanSchema>;
type UpdateTrainingSessionInput = z.infer<typeof updateTrainingSessionSchema>;

export function mapTrainingSession(row: TrainingSessionRow): TrainingSession {
  return {
    id: row.id,
    userId: row.user_id,
    conversationId: row.conversation_id,
    sourceMessageId: row.source_message_id,
    sourceKey: row.source_key,
    sessionDate: row.session_date,
    title: row.title,
    zone: row.zone,
    description: row.description,
    durationMinutes: row.duration_minutes,
    intensityFtpPct: row.intensity_ftp_pct,
    estimatedTss: row.estimated_tss,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listTrainingSessions(userId: string, week: string): Promise<TrainingSession[]> {
  const supabase = await createClient();
  const weekStart = startOfWeek(week);
  const weekEnd = addDaysToDateOnly(weekStart, 6);
  const { data, error } = await supabase
    .from("training_sessions")
    .select("*")
    .eq("user_id", userId)
    .gte("session_date", weekStart)
    .lte("session_date", weekEnd)
    .order("session_date", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) throw new AppError("No se pudieron cargar las sesiones.", 500, "DATABASE_ERROR");
  return data.map(mapTrainingSession);
}

async function assertPlanSourceOwned(userId: string, input: SavePlanInput): Promise<void> {
  if (!input.conversationId || !input.sourceMessageId) return;
  const conversation = await getOwnedConversation(userId, input.conversationId);
  if (!conversation) throw new AppError("La conversación no existe.", 404, "CONVERSATION_NOT_FOUND");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .select("id")
    .eq("id", input.sourceMessageId)
    .eq("conversation_id", input.conversationId)
    .maybeSingle();

  if (error) throw new AppError("No se pudo validar el plan de origen.", 500, "DATABASE_ERROR");
  if (!data) throw new AppError("El mensaje de origen no existe.", 404, "MESSAGE_NOT_FOUND");
}

export async function savePlanSessions(userId: string, input: SavePlanInput): Promise<TrainingSession[]> {
  await assertPlanSourceOwned(userId, input);
  const supabase = await createClient();
  const rows = input.sessions.map((session) => ({
    user_id: userId,
    conversation_id: input.conversationId ?? null,
    source_message_id: input.sourceMessageId ?? null,
    source_key: `${input.sourceKey}:${session.sourceKey}`,
    session_date: session.sessionDate,
    title: session.title,
    zone: session.zone ?? null,
    description: session.description ?? null,
    duration_minutes: session.durationMinutes ?? null,
    intensity_ftp_pct: session.intensityFtpPct ?? null,
    estimated_tss: session.estimatedTss ?? null,
    status: "planned" as const,
    notes: "",
  }));
  const sourceKeys = rows.map((row) => row.source_key);

  const { data: existingData, error: existingError } = await supabase
    .from("training_sessions")
    .select("source_key")
    .eq("user_id", userId)
    .in("source_key", sourceKeys);

  if (existingError) throw new AppError("No se pudo validar el plan guardado.", 500, "DATABASE_ERROR");
  const existingKeys = new Set((existingData ?? []).map((row) => row.source_key));
  const missing = rows.filter((row) => !existingKeys.has(row.source_key));

  if (missing.length > 0) {
    const { error } = await supabase.from("training_sessions").insert(missing);
    if (error && error.code !== "23505") {
      throw new AppError("No se pudo guardar el plan.", 500, "CALENDAR_SAVE_FAILED");
    }
  }

  const { data, error } = await supabase
    .from("training_sessions")
    .select("*")
    .eq("user_id", userId)
    .in("source_key", sourceKeys)
    .order("session_date", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) throw new AppError("No se pudo cargar el plan guardado.", 500, "DATABASE_ERROR");
  return data.map(mapTrainingSession);
}

export async function updateTrainingSession(
  userId: string,
  id: string,
  input: UpdateTrainingSessionInput,
): Promise<TrainingSession> {
  const supabase = await createClient();
  const update: Database["public"]["Tables"]["training_sessions"]["Update"] = {};
  if (input.sessionDate !== undefined) update.session_date = input.sessionDate;
  if (input.title !== undefined) update.title = input.title;
  if (input.zone !== undefined) update.zone = input.zone;
  if (input.description !== undefined) update.description = input.description;
  if (input.durationMinutes !== undefined) update.duration_minutes = input.durationMinutes;
  if (input.intensityFtpPct !== undefined) update.intensity_ftp_pct = input.intensityFtpPct;
  if (input.estimatedTss !== undefined) update.estimated_tss = input.estimatedTss;
  if (input.status !== undefined) update.status = input.status;
  if (input.notes !== undefined) update.notes = input.notes;

  const { data, error } = await supabase
    .from("training_sessions")
    .update(update)
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();

  if (error) throw new AppError("No se pudo actualizar la sesión.", 500, "DATABASE_ERROR");
  if (!data) throw new AppError("La sesión no existe.", 404, "SESSION_NOT_FOUND");
  return mapTrainingSession(data);
}

export async function deleteTrainingSession(userId: string, id: string): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_sessions")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle();

  if (error) throw new AppError("No se pudo eliminar la sesión.", 500, "DATABASE_ERROR");
  if (!data) throw new AppError("La sesión no existe.", 404, "SESSION_NOT_FOUND");
}
