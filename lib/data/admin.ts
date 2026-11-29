import "server-only";

import { AppError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { Database } from "@/lib/supabase/types";
import type { AdminAuditLog, AdminStats, AdminUser } from "@/lib/types";
import { normalizeAdminStats } from "@/lib/admin/stats";
import { mapAuditLogRow } from "@/lib/admin/mappers";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

export function mapAdminUser(row: ProfileRow): AdminUser {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email ?? "",
    role: row.role,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at,
  };
}

export async function recordAdminAction(input: {
  adminId: string;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  const supabase = createServiceClient();
  const { error } = await supabase.from("admin_audit_log").insert({
    admin_user_id: input.adminId,
    action: input.action,
    target_type: input.targetType ?? null,
    target_id: input.targetId ?? null,
    details: input.details ?? {},
  });
  if (error) throw new AppError("No se pudo registrar la acción administrativa.", 500, "AUDIT_WRITE_FAILED");
}

export async function createAdminAuditAttempt(input: {
  adminId: string;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
}): Promise<number> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("admin_audit_log").insert({
    admin_user_id: input.adminId,
    action: input.action,
    target_type: input.targetType ?? null,
    target_id: input.targetId ?? null,
    details: input.details ?? {},
    status: "pending",
  }).select("id").single();
  if (error || !data) throw new AppError("No se pudo registrar el intento administrativo.", 500, "AUDIT_WRITE_FAILED");
  return data.id;
}

export async function finalizeAdminAuditAttempt(input: {
  id: number;
  status: "completed" | "failed";
  errorCode?: string;
  errorMessage?: string;
}): Promise<void> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.from("admin_audit_log").update({
    status: input.status,
    error_code: input.errorCode ?? null,
    error_message: input.errorMessage ?? null,
    completed_at: new Date().toISOString(),
  }).eq("id", input.id).select("id").maybeSingle();
  if (error || !data) {
    throw new AppError("No se pudo finalizar el registro de auditoría.", 500, "AUDIT_FINALIZATION_FAILED", { auditId: input.id });
  }
}

export async function listAdminUsers(input: {
  search?: string;
  role?: "USER" | "ADMIN";
  isActive?: boolean;
  limit: number;
  offset: number;
}): Promise<AdminUser[]> {
  const supabase = await createClient();
  let query = supabase.from("profiles").select("*").order("created_at", { ascending: false }).range(input.offset, input.offset + input.limit - 1);
  if (input.search) query = query.or(`full_name.ilike.%${input.search}%,email.ilike.%${input.search}%`);
  if (input.role) query = query.eq("role", input.role);
  if (input.isActive !== undefined) query = query.eq("is_active", input.isActive);
  const { data, error } = await query;
  if (error) throw new AppError("No se pudieron cargar los usuarios.", 500, "DATABASE_ERROR");
  return data.map(mapAdminUser);
}

export async function getAdminUser(id: string): Promise<AdminUser> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();
  if (error) throw new AppError("No se pudo cargar el usuario.", 500, "DATABASE_ERROR");
  if (!data) throw new AppError("Usuario no encontrado.", 404, "USER_NOT_FOUND");
  return mapAdminUser(data);
}

export async function countOtherActiveAdmins(userId: string): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "ADMIN").eq("is_active", true).neq("id", userId);
  if (error) throw new AppError("No se pudo validar el último administrador.", 500, "DATABASE_ERROR");
  return count ?? 0;
}

export async function listAuditLogs(input: {
  action?: string;
  adminUserId?: string;
  targetType?: string;
  targetId?: string;
  dateFrom?: string;
  dateTo?: string;
  limit: number;
  offset: number;
}): Promise<AdminAuditLog[]> {
  const supabase = await createClient();
  let query = supabase.from("admin_audit_log").select("*, profiles:admin_user_id(email)").order("created_at", { ascending: false }).order("id", { ascending: false }).range(input.offset, input.offset + input.limit - 1);
  if (input.action) query = query.eq("action", input.action);
  if (input.adminUserId) query = query.eq("admin_user_id", input.adminUserId);
  if (input.targetType) query = query.eq("target_type", input.targetType);
  if (input.targetId) query = query.eq("target_id", input.targetId);
  if (input.dateFrom) query = query.gte("created_at", input.dateFrom);
  if (input.dateTo) query = query.lte("created_at", input.dateTo);
  const { data, error } = await query;
  if (error) throw new AppError("No se pudo cargar la auditoría.", 500, "DATABASE_ERROR");
  return data.map((row) => mapAuditLogRow(row as Parameters<typeof mapAuditLogRow>[0]));
}

export async function getAdminStats(group: string, days: number): Promise<AdminStats> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_stats", { p_group: group, p_days: days });
  if (error) throw new AppError("No se pudieron cargar las estadísticas.", 500, "DATABASE_ERROR");
  return normalizeAdminStats(group, data);
}
