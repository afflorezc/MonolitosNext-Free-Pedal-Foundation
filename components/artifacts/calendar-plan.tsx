"use client";

import { useState } from "react";
import { CalendarIcon, CheckIcon } from "@/components/icons";
import { formatDateOnlyLabel, formatWeekRange, getWeekDates } from "@/lib/calendar/dates";
import type { CalendarPlanArtifactData } from "@/lib/artifacts/types";

function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return hours > 0 ? `${hours} h${remaining > 0 ? ` ${remaining} min` : ""}` : `${remaining} min`;
}

export function CalendarPlan({
  artifact,
  onSavePlan,
}: {
  artifact: CalendarPlanArtifactData;
  onSavePlan?: (artifact: CalendarPlanArtifactData) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dates = getWeekDates(artifact.data.weekStart);

  async function save() {
    if (!onSavePlan || pending || saved) return;
    setPending(true);
    setError(null);
    try {
      await onSavePlan(artifact);
      setSaved(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar el plan.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby={`${artifact.id}-title`} className="min-w-0 overflow-hidden rounded-2xl border border-line bg-paper">
      <div className="flex flex-col gap-4 border-b border-line bg-canvas/60 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-signal">
            <CalendarIcon className="h-5 w-5" />
            <p className="text-xs font-bold uppercase tracking-[0.12em]">Calendario de entrenamiento</p>
          </div>
          <h3 id={`${artifact.id}-title`} className="mt-1 min-w-0 break-words font-display text-3xl font-bold [overflow-wrap:anywhere]">{artifact.title}</h3>
          <p className="mt-1 text-sm text-muted">{formatWeekRange(artifact.data.weekStart, artifact.data.timeZone)}</p>
        </div>
        {onSavePlan ? (
          <button
            type="button"
            onClick={() => void save()}
            disabled={pending || saved}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-signal px-4 text-sm font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saved ? <CheckIcon className="h-5 w-5" /> : <CalendarIcon className="h-5 w-5" />}
            {saved ? "Plan guardado" : pending ? "Guardando…" : "Guardar en calendario"}
          </button>
        ) : null}
      </div>

      <div className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-7">
        {dates.map((date) => {
          const sessions = artifact.data.sessions.filter((session) => session.date === date);
          return (
            <div key={date} className="min-h-32 min-w-0 bg-paper p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-muted">{formatDateOnlyLabel(date, artifact.data.timeZone)}</p>
              {sessions.length === 0 ? (
                <p className="mt-4 text-sm text-muted">Descanso</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {sessions.map((session) => (
                    <li key={session.key} className="min-w-0 rounded-lg border border-sky bg-sky/25 p-2.5">
                      <p className="min-w-0 break-words text-sm font-bold leading-snug [overflow-wrap:anywhere]">{session.title}</p>
                      <p className="tabular mt-1 text-xs text-muted">{formatDuration(session.durationMinutes)} · {session.zone}</p>
                      <p className="tabular mt-1 text-xs font-semibold">{Math.round(session.estimatedTss)} TSS</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line px-4 py-3 text-xs text-muted sm:px-5">
        {artifact.data.weeklyHours !== undefined ? <span>{artifact.data.weeklyHours} h planificadas</span> : null}
        {artifact.data.estimatedWeeklyTss !== undefined ? <span>{Math.round(artifact.data.estimatedWeeklyTss)} TSS estimados</span> : null}
        <span>Zona horaria: {artifact.data.timeZone}</span>
      </div>
      {error ? <p role="alert" className="border-t border-signal/20 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
      <p className="sr-only" role="status" aria-live="polite">{saved ? "Plan guardado en el calendario." : ""}</p>
    </section>
  );
}
