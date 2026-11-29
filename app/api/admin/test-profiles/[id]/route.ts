import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { routeId } from "@/lib/api/params";
import { requireAdmin } from "@/lib/auth/dal";
import { deleteTestProfile, getOwnedTestProfile, updateTestProfile } from "@/lib/data/profiles";
import { testProfileUpdateSchema } from "@/lib/profiles/schemas";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const admin = await requireAdmin();
    return ok({ profile: await getOwnedTestProfile(admin.id, await routeId(context)) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const admin = await requireAdmin();
    const id = await routeId(context);
    const input = await readJson(request, testProfileUpdateSchema);
    return ok({ profile: await updateTestProfile(admin.id, id, input) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const admin = await requireAdmin();
    await deleteTestProfile(admin.id, await routeId(context));
    return ok({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}
