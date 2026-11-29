import { errorResponse, ok } from "@/lib/api/responses";
import { routeId } from "@/lib/api/params";
import { requireAdmin } from "@/lib/auth/dal";
import { duplicateTestProfile } from "@/lib/data/profiles";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Context) {
  try {
    const admin = await requireAdmin();
    return ok({ profile: await duplicateTestProfile(admin.id, await routeId(context)) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
