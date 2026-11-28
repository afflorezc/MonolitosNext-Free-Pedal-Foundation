import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { DeepSeekClient, getDeepSeekConfig } from "@/lib/ai/deepseek";
import { ConfigurationError, DeepSeekError, RequestAbortedError } from "@/lib/errors";

const config = {
  apiKey: "sk-test-only",
  baseUrl: "https://deepseek.test",
  defaultModel: "deepseek-flash",
  timeoutMs: 45000,
};

function completion(content = '{"ok":true}') {
  return {
    choices: [{ message: { role: "assistant", content } }],
    usage: { prompt_tokens: 12, completion_tokens: 4 },
  };
}

beforeEach(() => {
  vi.stubEnv("DEEPSEEK_API_KEY", "sk-test-only");
  vi.stubEnv("DEEPSEEK_BASE_URL", "https://deepseek.test");
  vi.stubEnv("DEEPSEEK_MODEL", "deepseek-flash");
  vi.stubEnv("DEEPSEEK_TIMEOUT", "45000");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("DeepSeek configuration", () => {
  it("requires a server-side API key without exposing it", () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "");
    expect(() => getDeepSeekConfig()).toThrow(ConfigurationError);
  });

  it("rejects unsafe base URLs and invalid model IDs", () => {
    vi.stubEnv("DEEPSEEK_BASE_URL", "https://user:password@deepseek.test");
    expect(() => getDeepSeekConfig()).toThrow(ConfigurationError);
    vi.stubEnv("DEEPSEEK_BASE_URL", "https://deepseek.test");
    vi.stubEnv("DEEPSEEK_MODEL", "llama3.1");
    expect(() => getDeepSeekConfig()).toThrow(ConfigurationError);
  });
});

describe("DeepSeek client", () => {
  it("sends shared chat input and maps content, tool calls, and usage", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
      choices: [{
        message: {
          role: "assistant",
          content: null,
          tool_calls: [{
            id: "call-1",
            type: "function",
            function: { name: "calculate_tss", arguments: '{"durationMinutes":60,"ftpWatts":250,"intensityPct":75}' },
          }],
        },
      }],
      usage: { prompt_tokens: 30, completion_tokens: 8 },
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = new DeepSeekClient(config);
    const result = await client.chat({
      model: "deepseek-flash",
      temperature: 0.2,
      messages: [
        { role: "assistant", content: "", toolCalls: [{ id: "call-1", function: { name: "calculate_tss", arguments: { durationMinutes: 60 } } }] },
        { role: "tool", toolName: "calculate_tss", toolCallId: "call-1", content: '{"tss":50}' },
      ],
      tools: [{ type: "function", function: { name: "calculate_tss", parameters: { type: "object" } } }],
      format: { type: "object" },
      maxTokens: 321,
    });

    expect(fetchMock).toHaveBeenCalledWith("https://deepseek.test/chat/completions", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ Authorization: "Bearer sk-test-only" }),
    }));
    const payload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(payload).toMatchObject({
      model: "deepseek-flash",
      temperature: 0.2,
      max_tokens: 321,
      stream: false,
      thinking: { type: "disabled" },
      response_format: { type: "json_object" },
    });
    expect(payload.messages[0]).toEqual({
      role: "system",
      content: 'Respond only with a valid JSON object matching the requested schema. Schema: {"type":"object"}',
    });
    expect(payload.messages[1].tool_calls[0]).toEqual({
      id: "call-1",
      type: "function",
      function: { name: "calculate_tss", arguments: '{"durationMinutes":60}' },
    });
    expect(payload.messages[2]).toEqual({ role: "tool", tool_call_id: "call-1", content: '{"tss":50}' });
    expect(result).toEqual({
      message: {
        role: "assistant",
        content: "",
        toolCalls: [{
          id: "call-1",
          type: "function",
          function: { name: "calculate_tss", arguments: { durationMinutes: 60, ftpWatts: 250, intensityPct: 75 } },
        }],
      },
      usage: { promptTokens: 30, completionTokens: 8 },
    });
  });

  it("uses JSON response mode for structured output", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(completion()), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await new DeepSeekClient(config).chat({
      model: "deepseek-flash",
      temperature: 0,
      messages: [{ role: "user", content: "Return JSON" }],
      format: { type: "object" },
      maxTokens: 100,
    });
    const payload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(payload.response_format).toEqual({ type: "json_object" });
    expect(payload.stream).toBe(false);
    expect(payload.messages[0]).toEqual({
      role: "system",
      content: 'Respond only with a valid JSON object matching the requested schema. Schema: {"type":"object"}',
    });
  });

  it("includes an object schema even when another system message mentions JSON", async () => {
    const format = { type: "object", properties: { in_scope: { type: "boolean" } }, required: ["in_scope"] };
    const instruction = `Respond only with a valid JSON object matching the requested schema. Schema: ${JSON.stringify(format)}`;
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(completion()), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = new DeepSeekClient(config);
    await client.chat({
      model: "deepseek-flash",
      temperature: 0,
      messages: [{ role: "system", content: "Return JSON" }, { role: "user", content: "Classify" }],
      format,
    });
    const firstPayload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(firstPayload.messages).toEqual([
      { role: "system", content: instruction },
      { role: "system", content: "Return JSON" },
      { role: "user", content: "Classify" },
    ]);

    await client.chat({
      model: "deepseek-flash",
      temperature: 0,
      messages: [{ role: "system", content: instruction }, { role: "user", content: "Classify" }],
      format,
    });
    const secondPayload = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(secondPayload.messages).toEqual([
      { role: "system", content: instruction },
      { role: "user", content: "Classify" },
    ]);
  });

  it("keeps the generic JSON instruction for string formats", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(completion()), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await new DeepSeekClient(config).chat({
      model: "deepseek-flash",
      temperature: 0,
      messages: [{ role: "user", content: "Classify" }],
      format: "json",
    });
    const payload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(payload.messages[0]).toEqual({
      role: "system",
      content: "Respond only with a valid JSON object matching the requested schema.",
    });
  });

  it("does not add a JSON instruction in plain text mode", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(completion("Plain text answer")), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await new DeepSeekClient(config).chat({
      model: "deepseek-flash",
      temperature: 0.2,
      messages: [{ role: "user", content: "Explain TSS" }],
      maxTokens: 100,
    });
    const payload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(payload.response_format).toBeUndefined();
    expect(payload.messages).toEqual([{ role: "user", content: "Explain TSS" }]);
  });

  it("lists model IDs for provider-aware validation", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ data: [{ id: "deepseek-flash" }, { id: "deepseek-v4-pro" }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(new DeepSeekClient(config).listModels()).resolves.toEqual(["deepseek-flash", "deepseek-v4-pro"]);
    expect(fetchMock.mock.calls[0][0]).toBe("https://deepseek.test/models");
  });

  it.each([
    [401, 502, "DEEPSEEK_AUTH_FAILED"],
    [403, 502, "DEEPSEEK_AUTH_FAILED"],
    [429, 429, "DEEPSEEK_RATE_LIMITED"],
    [500, 503, "DEEPSEEK_UNAVAILABLE"],
    [503, 503, "DEEPSEEK_UNAVAILABLE"],
  ])("maps HTTP %i to a safe typed error", async (status, expectedStatus, code) => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ error: { message: "upstream secret" } }), {
      status,
      headers: status === 429 ? { "Retry-After": "2" } : undefined,
    }));
    vi.stubGlobal("fetch", fetchMock);
    const error = await new DeepSeekClient(config).chat({
      model: "deepseek-flash",
      temperature: 0,
      messages: [{ role: "user", content: "hi" }],
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DeepSeekError);
    expect(error).toMatchObject({ status: expectedStatus, code });
    expect((error as Error).message).not.toContain("upstream secret");
    expect((error as Error).message).not.toContain(config.apiKey);
    if (status === 429) expect(error).toMatchObject({ details: { retryAfterSeconds: 2 } });
  });

  it("rejects malformed success payloads", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ choices: [] }), { status: 200 })));
    await expect(new DeepSeekClient(config).chat({
      model: "deepseek-flash",
      temperature: 0,
      messages: [{ role: "user", content: "hi" }],
    })).rejects.toMatchObject({ code: "DEEPSEEK_INVALID_RESPONSE" });
  });

  it("does not fetch when the request is already cancelled", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    controller.abort();
    await expect(new DeepSeekClient(config).chat({
      model: "deepseek-flash",
      temperature: 0,
      messages: [{ role: "user", content: "hi" }],
      signal: controller.signal,
    })).rejects.toBeInstanceOf(RequestAbortedError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps an upstream deadline abort to DEEPSEEK_TIMEOUT", async () => {
    const timeout = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeout.signal);
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }));
    vi.stubGlobal("fetch", fetchMock);
    const pending = new DeepSeekClient(config).chat({
      model: "deepseek-flash",
      temperature: 0,
      messages: [{ role: "user", content: "hi" }],
    });
    timeout.abort();
    await expect(pending).rejects.toMatchObject({ status: 504, code: "DEEPSEEK_TIMEOUT" });
  });

  it("preserves request cancellation during an upstream call", async () => {
    const upstream = new AbortController();
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }));
    vi.stubGlobal("fetch", fetchMock);
    const pending = new DeepSeekClient(config).chat({
      model: "deepseek-flash",
      temperature: 0,
      messages: [{ role: "user", content: "hi" }],
      signal: upstream.signal,
    });
    upstream.abort();
    await expect(pending).rejects.toBeInstanceOf(RequestAbortedError);
  });
});
