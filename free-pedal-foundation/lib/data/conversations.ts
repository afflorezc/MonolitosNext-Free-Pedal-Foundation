import "server-only";

import type { z } from "zod";
import { AppError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { Database } from "@/lib/supabase/types";
import type { AssistantSettings, ChatMessage, Conversation, MessageMetadata } from "@/lib/types";
import { latestChronological } from "@/lib/data/history";
import { appendChatTurnSchema } from "@/lib/validation/schemas";
import { normalizeMessageMetadata } from "@/lib/artifacts";

type ConversationRow = Database["public"]["Tables"]["conversations"]["Row"];
type MessageRow = Database["public"]["Tables"]["messages"]["Row"];
type SettingsRow = Database["public"]["Tables"]["assistant_settings"]["Row"];

export function mapConversation(row: ConversationRow): Conversation {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    clientMessageId: row.client_message_id,
    role: row.role,
    content: row.content,
    createdAt: row.created_at,
    metadata: normalizeMessageMetadata(row.metadata),
  };
}

export function mapSettings(row: SettingsRow): AssistantSettings {
  return {
    id: row.id,
    model: row.model,
    systemPrompt: row.system_prompt,
    temperature: row.temperature,
    enabled: row.enabled,
    updatedAt: row.updated_at,
  };
}

export async function listConversations(userId: string): Promise<Conversation[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversations")
    .select("id, user_id, title, created_at, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(100);

  if (error) throw new AppError("No se pudieron cargar las conversaciones.", 500, "DATABASE_ERROR");
  return data.map(mapConversation);
}

export async function getOwnedConversation(userId: string, id: string): Promise<Conversation | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversations")
    .select("id, user_id, title, created_at, updated_at")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw new AppError("No se pudo cargar la conversación.", 500, "DATABASE_ERROR");
  return data ? mapConversation(data) : null;
}

export async function listMessages(conversationId: string): Promise<ChatMessage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .select("id, conversation_id, client_message_id, role, content, metadata, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(200);

  if (error) throw new AppError("No se pudo cargar el historial.", 500, "DATABASE_ERROR");
  return latestChronological(data).map(mapMessage);
}

export async function findChatTurn(conversationId: string, clientMessageId: string, expectedContent?: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .select("id, conversation_id, client_message_id, role, content, metadata, created_at")
    .eq("conversation_id", conversationId)
    .eq("client_message_id", clientMessageId)
    .in("role", ["user", "assistant"])
    .order("created_at", { ascending: true });

  if (error) throw new AppError("No se pudo validar el mensaje.", 500, "DATABASE_ERROR");
  const userMessage = data.find((message) => message.role === "user");
  const assistantMessage = data.find((message) => message.role === "assistant");
  if (!userMessage || !assistantMessage) return null;
  if (expectedContent !== undefined && userMessage.content.trim() !== expectedContent.trim()) {
    throw new AppError("El mensaje ya fue enviado con contenido diferente.", 409, "IDEMPOTENCY_CONFLICT");
  }
  return {
    userMessage: mapMessage(userMessage),
    assistantMessage: mapMessage(assistantMessage),
  };
}

type AppendChatTurnInput = Omit<z.infer<typeof appendChatTurnSchema>, "metadata"> & {
  metadata?: MessageMetadata;
};

export async function appendChatTurn(input: AppendChatTurnInput) {
  const parsed = appendChatTurnSchema.parse(input);
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("append_chat_turn", {
    p_user_id: parsed.userId,
    p_conversation_id: parsed.conversationId,
    p_client_message_id: parsed.clientMessageId,
    p_user_content: parsed.userContent,
    p_assistant_content: parsed.assistantContent,
    p_metadata: input.metadata ?? {},
  });

  if (error || !data) {
    if (error?.code === "23505") {
      throw new AppError("El mensaje ya fue enviado con contenido diferente.", 409, "IDEMPOTENCY_CONFLICT");
    }
    throw new AppError("No se pudo guardar el intercambio.", 500, "CHAT_TURN_PERSISTENCE_FAILED");
  }
  return {
    userMessage: mapMessage(data.user_message),
    assistantMessage: mapMessage(data.assistant_message),
  };
}

export async function getAssistantSettings(): Promise<AssistantSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assistant_settings")
    .select("id, model, system_prompt, temperature, enabled, updated_at")
    .eq("id", 1)
    .maybeSingle();

  if (error) throw new AppError("No se pudo cargar la configuración del asistente.", 500, "DATABASE_ERROR");
  if (!data) throw new AppError("La configuración del asistente no existe.", 500, "SETTINGS_MISSING");
  return mapSettings(data);
}
