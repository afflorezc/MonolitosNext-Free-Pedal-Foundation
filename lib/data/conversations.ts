import "server-only";

import type { z } from "zod";
import { AppError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { Database } from "@/lib/supabase/types";
import type { AssistantSettings, ChatMessage, Conversation, MessageMetadata, RiderProfile, StructuredCoachResponse, UserRole } from "@/lib/types";
import { latestChronological } from "@/lib/data/history";
import { appendChatTurnSchema } from "@/lib/validation/schemas";
import { normalizeMessageMetadata } from "@/lib/artifacts";
import { getPersonalProfile, getOwnedTestProfile, riderProfileSnapshot } from "@/lib/data/profiles";
import { createAIProvider } from "@/lib/ai/provider";
import { extractJson } from "@/lib/ai/json";
import { SUMMARY_SYSTEM } from "@/lib/ai/prompts";
import { SUMMARY_JSON_SCHEMA, buildSummaryPrompt, conversationSummaryDraftSchema, renderSummary, shouldUpdateSummary, summaryCutoff } from "@/lib/conversations/summary";

type ConversationRow = Database["public"]["Tables"]["conversations"]["Row"];
type MessageRow = Database["public"]["Tables"]["messages"]["Row"];
type SettingsRow = Database["public"]["Tables"]["assistant_settings"]["Row"];

export function mapConversation(row: ConversationRow): Conversation {
  return {
    id: row.id,
    userId: row.user_id,
    riderProfileId: row.rider_profile_id,
    profileSnapshot: row.profile_snapshot,
    isTest: row.is_test,
    title: row.title,
    status: row.status,
    summary: row.summary,
    summaryUntilSequence: row.summary_until_sequence,
    summaryUpdatedAt: row.summary_updated_at,
    model: row.model,
    messageCount: row.message_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastMessageAt: row.last_message_at,
  };
}

export function mapMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    clientMessageId: row.client_message_id,
    sequence: row.sequence,
    role: row.role,
    content: row.content,
    structured: row.structured,
    scope: row.scope ? {
      inScope: row.scope.in_scope,
      category: row.scope.category,
      confidence: row.scope.confidence,
    } : null,
    toolCalls: row.tool_calls,
    usage: row.usage ? {
      promptTokens: row.usage.prompt_tokens,
      completionTokens: row.usage.completion_tokens,
    } : null,
    createdAt: row.created_at,
    metadata: normalizeMessageMetadata(row.metadata),
  };
}

export function mapSettings(row: SettingsRow): AssistantSettings {
  return {
    id: row.id,
    provider: row.provider,
    model: row.model,
    temperature: row.temperature,
    numPredict: row.num_predict,
    numCtx: row.num_ctx,
    systemPrompt: row.system_prompt,
    scopePrompt: row.scope_prompt,
    summaryPrompt: row.summary_prompt,
    scopeCheck: row.scope_check,
    enabled: row.enabled,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  };
}

export async function listConversations(userId: string): Promise<Conversation[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("conversations").select("*").eq("user_id", userId).order("updated_at", { ascending: false }).limit(100);
  if (error) throw new AppError("No se pudieron cargar las conversaciones.", 500, "DATABASE_ERROR");
  return data.map(mapConversation);
}

export async function getOwnedConversation(userId: string, id: string): Promise<Conversation | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("conversations").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (error) throw new AppError("No se pudo cargar la conversación.", 500, "DATABASE_ERROR");
  return data ? mapConversation(data) : null;
}

async function profileForConversation(userId: string, role: UserRole, riderProfileId?: string): Promise<RiderProfile> {
  if (role === "ADMIN") {
    if (!riderProfileId) throw new AppError("El administrador debe seleccionar un perfil de prueba.", 400, "INVALID_CONVERSATION_PROFILE");
    return getOwnedTestProfile(userId, riderProfileId);
  }
  return getPersonalProfile(userId);
}

export async function createConversation(input: {
  userId: string;
  role: UserRole;
  title?: string;
  riderProfileId?: string;
}): Promise<Conversation> {
  const profile = await profileForConversation(input.userId, input.role, input.riderProfileId);
  const settings = await getAssistantSettings();
  const supabase = await createClient();
  const { data, error } = await supabase.from("conversations").insert({
    user_id: input.userId,
    rider_profile_id: profile.id,
    profile_snapshot: riderProfileSnapshot(profile),
    is_test: input.role === "ADMIN",
    title: input.title ?? "Nueva conversación",
    status: "active",
    model: settings.model,
  }).select("*").single();
  if (error || !data) throw new AppError("No se pudo crear la conversación.", 500, "DATABASE_ERROR");
  return mapConversation(data);
}

export async function updateConversation(userId: string, id: string, input: { title?: string; status?: "active" | "archived" }): Promise<Conversation> {
  const supabase = await createClient();
  const update: Database["public"]["Tables"]["conversations"]["Update"] = {};
  if (input.title !== undefined) update.title = input.title;
  if (input.status !== undefined) update.status = input.status;
  const { data, error } = await supabase.from("conversations").update(update).eq("id", id).eq("user_id", userId).select("*").maybeSingle();
  if (error) throw new AppError("No se pudo actualizar la conversación.", 500, "DATABASE_ERROR");
  if (!data) throw new AppError("La conversación no existe.", 404, "CONVERSATION_NOT_FOUND");
  return mapConversation(data);
}

export async function listMessages(conversationId: string, beforeSequence?: number, limit = 200): Promise<ChatMessage[]> {
  const supabase = await createClient();
  let query = supabase.from("messages").select("*").eq("conversation_id", conversationId).order("sequence", { ascending: false }).limit(limit);
  if (beforeSequence !== undefined) query = query.lt("sequence", beforeSequence);
  const { data, error } = await query;
  if (error) throw new AppError("No se pudo cargar el historial.", 500, "DATABASE_ERROR");
  return latestChronological(data).map(mapMessage);
}

export async function findChatTurn(conversationId: string, clientMessageId: string, expectedContent?: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("messages").select("*").eq("conversation_id", conversationId).eq("client_message_id", clientMessageId).in("role", ["user", "assistant"]).order("sequence", { ascending: true });
  if (error) throw new AppError("No se pudo validar el mensaje.", 500, "DATABASE_ERROR");
  const userMessage = data.find((message) => message.role === "user");
  const assistantMessage = data.find((message) => message.role === "assistant");
  if (!userMessage || !assistantMessage) return null;
  if (expectedContent !== undefined && userMessage.content.trim() !== expectedContent.trim()) {
    throw new AppError("El mensaje ya fue enviado con contenido diferente.", 409, "IDEMPOTENCY_CONFLICT");
  }
  return { userMessage: mapMessage(userMessage), assistantMessage: mapMessage(assistantMessage) };
}

type AppendChatTurnInput = Omit<z.infer<typeof appendChatTurnSchema>, "metadata"> & {
  metadata?: MessageMetadata;
  structured?: StructuredCoachResponse | null;
  scope?: { in_scope: boolean; category: string; confidence: number } | null;
  toolCalls?: ChatMessage["toolCalls"];
  usage?: { prompt_tokens: number; completion_tokens: number } | null;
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
    p_structured: input.structured ?? null,
    p_scope: input.scope ?? null,
    p_tool_calls: input.toolCalls ?? null,
    p_usage: input.usage ?? null,
  });
  if (error || !data) {
    if (error?.code === "23505") throw new AppError("El mensaje ya fue enviado con contenido diferente.", 409, "IDEMPOTENCY_CONFLICT");
    throw new AppError("No se pudo guardar el intercambio.", 500, "CHAT_TURN_PERSISTENCE_FAILED");
  }
  return { userMessage: mapMessage(data.user_message), assistantMessage: mapMessage(data.assistant_message) };
}

export async function getAssistantSettings(): Promise<AssistantSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("assistant_settings").select("*").eq("id", 1).maybeSingle();
  if (error) throw new AppError("No se pudo cargar la configuración del asistente.", 500, "DATABASE_ERROR");
  if (!data) throw new AppError("La configuración del asistente no existe.", 500, "SETTINGS_MISSING");
  return mapSettings(data);
}

export async function maybeUpdateConversationSummary(conversationId: string): Promise<void> {
  const supabase = await createClient();
  const { data: conversation, error: conversationError } = await supabase.from("conversations").select("*").eq("id", conversationId).single();
  if (conversationError || !conversation) return;
  if (!shouldUpdateSummary(conversation.message_count)) return;
  const cutoff = summaryCutoff(conversation.message_count);
  if (cutoff <= conversation.summary_until_sequence) return;

  const { data: messages, error } = await supabase.from("messages").select("sequence, role, content").eq("conversation_id", conversationId).gt("sequence", conversation.summary_until_sequence).lte("sequence", cutoff).order("sequence", { ascending: true });
  if (error || !messages?.length) return;
  const settings = await getAssistantSettings();
  const client = createAIProvider(settings);
  const result = await client.chat({
    model: settings.model,
    temperature: 0.2,
    messages: [
      { role: "system", content: settings.summaryPrompt ?? SUMMARY_SYSTEM },
      { role: "user", content: buildSummaryPrompt(conversation.summary, messages) },
    ],
    format: SUMMARY_JSON_SCHEMA,
    think: false,
    maxTokens: 600,
    numCtx: settings.numCtx,
  });
  const draft = conversationSummaryDraftSchema.safeParse(extractJson(result.message.content));
  if (!draft.success) return;
  const { error: updateError } = await supabase.from("conversations").update({
    summary: renderSummary(draft.data),
    summary_until_sequence: cutoff,
    summary_updated_at: new Date().toISOString(),
  }).eq("id", conversationId);
  if (updateError) throw new AppError("No se pudo guardar el resumen.", 500, "SUMMARY_UPDATE_FAILED");
}
