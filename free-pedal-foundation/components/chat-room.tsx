"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { AssistantMessage } from "@/components/assistant-message";
import { ChatSidebar } from "@/components/chat-sidebar";
import { apiRequest } from "@/lib/client/api";
import type { ChatMessage, Conversation, SessionUser } from "@/lib/types";

interface SendResponse {
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
}

const quickPrompts = [
  "Calculame las zonas con un FTP de 250 W",
  "Armame un plan de tres días para mejorar resistencia",
  "¿Cómo interpreto el TSS de una sesión?",
];

export function ChatRoom({
  user,
  conversation,
  conversations,
  initialMessages,
}: {
  user: SessionUser;
  conversation: Conversation;
  conversations: Conversation[];
  initialMessages: ChatMessage[];
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sendingRef = useRef(false);
  const retryRef = useRef<{ content: string; clientMessageId: string } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const stickToBottomRef = useRef(true);

  useEffect(() => {
    if (!stickToBottomRef.current) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    endRef.current?.scrollIntoView({ block: "end", behavior: reducedMotion ? "auto" : "smooth" });
  }, [messages.length, pending]);

  function handleScroll() {
    const element = scrollRef.current;
    if (!element) return;
    stickToBottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 140;
  }

  async function sendMessage(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (sendingRef.current) return;
    const content = draft.trim();
    if (!content) return;
    const retry = retryRef.current;
    const clientMessageId = retry?.content === content ? retry.clientMessageId : crypto.randomUUID();
    retryRef.current = { content, clientMessageId };
    stickToBottomRef.current = true;

    sendingRef.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await apiRequest<SendResponse>(`/api/conversations/${conversation.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ content, clientMessageId }),
      });
      setMessages((current) => {
        const knownIds = new Set(current.map((message) => message.id));
        return [
          ...current,
          ...[result.userMessage, result.assistantMessage].filter((message) => !knownIds.has(message.id)),
        ];
      });
      setDraft("");
      retryRef.current = null;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo enviar el mensaje.");
    } finally {
      sendingRef.current = false;
      setPending(false);
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendMessage();
    }
  }

  function applyPrompt(prompt: string) {
    setDraft(prompt);
    composerRef.current?.focus();
  }

  return (
    <AppShell user={user} className="h-dvh overflow-hidden" style={{ contain: "layout paint" }}>
      <ChatSidebar conversations={conversations} activeId={conversation.id} />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-paper/80 px-4 py-3 sm:px-6 overflow-hidden">
          <div className="min-w-0">
            <Link href="/chat" className="text-xs font-bold text-signal md:hidden">Volver a conversaciones</Link>
            <h1 className="truncate font-display text-3xl font-bold sm:text-4xl">{conversation.title}</h1>
          </div>
          <p className="hidden text-xs text-muted sm:block">Enter para enviar · Shift + Enter para una nueva línea</p>
        </header>

        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6 sm:px-6"
          aria-busy={pending}
          aria-label="Historial de la conversación"
        >
          <div className="mx-auto max-w-[1120px] space-y-7">
            {messages.length === 0 ? (
              <div className="rounded-[20px] border border-line bg-paper p-6 sm:p-8">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Empezá por una pregunta concreta</p>
                <h2 className="mt-2 font-display text-4xl font-bold">Contame qué querés mejorar</h2>
                <p className="mt-3 max-w-2xl leading-relaxed text-muted">
                  Podés calcular zonas, estimar la carga de una sesión o convertir una semana en un plan visual.
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => applyPrompt(prompt)}
                      className="min-h-11 rounded-xl border border-control bg-canvas/60 px-4 py-2 text-left text-sm font-semibold hover:border-ink"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {message.role === "assistant" ? (
                  <div className="w-full min-w-0">
                    <AssistantMessage message={message} onFollowUp={applyPrompt} />
                  </div>
                ) : (
                  <div className="max-w-[88%] rounded-2xl bg-ink px-4 py-3 text-paper sm:max-w-[78%] sm:px-5">
                    <p className="mb-1 text-xs font-bold text-sky">Vos</p>
                    <p className="whitespace-pre-wrap break-words leading-relaxed">{message.content}</p>
                  </div>
                )}
              </div>
            ))}

            {pending ? (
              <div aria-hidden="true" className="flex justify-start">
                <div className="w-full max-w-xl rounded-2xl border border-line bg-paper p-5">
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-signal">Free Pedal Coach</p>
                  <div className="mt-4 space-y-3" aria-hidden="true">
                    <div className="h-3 w-2/3 animate-pulse rounded bg-line" />
                    <div className="h-3 w-full animate-pulse rounded bg-line" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-line" />
                  </div>
                  <p className="mt-4 text-sm text-muted">Preparando métricas y una respuesta…</p>
                </div>
              </div>
            ) : null}
            <div ref={endRef} />
          </div>
        </div>

        <div className="composer-safe-area shrink-0 border-t border-line bg-canvas px-4 pt-3 sm:px-6 sm:pt-4">
          <form onSubmit={(event) => void sendMessage(event)} className="mx-auto max-w-[1120px]">
            {error ? (
              <div role="alert" className="mb-2 flex flex-col gap-2 rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal sm:flex-row sm:items-center sm:justify-between">
                <span>{error}</span>
                <button type="button" onClick={() => void sendMessage()} className="min-h-11 self-start rounded-lg border border-signal/40 px-3 text-signal hover:bg-signal/10 sm:self-auto">
                  Reintentar
                </button>
              </div>
            ) : null}
            {pending ? (
              <div data-testid="sending-indicator" className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted" role="status" aria-live="polite">
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-control border-t-signal" aria-hidden="true" />
                <span>Enviando…</span>
              </div>
            ) : null}
            <div className="flex items-end gap-2 rounded-2xl border border-control bg-paper p-2 focus-within:border-signal">
              <label htmlFor="message" className="sr-only">Mensaje para el coach</label>
              <textarea
                ref={composerRef}
                id="message"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleComposerKeyDown}
                rows={1}
                maxLength={8000}
                disabled={pending}
                placeholder="Preguntá sobre tu entrenamiento…"
                aria-describedby="composer-disclaimer"
                className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 leading-relaxed placeholder:text-muted disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={pending || !draft.trim()}
                className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-signal px-4 font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                {pending ? "Enviando…" : "Enviar"}
              </button>
            </div>
            <p id="composer-disclaimer" className="mt-2 text-center text-[11px] leading-relaxed text-muted">
              Información orientativa. No sustituye una valoración médica ni de un entrenador titulado.
            </p>
          </form>
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {pending ? "El coach está preparando una respuesta." : error ? "No se pudo enviar el mensaje." : ""}
        </p>
      </main>
    </AppShell>
  );
}
