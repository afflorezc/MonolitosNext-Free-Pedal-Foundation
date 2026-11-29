import { AppError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { requireActiveUser } from "@/lib/auth/dal";
import { getPersonalProfile, updatePersonalProfile } from "@/lib/data/profiles";
import { profileUpdateSchema } from "@/lib/profiles/schemas";
import { readJson } from "@/lib/api/http";

export async function GET() {
  try {
    const user = await requireActiveUser();
    if (user.role !== "USER") throw new AppError("Solo los usuarios USER tienen perfil personal.", 403, "USER_REQUIRED");
    return ok({ profile: await getPersonalProfile(user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

async function update(request: Request) {
  try {
    const user = await requireActiveUser();
    if (user.role !== "USER") throw new AppError("Solo los usuarios USER tienen perfil personal.", 403, "USER_REQUIRED");
    const input = await readJson(request, profileUpdateSchema);
    return ok({ profile: await updatePersonalProfile(user.id, input) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request) {
  return update(request);
}

export async function PATCH(request: Request) {
  return update(request);
}
