import { errorResponse, ok } from "@/lib/api/responses";
import { requireAdmin } from "@/lib/auth/dal";
import { listAdminUsers } from "@/lib/data/admin";
import { adminListQuerySchema } from "@/lib/validation/schemas";

export async function GET(request: Request) {
  try {
    await requireAdmin();
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const parsed = adminListQuerySchema.safeParse({
      ...params,
      ...(params.isActive === "true" ? { isActive: true } : params.isActive === "false" ? { isActive: false } : {}),
    });
    if (!parsed.success) return errorResponse(parsed.error);
    return ok({ users: await listAdminUsers(parsed.data) });
  } catch (error) {
    return errorResponse(error);
  }
}
