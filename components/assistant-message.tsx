"use client";

import { useState } from "react";
import { ArtifactRenderer } from "@/components/artifacts/artifact-renderer";
import { CheckIcon, CopyIcon } from "@/components/icons";
import { MarkdownMessage } from "@/components/markdown-message";
import { saveCalendarPlan } from "@/lib/client/plans";
import { providerLabel } from "@/lib/ai/models";
import type { ChatMessage } from "@/lib/types";

export function AssistantMessage({
  message,
  onFollowUp,
}: {
  message: ChatMessage;
  onFollowUp: (question: string) => void;
}) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
  }

  return (
    <article aria-label="Respuesta de Free Pedal Coach" className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-signal" aria-hidden="true" />
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Free Pedal Coach</p>
        </div>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line/80 bg-canvas/40 px-2.5 text-xs font-semibold text-muted transition-colors hover:border-ink hover:text-ink"
        >
          {copyState === "copied" ? <CheckIcon className="h-3.5 w-3.5 text-success" /> : <CopyIcon className="h-3.5 w-3.5" />}
          {copyState === "copied" ? "Copiado" : "Copiar"}
        </button>
      </div>

      {message.metadata?.provider || message.metadata?.model ? (
        <div className="mb-3.5 inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas/60 px-2 py-0.5 text-[11px] font-mono text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-success" />
          <span>{message.metadata.provider ? providerLabel(message.metadata.provider) : "Modelo"}</span>
          {message.metadata.model ? <span className="font-semibold text-ink">· {message.metadata.model}</span> : null}
        </div>
      ) : null}

      <div className="max-w-[68ch] text-[15px] leading-relaxed">
        <MarkdownMessage content={message.content} />
      </div>

      <ArtifactRenderer
        artifacts={message.metadata?.artifacts}
        onSavePlan={async (artifact) => {
          await saveCalendarPlan({
            artifact,
            sourceKey: `message:${message.id}:calendar`,
            conversationId: message.conversationId,
            sourceMessageId: message.id,
          });
        }}
      />

      {message.metadata?.followUpQuestions && message.metadata.followUpQuestions.length > 0 ? (
        <div className="mt-6 border-t border-line/60 pt-4">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted">Seguir explorando</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {message.metadata.followUpQuestions.map((question) => (
              <button
                key={question}
                type="button"
                onClick={() => onFollowUp(question)}
                className="group flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-xl border border-control/70 bg-canvas/40 px-3.5 py-2 text-left text-sm font-semibold text-ink transition-all hover:border-signal hover:bg-paper hover:text-signal hover:shadow-sm"
              >
                <span className="[overflow-wrap:anywhere] break-words">{question}</span>
                <span className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-signal">→</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {message.metadata?.disclaimer ? (
        <div className="mt-5 rounded-xl border border-sky/40 bg-sky/10 p-3 text-xs leading-relaxed text-muted">
          <p className="font-bold text-ink mb-0.5">Recomendación de seguridad:</p>
          <p>{message.metadata.disclaimer}</p>
        </div>
      ) : null}
      <p className="sr-only" role="status" aria-live="polite">
        {copyState === "copied" ? "Respuesta copiada." : copyState === "error" ? "No se pudo copiar la respuesta." : ""}
      </p>
    </article>
  );
}
