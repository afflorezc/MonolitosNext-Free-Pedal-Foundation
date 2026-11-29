"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useTransition, useState } from "react";
import { CalendarIcon, ChatIcon, ChevronLeftIcon, ChevronRightIcon, ToolsIcon } from "@/components/icons";
import { SessionDialog, type SessionUpdate } from "@/components/calendar/session-dialog";
import { apiRequest } from "@/lib/client/api";
import {
  addDaysToDateOnly,
  formatDateOnlyLabel,
  formatDateOnlyWeekday,
  formatWeekRange,
  getTodayInTimeZone,
  getWeekDates,
  startOfWeek,
} from "@/lib/calendar/dates";
import type { TrainingSession, TrainingSessionStatus } from "@/lib/types";

const statusLabels: Record<TrainingSessionStatus, string> = {
  planned: "Planificada",
  completed: "Completada",
  skipped: "Omitida",
};

const statusStyles: Record<TrainingSessionStatus, string> = {
  planned: "border-sky bg-sky/25",
  completed: "border-success/40 bg-success/10",
  skipped: "border-line bg-canvas",
};

function SessionButton({ session, onSelect }: { session: TrainingSession; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full min-w-0 break-words rounded-xl border p-3 text-left transition-all duration-150 hover:border-ink hover:shadow-sm hover:-translate-y-0.5 [overflow-wrap:anywhere] ${statusStyles[session.status]}`}
    >
      <span className="flex min-w-0 w-full flex-col items-start gap-2">
        <span data-session-title="true" className="w-full min-w-0 break-words font-bold leading-snug text-ink [overflow-wrap:anywhere]">{session.title}</span>
        <span className="shrink-0 rounded-full bg-paper/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink shadow-xs">{statusLabels[session.status]}</span>
      </span>
      <span className="tabular mt-2 block text-xs text-muted font-medium">
        {session.durationMinutes ? `${session.durationMinutes} min` : "Duración libre"}
        {session.zone ? ` · ${session.zone}` : ""}
        {session.estimatedTss !== null ? ` · ${Math.round(session.estimatedTss)} TSS` : ""}
      </span>
    </button>
  );
}

export function CalendarView({
  initialSessions,
  weekStart,
  timeZone,
}: {
  initialSessions: TrainingSession[];
  weekStart: string;
  timeZone: string;
}) {
  const router = useRouter();
  const [sessions, setSessions] = useState(initialSessions);
  const [selectedSession, setSelectedSession] = useState<TrainingSession | null>(null);
  const [pending, startTransition] = useTransition();
  const dates = useMemo(() => getWeekDates(weekStart), [weekStart]);
  const totalTss = sessions.reduce((total, session) => total + (session.estimatedTss ?? 0), 0);

  function navigate(week: string) {
    startTransition(() => router.push(`/calendar?week=${week}`));
  }

  async function saveSession(id: string, input: SessionUpdate) {
    const result = await apiRequest<{ session: TrainingSession }>(`/api/calendar/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
    setSessions((current) => current
      .map((session) => session.id === id ? result.session : session)
      .filter((session) => session.sessionDate >= weekStart && session.sessionDate <= addDaysToDateOnly(weekStart, 6))
      .sort((a, b) => a.sessionDate.localeCompare(b.sessionDate)));
  }

  async function deleteSession(id: string) {
    await apiRequest(`/api/calendar/${id}`, { method: "DELETE" });
    setSessions((current) => current.filter((session) => session.id !== id));
  }

  return (
    <main className="mx-auto min-w-0 w-full max-w-[1440px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Tu entrenamiento</p>
          <h1 className="mt-2 font-display text-5xl font-bold sm:text-6xl">Calendario</h1>
          <p className="mt-2 text-muted">{formatWeekRange(weekStart, timeZone)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => navigate(addDaysToDateOnly(weekStart, -7))} disabled={pending} aria-label="Semana anterior" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-control bg-paper hover:border-ink disabled:opacity-60">
            <ChevronLeftIcon className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => navigate(startOfWeek(getTodayInTimeZone(timeZone)))} disabled={pending} className="min-h-11 rounded-xl border border-control bg-paper px-4 text-sm font-bold hover:border-ink disabled:opacity-60">Esta semana</button>
          <button type="button" onClick={() => navigate(addDaysToDateOnly(weekStart, 7))} disabled={pending} aria-label="Semana siguiente" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-control bg-paper hover:border-ink disabled:opacity-60">
            <ChevronRightIcon className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="mt-7 grid gap-3 sm:grid-cols-3">
        {[
          ["Sesiones", String(sessions.length)],
          ["TSS Estimado", String(Math.round(totalTss))],
          ["Completadas", String(sessions.filter((session) => session.status === "completed").length)],
        ].map(([label, value]) => (
          <div key={label} className="relative overflow-hidden rounded-2xl border border-line bg-paper p-4 shadow-[0_8px_24px_rgb(23_53_43/0.05)] transition-colors hover:border-signal/50">
            <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-signal/75" />
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
            <p className="tabular mt-2 text-3xl font-bold text-ink">{value}</p>
          </div>
        ))}
      </div>

      {sessions.length === 0 ? (
        <div className="mt-8 rounded-[20px] border border-dashed border-control bg-paper p-8 text-center sm:p-12">
          <CalendarIcon className="mx-auto h-8 w-8 text-signal" />
          <h2 className="mt-4 font-display text-4xl font-bold">Tu semana está libre</h2>
          <p className="mx-auto mt-3 max-w-lg leading-relaxed text-muted">Genera un plan en el chat o desde Herramientas y guárdalo aquí para ajustarlo según tu disponibilidad.</p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/chat" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-signal px-5 font-bold text-white hover:bg-ink"><ChatIcon className="h-5 w-5" /> Consultar al asistente</Link>
            <Link href="/tools" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-control px-5 font-bold hover:border-ink"><ToolsIcon className="h-5 w-5" /> Crear plan</Link>
          </div>
        </div>
      ) : (
        <>
          <div className="artifact-scroll mt-8 hidden rounded-2xl border border-line bg-paper lg:block">
            <table className="w-full min-w-[980px] table-fixed border-collapse">
              <caption className="sr-only">Sesiones de la semana del {formatWeekRange(weekStart, timeZone)}</caption>
              <thead>
                <tr>
                  {dates.map((date) => (
                    <th key={date} scope="col" className="border-b border-r border-line px-3 py-4 text-left last:border-r-0">
                      <span className="block text-xs font-bold uppercase tracking-wide text-muted">{formatDateOnlyWeekday(date)}</span>
                      <span className="mt-1 block font-display text-3xl font-bold">{formatDateOnlyLabel(date, timeZone)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  {dates.map((date) => {
                    const daySessions = sessions.filter((session) => session.sessionDate === date);
                    return (
                      <td key={date} className="h-56 min-w-0 break-words align-top border-r border-line p-3 last:border-r-0 [overflow-wrap:anywhere]">
                        {daySessions.length === 0 ? <p className="text-sm text-muted">Descanso</p> : (
                          <ul className="space-y-2">
                            {daySessions.map((session) => <li key={session.id}><SessionButton session={session} onSelect={() => setSelectedSession(session)} /></li>)}
                          </ul>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-8 space-y-6 lg:hidden">
            {dates.map((date) => {
              const daySessions = sessions.filter((session) => session.sessionDate === date);
              return (
                <section key={date} aria-labelledby={`day-${date}`} className="rounded-2xl border border-line bg-paper p-4">
                  <div className="flex items-baseline justify-between gap-3 border-b border-line pb-3">
                    <h2 id={`day-${date}`} className="font-display text-3xl font-bold capitalize">{formatDateOnlyWeekday(date)}</h2>
                    <p className="text-sm text-muted">{formatDateOnlyLabel(date, timeZone)}</p>
                  </div>
                  {daySessions.length === 0 ? <p className="mt-4 text-sm text-muted">Descanso</p> : (
                    <ul className="mt-3 space-y-2">
                      {daySessions.map((session) => <li key={session.id}><SessionButton session={session} onSelect={() => setSelectedSession(session)} /></li>)}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}

      {selectedSession ? (
        <SessionDialog
          key={selectedSession.id}
          session={selectedSession}
          onClose={() => setSelectedSession(null)}
          onSave={saveSession}
          onDelete={deleteSession}
        />
      ) : null}
      <p className="sr-only" role="status" aria-live="polite">{pending ? "Cargando otra semana." : ""}</p>
    </main>
  );
}
