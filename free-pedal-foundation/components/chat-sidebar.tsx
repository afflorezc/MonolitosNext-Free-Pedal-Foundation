import Link from "next/link";
import { PlusIcon } from "@/components/icons";
import type { Conversation } from "@/lib/types";

export function ChatSidebar({ conversations, activeId }: { conversations: Conversation[]; activeId: string }) {
  return (
    <aside className="hidden w-72 shrink-0 flex-col bg-ink text-paper md:flex">
      <div className="flex items-center justify-between px-5 py-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky">Tu espacio</p>
          <h2 className="mt-1 font-display text-3xl font-bold">Conversaciones</h2>
        </div>
        <Link
          href="/chat"
          aria-label="Ver todas las conversaciones"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-paper/25 hover:bg-paper/10"
        >
          <PlusIcon className="h-5 w-5" />
        </Link>
      </div>
      <nav aria-label="Historial de conversaciones" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {conversations.length === 0 ? (
          <p className="px-3 py-4 text-sm leading-relaxed text-paper/70">Todavía no hay conversaciones.</p>
        ) : (
          <ul className="space-y-1">
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <Link
                  href={`/chat/${conversation.id}`}
                  aria-current={conversation.id === activeId ? "page" : undefined}
                  className={`block min-h-12 rounded-xl px-3 py-3 text-sm font-semibold transition-colors ${
                    conversation.id === activeId
                      ? "bg-paper text-ink"
                      : "text-paper/85 hover:bg-paper/10 hover:text-paper"
                  }`}
                >
                  <span className="line-clamp-2 break-words">{conversation.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </nav>
      <div className="border-t border-paper/15 px-5 py-4 text-xs leading-relaxed text-paper/65">
        Tus conversaciones y planes son privados.
      </div>
    </aside>
  );
}
