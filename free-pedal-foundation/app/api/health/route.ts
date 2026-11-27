import { headers } from "next/headers";
import { AppError, ConfigurationError, OllamaError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { requireActiveUser } from "@/lib/auth/dal";
import { getAssistantSettings } from "@/lib/data/conversations";
import { OllamaClient, getOllamaConfig, isModelAvailable } from "@/lib/ai/ollama";

export async function GET() {
  await headers();
  const configured = {
    supabase: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    ollama: Boolean(process.env.OLLAMA_BASE_URL),
  };
  let effectiveModel: string | null = null;
  let assistantEnabled = false;

  try {
    await requireActiveUser();
    const settings = await getAssistantSettings();
    effectiveModel = settings.model;
    assistantEnabled = settings.enabled;

    const config = getOllamaConfig();
    const client = new OllamaClient({ ...config, timeoutMs: Math.min(config.timeoutMs, 3000) });
    const models = await client.listModels();
    const modelAvailable = isModelAvailable(effectiveModel, models);
    return ok({
      status: modelAvailable && assistantEnabled ? "ok" : "degraded",
      configured: { ...configured, ollama: true },
      ollamaReachable: true,
      model: effectiveModel,
      modelAvailable,
      assistantEnabled,
    }, modelAvailable && assistantEnabled ? 200 : 503);
  } catch (error) {
    if (error instanceof ConfigurationError) {
      return ok({
        status: "degraded",
        configured,
        ollamaReachable: false,
        model: effectiveModel,
        modelAvailable: false,
        assistantEnabled,
      }, 503);
    }
    if (error instanceof OllamaError) {
      return ok({
        status: "degraded",
        configured: { ...configured, ollama: true },
        ollamaReachable: false,
        model: effectiveModel,
        modelAvailable: false,
        assistantEnabled,
      }, 503);
    }
    if (error instanceof AppError && error.status === 503) {
      return ok({
        status: "degraded",
        configured,
        authReachable: false,
        ollamaReachable: false,
        model: effectiveModel,
        modelAvailable: false,
        assistantEnabled,
      }, 503);
    }
    return errorResponse(error);
  }
}
