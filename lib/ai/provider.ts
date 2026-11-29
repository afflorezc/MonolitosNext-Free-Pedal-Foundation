import { OllamaClient } from "@/lib/ai/ollama";
import {
  OpenAICompatibleClient,
  getOpenAICompatibleConfig,
} from "@/lib/ai/openai-compatible";
import type {
  AIProvider,
  AIProviderClient,
  ProviderChatInput,
  ProviderChatResult,
  ProviderFactoryOptions,
  ProviderMessage,
} from "@/lib/ai/contracts";
import type { AssistantSettings } from "@/lib/types";

export type {
  AIProvider,
  AIProviderClient,
  ProviderChatInput,
  ProviderChatResult,
  ProviderFactoryOptions,
  ProviderMessage,
  ProviderTool,
  ProviderToolCall,
  TokenUsage,
} from "@/lib/ai/contracts";

class OllamaProvider implements AIProviderClient {
  readonly provider = "ollama" as const;

  constructor(private readonly client: OllamaClient) {}

  get timeoutMs(): number {
    return this.client.config.timeoutMs;
  }

  async chat(input: ProviderChatInput): Promise<ProviderChatResult> {
    const response = await this.client.chat({
      model: input.model,
      temperature: input.temperature,
      messages: input.messages.map(toOllamaMessage),
      tools: input.tools,
      format: input.format,
      think: input.think,
      options: {
        ...(input.maxTokens !== undefined ? { num_predict: input.maxTokens } : {}),
        ...(input.numCtx !== undefined ? { num_ctx: input.numCtx } : {}),
      },
      signal: input.signal,
    });

    return {
      message: {
        role: response.message.role as ProviderMessage["role"],
        content: response.message.content,
        ...(response.message.tool_calls ? {
          toolCalls: response.message.tool_calls.map((call, index) => ({
            id: `ollama-${index + 1}`,
            type: "function" as const,
            function: {
              name: call.function.name,
              arguments: call.function.arguments,
            },
          })),
        } : {}),
      },
      usage: response.usage,
    };
  }

  listModels(signal?: AbortSignal): Promise<string[]> {
    return this.client.listModels(signal);
  }
}

class OpenAICompatibleProvider implements AIProviderClient {
  readonly provider: "deepseek" | "openai";

  constructor(private readonly client: OpenAICompatibleClient) {
    this.provider = client.config.provider;
  }

  get timeoutMs(): number {
    return this.client.config.timeoutMs;
  }

  chat(input: ProviderChatInput): Promise<ProviderChatResult> {
    return this.client.chat(input);
  }

  listModels(signal?: AbortSignal): Promise<string[]> {
    return this.client.listModels(signal);
  }
}

export function createAIProvider(
  settings: Pick<AssistantSettings, "provider" | "model">,
  options: ProviderFactoryOptions = {},
): AIProviderClient {
  if (settings.provider === "deepseek" || settings.provider === "openai") {
    const config = getOpenAICompatibleConfig(settings.provider);
    return new OpenAICompatibleProvider(new OpenAICompatibleClient({
      ...config,
      ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    }));
  }
  const config = options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs };
  return new OllamaProvider(new OllamaClient(config));
}

export function isModelAvailable(model: string, models: string[], provider?: AIProvider): boolean {
  if (provider === "deepseek" || provider === "openai") return models.includes(model);
  return models.some((name) => name === model || (!model.includes(":") && name.startsWith(`${model}:`)));
}

function toOllamaMessage(message: ProviderMessage) {
  if (message.role === "tool") {
    return {
      role: "tool" as const,
      content: message.content,
      tool_name: message.toolName ?? "",
    };
  }
  return {
    role: message.role,
    content: message.content,
    ...(message.toolCalls ? {
      tool_calls: message.toolCalls.map((call) => ({
        function: {
          name: call.function.name,
          arguments: typeof call.function.arguments === "string"
            ? safeParseArguments(call.function.arguments)
            : call.function.arguments,
        },
      })),
    } : {}),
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
