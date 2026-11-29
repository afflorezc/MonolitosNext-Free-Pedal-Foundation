import { describe, expect, it, vi, type Mock } from "vitest";

vi.mock("server-only", () => ({}));

import { runCoachAgent, toMessageMetadata } from "@/lib/ai/agent";
import type { AIProviderClient, ProviderChatInput, ProviderChatResult } from "@/lib/ai/contracts";
import type { AssistantSettings } from "@/lib/types";

const settings: AssistantSettings = {
  id: 1,
  provider: "deepseek",
  model: "deepseek-flash",
  temperature: 0.2,
  numPredict: 800,
  numCtx: 8192,
  systemPrompt: "Sos Free Pedal Coach.",
  scopePrompt: "Clasificá el alcance.",
  summaryPrompt: null,
  scopeCheck: false,
  enabled: true,
  updatedBy: null,
  updatedAt: "2026-11-28T00:00:00.000Z",
};

const structured = {
  estado: "respuesta",
  respuesta_directa: "Una sesión de base aeróbica es un buen punto de partida.",
  recomendaciones: ["Mantener una intensidad conversacional."],
  plan_semanal: null,
  justificacion: ["La base aeróbica prioriza resistencia."],
  supuestos: [],
  advertencias: [],
  preguntas_seguimiento: [],
  fuentes: [],
};

function result(message: ProviderChatResult["message"]): ProviderChatResult {
  return { message, usage: { promptTokens: 5, completionTokens: 2 } };
}

type ChatMock = Mock<(input: ProviderChatInput) => Promise<ProviderChatResult>>;

function fakeClient(chat: ChatMock): AIProviderClient {
  return {
    provider: "deepseek",
    timeoutMs: 45000,
    chat,
    listModels: vi.fn(),
  };
}

describe("provider-agnostic coach agent", () => {
  it("records DeepSeek in response and message metadata", async () => {
    const chat = vi.fn<(input: ProviderChatInput) => Promise<ProviderChatResult>>()
      .mockResolvedValueOnce(result({ role: "assistant", content: "Listo" }))
      .mockResolvedValueOnce(result({ role: "assistant", content: JSON.stringify(structured) }));
    const response = await runCoachAgent({ history: [], message: "¿Cómo entreno base?", settings, client: fakeClient(chat) });
    expect(response.meta).toMatchObject({ provider: "deepseek", model: "deepseek-flash" });
    expect(toMessageMetadata(response)).toMatchObject({ provider: "deepseek", model: "deepseek-flash" });
  });

  it("records the generic OpenAI-compatible provider in metadata", async () => {
    const chat = vi.fn<(input: ProviderChatInput) => Promise<ProviderChatResult>>()
      .mockResolvedValueOnce(result({ role: "assistant", content: "Listo" }))
      .mockResolvedValueOnce(result({ role: "assistant", content: JSON.stringify(structured) }));
    const response = await runCoachAgent({
      history: [],
      message: "¿Cómo entreno base?",
      settings: { ...settings, provider: "openai", model: "beam-free" },
      client: fakeClient(chat),
    });
    expect(response.meta).toMatchObject({ provider: "openai", model: "beam-free" });
    expect(toMessageMetadata(response)).toMatchObject({ provider: "openai", model: "beam-free" });
  });

  it("keeps an in-scope response when the classifier omits confidence", async () => {
    const chat = vi.fn<(input: ProviderChatInput) => Promise<ProviderChatResult>>()
      .mockResolvedValueOnce(result({ role: "assistant", content: '{"in_scope":true,"category":"entrenamiento"}' }))
      .mockResolvedValueOnce(result({ role: "assistant", content: "Listo" }))
      .mockResolvedValueOnce(result({ role: "assistant", content: JSON.stringify(structured) }));
    const response = await runCoachAgent({
      history: [],
      message: "¿Cómo entreno base?",
      settings: { ...settings, scopeCheck: true },
      client: fakeClient(chat),
    });
    expect(response.scope).toEqual({ in_scope: true, category: "entrenamiento", confidence: 0.5 });
    expect(response.answer).toContain(structured.respuesta_directa);
    expect(chat).toHaveBeenCalledTimes(3);
  });

  it("preserves tool call IDs and tool results in shared provider history", async () => {
    const chat = vi.fn<(input: ProviderChatInput) => Promise<ProviderChatResult>>()
      .mockResolvedValueOnce(result({
        role: "assistant",
        content: "",
        toolCalls: [{
          id: "call-tss",
          type: "function",
          function: { name: "calcular_tss", arguments: { durationMinutes: 60, ftpWatts: 250, intensityPct: 75 } },
        }],
      }))
      .mockResolvedValueOnce(result({ role: "assistant", content: "Herramienta completada" }))
      .mockResolvedValueOnce(result({ role: "assistant", content: JSON.stringify(structured) }));
    const response = await runCoachAgent({ history: [], message: "Calculá el TSS", settings, client: fakeClient(chat) });
    const followUp = chat.mock.calls[1][0];
    expect(followUp.messages).toContainEqual(expect.objectContaining({
      role: "assistant",
      toolCalls: [expect.objectContaining({ id: "call-tss" })],
    }));
    expect(followUp.messages).toContainEqual(expect.objectContaining({
      role: "tool",
      toolCallId: "call-tss",
      toolName: "calcular_tss",
    }));
    expect(response.toolsUsed[0].name).toBe("calcular_tss");
  });
});
