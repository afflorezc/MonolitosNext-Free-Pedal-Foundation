import { errorResponse, ok } from "@/lib/api/responses";
import { AppError } from "@/lib/errors";
import { authProviderUnavailableError, isAuthProviderFailure } from "@/lib/auth/errors";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  try {
    await requireUser();
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      if (isAuthProviderFailure(error)) throw authProviderUnavailableError();
      throw new AppError("No se pudo cerrar la sesión.", 500, "LOGOUT_FAILED");
    }
    return ok({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}
