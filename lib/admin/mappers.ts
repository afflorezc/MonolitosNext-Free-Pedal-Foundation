import type { AdminAuditLog } from "@/lib/types";

export interface AuditLogRow {
  id: number;
  admin_user_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown>;
  status: "pending" | "completed" | "failed";
  error_code: string | null;
  error_message: string | null;
  completed_at: string | null;
  created_at: string;
}

export function mapAuditLogRow(row: AuditLogRow & { profiles: { email: string | null } | null }): AdminAuditLog {
  return {
    id: row.id,
    adminUserId: row.admin_user_id,
    adminEmail: row.profiles?.email ?? null,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    details: row.details,
    status: row.status,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  };
}
