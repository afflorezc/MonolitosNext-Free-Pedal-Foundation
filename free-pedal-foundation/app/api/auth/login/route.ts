import { mapLoginError } from "@/lib/auth/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { requireActiveUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validation/schemas";

export async function POST(request: Request) {
  try {
    const input = await readJson(request, loginSchema);
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    });

    if (error) {
      throw mapLoginError(error);
    }

    try {
      const user = await requireActiveUser();
      return ok({ user });
    } catch (error) {
      await supabase.auth.signOut();
      throw error;
    }
  } catch (error) {
    return errorResponse(error);
  }
}
