import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { requireAdmin } from "@/lib/auth/dal";
import { createTestProfile, listTestProfiles } from "@/lib/data/profiles";
import { testProfileCreateSchema } from "@/lib/profiles/schemas";

export async function GET() {
  try {
    const admin = await requireAdmin();
    return ok({ profiles: await listTestProfiles(admin.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();
    const input = await readJson(request, testProfileCreateSchema);
    return ok({ profile: await createTestProfile(admin.id, input) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
