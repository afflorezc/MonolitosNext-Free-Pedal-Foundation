import { headers } from "next/headers";
import { AppError, ConfigurationError, OllamaError, OpenAICompatibleError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { requireActiveUser } from "@/lib/auth/dal";
import { getAssistantSettings } from "@/lib/data/conversations";
import { createAIProvider, isModelAvailable } from "@/lib/ai/provider";
import type { AIProvider } from "@/lib/ai/contracts";

export async function GET() {
  await headers();
  const configured = {
    supabase: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    ollama: Boolean(process.env.OLLAMA_BASE_URL),
    deepseek: Boolean(process.env.DEEPSEEK_API_KEY?.trim()),
    openai: Boolean(process.env.OPENCODE_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim()),
  };
  let provider: AIProvider | null = null;
  let effectiveModel: string | null = null;
  let assistantEnabled = false;

  try {
    await requireActiveUser();
    const settings = await getAssistantSettings();
    provider = settings.provider;
    effectiveModel = settings.model;
    assistantEnabled = settings.enabled;

    const client = createAIProvider(settings, { timeoutMs: 3000 });
    const models = await client.listModels();
    const modelAvailable = isModelAvailable(effectiveModel, models, provider);
    const healthy = modelAvailable && assistantEnabled;
    return ok({
      status: healthy ? "ok" : "degraded",
      configured: { ...configured, [provider]: true },
      provider,
      ollamaReachable: provider === "ollama",
      deepseekReachable: provider === "deepseek",
      openaiReachable: provider === "openai",
      model: effectiveModel,
      modelAvailable,
      assistantEnabled,
    }, healthy ? 200 : 503);
  } catch (error) {
    if (error instanceof ConfigurationError) {
      return ok({
        status: "degraded",
        configured,
        provider,
        ollamaReachable: false,
        deepseekReachable: false,
        openaiReachable: false,
        model: effectiveModel,
        modelAvailable: false,
        assistantEnabled,
      }, 503);
    }
    if (error instanceof OllamaError || error instanceof OpenAICompatibleError) {
      return ok({
        status: "degraded",
        configured: { ...configured, ...(provider ? { [provider]: true } : {}) },
        provider,
        ollamaReachable: false,
        deepseekReachable: false,
        openaiReachable: false,
        model: effectiveModel,
        modelAvailable: false,
        assistantEnabled,
      }, 503);
    }
    if (error instanceof AppError && error.status === 503) {
      return ok({
        status: "degraded",
        configured,
        provider,
        authReachable: false,
        ollamaReachable: false,
        deepseekReachable: false,
        openaiReachable: false,
        model: effectiveModel,
        modelAvailable: false,
        assistantEnabled,
      }, 503);
    }
    return errorResponse(error);
  }
}
