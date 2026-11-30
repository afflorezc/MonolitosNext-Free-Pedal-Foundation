"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { AssistantMessage } from "@/components/assistant-message";
import { ChatSidebar } from "@/components/chat-sidebar";
import { HistoryLink } from "@/components/history-link";
import { apiRequest } from "@/lib/client/api";
import { PlusIcon } from "@/components/icons";
import type { ChatMessage, Conversation, SessionUser } from "@/lib/types";

interface SendResponse {
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
}

const quickPrompts = [
  { tag: "Zonas de potencia", prompt: "Calcula mis zonas con un FTP de 250 W" },
  { tag: "Plan semanal", prompt: "Diseña un plan de tres días para mejorar la resistencia" },
  { tag: "Métricas TSS", prompt: "¿Cómo se interpreta el TSS de una sesión?" },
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
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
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
      if (composerRef.current) {
        composerRef.current.style.height = "auto";
      }
      retryRef.current = null;
      if (messages.length === 0) router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo enviar el mensaje.");
    } finally {
      sendingRef.current = false;
      setPending(false);
    }
  }

  async function startNewConversation() {
    if (creatingNew) return;
    setCreatingNew(true);
    setError(null);
    try {
      const body = conversation.isTest && conversation.riderProfileId
        ? { riderProfileId: conversation.riderProfileId }
        : {};
      const result = await apiRequest<{ conversation: Conversation }>("/api/conversations", {
        method: "POST",
        body: JSON.stringify(body),
      });
      router.push(`/chat/${result.conversation.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo crear la conversación.");
    } finally {
      setCreatingNew(false);
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendMessage();
    }
  }

  function handleComposerChange(event: React.ChangeEvent<HTMLTextAreaElement>) {
    setDraft(event.target.value);
    const target = event.target;
    target.style.height = "auto";
    target.style.height = `${Math.min(target.scrollHeight, 180)}px`;
  }

  function applyPrompt(prompt: string) {
    setDraft(prompt);
    if (composerRef.current) {
      composerRef.current.style.height = "auto";
      composerRef.current.focus();
    }
  }

  return (
    <AppShell user={user} className="h-dvh overflow-hidden" style={{ contain: "layout paint" }}>
      <ChatSidebar conversations={conversations} activeId={conversation.id} />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 shrink-0 items-center justify-between gap-3 border-b border-line/80 bg-paper/90 backdrop-blur-sm px-4 py-3 sm:px-6">
          <div className="min-w-0 flex items-center gap-2.5">
            <HistoryLink className="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-bold text-signal hover:bg-signal/5 md:hidden">
              ← Chats
            </HistoryLink>
            <h1 className="truncate font-display text-3xl font-bold sm:text-4xl text-ink">{conversation.title}</h1>
            <span className="hidden sm:inline-flex rounded-full bg-canvas px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted border border-line">
              {conversation.isTest ? "Test" : "Atleta"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void startNewConversation()}
              disabled={creatingNew}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-canvas/50 px-3 text-xs font-semibold text-muted transition-colors hover:border-signal hover:text-signal disabled:opacity-60"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{creatingNew ? "Creando…" : "Nueva"}</span>
            </button>
            <HistoryLink className="hidden sm:inline-flex min-h-9 items-center rounded-lg border border-line bg-canvas/50 px-3 text-xs font-semibold text-muted hover:border-ink hover:text-ink transition-colors">
              Historial
            </HistoryLink>
            <p className="hidden text-xs text-muted lg:block">Enter ↵ para enviar</p>
          </div>
        </header>

        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6 sm:px-6"
          aria-busy={pending}
          aria-label="Historial de la conversación"
        >
          <div className="mx-auto max-w-[840px] space-y-6">
            {messages.length === 0 ? (
              <div className="rounded-[20px] border border-line bg-paper p-6 sm:p-8 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Comienza con una consulta concreta</p>
                <h2 className="mt-2 font-display text-4xl font-bold">¿En qué objetivo deseas trabajar?</h2>
                <p className="mt-3 max-w-2xl leading-relaxed text-muted">
                  Puedes calcular zonas de potencia, estimar la carga de una sesión o estructurar un plan semanal.
                </p>
                <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
                  {quickPrompts.map((item) => (
                    <button
                      key={item.prompt}
                      type="button"
                      onClick={() => applyPrompt(item.prompt)}
                      className="group flex flex-col items-start rounded-xl border border-line bg-canvas/60 p-3.5 text-left transition-all hover:border-ink hover:bg-paper hover:shadow-sm"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider text-signal">{item.tag}</span>
                      <span className="mt-1 text-sm font-semibold text-ink group-hover:text-signal transition-colors">{item.prompt}</span>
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
                  <div className="w-full min-w-0 rounded-2xl border border-line/70 bg-paper p-5 sm:p-6 shadow-[0_1px_3px_rgb(23_53_43/0.03)]">
                    <AssistantMessage message={message} onFollowUp={applyPrompt} />
                  </div>
                ) : (
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-ink px-4 py-3.5 text-paper shadow-sm sm:max-w-[76%] sm:px-5">
                    <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-sky">Tú</p>
                    <p className="whitespace-pre-wrap break-words leading-relaxed text-[15px]">{message.content}</p>
                  </div>
                )}
              </div>
            ))}

            {pending ? (
              <div aria-hidden="true" className="flex justify-start">
                <div className="w-full max-w-xl rounded-2xl border border-line/70 bg-paper p-5 shadow-sm">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-signal animate-ping" />
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-signal">Free Pedal Coach</p>
                  </div>
                  <div className="mt-4 space-y-2.5" aria-hidden="true">
                    <div className="h-2.5 w-2/3 animate-pulse rounded bg-line" />
                    <div className="h-2.5 w-full animate-pulse rounded bg-line" />
                    <div className="h-2.5 w-1/2 animate-pulse rounded bg-line" />
                  </div>
                  <p className="mt-3.5 text-xs text-muted">Procesando respuesta…</p>
                </div>
              </div>
            ) : null}
            <div ref={endRef} />
          </div>
        </div>

        <div className="composer-safe-area shrink-0 border-t border-line/80 bg-canvas/80 backdrop-blur-md px-4 pt-3 sm:px-6 sm:pt-4">
          <form onSubmit={(event) => void sendMessage(event)} className="mx-auto max-w-[840px]">
            {error ? (
              <div role="alert" className="mb-2 flex flex-col gap-2 rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal sm:flex-row sm:items-center sm:justify-between">
                <span>{error}</span>
                <button type="button" onClick={() => void sendMessage()} className="min-h-9 self-start rounded-lg border border-signal/40 px-3 text-signal hover:bg-signal/10 sm:self-auto">
                  Reintentar
                </button>
              </div>
            ) : null}
            {pending ? (
              <div data-testid="sending-indicator" className="mb-2 flex items-center gap-2 text-xs font-semibold text-muted" role="status" aria-live="polite">
                <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-control border-t-signal" aria-hidden="true" />
                <span>Enviando…</span>
              </div>
            ) : null}
            <div className="relative flex items-end gap-2.5 rounded-2xl border border-line bg-paper px-3.5 py-2 shadow-xs transition-all focus-within:border-ink/50 focus-within:ring-2 focus-within:ring-ink/5">
              <label htmlFor="message" className="sr-only">Mensaje para el coach</label>
              <textarea
                ref={composerRef}
                id="message"
                value={draft}
                onChange={handleComposerChange}
                onKeyDown={handleComposerKeyDown}
                rows={1}
                maxLength={8000}
                disabled={pending}
                placeholder="Escribe tu consulta sobre entrenamiento…"
                aria-describedby="composer-disclaimer"
                className="max-h-44 min-h-[42px] flex-1 resize-none bg-transparent px-1.5 py-2 text-[15px] leading-relaxed text-ink placeholder:text-muted/60 disabled:opacity-60 focus:outline-none focus:ring-0 border-0"
              />
              <button
                type="submit"
                disabled={pending || !draft.trim()}
                className="inline-flex min-h-10 min-w-[76px] shrink-0 items-center justify-center rounded-xl bg-signal px-4 text-sm font-bold text-white transition-all hover:bg-ink disabled:cursor-not-allowed disabled:opacity-35 mb-0.5"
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
