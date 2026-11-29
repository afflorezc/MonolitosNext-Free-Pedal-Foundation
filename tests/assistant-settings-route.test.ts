import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getAssistantSettings: vi.fn(),
  createAIProvider: vi.fn(),
  isModelAvailable: vi.fn(),
  listModels: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/lib/auth/dal", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/data/conversations", () => ({
  getAssistantSettings: mocks.getAssistantSettings,
  mapSettings: (row: Record<string, unknown>) => row,
}));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc: mocks.rpc }) }));
vi.mock("@/lib/ai/provider", () => ({
  createAIProvider: mocks.createAIProvider,
  isModelAvailable: mocks.isModelAvailable,
}));

import { PUT } from "@/app/api/admin/assistant/route";
import { DeepSeekError } from "@/lib/errors";

const input = {
  provider: "ollama",
  model: "llama3.1",
  temperature: 0.2,
  numPredict: 700,
  numCtx: 8192,
  systemPrompt: "System prompt",
  scopePrompt: "Scope prompt",
  summaryPrompt: null,
  scopeCheck: true,
  enabled: true,
};

function request(body: Record<string, unknown>) {
  return new Request("http://localhost/api/admin/assistant", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdmin.mockResolvedValue({ id: "admin-1" });
  mocks.getAssistantSettings.mockResolvedValue({ provider: "ollama", model: "llama3.1" });
  mocks.createAIProvider.mockReturnValue({ listModels: mocks.listModels });
  mocks.listModels.mockResolvedValue(["llama3.1:latest", "deepseek-flash", "beam-free"]);
  mocks.isModelAvailable.mockReturnValue(true);
  mocks.rpc.mockResolvedValue({ data: { id: 1, ...input }, error: null });
});

describe("PUT /api/admin/assistant", () => {
  it("keeps unchanged Ollama settings on the existing validation path", async () => {
    const response = await PUT(request(input));
    expect(response.status).toBe(200);
    expect(mocks.createAIProvider).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledWith("admin_update_assistant_settings_rpc", expect.objectContaining({
      p_values: expect.objectContaining({ provider: "ollama", model: "llama3.1" }),
    }));
  });

  it("validates a provider switch against DeepSeek and persists the provider", async () => {
    const response = await PUT(request({ ...input, provider: "deepseek", model: "deepseek-flash" }));
    expect(response.status).toBe(200);
    expect(mocks.createAIProvider).toHaveBeenCalledWith({ provider: "deepseek", model: "deepseek-flash" });
    expect(mocks.isModelAvailable).toHaveBeenCalledWith("deepseek-flash", ["llama3.1:latest", "deepseek-flash", "beam-free"], "deepseek");
    expect(mocks.rpc).toHaveBeenCalledWith("admin_update_assistant_settings_rpc", expect.objectContaining({
      p_values: expect.objectContaining({ provider: "deepseek", model: "deepseek-flash" }),
    }));
  });

  it("rejects a model that is unavailable for the selected provider", async () => {
    mocks.isModelAvailable.mockReturnValue(false);
    const response = await PUT(request({ ...input, provider: "deepseek", model: "deepseek-flash" }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "INVALID_ASSISTANT_MODEL" } });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("validates an OpenCode model against the OpenAI-compatible provider", async () => {
    const response = await PUT(request({ ...input, provider: "openai", model: "beam-free" }));
    expect(response.status).toBe(200);
    expect(mocks.createAIProvider).toHaveBeenCalledWith({ provider: "openai", model: "beam-free" });
    expect(mocks.isModelAvailable).toHaveBeenCalledWith("beam-free", ["llama3.1:latest", "deepseek-flash", "beam-free"], "openai");
    expect(mocks.rpc).toHaveBeenCalledWith("admin_update_assistant_settings_rpc", expect.objectContaining({
      p_values: expect.objectContaining({ provider: "openai", model: "beam-free" }),
    }));
  });

  it("accepts arbitrary OpenAI-compatible model IDs at the schema boundary", async () => {
    const response = await PUT(request({ ...input, provider: "deepseek", model: "custom-model" }));
    expect(response.status).toBe(200);
    expect(mocks.createAIProvider).toHaveBeenCalledWith({ provider: "deepseek", model: "custom-model" });
  });

  it("returns safe typed DeepSeek configuration errors", async () => {
    mocks.listModels.mockRejectedValue(new DeepSeekError("DeepSeek rechazó la API key.", 502, "DEEPSEEK_AUTH_FAILED"));
    const response = await PUT(request({ ...input, provider: "deepseek", model: "deepseek-flash" }));
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ error: { code: "DEEPSEEK_AUTH_FAILED" } });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
