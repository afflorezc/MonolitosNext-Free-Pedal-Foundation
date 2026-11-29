import { AppError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { routeId } from "@/lib/api/params";
import { requireAdmin } from "@/lib/auth/dal";
import { countOtherActiveAdmins, getAdminUser, mapAdminUser } from "@/lib/data/admin";
import { assertAdminUserUpdate } from "@/lib/admin/rules";
import { createServiceClient } from "@/lib/supabase/service";
import { revokeAllUserSessions } from "@/lib/auth/sessions";
import type { Database } from "@/lib/supabase/types";
import { adminUserUpdateSchema } from "@/lib/validation/schemas";

type Context = { params: Promise<{ id: string }> };
type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

export async function GET(_request: Request, context: Context) {
  try {
    await requireAdmin();
    return ok({ user: await getAdminUser(await routeId(context)) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const admin = await requireAdmin();
    const id = await routeId(context);
    const input = await readJson(request, adminUserUpdateSchema);
    const user = await getAdminUser(id);
    const removesAdmin = user.role === "ADMIN" && user.isActive && (input.role === "USER" || input.isActive === false);
    const otherActiveAdmins = removesAdmin ? await countOtherActiveAdmins(id) : 0;
    assertAdminUserUpdate({ adminId: admin.id, user, changes: input, otherActiveAdmins });
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    if (input.role !== undefined && input.role !== user.role) changes.role = { from: user.role, to: input.role };
    if (input.isActive !== undefined && input.isActive !== user.isActive) changes.isActive = { from: user.isActive, to: input.isActive };
    if (Object.keys(changes).length === 0) return ok({ user });

    const service = createServiceClient();
    const { data, error } = await service.rpc("admin_update_user_rpc", {
      p_admin_id: admin.id,
      p_user_id: id,
      p_role: input.role ?? user.role,
      p_is_active: input.isActive ?? user.isActive,
      p_details: { changes },
    });
    if (error || !data) throw new AppError("No se pudo actualizar el usuario.", 500, "DATABASE_ERROR");
    await revokeAllUserSessions(service, user.email);
    return ok({ user: mapAdminUser(data as ProfileRow), sessionRevoked: true });
  } catch (caught) {
    return errorResponse(caught);
  }
}
