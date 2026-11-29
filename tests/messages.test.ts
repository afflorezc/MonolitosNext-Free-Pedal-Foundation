import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chatRoomKey } from "@/lib/chat/state";
import { latestChronological } from "@/lib/data/history";
import { appendChatTurnSchema, sendMessageSchema } from "@/lib/validation/schemas";

const conversationId = "11111111-1111-4111-8111-111111111111";
const clientMessageId = "22222222-2222-4222-8222-222222222222";

describe("message idempotency and chat state", () => {
  it("requires a UUID idempotency key on send", () => {
    expect(sendMessageSchema.parse({ content: "Hola", clientMessageId })).toEqual({
      content: "Hola",
      clientMessageId,
    });
    expect(sendMessageSchema.safeParse({ content: "Hola" }).success).toBe(false);
    expect(sendMessageSchema.safeParse({ content: "Hola", clientMessageId: "not-a-uuid" }).success).toBe(false);
  });

  it("accepts the full structured chat-turn payload and rejects unknown keys", () => {
    const input = {
      userId: "33333333-3333-4333-8333-333333333333",
      conversationId,
      clientMessageId,
      userContent: "¿Qué es TSS?",
      assistantContent: "Una estimación de carga.",
      metadata: { provider: "ollama", model: "llama3.1" },
      structured: {
        estado: "respuesta",
        respuesta_directa: "El TSS estima la carga de una sesión.",
        recomendaciones: ["Ajustar la carga según sensaciones."],
        plan_semanal: null,
        justificacion: ["Integra duración e intensidad."],
        supuestos: [],
        advertencias: [],
        preguntas_seguimiento: [],
        fuentes: [],
      },
      scope: { in_scope: true, category: "terminologia", confidence: 0.9 },
      toolCalls: [{ name: "calcular_tss", arguments: { durationMinutes: 60, ftpWatts: 250, intensityPct: 75 }, result: { tss: 50 } }],
      usage: { prompt_tokens: 120, completion_tokens: 24 },
    };
    expect(appendChatTurnSchema.parse(input)).toEqual(input);
    expect(appendChatTurnSchema.safeParse({ ...input, unexpected: true }).success).toBe(false);
    expect(appendChatTurnSchema.safeParse({ ...input, clientMessageId: "bad" }).success).toBe(false);
    expect(appendChatTurnSchema.safeParse({
      ...input,
      structured: null,
      scope: null,
      toolCalls: null,
      usage: null,
    }).success).toBe(true);
    expect(appendChatTurnSchema.safeParse({ ...input, usage: { prompt_tokens: -1, completion_tokens: 0 } }).success).toBe(false);
    expect(appendChatTurnSchema.safeParse({ ...input, toolCalls: Array.from({ length: 13 }, () => input.toolCalls[0]) }).success).toBe(false);
  });

  it("keeps the latest 200 messages and restores chronological order", () => {
    const newestFirst = Array.from({ length: 205 }, (_, index) => 204 - index);
    const result = latestChronological(newestFirst);
    expect(result).toHaveLength(200);
    expect(result[0]).toBe(5);
    expect(result.at(-1)).toBe(204);
  });

  it("keys chat state by both user and conversation", () => {
    expect(chatRoomKey("user-a", "chat-1")).not.toBe(chatRoomKey("user-b", "chat-1"));
    expect(chatRoomKey("user-a", "chat-1")).not.toBe(chatRoomKey("user-a", "chat-2"));
  });

  it("keeps SQL uniqueness and active-owner guarantees in the migration contract", () => {
    const sql = readFileSync(
      new URL("../supabase/migrations/20261127000000_init_free_pedal.sql", import.meta.url),
      "utf8",
    );
    expect(sql).toContain("client_message_id uuid");
    expect(sql).toContain("messages_user_client_message_idx");
    expect(sql).toContain("messages_assistant_client_message_idx");
    expect(sql).toContain("create function public.append_chat_turn");
    expect(sql).toContain("p_user_id uuid");
    expect(sql).toContain("grant execute on function public.append_chat_turn(uuid, uuid, uuid, text, text, jsonb) to service_role");
    expect(sql).toContain("pg_catalog.pg_advisory_xact_lock");
    expect(sql).toContain("pg_catalog.hashtextextended(p_conversation_id::text, 0)");
    expect(sql.indexOf("pg_catalog.pg_advisory_xact_lock")).toBeLessThan(
      sql.indexOf("Idempotency key already used with different content"),
    );
    expect(sql).toContain("and is_active = true");
    expect(sql).toContain("on conflict do nothing");
  });
});
