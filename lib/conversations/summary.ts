import { z } from "zod";

export const conversationSummaryDraftSchema = z.strictObject({
  resumen: z.string().trim().min(1).max(4000),
  objetivo_actual: z.string().trim().max(1000).nullable(),
  decisiones_tomadas: z.array(z.string().trim().min(1).max(1000)).max(10),
  restricciones: z.array(z.string().trim().min(1).max(1000)).max(10),
  temas_pendientes: z.array(z.string().trim().min(1).max(1000)).max(10),
  datos_relevantes: z.array(z.string().trim().min(1).max(1000)).max(10),
});

export const SUMMARY_JSON_SCHEMA = {
  type: "object",
  properties: {
    resumen: { type: "string", minLength: 1, maxLength: 4000 },
    objetivo_actual: { type: ["string", "null"] },
    decisiones_tomadas: { type: "array", maxItems: 10, items: { type: "string" } },
    restricciones: { type: "array", maxItems: 10, items: { type: "string" } },
    temas_pendientes: { type: "array", maxItems: 10, items: { type: "string" } },
    datos_relevantes: { type: "array", maxItems: 10, items: { type: "string" } },
  },
  required: ["resumen", "objetivo_actual", "decisiones_tomadas", "restricciones", "temas_pendientes", "datos_relevantes"],
  additionalProperties: false,
} as const;

export type ConversationSummaryDraft = z.infer<typeof conversationSummaryDraftSchema>;

export function shouldUpdateSummary(messageCount: number, trigger = 12): boolean {
  return messageCount >= trigger && messageCount % trigger === 0;
}

export function summaryCutoff(lastSequence: number, maxHistory = 8): number {
  return Math.max(0, lastSequence - maxHistory);
}

export function renderSummary(draft: ConversationSummaryDraft): string {
  const lines = [`Resumen: ${draft.resumen.trim()}`];
  if (draft.objetivo_actual) lines.push(`Objetivo actual: ${draft.objetivo_actual.trim()}`);
  for (const [title, values] of [
    ["Decisiones tomadas", draft.decisiones_tomadas],
    ["Restricciones", draft.restricciones],
    ["Temas pendientes", draft.temas_pendientes],
    ["Datos relevantes", draft.datos_relevantes],
  ] as const) {
    if (values.length) lines.push(`${title}:`, ...values.map((value) => `- ${value.trim()}`));
  }
  return lines.join("\n");
}

export function buildSummaryPrompt(previousSummary: string | null, messages: Array<{ role: string; content: string }>): string {
  const transcript = messages.map((message) => `${message.role}: ${truncate(message.content)}`).join("\n");
  return `Resumen previo:\n${previousSummary ?? "Sin resumen previo."}\n\nMensajes nuevos a integrar:\n${transcript}`;
}

function truncate(text: string, limit = 1500): string {
  const cleaned = text.trim();
  return cleaned.length <= limit ? cleaned : `${cleaned.slice(0, limit)}...`;
}
