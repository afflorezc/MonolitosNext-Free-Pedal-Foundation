import { AppError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { requireActiveUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { changePasswordSchema } from "@/lib/validation/schemas";

export async function PATCH(request: Request) {
  try {
    const user = await requireActiveUser();
    const input = await readJson(request, changePasswordSchema);
    if (input.currentPassword === input.newPassword) {
      throw new AppError("La nueva contraseña debe ser diferente a la actual.", 400, "PASSWORD_UNCHANGED");
    }
    const supabase = await createClient();
    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({ email: user.email, password: input.currentPassword });
    if (signInError || !signInData.session) throw new AppError("La contraseña actual no es correcta.", 400, "INVALID_CURRENT_PASSWORD");
    const { error } = await supabase.auth.updateUser({ password: input.newPassword });
    if (error) throw new AppError("No se pudo cambiar la contraseña.", 400, "PASSWORD_UPDATE_FAILED");

    const service = createServiceClient();
    const { error: revokeError } = await service.auth.admin.signOut(signInData.session.access_token, "global");
    if (revokeError) throw new AppError("La contraseña cambió, pero no se pudieron revocar todas las sesiones.", 502, "SESSION_REVOCATION_FAILED");
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    return ok({ success: true, sessionRevoked: true });
  } catch (caught) {
    return errorResponse(caught);
  }
}
