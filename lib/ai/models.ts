import type { AIProvider } from "@/lib/ai/contracts";

export const DEFAULT_OLLAMA_MODEL = "llama3.1";
export const DEFAULT_DEEPSEEK_MODEL = "deepseek-flash";
export const DEFAULT_OPENAI_MODEL = "beam-free";

export function defaultModelForProvider(provider: AIProvider): string {
  if (provider === "deepseek") return DEFAULT_DEEPSEEK_MODEL;
  if (provider === "openai") return DEFAULT_OPENAI_MODEL;
  return DEFAULT_OLLAMA_MODEL;
}

export function providerLabel(provider: AIProvider): string {
  if (provider === "deepseek") return "DeepSeek";
  if (provider === "openai") return "OpenCode / OpenAI-compatible";
  return "Ollama";
}

export function isValidModelForProvider(_provider: AIProvider, model: string): boolean {
  const normalized = model.trim();
  if (normalized.length < 1 || normalized.length > 80) return false;
  return !/\s/.test(normalized);
}
