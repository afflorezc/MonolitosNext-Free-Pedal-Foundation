import type { Message } from "ollama";
import { OllamaError } from "@/lib/errors";
import { OllamaClient } from "@/lib/ai/ollama";
import type { TokenUsage } from "@/lib/ai/ollama";
import {
  DISCLAIMER,
  FOLLOW_UP_QUESTIONS,
  REFUSAL_ANSWER,
  REFUSAL_DISCLAIMER,
  SCOPE_SYSTEM,
} from "@/lib/ai/prompts";
import {
  SCOPE_JSON_SCHEMA,
  agentResponseSchema,
  scopeSchema,
} from "@/lib/ai/schemas";
import type { AgentResponse, ScopeClassification } from "@/lib/ai/schemas";
import { TOOL_SPECS, executeTool } from "@/lib/ai/tools";
import { cleanAnswer, extractJson } from "@/lib/ai/json";
import { ModelCallBudget } from "@/lib/ai/budget";
import { throwIfAgentAborted } from "@/lib/ai/deadline";
import { buildArtifactsFromToolResults } from "@/lib/artifacts/builders";
import type { AssistantSettings, ChatMessage, MessageMetadata } from "@/lib/types";

const MAX_TOOL_ITERATIONS = 3;
const MAX_TOTAL_MODEL_CALLS = 7;

interface RunAgentInput {
  history: ChatMessage[];
  message: string;
  settings: AssistantSettings;
  client?: OllamaClient;
  signal?: AbortSignal;
}

export async function runCoachAgent(input: RunAgentInput): Promise<AgentResponse> {
  const startedAt = performance.now();
  throwIfAgentAborted(input.signal);
  const client = input.client ?? new OllamaClient();
  const budget = new ModelCallBudget(MAX_TOTAL_MODEL_CALLS);
  const history = input.history.slice(-20).map((message) => ({
    role: message.role,
    content: message.content,
  } satisfies Message));

  const { scope, usage } = await classifyScope(
    client,
    history,
    input.message,
    input.settings.model,
    budget,
    input.signal,
  );
  const mergedUsage = { ...usage };

  if (!scope.in_scope) {
    return agentResponseSchema.parse({
      scope,
      answer: REFUSAL_ANSWER,
      followUpQuestions: [],
      disclaimer: REFUSAL_DISCLAIMER,
      toolsUsed: [],
      meta: {
        model: input.settings.model,
        elapsedSeconds: round((performance.now() - startedAt) / 1000, 2),
        toolIterations: 0,
        usage: mergedUsage,
      },
    });
  }

  const messages: Message[] = [
    { role: "system", content: input.settings.systemPrompt },
    ...history,
    { role: "user", content: input.message },
  ];
  const toolsUsed: AgentResponse["toolsUsed"] = [];
  let iterations = 0;
  let answer = "";

  for (let step = 0; step <= MAX_TOOL_ITERATIONS; step += 1) {
    throwIfAgentAborted(input.signal);
    budget.consume();
    const response = await client.chat({
      model: input.settings.model,
      temperature: input.settings.temperature,
      messages,
      tools: TOOL_SPECS,
      options: {},
      signal: input.signal,
    });
    mergeUsage(mergedUsage, response.usage);
    const toolCalls = response.message.tool_calls ?? [];

    if (toolCalls.length === 0) {
      answer = cleanAnswer(response.message.content);
      break;
    }

    if (step === MAX_TOOL_ITERATIONS) {
      messages.push({
        role: "user",
        content: "Entregá ahora tu respuesta final al ciclista usando la información disponible y sin llamar más herramientas.",
      });
      throwIfAgentAborted(input.signal);
      budget.consume();
      const finalResponse = await client.chat({
        model: input.settings.model,
        temperature: input.settings.temperature,
        messages,
        options: {},
        signal: input.signal,
      });
      mergeUsage(mergedUsage, finalResponse.usage);
      answer = cleanAnswer(finalResponse.message.content);
      break;
    }

    iterations += 1;
    const selectedCalls = toolCalls.slice(0, 3);
    messages.push({ role: "assistant", content: response.message.content, tool_calls: selectedCalls });
    for (const call of selectedCalls) {
      const result = executeTool(call.function.name, call.function.arguments);
      toolsUsed.push({
        name: call.function.name,
        arguments: call.function.arguments,
        result,
      });
      messages.push({
        role: "tool",
        tool_name: call.function.name,
        content: JSON.stringify(result),
      });
    }
  }

  if (!answer) throw new OllamaError("El asistente no devolvió una respuesta válida.");

  return agentResponseSchema.parse({
    scope,
    answer,
    followUpQuestions: FOLLOW_UP_QUESTIONS[scope.category].slice(0, 3),
    disclaimer: DISCLAIMER,
    toolsUsed,
    meta: {
      model: input.settings.model,
      elapsedSeconds: round((performance.now() - startedAt) / 1000, 2),
      toolIterations: iterations,
      usage: mergedUsage,
    },
  });
}

export function toMessageMetadata(response: AgentResponse): MessageMetadata {
  const artifacts = buildArtifactsFromToolResults(response.toolsUsed);
  return {
    ...(artifacts.length > 0 ? { artifactVersion: 1 as const, artifacts } : {}),
    scope: {
      inScope: response.scope.in_scope,
      category: response.scope.category,
      confidence: response.scope.confidence,
    },
    followUpQuestions: response.followUpQuestions,
    disclaimer: response.disclaimer,
    toolsUsed: response.toolsUsed,
    model: response.meta.model,
    elapsedSeconds: response.meta.elapsedSeconds,
    toolIterations: response.meta.toolIterations,
    usage: response.meta.usage,
  };
}

async function classifyScope(
  client: OllamaClient,
  history: Message[],
  message: string,
  model: string,
  budget: ModelCallBudget,
  signal?: AbortSignal,
): Promise<{ scope: ScopeClassification; usage: TokenUsage }> {
  const messages: Message[] = [
    { role: "system", content: SCOPE_SYSTEM },
    ...history.slice(-2),
    { role: "user", content: message },
  ];
  const usage: TokenUsage = { promptTokens: 0, completionTokens: 0 };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    throwIfAgentAborted(signal);
    budget.consume();
    const response = await client.chat({
      model,
      temperature: 0,
      messages,
      format: SCOPE_JSON_SCHEMA,
      think: false,
      options: { num_predict: 160 },
      signal,
    });
    mergeUsage(usage, response.usage);
    const parsed = scopeSchema.safeParse(extractJson(response.message.content));
    if (parsed.success) return { scope: parsed.data, usage };
  }

  return {
    scope: { in_scope: false, category: "fuera_de_alcance", confidence: 0 },
    usage,
  };
}

function mergeUsage(target: TokenUsage, source: TokenUsage) {
  target.promptTokens += source.promptTokens;
  target.completionTokens += source.completionTokens;
}

function round(value: number, decimals: number) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
