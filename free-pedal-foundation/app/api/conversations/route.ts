import { AppError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { requireActiveUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { createConversationSchema } from "@/lib/validation/schemas";
import { listConversations, mapConversation } from "@/lib/data/conversations";

export async function GET() {
  try {
    const user = await requireActiveUser();
    return ok({ conversations: await listConversations(user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireActiveUser();
    const input = await readJson(request, createConversationSchema);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("conversations")
      .insert({ user_id: user.id, title: input.title ?? "Nueva conversación" })
      .select("id, user_id, title, created_at, updated_at")
      .single();

    if (error || !data) throw new AppError("No se pudo crear la conversación.", 500, "DATABASE_ERROR");
    return ok({ conversation: mapConversation(data) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
