import { AppError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { routeId } from "@/lib/api/params";
import { requireAdmin } from "@/lib/auth/dal";
import { createAdminAuditAttempt, finalizeAdminAuditAttempt, getAdminUser } from "@/lib/data/admin";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { revokeAllUserSessions } from "@/lib/auth/sessions";
import { adminPasswordResetSchema } from "@/lib/validation/schemas";

type Context = { params: Promise<{ id: string }> };

function auditFinalizationError(auditId: number): AppError {
  return new AppError(
    "La operación terminó, pero no se pudo finalizar su auditoría. El intento queda pendiente de conciliación.",
    500,
    "AUDIT_FINALIZATION_FAILED",
    { auditId },
  );
}

export async function POST(request: Request, context: Context) {
  try {
    const admin = await requireAdmin();
    const id = await routeId(context);
    const user = await getAdminUser(id);
    const input = await readJson(request, adminPasswordResetSchema);
    const service = createServiceClient();
    const auditId = await createAdminAuditAttempt({
      adminId: admin.id,
      action: "user.password_reset",
      targetType: "user",
      targetId: id,
      details: { passwordReset: true, phase: "pending" },
    });

    const { error } = await service.auth.admin.updateUserById(id, { password: input.newPassword });
    if (error) {
      try {
        await finalizeAdminAuditAttempt({
          id: auditId,
          status: "failed",
          errorCode: "AUTH_UPDATE_FAILED",
          errorMessage: "Supabase Auth no pudo actualizar la contraseña.",
        });
      } catch {
        throw auditFinalizationError(auditId);
      }
      throw new AppError("No se pudo restablecer la contraseña.", 502, "PASSWORD_RESET_FAILED", { auditId });
    }

    try {
      await revokeAllUserSessions(service, user.email);
    } catch (caught) {
      try {
        await finalizeAdminAuditAttempt({
          id: auditId,
          status: "failed",
          errorCode: "SESSION_REVOCATION_FAILED",
          errorMessage: caught instanceof Error ? caught.message : "No se pudieron revocar las sesiones.",
        });
      } catch {
        throw auditFinalizationError(auditId);
      }
      throw caught;
    }

    if (id === admin.id) {
      const supabase = await createClient();
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    }

    try {
      await finalizeAdminAuditAttempt({ id: auditId, status: "completed" });
    } catch {
      throw new AppError(
        "La contraseña cambió y las sesiones fueron revocadas, pero la auditoría quedó pendiente de conciliación.",
        500,
        "AUDIT_FINALIZATION_FAILED",
        { auditId, passwordReset: true, sessionsRevoked: true },
      );
    }

    return ok({ success: true, sessionRevoked: true, auditId });
  } catch (caught) {
    return errorResponse(caught);
  }
}
