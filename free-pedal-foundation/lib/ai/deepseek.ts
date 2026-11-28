import "server-only";

import { z } from "zod";
import { ConfigurationError, DeepSeekError } from "@/lib/errors";
import { throwIfAgentAborted } from "@/lib/ai/deadline";
import { DEFAULT_DEEPSEEK_MODEL, isValidModelForProvider } from "@/lib/ai/models";
import type {
  ProviderChatInput,
  ProviderChatResult,
  ProviderMessage,
  ProviderToolCall,
  TokenUsage,
} from "@/lib/ai/contracts";

export interface DeepSeekConfig {
  apiKey: string;
  baseUrl: string;
  defaultModel: string;
  timeoutMs: number;
}

function numberEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) throw new ConfigurationError("DeepSeek");
  return value;
}

export function getDeepSeekConfig(): DeepSeekConfig {
  const config = validateDeepSeekConfig({
    apiKey: process.env.DEEPSEEK_API_KEY?.trim() ?? "",
    baseUrl: process.env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com",
    defaultModel: process.env.DEEPSEEK_MODEL?.trim() || DEFAULT_DEEPSEEK_MODEL,
    timeoutMs: numberEnv("DEEPSEEK_TIMEOUT", 45000, 1000, 120000),
  });
  return config;
}

function validateDeepSeekConfig(config: DeepSeekConfig): DeepSeekConfig {
  const apiKey = config.apiKey.trim();
  if (!apiKey) throw new ConfigurationError("DeepSeek");
  if (!Number.isFinite(config.timeoutMs) || config.timeoutMs < 1000 || config.timeoutMs > 120000) {
    throw new ConfigurationError("DeepSeek");
  }

  let baseUrl: string;
  try {
    const url = new URL(config.baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Protocol");
    if (url.username || url.password || url.search || url.hash) throw new Error("Unsafe URL");
    baseUrl = url.toString().replace(/\/+$/, "");
  } catch {
    throw new ConfigurationError("DeepSeek");
  }

  const defaultModel = config.defaultModel.trim();
  if (!isValidModelForProvider("deepseek", defaultModel)) throw new ConfigurationError("DeepSeek");
  return { apiKey, baseUrl, defaultModel, timeoutMs: config.timeoutMs };
}

const toolCallSchema = z.object({
  id: z.string().min(1),
  type: z.literal("function"),
  function: z.object({
    name: z.string().min(1),
    arguments: z.string(),
  }),
});

const completionSchema = z.object({
  choices: z.array(z.object({
    message: z.object({
      role: z.literal("assistant"),
      content: z.string().nullable(),
      tool_calls: z.array(toolCallSchema).optional(),
    }),
  })).min(1),
  usage: z.object({
    prompt_tokens: z.number().int().nonnegative().optional(),
    completion_tokens: z.number().int().nonnegative().optional(),
  }).optional(),
});

const modelsSchema = z.object({
  data: z.array(z.object({ id: z.string().min(1) })),
});

interface ApiMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
}

export class DeepSeekClient {
  readonly config: DeepSeekConfig;

  constructor(config: Partial<DeepSeekConfig> = {}) {
    const needsDefaults = config.apiKey === undefined
      || config.baseUrl === undefined
      || config.defaultModel === undefined
      || config.timeoutMs === undefined;
    const defaults = needsDefaults ? getDeepSeekConfig() : {};
    this.config = validateDeepSeekConfig({ ...defaults, ...config } as DeepSeekConfig);
  }

  async chat(input: ProviderChatInput): Promise<ProviderChatResult> {
    throwIfAgentAborted(input.signal);
    const payload = {
      model: input.model,
      messages: withJsonInstruction(input.messages, input.format).map(toApiMessage),
      temperature: input.temperature,
      max_tokens: input.maxTokens ?? 1024,
      stream: false,
      thinking: { type: "disabled" },
      ...(input.tools ? { tools: input.tools } : {}),
      ...(input.format ? { response_format: { type: "json_object" } } : {}),
    };

    const json = await this.requestJson("/chat/completions", {
      method: "POST",
      body: JSON.stringify(payload),
    }, input.signal);
    const parsed = completionSchema.safeParse(json);
    if (!parsed.success) throw new DeepSeekError("DeepSeek devolvió una respuesta inválida.", 502, "DEEPSEEK_INVALID_RESPONSE");
    const message = parsed.data.choices[0].message;
    const usage: TokenUsage = {
      promptTokens: parsed.data.usage?.prompt_tokens ?? 0,
      completionTokens: parsed.data.usage?.completion_tokens ?? 0,
    };
    return {
      message: {
        role: "assistant",
        content: message.content ?? "",
        ...(message.tool_calls ? { toolCalls: message.tool_calls.map(mapToolCall) } : {}),
      },
      usage,
    };
  }

  async listModels(signal?: AbortSignal): Promise<string[]> {
    throwIfAgentAborted(signal);
    const parsed = modelsSchema.safeParse(await this.requestJson("/models", { method: "GET" }, signal));
    if (!parsed.success) throw new DeepSeekError("DeepSeek devolvió una lista de modelos inválida.", 502, "DEEPSEEK_INVALID_RESPONSE");
    return parsed.data.data.map((model) => model.id);
  }

  private async requestJson(path: string, init: RequestInit, signal?: AbortSignal): Promise<unknown> {
    const timeout = AbortSignal.timeout(this.config.timeoutMs);
    const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      const response = await fetch(`${this.config.baseUrl}${path}`, {
        ...init,
        signal: deadline,
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
      });
      throwIfAgentAborted(signal);
      if (deadline.aborted) throw timeoutError();
      if (!response.ok) throw mapResponseError(response);
      const json = await response.json();
      throwIfAgentAborted(signal);
      if (deadline.aborted) throw timeoutError();
      return json;
    } catch (error) {
      if (error instanceof DeepSeekError) throw error;
      throwIfAgentAborted(signal);
      if (deadline.aborted) throw timeoutError();
      if (error instanceof SyntaxError) {
        throw new DeepSeekError("DeepSeek devolvió una respuesta no válida.", 502, "DEEPSEEK_INVALID_RESPONSE");
      }
      throw new DeepSeekError("No se pudo conectar con DeepSeek.", 502, "DEEPSEEK_UNAVAILABLE");
    }
  }
}

function timeoutError(): DeepSeekError {
  return new DeepSeekError("DeepSeek tardó demasiado en responder.", 504, "DEEPSEEK_TIMEOUT");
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

function toApiMessage(message: ProviderMessage): ApiMessage {
  if (message.role === "tool") {
    return {
      role: "tool",
      content: message.content,
      tool_call_id: message.toolCallId ?? "",
    };
  }
  return {
    role: message.role,
    content: message.content,
    ...(message.toolCalls ? {
      tool_calls: message.toolCalls.map((call, index) => ({
        id: call.id ?? `deepseek-call-${index + 1}`,
        type: "function" as const,
        function: {
          name: call.function.name,
          arguments: typeof call.function.arguments === "string"
            ? call.function.arguments
            : JSON.stringify(call.function.arguments),
        },
      })),
    } : {}),
  };
}

function mapToolCall(call: z.infer<typeof toolCallSchema>): ProviderToolCall {
  return {
    id: call.id,
    type: call.type,
    function: {
      name: call.function.name,
      arguments: safeParseArguments(call.function.arguments),
    },
  };
}

function safeParseArguments(value: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed !== null && typeof parsed === "object" ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function mapResponseError(response: Response): DeepSeekError {
  if (response.status === 401 || response.status === 403) {
    return new DeepSeekError("DeepSeek rechazó la API key.", 502, "DEEPSEEK_AUTH_FAILED");
  }
  if (response.status === 402) {
    return new DeepSeekError("DeepSeek no tiene saldo disponible.", 503, "DEEPSEEK_BILLING_FAILED");
  }
  if (response.status === 429) {
    const retryAfter = Number(response.headers.get("Retry-After"));
    return new DeepSeekError(
      "DeepSeek está limitando las solicitudes.",
      429,
      "DEEPSEEK_RATE_LIMITED",
      Number.isFinite(retryAfter) && retryAfter > 0 ? { retryAfterSeconds: retryAfter } : undefined,
    );
  }
  if (response.status >= 500) {
    return new DeepSeekError("DeepSeek no está disponible en este momento.", 503, "DEEPSEEK_UNAVAILABLE");
  }
  return new DeepSeekError("DeepSeek rechazó la solicitud.", 502, "DEEPSEEK_INVALID_REQUEST");
}
