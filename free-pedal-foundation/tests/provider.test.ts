import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  ollamaChat: vi.fn(),
  ollamaListModels: vi.fn(),
  deepseekChat: vi.fn(),
  deepseekListModels: vi.fn(),
}));

vi.mock("@/lib/ai/ollama", () => ({
  OllamaClient: class {
    readonly config: { timeoutMs: number };
    constructor(config: { timeoutMs?: number } = {}) {
      this.config = { timeoutMs: config.timeoutMs ?? 45000 };
    }
    chat(input: unknown) { return mocks.ollamaChat(input); }
    listModels(signal?: AbortSignal) { return mocks.ollamaListModels(signal); }
  },
}));

vi.mock("@/lib/ai/deepseek", () => ({
  DeepSeekClient: class {
    readonly config: { timeoutMs: number };
    constructor(config: { timeoutMs?: number } = {}) {
      this.config = { timeoutMs: config.timeoutMs ?? 60000 };
    }
    chat(input: unknown) { return mocks.deepseekChat(input); }
    listModels(signal?: AbortSignal) { return mocks.deepseekListModels(signal); }
  },
}));

import { createAIProvider, isModelAvailable } from "@/lib/ai/provider";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("AI provider factory", () => {
  it("selects Ollama by default and preserves its timeout", () => {
    const client = createAIProvider({ provider: "ollama", model: "llama3.1" });
    expect(client.provider).toBe("ollama");
    expect(client.timeoutMs).toBe(45000);
  });

  it("selects DeepSeek and forwards a health-check timeout", () => {
    const client = createAIProvider({ provider: "deepseek", model: "deepseek-flash" }, { timeoutMs: 3000 });
    expect(client.provider).toBe("deepseek");
    expect(client.timeoutMs).toBe(3000);
  });

  it("adapts shared messages and tools to Ollama without changing its contract", async () => {
    mocks.ollamaChat.mockResolvedValue({
      message: { role: "assistant", content: "ok", tool_calls: [{ function: { name: "calculate_tss", arguments: { tss: 50 } } }] },
      usage: { promptTokens: 10, completionTokens: 3 },
    });
    const client = createAIProvider({ provider: "ollama", model: "llama3.1" });
    const result = await client.chat({
      model: "llama3.1",
      temperature: 0.2,
      messages: [
        { role: "assistant", content: "", toolCalls: [{ id: "call-1", function: { name: "calculate_tss", arguments: '{"tss":50}' } }] },
        { role: "tool", toolName: "calculate_tss", toolCallId: "call-1", content: '{"tss":50}' },
      ],
      tools: [{ type: "function", function: { name: "calculate_tss", parameters: { type: "object" } } }],
      format: { type: "object" },
      maxTokens: 200,
      numCtx: 8192,
      think: false,
    });
    expect(mocks.ollamaChat).toHaveBeenCalledWith(expect.objectContaining({
      messages: [
        { role: "assistant", content: "", tool_calls: [{ function: { name: "calculate_tss", arguments: { tss: 50 } } }] },
        { role: "tool", content: '{"tss":50}', tool_name: "calculate_tss" },
      ],
      options: { num_predict: 200, num_ctx: 8192 },
      format: { type: "object" },
      think: false,
    }));
    expect(result.message.toolCalls?.[0]).toEqual({
      id: "ollama-1",
      type: "function",
      function: { name: "calculate_tss", arguments: { tss: 50 } },
    });
  });

  it("delegates DeepSeek chat and model listing unchanged", async () => {
    const input = { model: "deepseek-flash", temperature: 0, messages: [{ role: "user" as const, content: "hi" }] };
    const expected = { message: { role: "assistant" as const, content: "ok" }, usage: { promptTokens: 1, completionTokens: 1 } };
    mocks.deepseekChat.mockResolvedValue(expected);
    mocks.deepseekListModels.mockResolvedValue(["deepseek-flash"]);
    const client = createAIProvider({ provider: "deepseek", model: "deepseek-flash" });
    await expect(client.chat(input)).resolves.toEqual(expected);
    await expect(client.listModels()).resolves.toEqual(["deepseek-flash"]);
    expect(mocks.deepseekChat).toHaveBeenCalledWith(input);
  });

  it("uses exact DeepSeek model IDs and retains Ollama tag matching", () => {
    expect(isModelAvailable("llama3.1", ["llama3.1:latest"], "ollama")).toBe(true);
    expect(isModelAvailable("deepseek-flash", ["deepseek-flash"], "deepseek")).toBe(true);
    expect(isModelAvailable("deepseek", ["deepseek-flash"], "deepseek")).toBe(false);
  });
});
