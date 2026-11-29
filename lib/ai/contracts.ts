export type AIProvider = "ollama" | "deepseek" | "openai";

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
}

export interface ProviderToolCall {
  id?: string;
  type?: "function";
  function: {
    name: string;
    arguments: Record<string, unknown> | string;
  };
}

export interface ProviderMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  toolCalls?: ProviderToolCall[];
  toolCallId?: string;
  toolName?: string;
}

export interface ProviderTool {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters: Record<string, unknown>;
  };
}

export interface ProviderChatInput {
  model: string;
  temperature: number;
  messages: ProviderMessage[];
  tools?: ProviderTool[];
  format?: string | Record<string, unknown>;
  maxTokens?: number;
  numCtx?: number;
  think?: boolean;
  signal?: AbortSignal;
}

export interface ProviderChatResult {
  message: ProviderMessage;
  usage: TokenUsage;
}

export interface AIProviderClient {
  readonly provider: AIProvider;
  readonly timeoutMs: number;
  chat(input: ProviderChatInput): Promise<ProviderChatResult>;
  listModels(signal?: AbortSignal): Promise<string[]>;
}

export interface ProviderFactoryOptions {
  timeoutMs?: number;
}
