import { AppError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { requireActiveUser } from "@/lib/auth/dal";
import { onboardPersonalProfile } from "@/lib/data/profiles";
import { profileOnboardingSchema } from "@/lib/profiles/schemas";

export async function POST(request: Request) {
  try {
    const user = await requireActiveUser();
    if (user.role !== "USER") throw new AppError("Solo los usuarios USER tienen perfil personal.", 403, "USER_REQUIRED");
    const input = await readJson(request, profileOnboardingSchema);
    return ok({ profile: await onboardPersonalProfile(user.id, input) });
  } catch (error) {
    return errorResponse(error);
  }
}
