import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { routeId } from "@/lib/api/params";
import { requireActiveUser } from "@/lib/auth/dal";
import {
  appendChatTurn,
  findChatTurn,
  getAssistantSettings,
  getOwnedConversation,
  listMessages,
  maybeUpdateConversationSummary,
} from "@/lib/data/conversations";
import { runCoachAgent, toMessageMetadata } from "@/lib/ai/agent";
import type { AgentResponse } from "@/lib/ai/schemas";
import { createAIProvider } from "@/lib/ai/provider";
import { createAgentDeadline } from "@/lib/ai/deadline";
import { sendMessageSchema } from "@/lib/validation/schemas";
import { messageRateLimiter } from "@/lib/rate-limit";
import { shouldUpdateSummary } from "@/lib/conversations/summary";
import type { ChatMessage } from "@/lib/types";

type Context = { params: Promise<{ id: string }> };
type ChatTurn = { userMessage: ChatMessage; assistantMessage: ChatMessage };

export async function GET(request: Request, context: Context) {
  try {
    const user = await requireActiveUser();
    const id = await routeId(context);
    const conversation = await getOwnedConversation(user.id, id);
    if (!conversation) throw new AppError("La conversación no existe.", 404, "CONVERSATION_NOT_FOUND");
    const before = new URL(request.url).searchParams.get("beforeSequence");
    const beforeSequence = before ? Number(before) : undefined;
    if (beforeSequence !== undefined && (!Number.isInteger(beforeSequence) || beforeSequence < 1)) {
      throw new AppError("La secuencia indicada no es válida.", 400, "INVALID_SEQUENCE");
    }
    return ok({ messages: await listMessages(id, beforeSequence, 50) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const user = await requireActiveUser();
    const id = await routeId(context);
    const input = await readJson(request, sendMessageSchema);
    const conversation = await getOwnedConversation(user.id, id);
    if (!conversation) throw new AppError("La conversación no existe.", 404, "CONVERSATION_NOT_FOUND");
    if (conversation.status === "archived") {
      throw new AppError("La conversación está archivada. Reabrila para continuar.", 409, "CONVERSATION_ARCHIVED");
    }

    const slot = messageRateLimiter.acquire(user.id);
    if (!slot.ok) {
      throw new AppError(
        "Estás enviando demasiados mensajes. Esperá un momento antes de reintentar.",
        429,
        "RATE_LIMITED",
        { retryAfterSeconds: slot.retryAfterSeconds },
      );
    }

    try {
      const existing = await findChatTurn(id, input.clientMessageId, input.content);
      if (existing) return ok(turnPayload(existing));

      const settings = await getAssistantSettings();
      if (!settings.enabled) throw new AppError("El asistente está temporalmente desactivado.", 503, "ASSISTANT_DISABLED");

      const history = await listMessages(id, undefined, 8);
      const client = createAIProvider(settings);
      const deadline = createAgentDeadline(client.timeoutMs, request.signal);
      let response: AgentResponse;
      try {
        response = await runCoachAgent({
          history,
          message: input.content,
          settings,
          profileSnapshot: conversation.profileSnapshot,
          summary: conversation.summary,
          client,
          signal: deadline.signal,
        });
      } finally {
        deadline.cleanup();
      }

      const turn = await appendChatTurn({
        userId: user.id,
        conversationId: id,
        clientMessageId: input.clientMessageId,
        userContent: input.content,
        assistantContent: response.answer,
        metadata: toMessageMetadata(response),
        structured: response.structured ?? null,
        scope: response.scope,
        toolCalls: response.toolsUsed,
        usage: {
          prompt_tokens: response.meta.usage.promptTokens,
          completion_tokens: response.meta.usage.completionTokens,
        },
      });

      if (shouldUpdateSummary(conversation.messageCount + 2)) {
        try {
          await maybeUpdateConversationSummary(id);
        } catch {
          // Summary generation is incremental and must never discard a saved chat turn.
        }
      }

      revalidatePath("/chat");
      revalidatePath(`/chat/${id}`);

      return ok(turnPayload(turn, response));
    } finally {
      slot.release();
    }
  } catch (error) {
    return errorResponse(error);
  }
}

function turnPayload(turn: ChatTurn, response?: AgentResponse) {
  const metadata = turn.assistantMessage.metadata;
  return {
    ...turn,
    structured: turn.assistantMessage.structured,
    scope: response?.scope ?? (metadata?.scope ? {
      in_scope: metadata.scope.inScope,
      category: metadata.scope.category,
      confidence: metadata.scope.confidence,
    } : null),
    followUpQuestions: response?.followUpQuestions ?? metadata?.followUpQuestions ?? [],
    disclaimer: response?.disclaimer ?? metadata?.disclaimer ?? "",
    meta: response?.meta ?? (metadata?.model ? {
      ...(metadata.provider ? { provider: metadata.provider } : {}),
      model: metadata.model,
      elapsedSeconds: metadata.elapsedSeconds ?? 0,
      toolIterations: metadata.toolIterations ?? 0,
      usage: metadata.usage ?? { promptTokens: 0, completionTokens: 0 },
    } : null),
  };
}
