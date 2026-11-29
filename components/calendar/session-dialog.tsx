"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { CloseIcon, TrashIcon } from "@/components/icons";
import type { TrainingSession, TrainingSessionStatus } from "@/lib/types";

export interface SessionUpdate {
  sessionDate: string;
  title: string;
  status: TrainingSessionStatus;
  notes: string;
}

export function SessionDialog({
  session,
  onClose,
  onSave,
  onDelete,
}: {
  session: TrainingSession;
  onClose: () => void;
  onSave: (id: string, input: SessionUpdate) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(session.title);
  const [sessionDate, setSessionDate] = useState(session.sessionDate);
  const [status, setStatus] = useState<TrainingSessionStatus>(session.status);
  const [notes, setNotes] = useState(session.notes);
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, [session]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await onSave(session.id, { title: title.trim(), sessionDate, status, notes: notes.trim() });
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar la sesión.");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await onDelete(session.id);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo eliminar la sesión.");
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="session-dialog-title"
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-line bg-paper p-5 text-ink shadow-overlay backdrop:bg-ink/60 sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-signal">Sesión guardada</p>
          <h2 id="session-dialog-title" className="mt-1 font-display text-4xl font-bold">Editar entrenamiento</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar edición" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-control">
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={(event) => void submit(event)} className="mt-6 space-y-4">
        <div>
          <label htmlFor="session-title" className="mb-2 block text-sm font-bold">Título</label>
          <input id="session-title" value={title} onChange={(event) => setTitle(event.target.value)} required minLength={2} maxLength={240} autoFocus className="min-h-12 w-full rounded-xl border border-control bg-paper px-4 focus:border-signal" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="session-date" className="mb-2 block text-sm font-bold">Fecha</label>
            <input id="session-date" type="date" value={sessionDate} onChange={(event) => setSessionDate(event.target.value)} required className="min-h-12 w-full rounded-xl border border-control bg-paper px-4 focus:border-signal" />
          </div>
          <div>
            <label htmlFor="session-status" className="mb-2 block text-sm font-bold">Estado</label>
            <select id="session-status" value={status} onChange={(event) => setStatus(event.target.value as TrainingSessionStatus)} className="min-h-12 w-full rounded-xl border border-control bg-paper px-4 focus:border-signal">
              <option value="planned">Planificada</option>
              <option value="completed">Completada</option>
              <option value="skipped">Omitida</option>
            </select>
          </div>
        </div>
        <div>
          <label htmlFor="session-notes" className="mb-2 block text-sm font-bold">Notas</label>
          <textarea id="session-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2000} rows={4} placeholder="Sensaciones, ajustes, recordatorios…" className="min-h-24 w-full rounded-xl border border-control bg-paper px-4 py-3 focus:border-signal" />
        </div>
        {error ? <p role="alert" className="rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-signal">¿Eliminar?</span>
              <button type="button" onClick={() => void remove()} disabled={pending} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-signal px-4 text-sm font-bold text-white disabled:opacity-60">
                <TrashIcon className="h-4 w-4" /> Confirmar
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="min-h-11 rounded-xl border border-control px-4 text-sm font-bold">Cancelar</button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex min-h-11 items-center gap-2 self-start rounded-xl px-3 text-sm font-bold text-signal hover:bg-signal/5">
              <TrashIcon className="h-4 w-4" /> Eliminar
            </button>
          )}
          <button type="submit" disabled={pending} className="min-h-11 rounded-xl bg-ink px-5 font-bold text-white disabled:opacity-60">
            {pending ? "Guardando…" : "Guardar cambios"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
