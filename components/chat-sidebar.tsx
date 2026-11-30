import Link from "next/link";
import { HistoryLink } from "@/components/history-link";
import { ChatIcon } from "@/components/icons";
import type { Conversation } from "@/lib/types";

export function ChatSidebar({ conversations, activeId }: { conversations: Conversation[]; activeId: string }) {
  return (
    <aside className="hidden w-72 shrink-0 flex-col bg-ink text-paper md:flex shadow-inner">
      <div className="flex items-center justify-between px-5 py-5 border-b border-paper/10">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-sky">Tu historial</p>
          <h2 className="mt-0.5 font-display text-2xl font-bold tracking-tight">Conversaciones</h2>
        </div>
        <HistoryLink
          ariaLabel="Ver todas las conversaciones"
          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-paper/20 text-paper transition-all hover:border-signal hover:bg-signal hover:text-white"
        >
          <ChatIcon className="h-4 w-4" />
        </HistoryLink>
      </div>
      <nav aria-label="Historial de conversaciones" className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {conversations.length === 0 ? (
          <p className="px-3 py-4 text-xs leading-relaxed text-paper/60">Todavía no hay conversaciones.</p>
        ) : (
          <ul className="space-y-1.5">
            {conversations.map((conversation) => {
              const isActive = conversation.id === activeId;
              if (conversation.status === "archived") {
                return (
                  <li key={conversation.id}>
                    <div className="rounded-xl border border-paper/10 px-3 py-2.5 text-xs font-semibold text-paper/45">
                      <span className="line-clamp-2 break-words leading-snug">{conversation.title}</span>
                      <span className="mt-1 block text-[9px] font-bold uppercase tracking-[0.12em] text-paper/35">Archivada</span>
                    </div>
                  </li>
                );
              }
              return (
                <li key={conversation.id}>
                  <Link
                    href={`/chat/${conversation.id}`}
                    aria-current={isActive ? "page" : undefined}
                    className={`group block rounded-xl px-3 py-2.5 text-xs font-semibold transition-all ${
                      isActive
                        ? "bg-paper text-ink font-bold shadow-sm border-l-4 border-l-signal pl-2.5"
                        : "text-paper/75 hover:bg-paper/10 hover:text-paper"
                    }`}
                  >
                    <span className="line-clamp-2 break-words leading-snug">{conversation.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </nav>
      <div className="border-t border-paper/10 px-5 py-3.5 text-[11px] leading-relaxed text-paper/60 flex items-center gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-success/80" />
        <span>Tus conversaciones y planes son privados.</span>
      </div>
    </aside>
  );
}
