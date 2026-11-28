import "server-only";

import { z } from "zod";
import { ConfigurationError, DeepSeekError, OpenAICompatibleError, OpenAIError } from "@/lib/errors";
import { throwIfAgentAborted } from "@/lib/ai/deadline";
import {
  DEFAULT_DEEPSEEK_MODEL,
  DEFAULT_OPENAI_MODEL,
  isValidModelForProvider,
  providerLabel,
} from "@/lib/ai/models";
import type {
  AIProvider,
  ProviderChatInput,
  ProviderChatResult,
  ProviderMessage,
  ProviderTool,
  ProviderToolCall,
} from "@/lib/ai/contracts";

export type OpenAICompatibleProvider = Extract<AIProvider, "deepseek" | "openai">;

export interface OpenAICompatibleConfig {
  provider: OpenAICompatibleProvider;
  apiKey: string;
  baseUrl: string;
  modelsUrl?: string;
  defaultModel: string;
  timeoutMs: number;
}

const DEEPSEEK_BASE_URL = "https://api.deepseek.com";
const OPENCODE_BASE_URL = "https://opencode.ai/inference/go/openai/v1";

function firstEnv(names: string[]): string | undefined {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return undefined;
}

function numberEnv(names: string[], fallback: number, min: number, max: number, service: string): number {
  const raw = firstEnv(names);
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) throw new ConfigurationError(service);
  return value;
}

export function getOpenAICompatibleConfig(provider: OpenAICompatibleProvider): OpenAICompatibleConfig {
  if (provider === "deepseek") {
    return validateConfig({
      provider,
      apiKey: process.env.DEEPSEEK_API_KEY?.trim() ?? "",
      baseUrl: process.env.DEEPSEEK_BASE_URL?.trim() || DEEPSEEK_BASE_URL,
      modelsUrl: process.env.DEEPSEEK_MODELS_URL?.trim() || undefined,
      defaultModel: process.env.DEEPSEEK_MODEL?.trim() || DEFAULT_DEEPSEEK_MODEL,
      timeoutMs: numberEnv(["DEEPSEEK_TIMEOUT"], 60000, 1000, 600000, "DeepSeek"),
    });
  }

  return validateConfig({
    provider,
    apiKey: firstEnv(["OPENCODE_API_KEY", "OPENAI_API_KEY"]) ?? "",
    baseUrl: firstEnv(["OPENCODE_BASE_URL", "OPENAI_BASE_URL"]) || OPENCODE_BASE_URL,
    modelsUrl: firstEnv(["OPENCODE_MODELS_URL", "OPENAI_MODELS_URL"]),
    defaultModel: firstEnv(["OPENCODE_MODEL", "OPENAI_MODEL"]) || DEFAULT_OPENAI_MODEL,
    timeoutMs: numberEnv(["OPENCODE_TIMEOUT", "OPENAI_TIMEOUT"], 300000, 1000, 600000, "OpenCode"),
  });
}

function validateConfig(config: OpenAICompatibleConfig): OpenAICompatibleConfig {
  const apiKey = config.apiKey.trim();
  if (!apiKey) throw new ConfigurationError(providerLabel(config.provider));
  if (!Number.isFinite(config.timeoutMs) || config.timeoutMs < 1000 || config.timeoutMs > 600000) {
    throw new ConfigurationError(providerLabel(config.provider));
  }

  let baseUrl: string;
  try {
    const url = new URL(config.baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Protocol");
    if (url.username || url.password || url.search || url.hash) throw new Error("Unsafe URL");
    baseUrl = url.toString().replace(/\/+$/, "");
  } catch {
    throw new ConfigurationError(providerLabel(config.provider));
  }

  let modelsUrl: string | undefined;
  if (config.modelsUrl?.trim()) {
    try {
      const url = new URL(config.modelsUrl.trim());
      if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Protocol");
      if (url.username || url.password) throw new Error("Unsafe URL");
      modelsUrl = url.toString();
    } catch {
      throw new ConfigurationError(providerLabel(config.provider));
    }
  }

  const defaultModel = config.defaultModel.trim();
  if (!isValidModelForProvider(config.provider, defaultModel)) {
    throw new ConfigurationError(providerLabel(config.provider));
  }

  return { ...config, apiKey, baseUrl, modelsUrl, defaultModel };
}

const toolCallSchema = z.object({
  id: z.string().min(1).optional(),
  type: z.literal("function").optional(),
  function: z.object({
    name: z.string().min(1),
    arguments: z.string().default("{}"),
  }),
});

const completionSchema = z.object({
  choices: z.array(z.object({
    message: z.object({
      role: z.string().optional(),
      content: z.string().nullable().optional(),
      tool_calls: z.array(toolCallSchema).optional(),
    }),
  })).min(1),
  usage: z.object({
    prompt_tokens: z.number().int().nonnegative().optional(),
    completion_tokens: z.number().int().nonnegative().optional(),
  }).optional(),
});

type ApiToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

type ApiMessage =
  | { role: "system" | "user" | "assistant"; content: string; tool_calls?: ApiToolCall[] }
  | { role: "tool"; content: string; tool_call_id: string };

interface ChatPayload {
  model: string;
  messages: ApiMessage[];
  temperature: number;
  max_tokens: number;
  stream: false;
  tools?: ProviderTool[];
  response_format?: { type: "json_object" };
  reasoning_effort?: "low";
}

export class OpenAICompatibleClient {
  readonly config: OpenAICompatibleConfig;
  private readonly sessionId: string;

  constructor(config: OpenAICompatibleConfig) {
    this.config = validateConfig(config);
    this.sessionId = createSessionId();
  }

  async chat(input: ProviderChatInput): Promise<ProviderChatResult> {
    throwIfAgentAborted(input.signal);
    const messages = toApiMessages(
      withJsonInstruction(input.messages, input.format),
      this.sessionId,
    );
    const basePayload = {
      model: input.model,
      messages,
      temperature: input.temperature,
      max_tokens: input.maxTokens ?? 1024,
      stream: false as const,
    };

    let useTools = Boolean(input.tools);
    let useJsonMode = Boolean(input.format);
    let useReasoningEffort = input.think === false && this.config.provider === "openai";
    let lastError: OpenAICompatibleError | null = null;

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const payload: ChatPayload = {
        ...basePayload,
        ...(useTools ? { tools: input.tools } : {}),
        ...(useJsonMode ? { response_format: { type: "json_object" as const } } : {}),
        ...(useReasoningEffort ? { reasoning_effort: "low" as const } : {}),
      };
      try {
        return await this.complete(payload, input.signal);
      } catch (error) {
        const upstreamStatus = error instanceof OpenAICompatibleError ? error.upstreamStatus : undefined;
        if (!(error instanceof OpenAICompatibleError) || upstreamStatus === undefined || ![400, 404, 422].includes(upstreamStatus)) {
          throw error;
        }
        lastError = error;
        if (useReasoningEffort) {
          useReasoningEffort = false;
          continue;
        }
        if (useJsonMode) {
          useJsonMode = false;
          continue;
        }
        if (useTools) {
          useTools = false;
          continue;
        }
        throw error;
      }
    }

    throw lastError ?? this.providerError("El proveedor rechazó la solicitud.", 502, "INVALID_REQUEST");
  }

  async listModels(signal?: AbortSignal): Promise<string[]> {
    throwIfAgentAborted(signal);
    let lastError: OpenAICompatibleError | null = null;

    for (const url of this.modelUrls()) {
      try {
        return parseModels(
          await this.requestJsonUrl(url, { method: "GET" }, signal),
          this.config.provider,
        );
      } catch (error) {
        if (error instanceof OpenAICompatibleError && error.upstreamStatus === 404) {
          lastError = error;
          continue;
        }
        throw error;
      }
    }

    if (lastError) throw lastError;
    return [];
  }

  private async complete(payload: ChatPayload, signal?: AbortSignal): Promise<ProviderChatResult> {
    const json = await this.requestJsonUrl(
      `${this.config.baseUrl}/chat/completions`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      signal,
    );
    const parsed = completionSchema.safeParse(json);
    if (!parsed.success) {
      throw this.providerError(
        `${providerLabel(this.config.provider)} devolvió una respuesta inválida.`,
        502,
        "INVALID_RESPONSE",
      );
    }

    const message = parsed.data.choices[0].message;
    const toolCalls = message.tool_calls?.map((call, index): ProviderToolCall => ({
      id: call.id ?? `${this.sessionId}-call-${index + 1}`,
      type: "function",
      function: {
        name: call.function.name,
        arguments: safeParseArguments(call.function.arguments),
      },
    }));

    return {
      message: {
        role: "assistant",
        content: message.content ?? "",
        ...(toolCalls?.length ? { toolCalls } : {}),
      },
      usage: {
        promptTokens: parsed.data.usage?.prompt_tokens ?? 0,
        completionTokens: parsed.data.usage?.completion_tokens ?? 0,
      },
    };
  }

  private modelUrls(): string[] {
    if (this.config.modelsUrl) return [this.config.modelsUrl];

    const urls = [`${this.config.baseUrl}/models`];
    const marker = "/openai/v1";
    if (this.config.baseUrl.includes(marker)) {
      urls.push(`${this.config.baseUrl.split(marker)[0].replace(/\/+$/, "")}/v1/models`);
    }
    return [...new Set(urls)];
  }

  private async requestJsonUrl(url: string, init: RequestInit, signal?: AbortSignal): Promise<unknown> {
    const timeout = AbortSignal.timeout(this.config.timeoutMs);
    const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;

    try {
      const response = await fetch(url, {
        ...init,
        signal: deadline,
        headers: {
          ...this.headers(),
          ...(init.headers ?? {}),
        },
      });
      throwIfAgentAborted(signal);
      if (deadline.aborted) throw this.timeoutError();
      if (!response.ok) throw this.mapResponseError(response);
      const json = await response.json();
      throwIfAgentAborted(signal);
      if (deadline.aborted) throw this.timeoutError();
      return json;
    } catch (error) {
      if (error instanceof OpenAICompatibleError) throw error;
      throwIfAgentAborted(signal);
      if (deadline.aborted) throw this.timeoutError();
      if (error instanceof SyntaxError) {
        throw this.providerError(
          `${providerLabel(this.config.provider)} devolvió una respuesta no válida.`,
          502,
          "INVALID_RESPONSE",
        );
      }
      throw this.providerError(
        `No se pudo conectar con ${providerLabel(this.config.provider)}.`,
        502,
        "UNAVAILABLE",
      );
    }
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.config.apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "free-pedal-agent/1.0",
      "x-opencode-session": this.sessionId,
    };
  }

  private mapResponseError(response: Response): OpenAICompatibleError {
    const label = providerLabel(this.config.provider);
    if (response.status === 401 || response.status === 403) {
      return this.providerError(`${label} rechazó la API key.`, 502, "AUTH_FAILED", undefined, response.status);
    }
    if (response.status === 402) {
      return this.providerError(`${label} no tiene saldo disponible.`, 503, "BILLING_FAILED", undefined, response.status);
    }
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("Retry-After"));
      return this.providerError(
        `${label} está limitando las solicitudes.`,
        429,
        "RATE_LIMITED",
        Number.isFinite(retryAfter) && retryAfter > 0 ? { retryAfterSeconds: retryAfter } : undefined,
        response.status,
      );
    }
    if (response.status >= 500) {
      return this.providerError(`${label} no está disponible en este momento.`, 503, "UNAVAILABLE", undefined, response.status);
    }
    return this.providerError(`${label} rechazó la solicitud.`, 502, "INVALID_REQUEST", undefined, response.status);
  }

  private timeoutError(): OpenAICompatibleError {
    return this.providerError(
      `${providerLabel(this.config.provider)} tardó demasiado en responder.`,
      504,
      "TIMEOUT",
    );
  }

  private providerError(
    message: string,
    status: number,
    suffix: string,
    details?: unknown,
    upstreamStatus?: number,
  ): OpenAICompatibleError {
    const prefix = this.config.provider === "deepseek" ? "DEEPSEEK" : "OPENAI";
    const code = `${prefix}_${suffix}`;
    return this.config.provider === "deepseek"
      ? new DeepSeekError(message, status, code, details, upstreamStatus)
      : new OpenAIError(message, status, code, details, upstreamStatus);
  }
}

function createSessionId(): string {
  const random = globalThis.crypto?.randomUUID?.().replace(/-/g, "")
    ?? Math.random().toString(36).slice(2);
  return `ses_${random}`;
}

const JSON_INSTRUCTION = "Respond only with a valid JSON object matching the requested schema.";

function withJsonInstruction(messages: ProviderMessage[], format: unknown): ProviderMessage[] {
  if (!format) return messages;
  const hasSchema = typeof format === "object" && format !== null;
  const instruction = hasSchema ? `${JSON_INSTRUCTION} Schema: ${JSON.stringify(format)}` : JSON_INSTRUCTION;
  const alreadyPresent = messages.some((message) => message.role === "system" && (
    message.content === instruction || (!hasSchema && /\bJSON\b/i.test(message.content))
  ));
  if (alreadyPresent) return messages;
  return [{ role: "system", content: instruction }, ...messages];
}

function toApiMessages(messages: ProviderMessage[], sessionId: string): ApiMessage[] {
  const converted: ApiMessage[] = [];
  const pendingToolIds: Map<string, string[]> = new Map();

  messages.forEach((message, index) => {
    if (message.role === "assistant" && message.toolCalls?.length) {
      const toolCalls = message.toolCalls.map((call, callIndex): ApiToolCall => {
        const id = call.id ?? `${sessionId}-call-${index + 1}-${callIndex + 1}`;
        const name = call.function.name;
        const argumentsValue = typeof call.function.arguments === "string"
          ? call.function.arguments
          : JSON.stringify(call.function.arguments);
        const ids = pendingToolIds.get(name) ?? [];
        ids.push(id);
        pendingToolIds.set(name, ids);
        return {
          id,
          type: "function",
          function: { name, arguments: argumentsValue },
        };
      });
      converted.push({ role: "assistant", content: message.content || "", tool_calls: toolCalls });
      return;
    }

    if (message.role === "tool") {
      const name = message.toolName ?? "";
      let toolCallId = message.toolCallId;
      if (!toolCallId) {
        const ids = pendingToolIds.get(name) ?? [];
        toolCallId = ids.shift() ?? `${sessionId}-tool-${index + 1}`;
      }
      converted.push({ role: "tool", content: message.content || "", tool_call_id: toolCallId });
      return;
    }

    converted.push({ role: message.role, content: message.content || "" });
  });

  return converted;
}

function parseModels(value: unknown, provider: OpenAICompatibleProvider): string[] {
  const entries = Array.isArray(value)
    ? value
    : value !== null && typeof value === "object" && Array.isArray((value as { data?: unknown }).data)
      ? (value as { data: unknown[] }).data
      : null;

  if (!entries) {
    throw provider === "deepseek"
      ? new DeepSeekError("DeepSeek devolvió una lista de modelos inválida.", 502, "DEEPSEEK_INVALID_RESPONSE")
      : new OpenAIError("El proveedor devolvió una lista de modelos inválida.", 502, "OPENAI_INVALID_RESPONSE");
  }

  return entries.flatMap((entry) => {
    if (typeof entry === "string") return [entry];
    if (entry !== null && typeof entry === "object" && typeof (entry as { id?: unknown }).id === "string") {
      return [(entry as { id: string }).id];
    }
    return [];
  });
}

function safeParseArguments(value: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed !== null && typeof parsed === "object" ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}
