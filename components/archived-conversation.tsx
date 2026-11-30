"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { ChatIcon } from "@/components/icons";
import { ChatSidebar } from "@/components/chat-sidebar";
import { HistoryLink } from "@/components/history-link";
import { apiRequest } from "@/lib/client/api";
import type { Conversation, SessionUser } from "@/lib/types";

export function ArchivedConversation({
  user,
  conversation,
  conversations,
}: {
  user: SessionUser;
  conversation: Conversation;
  conversations: Conversation[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reopen() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await apiRequest(`/api/conversations/${conversation.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "active" }),
      });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo reabrir la conversación.");
    } finally {
      setPending(false);
    }
  }

  return (
    <AppShell user={user} className="h-dvh overflow-hidden" style={{ contain: "layout paint" }}>
      <ChatSidebar conversations={conversations} activeId={conversation.id} />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 shrink-0 items-center justify-between gap-3 border-b border-line/80 bg-paper/90 px-4 py-3 backdrop-blur-sm sm:px-6">
          <div className="min-w-0">
            <HistoryLink className="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-bold text-signal hover:bg-signal/5 md:hidden">
              ← Chats
            </HistoryLink>
            <h1 className="truncate font-display text-3xl font-bold text-ink sm:text-4xl">{conversation.title}</h1>
          </div>
          <HistoryLink className="inline-flex min-h-9 items-center rounded-lg border border-line bg-canvas/50 px-3 text-xs font-semibold text-muted transition-colors hover:border-ink hover:text-ink">
            Historial
          </HistoryLink>
        </header>

        <div className="flex flex-1 items-center justify-center overflow-y-auto p-4 sm:p-6">
          <section className="w-full max-w-xl rounded-[20px] border border-line bg-paper p-6 text-center shadow-sm sm:p-8">
            <ChatIcon className="mx-auto h-9 w-9 text-signal" />
            <p className="mt-4 text-xs font-bold uppercase tracking-[0.14em] text-signal">Conversación archivada</p>
            <h2 className="mt-2 font-display text-4xl font-bold">Esta conversación está archivada</h2>
            <p className="mx-auto mt-3 max-w-md leading-relaxed text-muted">
              Da clic en Reabrir para continuar. Mientras esté archivada, no se pueden enviar mensajes.
            </p>
            {error ? <p role="alert" className="mt-4 rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <button type="button" onClick={() => void reopen()} disabled={pending} className="min-h-11 rounded-xl bg-signal px-5 font-bold text-white transition-colors hover:bg-ink disabled:opacity-60">
                {pending ? "Reabriendo…" : "Reabrir conversación"}
              </button>
              <HistoryLink className="inline-flex min-h-11 items-center justify-center rounded-xl border border-control px-5 font-bold text-ink transition-colors hover:border-ink">
                Volver al historial
              </HistoryLink>
            </div>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
