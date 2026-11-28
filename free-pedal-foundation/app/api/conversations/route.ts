import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { requireActiveUser } from "@/lib/auth/dal";
import { createConversation, listConversations } from "@/lib/data/conversations";
import { createConversationSchema } from "@/lib/validation/schemas";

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
    const conversation = await createConversation({
      userId: user.id,
      role: user.role,
      title: input.title,
      riderProfileId: input.riderProfileId,
    });
    return ok({ conversation }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
