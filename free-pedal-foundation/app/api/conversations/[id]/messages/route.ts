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
} from "@/lib/data/conversations";
import { runCoachAgent, toMessageMetadata } from "@/lib/ai/agent";
import type { AgentResponse } from "@/lib/ai/schemas";
import { getOllamaConfig } from "@/lib/ai/ollama";
import { createAgentDeadline } from "@/lib/ai/deadline";
import { sendMessageSchema } from "@/lib/validation/schemas";
import { messageRateLimiter } from "@/lib/rate-limit";
import type { ChatMessage } from "@/lib/types";

type Context = { params: Promise<{ id: string }> };
type ChatTurn = { userMessage: ChatMessage; assistantMessage: ChatMessage };

export async function GET(_request: Request, context: Context) {
  try {
    const user = await requireActiveUser();
    const id = await routeId(context);
    const conversation = await getOwnedConversation(user.id, id);
    if (!conversation) throw new AppError("La conversación no existe.", 404, "CONVERSATION_NOT_FOUND");
    return ok({ messages: await listMessages(id) });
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
      if (!settings.enabled) {
        throw new AppError("El asistente está temporalmente desactivado.", 503, "ASSISTANT_DISABLED");
      }

      const history = await listMessages(id);
      const deadline = createAgentDeadline(getOllamaConfig().timeoutMs, request.signal);
      let response: AgentResponse;
      try {
        response = await runCoachAgent({
          history,
          message: input.content,
          settings,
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
      });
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
    scope: response?.scope ?? (metadata?.scope ? {
      in_scope: metadata.scope.inScope,
      category: metadata.scope.category,
      confidence: metadata.scope.confidence,
    } : null),
    followUpQuestions: response?.followUpQuestions ?? metadata?.followUpQuestions ?? [],
    disclaimer: response?.disclaimer ?? metadata?.disclaimer ?? "",
    meta: response?.meta ?? (metadata?.model ? {
      model: metadata.model,
      elapsedSeconds: metadata.elapsedSeconds ?? 0,
      toolIterations: metadata.toolIterations ?? 0,
      usage: metadata.usage ?? { promptTokens: 0, completionTokens: 0 },
    } : null),
  };
}
