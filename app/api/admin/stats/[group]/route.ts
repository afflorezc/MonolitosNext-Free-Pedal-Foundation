import { AppError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { requireAdmin } from "@/lib/auth/dal";
import { getAdminStats } from "@/lib/data/admin";
import { statsQuerySchema } from "@/lib/validation/schemas";

type Context = { params: Promise<{ group: string }> };

export async function GET(request: Request, context: Context) {
  try {
    await requireAdmin();
    const { group } = await context.params;
    if (!["users", "profiles", "conversations", "messages", "scope"].includes(group)) {
      throw new AppError("Grupo de estadísticas no válido.", 400, "INVALID_STATS_GROUP");
    }
    const parsed = statsQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) return errorResponse(parsed.error);
    return ok({ stats: await getAdminStats(group, parsed.data.days) });
  } catch (error) {
    return errorResponse(error);
  }
}
