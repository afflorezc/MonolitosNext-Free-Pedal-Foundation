import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { requireAdmin } from "@/lib/auth/dal";
import { importTestProfiles } from "@/lib/data/profiles";
import { testProfileImportSchema } from "@/lib/profiles/schemas";

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();
    const input = await readJson(request, testProfileImportSchema);
    return ok({ profiles: await importTestProfiles(admin.id, input) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
