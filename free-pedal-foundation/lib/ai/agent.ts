import {
  createAIProvider,
  type AIProviderClient,
  type ProviderMessage,
  type TokenUsage,
} from "@/lib/ai/provider";
import {
  COACH_REPAIR_SYSTEM,
  COACH_RESPONSE_SYSTEM,
  DISCLAIMER,
  REFUSAL_ANSWER,
  REFUSAL_DISCLAIMER,
} from "@/lib/ai/prompts";
import {
  COACH_RESPONSE_JSON_SCHEMA,
  SCOPE_JSON_SCHEMA,
  agentResponseSchema,
  scopeSchema,
  structuredCoachResponseSchema,
  type AgentResponse,
  type ScopeClassification,
  type StructuredCoachResponse,
} from "@/lib/ai/schemas";
import { TOOL_SPECS, executeTool } from "@/lib/ai/tools";
import { extractJson } from "@/lib/ai/json";
import { ModelCallBudget } from "@/lib/ai/budget";
import { throwIfAgentAborted } from "@/lib/ai/deadline";
import { buildArtifactsFromToolResults } from "@/lib/artifacts/builders";
import { buildStructuredRepairPrompt } from "@/lib/ai/repair";
import type { AssistantSettings, ChatMessage, MessageMetadata } from "@/lib/types";

const MAX_TOOL_ITERATIONS = 3;
const MAX_TOTAL_MODEL_CALLS = 8;

interface RunAgentInput {
  history: ChatMessage[];
  message: string;
  settings: AssistantSettings;
  profileSnapshot?: Record<string, unknown> | null;
  summary?: string | null;
  client?: AIProviderClient;
  signal?: AbortSignal;
}

export async function runCoachAgent(input: RunAgentInput): Promise<AgentResponse> {
  const startedAt = performance.now();
  throwIfAgentAborted(input.signal);
  const client = input.client ?? createAIProvider(input.settings);
  const budget = new ModelCallBudget(MAX_TOTAL_MODEL_CALLS);
  const history = input.history.slice(-8).map((message) => ({
    role: message.role,
    content: message.content,
  } satisfies ProviderMessage));

  const { scope, usage } = await classifyScope(client, history, input.message, input.settings, budget, input.signal);
  const mergedUsage = { ...usage };

  if (!scope.in_scope) {
    return agentResponseSchema.parse({
      scope,
      answer: REFUSAL_ANSWER,
      structured: null,
      followUpQuestions: [],
      disclaimer: REFUSAL_DISCLAIMER,
      toolsUsed: [],
      meta: {
        provider: input.settings.provider,
        model: input.settings.model,
        elapsedSeconds: round((performance.now() - startedAt) / 1000, 2),
        toolIterations: 0,
        usage: mergedUsage,
      },
    });
  }

  const messages: ProviderMessage[] = [{ role: "system", content: input.settings.systemPrompt }];
  if (input.summary) messages.push({ role: "system", content: `Resumen de la conversación:\n${input.summary}` });
  if (input.profileSnapshot) {
    messages.push({ role: "system", content: `Datos del ciclista: ${JSON.stringify(profileContext(input.profileSnapshot))}` });
  }
  messages.push(...history, { role: "user", content: input.message });

  const toolResult = await runToolLoop(client, messages, input.settings, budget, input.signal);
  mergeUsage(mergedUsage, toolResult.usage);
  const structured = await synthesizeStructured(client, {
    history,
    message: input.message,
    profileSnapshot: input.profileSnapshot,
    summary: input.summary,
    toolsUsed: toolResult.toolsUsed,
    settings: input.settings,
    budget,
    signal: input.signal,
  });
  mergeUsage(mergedUsage, structured.usage);

  return agentResponseSchema.parse({
    scope,
    answer: renderStructuredAnswer(structured.response),
    structured: structured.response,
    followUpQuestions: structured.response.preguntas_seguimiento,
    disclaimer: DISCLAIMER,
    toolsUsed: toolResult.toolsUsed,
    meta: {
      provider: input.settings.provider,
      model: input.settings.model,
      elapsedSeconds: round((performance.now() - startedAt) / 1000, 2),
      toolIterations: toolResult.iterations,
      usage: mergedUsage,
    },
  });
}

export function toMessageMetadata(response: AgentResponse): MessageMetadata {
  const artifacts = buildArtifactsFromToolResults(response.toolsUsed);
  return {
    ...(artifacts.length > 0 ? { artifactVersion: 1 as const, artifacts } : {}),
    ...(response.structured ? { structured: response.structured } : {}),
    scope: {
      inScope: response.scope.in_scope,
      category: response.scope.category,
      confidence: response.scope.confidence,
    },
    followUpQuestions: response.followUpQuestions,
    disclaimer: response.disclaimer,
    toolsUsed: response.toolsUsed,
    provider: response.meta.provider,
    model: response.meta.model,
    elapsedSeconds: response.meta.elapsedSeconds,
    toolIterations: response.meta.toolIterations,
    usage: response.meta.usage,
  };
}

async function classifyScope(
  client: AIProviderClient,
  history: ProviderMessage[],
  message: string,
  settings: AssistantSettings,
  budget: ModelCallBudget,
  signal?: AbortSignal,
): Promise<{ scope: ScopeClassification; usage: TokenUsage }> {
  if (!settings.scopeCheck) {
    return { scope: { in_scope: true, category: "entrenamiento", confidence: 1 }, usage: { promptTokens: 0, completionTokens: 0 } };
  }
  const messages: ProviderMessage[] = [
    { role: "system", content: settings.scopePrompt },
    ...history.slice(-2),
    { role: "user", content: message },
  ];
  const usage: TokenUsage = { promptTokens: 0, completionTokens: 0 };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    throwIfAgentAborted(signal);
    budget.consume();
    const response = await client.chat({
      model: settings.model,
      temperature: 0,
      messages,
      format: SCOPE_JSON_SCHEMA,
      think: false,
      maxTokens: settings.provider === "ollama" ? 160 : 512,
      numCtx: settings.numCtx,
      signal,
    });
    mergeUsage(usage, response.usage);
    const parsed = scopeSchema.safeParse(extractJson(response.message.content));
    if (parsed.success) return { scope: parsed.data, usage };
  }
  return { scope: { in_scope: false, category: "fuera_de_alcance", confidence: 0 }, usage };
}

async function runToolLoop(
  client: AIProviderClient,
  messages: ProviderMessage[],
  settings: AssistantSettings,
  budget: ModelCallBudget,
  signal?: AbortSignal,
): Promise<{ toolsUsed: AgentResponse["toolsUsed"]; iterations: number; usage: TokenUsage }> {
  const toolsUsed: AgentResponse["toolsUsed"] = [];
  const usage: TokenUsage = { promptTokens: 0, completionTokens: 0 };
  let iterations = 0;
  for (let step = 0; step <= MAX_TOOL_ITERATIONS; step += 1) {
    throwIfAgentAborted(signal);
    budget.consume();
    const response = await client.chat({
      model: settings.model,
      temperature: settings.temperature,
      messages,
      tools: TOOL_SPECS,
      maxTokens: settings.numPredict,
      numCtx: settings.numCtx,
      signal,
    });
    mergeUsage(usage, response.usage);
    const toolCalls = response.message.toolCalls ?? [];
    if (toolCalls.length === 0 || step === MAX_TOOL_ITERATIONS) break;
    iterations += 1;
    const selectedCalls = toolCalls.slice(0, 3).map((call, index) => ({
      id: call.id ?? `tool-call-${step + 1}-${index + 1}`,
      type: "function" as const,
      function: {
        name: call.function.name,
        arguments: normalizeToolArguments(call.function.arguments),
      },
    }));
    messages.push({ role: "assistant", content: response.message.content, toolCalls: selectedCalls });
    for (const call of selectedCalls) {
      const result = executeTool(call.function.name, call.function.arguments);
      toolsUsed.push({ name: call.function.name, arguments: call.function.arguments, result });
      messages.push({
        role: "tool",
        toolName: call.function.name,
        toolCallId: call.id,
        content: JSON.stringify(result),
      });
    }
  }
  return { toolsUsed, iterations, usage };
}

async function synthesizeStructured(
  client: AIProviderClient,
  input: {
    history: ProviderMessage[];
    message: string;
    profileSnapshot?: Record<string, unknown> | null;
    summary?: string | null;
    toolsUsed: AgentResponse["toolsUsed"];
    settings: AssistantSettings;
    budget: ModelCallBudget;
    signal?: AbortSignal;
  },
): Promise<{ response: StructuredCoachResponse; usage: TokenUsage }> {
  const messages: ProviderMessage[] = [
    { role: "system", content: input.settings.systemPrompt },
    { role: "system", content: COACH_RESPONSE_SYSTEM },
  ];
  if (input.summary) messages.push({ role: "system", content: `Resumen de la conversación:\n${input.summary}` });
  if (input.profileSnapshot) messages.push({ role: "system", content: `Datos del ciclista: ${JSON.stringify(profileContext(input.profileSnapshot))}` });
  if (input.toolsUsed.length > 0) messages.push({ role: "system", content: `Resultados de herramientas ejecutadas: ${JSON.stringify(input.toolsUsed)}` });
  messages.push(...input.history, { role: "user", content: input.message });

  const structuredMaxTokens = input.settings.provider === "ollama"
    ? Math.min(1000, input.settings.numPredict)
    : Math.max(2048, input.settings.numPredict);
  const usage: TokenUsage = { promptTokens: 0, completionTokens: 0 };
  let invalidResponse = "";
  let validationError = "";
  try {
    throwIfAgentAborted(input.signal);
    input.budget.consume();
    const result = await client.chat({
      model: input.settings.model,
      temperature: input.settings.temperature,
      messages,
      format: COACH_RESPONSE_JSON_SCHEMA,
      think: false,
      maxTokens: structuredMaxTokens,
      numCtx: input.settings.numCtx,
      signal: input.signal,
    });
    mergeUsage(usage, result.usage);
    const parsed = structuredCoachResponseSchema.safeParse(extractJson(result.message.content));
    if (parsed.success) return { response: parsed.data, usage };
    invalidResponse = result.message.content;
    validationError = parsed.error.message;
    throw new Error(validationError);
  } catch (error) {
    if (error instanceof Error && !validationError) validationError = error.message;
    try {
      throwIfAgentAborted(input.signal);
      input.budget.consume();
      const repaired = await client.chat({
        model: input.settings.model,
        temperature: 0,
        messages: [
          { role: "system", content: COACH_REPAIR_SYSTEM },
          { role: "user", content: `${buildStructuredRepairPrompt(invalidResponse, validationError)}\n\nEsquema: ${JSON.stringify(COACH_RESPONSE_JSON_SCHEMA)}` },
        ],
        format: COACH_RESPONSE_JSON_SCHEMA,
        think: false,
        maxTokens: structuredMaxTokens,
        numCtx: input.settings.numCtx,
        signal: input.signal,
      });
      mergeUsage(usage, repaired.usage);
      const parsed = structuredCoachResponseSchema.safeParse(extractJson(repaired.message.content));
      if (parsed.success) return { response: parsed.data, usage };
    } catch {
      // The safe fallback below preserves the chat turn without inventing data.
    }
  }
  return { response: fallbackStructured(), usage };
}

function fallbackStructured(): StructuredCoachResponse {
  return {
    estado: "aclaracion",
    respuesta_directa: "No se pudo generar una respuesta válida en este momento. Intenta reformular la consulta o vuelve a intentarlo.",
    recomendaciones: [],
    plan_semanal: null,
    justificacion: [],
    supuestos: [],
    advertencias: [DISCLAIMER],
    preguntas_seguimiento: [],
    fuentes: [],
  };
}

function profileContext(profile: Record<string, unknown>): Record<string, unknown> {
  const keys = new Set([
    "label", "level", "goal", "experience_months", "ftp_watts", "ftp_status",
    "ftp_estimated_watts", "ftp_estimated_min_watts", "ftp_estimated_max_watts",
    "training_basis", "available_days", "weekly_hours", "limitations", "equipment",
    "experienceMonths", "ftpWatts", "ftpEstimatedWatts", "ftpEstimatedMinWatts",
    "ftpEstimatedMaxWatts", "trainingBasis", "availableDays", "weeklyHours",
  ]);
  return Object.fromEntries(Object.entries(profile).filter(([key, value]) => value !== null && keys.has(key)));
}

function mdCell(value: string | number | null): string {
  if (value === null) return "";
  return String(value).replace("|", "\\|").replace("\n", " ").trim();
}

export function renderStructuredAnswer(structured: StructuredCoachResponse): string {
  const lines = [structured.respuesta_directa.trim()];
  if (structured.recomendaciones.length) {
    lines.push("## Recomendaciones", ...structured.recomendaciones.map((item) => `- ${item.trim()}`));
  }
  if (structured.plan_semanal) {
    lines.push("## Plan semanal", "| Día | Sesión | Zona | Minutos | Intensidad | TSS |", "|---|---|---|---|---|---|");
    for (const day of structured.plan_semanal) {
      lines.push(`| ${mdCell(day.dia)} | ${mdCell(day.sesion)} | ${mdCell(day.zona)} | ${mdCell(day.duracion_minutos)} | ${day.intensidad_ftp_pct === null ? "" : `${mdCell(day.intensidad_ftp_pct)}%`} | ${mdCell(day.tss_estimado)} |`);
    }
  }
  for (const [title, values] of [
    ["Justificación", structured.justificacion],
    ["Supuestos", structured.supuestos],
    ["Advertencias", structured.advertencias],
    ["Preguntas de seguimiento", structured.preguntas_seguimiento],
  ] as const) {
    if (values.length) lines.push(`## ${title}`, ...values.map((item) => `- ${item.trim()}`));
  }
  if (structured.fuentes.length) lines.push(`Fuentes: ${structured.fuentes.join(", ")}`);
  return lines.join("\n\n");
}

function normalizeToolArguments(value: Record<string, unknown> | string): Record<string, unknown> {
  if (typeof value !== "string") return value;
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed !== null && typeof parsed === "object" ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function mergeUsage(target: TokenUsage, source: TokenUsage) {
  target.promptTokens += source.promptTokens;
  target.completionTokens += source.completionTokens;
}

function round(value: number, decimals: number) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
