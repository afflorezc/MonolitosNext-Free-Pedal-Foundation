import { AppError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { requireAdmin } from "@/lib/auth/dal";
import { getAssistantSettings, mapSettings } from "@/lib/data/conversations";
import { createServiceClient } from "@/lib/supabase/service";
import type { Database } from "@/lib/supabase/types";
import { createAIProvider, isModelAvailable } from "@/lib/ai/provider";
import { assistantSettingsUpdateSchema } from "@/lib/validation/schemas";

type SettingsRow = Database["public"]["Tables"]["assistant_settings"]["Row"];

export async function GET() {
  try {
    await requireAdmin();
    return ok({ settings: await getAssistantSettings() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const admin = await requireAdmin();
    const input = await readJson(request, assistantSettingsUpdateSchema);
    const current = await getAssistantSettings();
    if (input.model !== current.model || input.provider !== current.provider) {
      const client = createAIProvider({ provider: input.provider, model: input.model });
      const models = await client.listModels();
      if (!isModelAvailable(input.model, models, input.provider)) {
        const providerName = input.provider === "deepseek" ? "DeepSeek" : "Ollama";
        throw new AppError(`El modelo '${input.model}' no está disponible en ${providerName}.`, 400, "INVALID_ASSISTANT_MODEL");
      }
    }
    const service = createServiceClient();
    const { data, error } = await service.rpc("admin_update_assistant_settings_rpc", {
      p_admin_id: admin.id,
      p_values: {
        provider: input.provider,
        model: input.model,
        temperature: input.temperature,
        num_predict: input.numPredict,
        num_ctx: input.numCtx,
        system_prompt: input.systemPrompt,
        scope_prompt: input.scopePrompt,
        summary_prompt: input.summaryPrompt ?? null,
        scope_check: input.scopeCheck,
        enabled: input.enabled,
      },
      p_details: { changes: input },
    });
    if (error || !data) throw new AppError("No se pudo actualizar la configuración.", 500, "DATABASE_ERROR");
    return ok({ settings: mapSettings(data as SettingsRow) });
  } catch (caught) {
    return errorResponse(caught);
  }
}
