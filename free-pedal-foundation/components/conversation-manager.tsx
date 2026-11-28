"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { CalendarIcon, PlusIcon, ToolsIcon, TrashIcon } from "@/components/icons";
import { apiRequest } from "@/lib/client/api";
import type { Conversation, RiderProfile, SessionUser } from "@/lib/types";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function ConversationManager({ user, initialConversations, testProfiles = [] }: { user: SessionUser; initialConversations: Conversation[]; testProfiles?: RiderProfile[] }) {
  const router = useRouter();
  const [conversations, setConversations] = useState(initialConversations);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedProfileId, setSelectedProfileId] = useState(testProfiles.find((profile) => profile.isDefault)?.id ?? testProfiles[0]?.id ?? "");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return normalized ? conversations.filter((item) => item.title.toLowerCase().includes(normalized)) : conversations;
  }, [conversations, query]);

  async function createConversation() {
    if (creating) return;
    setCreating(true);
    setError(null);
    try {
      const result = await apiRequest<{ conversation: Conversation }>("/api/conversations", {
        method: "POST",
        body: JSON.stringify(user.role === "ADMIN" ? { riderProfileId: selectedProfileId } : {}),
      });
      router.push(`/chat/${result.conversation.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo crear la conversación.");
      setCreating(false);
    }
  }

  async function renameConversation(event: FormEvent<HTMLFormElement>, conversation: Conversation) {
    event.preventDefault();
    if (pendingId) return;
    const title = renameValue.trim();
    if (!title) return;
    setPendingId(conversation.id);
    setError(null);
    try {
      const result = await apiRequest<{ conversation: Conversation }>(`/api/conversations/${conversation.id}`, {
        method: "PATCH",
        body: JSON.stringify({ title }),
      });
      setConversations((current) => current.map((item) => item.id === conversation.id ? result.conversation : item));
      setEditingId(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo cambiar el nombre.");
    } finally {
      setPendingId(null);
    }
  }

  async function deleteConversation(conversation: Conversation) {
    if (confirmDeleteId !== conversation.id) {
      setConfirmDeleteId(conversation.id);
      return;
    }
    if (pendingId) return;
    setPendingId(conversation.id);
    setError(null);
    try {
      await apiRequest(`/api/conversations/${conversation.id}`, { method: "DELETE" });
      setConversations((current) => current.filter((item) => item.id !== conversation.id));
      setConfirmDeleteId(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo eliminar la conversación.");
    } finally {
      setPendingId(null);
    }
  }

  async function archiveConversation(conversation: Conversation) {
    if (pendingId) return;
    setPendingId(conversation.id);
    setError(null);
    try {
      const result = await apiRequest<{ conversation: Conversation }>(`/api/conversations/${conversation.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: conversation.status === "active" ? "archived" : "active" }),
      });
      setConversations((current) => current.map((item) => item.id === conversation.id ? result.conversation : item));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo cambiar el estado.");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <AppShell user={user}>
      <main className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Tu historial</p>
            <h1 className="mt-2 font-display text-5xl font-bold tracking-[-0.01em] sm:text-6xl">Tus conversaciones</h1>
            <p className="mt-3 text-muted">Hola, {user.fullName}. Elegí una charla o empezá una nueva.</p>
          </div>
          <div className="flex flex-col gap-2 sm:items-end">
            {user.role === "ADMIN" ? (
              <select aria-label="Perfil de prueba para la conversación" value={selectedProfileId} onChange={(event) => setSelectedProfileId(event.target.value)} className="min-h-11 rounded-xl border border-control bg-paper px-3 text-sm">
                <option value="" disabled>Seleccionar perfil de prueba</option>
                {testProfiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.label}</option>)}
              </select>
            ) : null}
            <button
              type="button"
              onClick={() => void createConversation()}
              disabled={creating || (user.role === "ADMIN" && !selectedProfileId)}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-signal px-5 font-bold text-white hover:bg-ink disabled:opacity-60"
            >
              <PlusIcon className="h-5 w-5" />
              {creating ? "Creando…" : "Nueva conversación"}
            </button>
          </div>
        </div>

        {error ? <p role="alert" className="mt-6 rounded-xl border border-signal/30 bg-signal/5 p-4 text-sm font-semibold text-signal">{error}</p> : null}

        {conversations.length === 0 ? (
          <div className="mt-10 rounded-[20px] border border-line bg-paper p-8 sm:p-12">
            <h2 className="font-display text-4xl font-bold">Todavía no hay conversaciones</h2>
            <p className="mt-3 max-w-xl leading-relaxed text-muted">
              Preguntale al coach cómo organizar tu semana o calculá una métrica desde Herramientas.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={() => void createConversation()} disabled={creating} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-ink px-5 font-bold text-white disabled:opacity-60">
                Crear la primera
              </button>
              <Link href="/tools" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-control px-5 font-bold hover:border-ink">
                <ToolsIcon className="h-5 w-5" /> Abrir herramientas
              </Link>
              <Link href="/calendar" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-control px-5 font-bold hover:border-ink">
                <CalendarIcon className="h-5 w-5" /> Ver calendario
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-8">
              <label htmlFor="conversation-search" className="sr-only">Buscar conversaciones</label>
              <input
                id="conversation-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar por título…"
                className="min-h-12 w-full rounded-xl border border-control bg-paper px-4 placeholder:text-muted focus:border-signal"
              />
            </div>
            {filtered.length === 0 ? (
              <p className="mt-6 rounded-xl border border-line bg-paper p-5 text-muted">No hay conversaciones que coincidan con la búsqueda.</p>
            ) : (
              <ul className="mt-6 divide-y divide-line border-y border-line">
                {filtered.map((conversation) => (
                  <li key={conversation.id} className="grid gap-3 py-5 sm:grid-cols-[1fr_auto] sm:items-center">
                    {editingId === conversation.id ? (
                      <form onSubmit={(event) => void renameConversation(event, conversation)} className="flex flex-col gap-2 sm:flex-row">
                        <label htmlFor={`rename-${conversation.id}`} className="sr-only">Nuevo nombre</label>
                        <input
                          id={`rename-${conversation.id}`}
                          value={renameValue}
                          onChange={(event) => setRenameValue(event.target.value)}
                          maxLength={120}
                          required
                          autoFocus
                          className="min-h-11 min-w-0 flex-1 rounded-xl border border-control bg-paper px-3 focus:border-signal"
                        />
                        <div className="flex gap-2">
                          <button type="submit" disabled={pendingId === conversation.id} className="min-h-11 rounded-xl bg-ink px-4 text-sm font-bold text-white disabled:opacity-60">Guardar</button>
                          <button type="button" onClick={() => setEditingId(null)} className="min-h-11 rounded-xl border border-control px-4 text-sm font-bold">Cancelar</button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <Link href={`/chat/${conversation.id}`} className="group min-w-0 rounded-lg py-1">
                          <span className="block break-words font-display text-3xl font-bold group-hover:text-signal">{conversation.title}</span>
                          <span className="mt-1 block text-xs text-muted">Actualizada el {formatDate(conversation.updatedAt)}</span>
                          <span className="mt-2 inline-flex rounded-full bg-canvas px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">{conversation.isTest ? "Test" : "Real"} · {conversation.status}</span>
                        </Link>
                        <div className="flex flex-wrap items-center gap-2">
                          {confirmDeleteId === conversation.id ? (
                            <>
                              <span className="text-sm font-semibold text-signal">¿Eliminar?</span>
                              <button type="button" onClick={() => void deleteConversation(conversation)} disabled={pendingId === conversation.id} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-signal px-4 text-sm font-bold text-white disabled:opacity-60">
                                <TrashIcon className="h-4 w-4" /> Confirmar
                              </button>
                              <button type="button" onClick={() => setConfirmDeleteId(null)} className="min-h-11 rounded-xl border border-control px-4 text-sm font-bold">Cancelar</button>
                            </>
                          ) : (
                            <>
                              <button type="button" onClick={() => { setEditingId(conversation.id); setRenameValue(conversation.title); }} className="min-h-11 rounded-xl border border-control px-4 text-sm font-bold hover:border-ink">Renombrar</button>
                               <button type="button" onClick={() => void archiveConversation(conversation)} disabled={pendingId === conversation.id} className="min-h-11 rounded-xl border border-control px-4 text-sm font-bold hover:border-ink">{conversation.status === "active" ? "Archivar" : "Reabrir"}</button>
                              <button type="button" onClick={() => void deleteConversation(conversation)} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-bold text-signal hover:bg-signal/5">
                                <TrashIcon className="h-4 w-4" /> Eliminar
                              </button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}
