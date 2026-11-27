import { AppError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { routeId } from "@/lib/api/params";
import { requireActiveUser } from "@/lib/auth/dal";
import { getOwnedConversation, mapConversation } from "@/lib/data/conversations";
import { createClient } from "@/lib/supabase/server";
import { updateConversationSchema } from "@/lib/validation/schemas";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const user = await requireActiveUser();
    const id = await routeId(context);
    const conversation = await getOwnedConversation(user.id, id);
    if (!conversation) throw new AppError("La conversación no existe.", 404, "CONVERSATION_NOT_FOUND");
    return ok({ conversation });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireActiveUser();
    const id = await routeId(context);
    const input = await readJson(request, updateConversationSchema);
    const existing = await getOwnedConversation(user.id, id);
    if (!existing) throw new AppError("La conversación no existe.", 404, "CONVERSATION_NOT_FOUND");

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("conversations")
      .update({ title: input.title, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id, user_id, title, created_at, updated_at")
      .maybeSingle();

    if (error) throw new AppError("No se pudo actualizar la conversación.", 500, "DATABASE_ERROR");
    if (!data) throw new AppError("La conversación no existe.", 404, "CONVERSATION_NOT_FOUND");
    return ok({ conversation: mapConversation(data) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await requireActiveUser();
    const id = await routeId(context);
    const existing = await getOwnedConversation(user.id, id);
    if (!existing) throw new AppError("La conversación no existe.", 404, "CONVERSATION_NOT_FOUND");

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("conversations")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();

    if (error) throw new AppError("No se pudo eliminar la conversación.", 500, "DATABASE_ERROR");
    if (!data) throw new AppError("La conversación no existe.", 404, "CONVERSATION_NOT_FOUND");
    return ok({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}
