import { AppError } from "@/lib/errors";
import { mapRegisterError } from "@/lib/auth/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { getSession } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { registerSchema } from "@/lib/validation/schemas";

export async function POST(request: Request) {
  try {
    const input = await readJson(request, registerSchema);
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: { data: { full_name: input.fullName } },
    });

    if (error || !data.user) {
      throw mapRegisterError(error ?? new AppError("No se pudo crear la cuenta.", 400, "REGISTRATION_FAILED"));
    }

    if (!data.session) {
      return ok({ user: null, confirmationRequired: true }, 201);
    }

    const user = await getSession();
    if (!user) throw new AppError("No se pudo iniciar la sesión después del registro.", 500, "SESSION_FAILED");
    return ok({ user, confirmationRequired: false }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
