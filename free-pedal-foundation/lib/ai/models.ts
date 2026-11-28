import type { AIProvider } from "@/lib/ai/contracts";

export const DEFAULT_OLLAMA_MODEL = "llama3.1";
export const DEFAULT_DEEPSEEK_MODEL = "deepseek-flash";

const DEEPSEEK_MODEL_PATTERN = /^deepseek-[a-z0-9][a-z0-9._-]*$/;

export function defaultModelForProvider(provider: AIProvider): string {
  return provider === "deepseek" ? DEFAULT_DEEPSEEK_MODEL : DEFAULT_OLLAMA_MODEL;
}

export function isValidModelForProvider(provider: AIProvider, model: string): boolean {
  const normalized = model.trim();
  if (normalized.length < 1 || normalized.length > 80) return false;
  return provider !== "deepseek" || DEEPSEEK_MODEL_PATTERN.test(normalized);
}
