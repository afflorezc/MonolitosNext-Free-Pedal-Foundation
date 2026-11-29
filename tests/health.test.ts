import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  headers: vi.fn(),
  requireActiveUser: vi.fn(),
  getAssistantSettings: vi.fn(),
  createAIProvider: vi.fn(),
  isModelAvailable: vi.fn(),
  listModels: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: mocks.headers }));
vi.mock("@/lib/auth/dal", () => ({ requireActiveUser: mocks.requireActiveUser }));
vi.mock("@/lib/data/conversations", () => ({ getAssistantSettings: mocks.getAssistantSettings }));
vi.mock("@/lib/ai/provider", () => ({
  createAIProvider: mocks.createAIProvider,
  isModelAvailable: mocks.isModelAvailable,
}));

import { GET } from "@/app/api/health/route";
import { ConfigurationError, DeepSeekError, OllamaError, OpenAIError } from "@/lib/errors";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://supabase.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-test");
  vi.stubEnv("OLLAMA_BASE_URL", "http://localhost:11434");
  vi.stubEnv("DEEPSEEK_API_KEY", "sk-test-only");
  vi.stubEnv("OPENCODE_API_KEY", "oc-test-only");
  mocks.headers.mockResolvedValue(new Headers());
  mocks.requireActiveUser.mockResolvedValue({ id: "user-1" });
  mocks.getAssistantSettings.mockResolvedValue({ provider: "ollama", model: "llama3.1", enabled: true });
  mocks.createAIProvider.mockReturnValue({ provider: "ollama", timeoutMs: 3000, listModels: mocks.listModels });
  mocks.listModels.mockResolvedValue(["llama3.1:latest"]);
  mocks.isModelAvailable.mockReturnValue(true);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/health", () => {
  it("validates the effective Ollama provider and model", async () => {
    const response = await GET();
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(mocks.createAIProvider).toHaveBeenCalledWith(
      { provider: "ollama", model: "llama3.1", enabled: true },
      { timeoutMs: 3000 },
    );
    expect(payload).toMatchObject({
      status: "ok",
      provider: "ollama",
      ollamaReachable: true,
      deepseekReachable: false,
      model: "llama3.1",
      modelAvailable: true,
    });
  });

  it("returns DeepSeek provider info without exposing the API key", async () => {
    mocks.getAssistantSettings.mockResolvedValue({ provider: "deepseek", model: "deepseek-flash", enabled: true });
    mocks.createAIProvider.mockReturnValue({ provider: "deepseek", timeoutMs: 3000, listModels: mocks.listModels });
    mocks.listModels.mockResolvedValue(["deepseek-flash"]);
    const response = await GET();
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(payload).toMatchObject({ provider: "deepseek", deepseekReachable: true, ollamaReachable: false, openaiReachable: false, model: "deepseek-flash" });
    expect(JSON.stringify(payload)).not.toContain("sk-test-only");
  });

  it("returns OpenCode provider info without exposing the API key", async () => {
    mocks.getAssistantSettings.mockResolvedValue({ provider: "openai", model: "beam-free", enabled: true });
    mocks.createAIProvider.mockReturnValue({ provider: "openai", timeoutMs: 3000, listModels: mocks.listModels });
    mocks.listModels.mockResolvedValue(["beam-free"]);
    const response = await GET();
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(payload).toMatchObject({ provider: "openai", openaiReachable: true, ollamaReachable: false, deepseekReachable: false, model: "beam-free" });
    expect(JSON.stringify(payload)).not.toContain("oc-test-only");
  });

  it("returns degraded when the effective model is unavailable", async () => {
    mocks.isModelAvailable.mockReturnValue(false);
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ status: "degraded", provider: "ollama", ollamaReachable: true, modelAvailable: false });
  });

  it("returns degraded for missing provider configuration", async () => {
    mocks.getAssistantSettings.mockResolvedValue({ provider: "deepseek", model: "deepseek-flash", enabled: true });
    mocks.createAIProvider.mockImplementation(() => { throw new ConfigurationError("DeepSeek"); });
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ status: "degraded", provider: "deepseek", deepseekReachable: false, modelAvailable: false });
  });

  it.each([
    ["ollama", new OllamaError(), "llama3.1"],
    ["deepseek", new DeepSeekError("safe", 503, "DEEPSEEK_UNAVAILABLE"), "deepseek-flash"],
    ["openai", new OpenAIError("safe", 503, "OPENAI_UNAVAILABLE"), "beam-free"],
  ])("returns degraded when the %s provider is unreachable", async (provider, error, model) => {
    mocks.getAssistantSettings.mockResolvedValue({ provider, model, enabled: true });
    mocks.listModels.mockRejectedValue(error);
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ status: "degraded", provider, modelAvailable: false });
  });
});
