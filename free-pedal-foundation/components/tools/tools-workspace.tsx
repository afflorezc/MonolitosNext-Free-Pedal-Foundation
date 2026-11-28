"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArtifactRenderer } from "@/components/artifacts/artifact-renderer";
import { CalendarIcon, ChatIcon, ToolsIcon } from "@/components/icons";
import { apiRequest } from "@/lib/client/api";
import { saveCalendarPlan } from "@/lib/client/plans";
import { DEFAULT_TIME_ZONE, getTodayInTimeZone, startOfWeek } from "@/lib/calendar/dates";
import { buildToolSourceKey } from "@/lib/artifacts/identity";

type ToolName = "power_zones" | "tss" | "weekly_plan";

const tabs: Array<{ id: ToolName; label: string }> = [
  { id: "power_zones", label: "Zonas de potencia" },
  { id: "tss", label: "TSS de una sesión" },
  { id: "weekly_plan", label: "Plan semanal" },
];

const inputClass = "min-h-12 w-full rounded-xl border border-control/80 bg-paper px-4 font-medium transition-all focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/15";

export function ToolsWorkspace() {
  const [activeTool, setActiveTool] = useState<ToolName>("power_zones");
  const [ftp, setFtp] = useState("250");
  const [duration, setDuration] = useState("90");
  const [tssFtp, setTssFtp] = useState("250");
  const [intensity, setIntensity] = useState("90");
  const [normalizedPower, setNormalizedPower] = useState("");
  const [level, setLevel] = useState("principiante");
  const [availableDays, setAvailableDays] = useState("3");
  const [goal, setGoal] = useState("resistencia");
  const [weeklyHours, setWeeklyHours] = useState("4");
  const [weekStart, setWeekStart] = useState(() => startOfWeek(getTodayInTimeZone(DEFAULT_TIME_ZONE)));
  const [artifacts, setArtifacts] = useState<unknown>(null);
  const [sourceKey, setSourceKey] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function selectTool(tool: ToolName) {
    setActiveTool(tool);
    setArtifacts(null);
    setSourceKey(null);
    setError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const payload = activeTool === "power_zones"
        ? { tool: activeTool, input: { ftpWatts: Number(ftp) } }
        : activeTool === "tss"
          ? {
              tool: activeTool,
              input: {
                durationMinutes: Number(duration),
                ftpWatts: Number(tssFtp),
                intensityFtpPct: Number(intensity),
                ...(normalizedPower.trim() ? { normalizedPowerWatts: Number(normalizedPower) } : {}),
              },
            }
          : {
              tool: activeTool,
              input: {
                level,
                availableDays: Number(availableDays),
                goal,
                weeklyHours: Number(weeklyHours),
                weekStart: startOfWeek(weekStart),
                timeZone: DEFAULT_TIME_ZONE,
              },
            };
      const result = await apiRequest<{ artifacts: unknown }>("/api/tools/calculate", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setArtifacts(result.artifacts);
      setSourceKey(buildToolSourceKey(activeTool, payload.input));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo calcular el resultado.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8 sm:py-14">
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Calculadoras técnicas</p>
        <h1 className="mt-2 font-display text-5xl font-bold sm:text-6xl">Herramientas de entrenamiento</h1>
        <p className="mt-4 leading-relaxed text-muted">
          Calcula zonas de potencia, TSS o una semana de entrenamiento con fórmulas estándar y visualiza los resultados en tablas y gráficos.
        </p>
      </div>

      <div role="tablist" aria-label="Herramientas disponibles" className="mt-8 flex flex-col gap-2 sm:flex-row">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={activeTool === tab.id}
            aria-controls={`panel-${tab.id}`}
            onClick={() => selectTool(tab.id)}
            className={`min-h-12 rounded-xl border px-4 text-left text-sm font-bold sm:text-center ${
              activeTool === tab.id ? "border-ink bg-ink text-paper" : "border-control bg-paper hover:border-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <form onSubmit={(event) => void submit(event)} className="rounded-2xl border border-line bg-paper p-5" role="tabpanel" id={`panel-${activeTool}`} aria-labelledby={`tab-${activeTool}`}>
          <div className="flex items-center gap-2">
            <ToolsIcon className="h-5 w-5 text-signal" />
            <h2 className="text-lg font-bold">{tabs.find((tab) => tab.id === activeTool)?.label}</h2>
          </div>

          {activeTool === "power_zones" ? (
            <div className="mt-5">
              <label htmlFor="ftp" className="mb-2 block text-sm font-bold">FTP en vatios</label>
              <input id="ftp" type="number" min="50" max="2000" required value={ftp} onChange={(event) => setFtp(event.target.value)} className={inputClass} />
              <p className="mt-2 text-xs text-muted">Usa tu FTP medido o una referencia conocida.</p>
            </div>
          ) : null}

          {activeTool === "tss" ? (
            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="duration" className="mb-2 block text-sm font-bold">Duración en minutos</label>
                <input id="duration" type="number" min="1" max="1440" required value={duration} onChange={(event) => setDuration(event.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="tss-ftp" className="mb-2 block text-sm font-bold">FTP en vatios</label>
                <input id="tss-ftp" type="number" min="1" max="2000" required value={tssFtp} onChange={(event) => setTssFtp(event.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="intensity" className="mb-2 block text-sm font-bold">Intensidad (% FTP)</label>
                <input id="intensity" type="number" min="1" max="300" required value={intensity} onChange={(event) => setIntensity(event.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="normalized-power" className="mb-2 block text-sm font-bold">Potencia normalizada (opcional)</label>
                <input id="normalized-power" type="number" min="1" max="3000" value={normalizedPower} onChange={(event) => setNormalizedPower(event.target.value)} className={inputClass} />
                <p className="mt-2 text-xs text-muted">Si la ingresas, tendrá prioridad sobre el porcentaje de intensidad.</p>
              </div>
            </div>
          ) : null}

          {activeTool === "weekly_plan" ? (
            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="level" className="mb-2 block text-sm font-bold">Nivel</label>
                <select id="level" value={level} onChange={(event) => setLevel(event.target.value)} className={inputClass}>
                  <option value="principiante">Principiante</option>
                  <option value="intermedio">Intermedio</option>
                  <option value="avanzado">Avanzado</option><option value="experto">Experto</option>
                </select>
              </div>
              <div>
                <label htmlFor="available-days" className="mb-2 block text-sm font-bold">Días disponibles</label>
                <input id="available-days" type="number" min="1" max="7" required value={availableDays} onChange={(event) => setAvailableDays(event.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="goal" className="mb-2 block text-sm font-bold">Objetivo</label>
                <select id="goal" value={goal} onChange={(event) => setGoal(event.target.value)} className={inputClass}>
                  <option value="resistencia">Resistencia</option>
                  <option value="potencia">Potencia</option>
                  <option value="velocidad">Velocidad</option>
                  <option value="fondo">Fondo</option>
                  <option value="general">General</option>
                </select>
              </div>
              <div>
                <label htmlFor="weekly-hours" className="mb-2 block text-sm font-bold">Horas semanales</label>
                <input id="weekly-hours" type="number" min="1" max="30" step="0.5" required value={weeklyHours} onChange={(event) => setWeeklyHours(event.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="week-start" className="mb-2 block text-sm font-bold">Inicio de la semana</label>
                <input id="week-start" type="date" required value={weekStart} onChange={(event) => setWeekStart(event.target.value)} className={inputClass} />
                <p className="mt-2 text-xs text-muted">Zona horaria del plan: {DEFAULT_TIME_ZONE}</p>
              </div>
            </div>
          ) : null}

          {error ? <p role="alert" className="mt-4 rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
          <button type="submit" disabled={pending} className="mt-6 min-h-12 w-full rounded-xl bg-signal px-5 font-bold text-white hover:bg-ink disabled:opacity-60">
            {pending ? "Calculando…" : "Calcular y visualizar"}
          </button>
        </form>

        <div>
          {artifacts ? (
            <>
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-4xl font-bold">Resultado</h2>
                  <p className="text-sm text-muted">Calculado con datos ingresados en este formulario.</p>
                </div>
                <Link href="/calendar" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-control bg-paper px-4 text-sm font-bold hover:border-ink">
                  <CalendarIcon className="h-5 w-5" /> Abrir calendario
                </Link>
              </div>
              <ArtifactRenderer
                artifacts={artifacts}
                onSavePlan={sourceKey ? async (artifact) => {
                  await saveCalendarPlan({
                    artifact,
                    sourceKey,
                  });
                } : undefined}
              />
            </>
          ) : (
            <div className="rounded-[20px] border border-dashed border-control bg-paper p-8 text-center sm:p-12">
              <ToolsIcon className="mx-auto h-8 w-8 text-signal" />
              <h2 className="mt-4 font-display text-4xl font-bold">El resultado aparecerá aquí</h2>
              <p className="mx-auto mt-3 max-w-md leading-relaxed text-muted">Completa el formulario para visualizar métricas, gráficos y, cuando corresponda, guardar el plan en tu calendario.</p>
              <Link href="/chat" className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-control px-5 font-bold hover:border-ink"><ChatIcon className="h-5 w-5" /> Consultar al asistente</Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
