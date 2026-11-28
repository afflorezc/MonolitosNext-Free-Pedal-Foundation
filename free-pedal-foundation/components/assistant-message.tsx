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
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-signal">Free Pedal Coach</p>
        </div>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-muted hover:bg-paper hover:text-ink"
        >
          {copyState === "copied" ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
          {copyState === "copied" ? "Copiado" : "Copiar"}
        </button>
      </div>

      {message.metadata?.provider || message.metadata?.model ? (
        <p className="mb-3 text-xs text-muted [overflow-wrap:anywhere]">
          {message.metadata.provider ? providerLabel(message.metadata.provider) : "Modelo"}
          {message.metadata.model ? ` / ${message.metadata.model}` : ""}
        </p>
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
        <div className="mt-5">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Seguir explorando</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {message.metadata.followUpQuestions.map((question) => (
              <button
                key={question}
                type="button"
                onClick={() => onFollowUp(question)}
                className="min-h-11 min-w-0 max-w-full rounded-xl border border-control bg-paper px-4 py-2 text-left text-sm font-semibold [overflow-wrap:anywhere] break-words hover:border-ink"
              >
                {question}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {message.metadata?.disclaimer ? (
        <p className="mt-5 max-w-[68ch] border-l-2 border-sky pl-3 text-xs leading-relaxed text-muted">
          {message.metadata.disclaimer}
        </p>
      ) : null}
      <p className="sr-only" role="status" aria-live="polite">
        {copyState === "copied" ? "Respuesta copiada." : copyState === "error" ? "No se pudo copiar la respuesta." : ""}
      </p>
    </article>
  );
}
