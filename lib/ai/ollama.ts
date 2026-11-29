import "server-only";

import { Ollama } from "ollama";
import type { ChatResponse, Message, Options, Tool } from "ollama";
import { ConfigurationError, OllamaError } from "@/lib/errors";
import { throwIfAgentAborted } from "@/lib/ai/deadline";
import type { TokenUsage } from "@/lib/ai/contracts";

export type { TokenUsage } from "@/lib/ai/contracts";

export interface OllamaConfig {
  baseUrl: string;
  timeoutMs: number;
  numCtx: number;
  numPredict: number;
  think: boolean;
  keepAlive: string;
}

function numberEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new ConfigurationError("Ollama");
  }
  return value;
}

export function getOllamaConfig(): OllamaConfig {
  const baseUrl = process.env.OLLAMA_BASE_URL?.trim();
  if (!baseUrl) throw new ConfigurationError("Ollama");
  try {
    const url = new URL(baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Protocol");
  } catch {
    throw new ConfigurationError("Ollama");
  }

  return {
    baseUrl: baseUrl.replace(/\/$/, ""),
    timeoutMs: numberEnv("OLLAMA_TIMEOUT", 45000, 1000, 120000),
    numCtx: numberEnv("OLLAMA_NUM_CTX", 8192, 1024, 131072),
    numPredict: numberEnv("OLLAMA_NUM_PREDICT", 1024, 64, 8192),
    think: process.env.OLLAMA_THINK === "true",
    keepAlive: process.env.OLLAMA_KEEP_ALIVE?.trim() || "5m",
  };
}

export class OllamaClient {
  readonly config: OllamaConfig;

  constructor(config: Partial<OllamaConfig> = {}) {
    this.config = { ...getOllamaConfig(), ...config };
  }

  async chat(input: {
    model: string;
    temperature: number;
    messages: Message[];
    tools?: Tool[];
    format?: string | object;
    think?: boolean;
    options?: Partial<Options>;
    signal?: AbortSignal;
  }): Promise<{ message: Message; usage: TokenUsage }> {
    throwIfAgentAborted(input.signal);
    try {
      const response = await this.createClient(input.signal).chat({
        model: input.model,
        messages: input.messages,
        stream: false,
        think: input.think ?? this.config.think,
        keep_alive: this.config.keepAlive,
        options: {
          num_ctx: this.config.numCtx,
          num_predict: this.config.numPredict,
          ...input.options,
          temperature: input.temperature,
        },
        ...(input.tools ? { tools: input.tools } : {}),
        ...(input.format ? { format: input.format } : {}),
      });
      return {
        message: response.message,
        usage: {
          promptTokens: response.prompt_eval_count ?? 0,
          completionTokens: response.eval_count ?? 0,
        },
      };
    } catch (error) {
      throwIfAgentAborted(input.signal);
      throw error instanceof OllamaError ? error : new OllamaError();
    }
  }

  async listModels(signal?: AbortSignal): Promise<string[]> {
    throwIfAgentAborted(signal);
    try {
      const response = await this.createClient(signal).list();
      return response.models.map((model) => model.name);
    } catch (error) {
      throwIfAgentAborted(signal);
      throw error instanceof OllamaError ? error : new OllamaError("No se pudo consultar Ollama.");
    }
  }

  private createClient(signal?: AbortSignal): Ollama {
    const timeout = AbortSignal.timeout(this.config.timeoutMs);
    const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const deadlineFetch: typeof fetch = (input, init) => {
      const requestSignal = init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline;
      return fetch(input, { ...init, signal: requestSignal });
    };
    return new Ollama({ host: this.config.baseUrl, fetch: deadlineFetch });
  }
}

export function isModelAvailable(model: string, models: string[]): boolean {
  return models.some((name) => name === model || (!model.includes(":") && name.startsWith(`${model}:`)));
}

export type OllamaChatResponse = ChatResponse;
