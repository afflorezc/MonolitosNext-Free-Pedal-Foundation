import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  OpenAICompatibleClient,
  getOpenAICompatibleConfig,
  type OpenAICompatibleConfig,
} from "@/lib/ai/openai-compatible";
import { ConfigurationError, DeepSeekError, OpenAIError, RequestAbortedError } from "@/lib/errors";

const deepseekConfig: OpenAICompatibleConfig = {
  provider: "deepseek",
  apiKey: "sk-test-only",
  baseUrl: "https://deepseek.test",
  defaultModel: "deepseek-flash",
  timeoutMs: 45000,
};

const openaiConfig: OpenAICompatibleConfig = {
  provider: "openai",
  apiKey: "oc-test-only",
  baseUrl: "https://opencode.test/inference/go/openai/v1",
  defaultModel: "beam-free",
  timeoutMs: 300000,
};

function completion(content = '{"ok":true}', toolCalls?: unknown[]) {
  return {
    choices: [{
      message: {
        role: "assistant",
        content,
        ...(toolCalls ? { tool_calls: toolCalls } : {}),
      },
    }],
    usage: { prompt_tokens: 12, completion_tokens: 4 },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("OpenAI-compatible configuration", () => {
  it("requires a server-side API key without exposing it", () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "");
    expect(() => getOpenAICompatibleConfig("deepseek")).toThrow(ConfigurationError);
  });

  it("rejects unsafe base URLs", () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "sk-test-only");
    vi.stubEnv("DEEPSEEK_BASE_URL", "https://user:password@deepseek.test");
    expect(() => getOpenAICompatibleConfig("deepseek")).toThrow(ConfigurationError);
  });

  it("accepts arbitrary model IDs for OpenAI-compatible providers", () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "sk-test-only");
    vi.stubEnv("DEEPSEEK_BASE_URL", "https://deepseek.test");
    vi.stubEnv("DEEPSEEK_MODEL", "llama3.1");
    expect(() => getOpenAICompatibleConfig("deepseek")).not.toThrow();

    vi.stubEnv("OPENCODE_API_KEY", "oc-test-only");
    vi.stubEnv("OPENAI_BASE_URL", "https://opencode.test/inference/go/openai/v1");
    vi.stubEnv("OPENAI_MODEL", "beam-free");
    expect(getOpenAICompatibleConfig("openai")).toMatchObject({
      provider: "openai",
      defaultModel: "beam-free",
      baseUrl: "https://opencode.test/inference/go/openai/v1",
    });
  });
});

describe("OpenAI-compatible client", () => {
  it("sends shared chat input and maps content, tool calls, and usage", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
      choices: [{
        message: {
          role: "assistant",
          content: null,
          tool_calls: [{
            id: "call-1",
            type: "function",
            function: { name: "calcular_tss", arguments: '{"durationMinutes":60,"ftpWatts":250,"intensityPct":75}' },
          }],
        },
      }],
      usage: { prompt_tokens: 30, completion_tokens: 8 },
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = new OpenAICompatibleClient(deepseekConfig);
    const result = await client.chat({
      model: "deepseek-flash",
      temperature: 0.2,
      messages: [
        { role: "assistant", content: "", toolCalls: [{ id: "call-1", function: { name: "calcular_tss", arguments: { durationMinutes: 60 } } }] },
        { role: "tool", toolName: "calcular_tss", toolCallId: "call-1", content: '{"tss":50}' },
      ],
      tools: [{ type: "function", function: { name: "calcular_tss", parameters: { type: "object" } } }],
      format: { type: "object" },
      maxTokens: 321,
    });

    expect(fetchMock).toHaveBeenCalledWith("https://deepseek.test/chat/completions", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({
        Authorization: "Bearer sk-test-only",
        "x-opencode-session": expect.stringMatching(/^ses_/),
      }),
    }));
    const payload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(payload).toMatchObject({
      model: "deepseek-flash",
      temperature: 0.2,
      max_tokens: 321,
      stream: false,
      response_format: { type: "json_object" },
    });
    expect(payload.thinking).toBeUndefined();
    expect(payload.messages[0]).toEqual({
      role: "system",
      content: 'Respond only with a valid JSON object matching the requested schema. Schema: {"type":"object"}',
    });
    expect(payload.messages[1].tool_calls[0]).toEqual({
      id: "call-1",
      type: "function",
      function: { name: "calcular_tss", arguments: '{"durationMinutes":60}' },
    });
    expect(payload.messages[2]).toEqual({ role: "tool", tool_call_id: "call-1", content: '{"tss":50}' });
    expect(result).toEqual({
      message: {
        role: "assistant",
        content: "",
        toolCalls: [{
          id: "call-1",
          type: "function",
          function: { name: "calcular_tss", arguments: { durationMinutes: 60, ftpWatts: 250, intensityPct: 75 } },
        }],
      },
      usage: { promptTokens: 30, completionTokens: 8 },
    });
  });

  it("retries without tools when the provider rejects function calling", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "tools unsupported" } }), { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(completion("Listo")), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await new OpenAICompatibleClient(openaiConfig).chat({
      model: "beam-free",
      temperature: 0.2,
      messages: [{ role: "user", content: "Calculá el TSS" }],
      tools: [{ type: "function", function: { name: "calcular_tss", parameters: { type: "object" } } }],
    });

    expect(result.message.content).toBe("Listo");
    const firstPayload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    const secondPayload = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(firstPayload.tools).toBeDefined();
    expect(secondPayload.tools).toBeUndefined();
  });

  it("retries without JSON mode when the provider rejects response_format", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "response_format unsupported" } }), { status: 422 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(completion()), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await new OpenAICompatibleClient(openaiConfig).chat({
      model: "beam-free",
      temperature: 0,
      messages: [{ role: "user", content: "Return JSON" }],
      format: { type: "object" },
    });

    const firstPayload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    const secondPayload = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(firstPayload.response_format).toEqual({ type: "json_object" });
    expect(secondPayload.response_format).toBeUndefined();
    expect(secondPayload.messages[0].content).toContain("valid JSON object");
  });

  it("falls back to the OpenCode Go model listing URL", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "not found" } }), { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ id: "beam-free" }, { id: "deepseek-v4.1-flash" }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const client = new OpenAICompatibleClient({ ...openaiConfig, modelsUrl: undefined });
    await expect(client.listModels()).resolves.toEqual(["beam-free", "deepseek-v4.1-flash"]);
    expect(fetchMock.mock.calls[0][0]).toBe("https://opencode.test/inference/go/openai/v1/models");
    expect(fetchMock.mock.calls[1][0]).toBe("https://opencode.test/inference/go/v1/models");
  });

  it("honors a models URL override and accepts list payloads", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify([
      { id: "beam-free" },
      "custom-model",
    ]), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const client = new OpenAICompatibleClient({ ...openaiConfig, modelsUrl: "https://models.test/list" });
    await expect(client.listModels()).resolves.toEqual(["beam-free", "custom-model"]);
    expect(fetchMock.mock.calls[0][0]).toBe("https://models.test/list");
  });

  it.each([
    ["deepseek", deepseekConfig, 401, 502, "DEEPSEEK_AUTH_FAILED", DeepSeekError],
    ["openai", openaiConfig, 403, 502, "OPENAI_AUTH_FAILED", OpenAIError],
    ["deepseek", deepseekConfig, 429, 429, "DEEPSEEK_RATE_LIMITED", DeepSeekError],
    ["openai", openaiConfig, 500, 503, "OPENAI_UNAVAILABLE", OpenAIError],
  ] as const)("maps %s HTTP %i to a safe typed error", async (_provider, config, status, expectedStatus, code, errorClass) => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ error: { message: "upstream secret" } }), {
      status,
      headers: status === 429 ? { "Retry-After": "2" } : undefined,
    }));
    vi.stubGlobal("fetch", fetchMock);
    const error = await new OpenAICompatibleClient(config).chat({
      model: config.defaultModel,
      temperature: 0,
      messages: [{ role: "user", content: "hi" }],
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(errorClass);
    expect(error).toMatchObject({ status: expectedStatus, code });
    expect((error as Error).message).not.toContain("upstream secret");
    expect((error as Error).message).not.toContain(config.apiKey);
    if (status === 429) expect(error).toMatchObject({ details: { retryAfterSeconds: 2 } });
  });

  it("rejects malformed success payloads", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ choices: [] }), { status: 200 })));
    await expect(new OpenAICompatibleClient(openaiConfig).chat({
      model: "beam-free",
      temperature: 0,
      messages: [{ role: "user", content: "hi" }],
    })).rejects.toMatchObject({ code: "OPENAI_INVALID_RESPONSE" });
  });

  it("does not fetch when the request is already cancelled", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    controller.abort();
    await expect(new OpenAICompatibleClient(openaiConfig).chat({
      model: "beam-free",
      temperature: 0,
      messages: [{ role: "user", content: "hi" }],
      signal: controller.signal,
    })).rejects.toBeInstanceOf(RequestAbortedError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps an upstream deadline abort to a timeout error", async () => {
    const timeout = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeout.signal);
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }));
    vi.stubGlobal("fetch", fetchMock);
    const pending = new OpenAICompatibleClient(openaiConfig).chat({
      model: "beam-free",
      temperature: 0,
      messages: [{ role: "user", content: "hi" }],
    });
    timeout.abort();
    await expect(pending).rejects.toMatchObject({ status: 504, code: "OPENAI_TIMEOUT" });
  });

  it("preserves request cancellation during an upstream call", async () => {
    const upstream = new AbortController();
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }));
    vi.stubGlobal("fetch", fetchMock);
    const pending = new OpenAICompatibleClient(openaiConfig).chat({
      model: "beam-free",
      temperature: 0,
      messages: [{ role: "user", content: "hi" }],
      signal: upstream.signal,
    });
    upstream.abort();
    await expect(pending).rejects.toBeInstanceOf(RequestAbortedError);
  });
});
