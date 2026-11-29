"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArtifactRenderer } from "@/components/artifacts/artifact-renderer";
import { CalendarIcon, ChatIcon, CloseIcon, ToolsIcon } from "@/components/icons";
import { apiRequest } from "@/lib/client/api";
import { saveCalendarPlan } from "@/lib/client/plans";
import { DEFAULT_TIME_ZONE, getTodayInTimeZone, startOfWeek } from "@/lib/calendar/dates";
import { buildToolSourceKey } from "@/lib/artifacts/identity";
import type { RiderProfile } from "@/lib/types";

type ToolName = "power_zones" | "tss" | "weekly_plan";

interface ToolRequestPayload {
  tool: ToolName;
  input: Record<string, unknown>;
}

export interface ToolProfileDefaults {
  level: RiderProfile["level"];
  availableDays: number | null;
  goal: RiderProfile["goal"];
  weeklyHours: number | null;
}

const PLAN_GOALS = ["resistencia", "potencia", "velocidad", "fondo", "general"] as const;
type PlanGoal = (typeof PLAN_GOALS)[number];

function planGoal(value: RiderProfile["goal"]): PlanGoal {
  if (value && (PLAN_GOALS as readonly string[]).includes(value)) return value as PlanGoal;
  if (value === "salud") return "general";
  return "resistencia";
}

function levelLabel(value: string | null): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "Sin definir";
}

const tabs: Array<{ id: ToolName; label: string }> = [
  { id: "power_zones", label: "Zonas de potencia" },
  { id: "tss", label: "TSS de una sesión" },
  { id: "weekly_plan", label: "Plan semanal" },
];

const inputClass = "min-h-12 w-full rounded-xl border border-control/80 bg-paper px-4 font-medium transition-all focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/15";

function MissingFtpMessage({ profileHref }: { profileHref: string }) {
  return (
    <div className="mt-5 rounded-xl border border-line bg-canvas/60 p-4">
      <p className="font-bold text-ink">Todavía no tenés un FTP registrado</p>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Para calcular zonas de potencia o TSS, estimá tu FTP indicando tu peso y nivel desde tu perfil.
      </p>
      <Link href={profileHref} className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-signal px-4 font-bold text-white transition-colors hover:bg-ink">
        Configurar FTP
      </Link>
    </div>
  );
}

export function ToolsWorkspace({
  defaultFtpWatts = null,
  profileHref = "/profile",
  profileDefaults = null,
}: {
  defaultFtpWatts?: number | null;
  profileHref?: string;
  profileDefaults?: Partial<ToolProfileDefaults> | null;
}) {
  const [activeTool, setActiveTool] = useState<ToolName>("power_zones");
  const [ftp, setFtp] = useState(defaultFtpWatts?.toString() ?? "");
  const hasFtp = defaultFtpWatts !== null && defaultFtpWatts !== undefined;
  const [duration, setDuration] = useState("90");
  const [tssFtp, setTssFtp] = useState(defaultFtpWatts?.toString() ?? "");
  const [intensity, setIntensity] = useState("90");
  const [normalizedPower, setNormalizedPower] = useState("");
  const [level, setLevel] = useState<string>(profileDefaults?.level ?? "principiante");
  const [profileLevel, setProfileLevel] = useState<string | null>(profileDefaults?.level ?? null);
  const [availableDays, setAvailableDays] = useState(profileDefaults?.availableDays?.toString() ?? "3");
  const [goal, setGoal] = useState<PlanGoal>(planGoal(profileDefaults?.goal ?? null));
  const [weeklyHours, setWeeklyHours] = useState(profileDefaults?.weeklyHours?.toString() ?? "4");
  const [weekStart, setWeekStart] = useState(() => startOfWeek(getTodayInTimeZone(DEFAULT_TIME_ZONE)));
  const [artifacts, setArtifacts] = useState<unknown>(null);
  const [sourceKey, setSourceKey] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingPlanPayload, setPendingPlanPayload] = useState<ToolRequestPayload | null>(null);
  const [levelDialogOpen, setLevelDialogOpen] = useState(false);
  const levelDialogRef = useRef<HTMLDialogElement>(null);
  const hasPlanDefaults = Boolean(
    profileDefaults?.level
    || profileDefaults?.availableDays != null
    || profileDefaults?.goal
    || profileDefaults?.weeklyHours != null,
  );

  useEffect(() => {
    if (!levelDialogOpen) return;
    const bodyOverflow = document.body.style.overflow;
    const htmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = htmlOverflow;
    };
  }, [levelDialogOpen]);

  function selectTool(tool: ToolName) {
    setActiveTool(tool);
    setArtifacts(null);
    setSourceKey(null);
    setError(null);
  }

  async function calculate(payload: ToolRequestPayload) {
    setPending(true);
    setError(null);
    try {
      const result = await apiRequest<{ artifacts: unknown }>("/api/tools/calculate", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setArtifacts(result.artifacts);
      setSourceKey(buildToolSourceKey(payload.tool, payload.input));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo calcular el resultado.");
    } finally {
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);

    const payload: ToolRequestPayload = activeTool === "power_zones"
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

    if (activeTool === "weekly_plan" && profileLevel && level !== profileLevel) {
      setPendingPlanPayload(payload);
      setLevelDialogOpen(true);
      levelDialogRef.current?.showModal();
      return;
    }

    await calculate(payload);
  }

  async function resolveLevelChange(updateProfile: boolean) {
    const payload = pendingPlanPayload;
    if (!payload) return;
    const nextLevel = level;
    levelDialogRef.current?.close();
    setLevelDialogOpen(false);
    setPendingPlanPayload(null);

    if (updateProfile) {
      try {
        await apiRequest("/api/profile/me", {
          method: "PATCH",
          body: JSON.stringify({ level: nextLevel }),
        });
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "No se pudo actualizar el nivel del perfil.");
        return;
      }
    }

    setProfileLevel(nextLevel);
    await calculate(payload);
  }

  return (
    <main className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8 sm:py-14">
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Calculadoras técnicas</p>
        <h1 className="mt-2 font-display text-5xl font-bold sm:text-6xl">Herramientas de entrenamiento</h1>
        <p className="mt-4 leading-relaxed text-muted">
          Calcula zonas de potencia, TSS o una semana de entrenamiento con fórmulas estándar y visualiza los resultados en tablas y gráficos.
        </p>
        <p className="mt-3 leading-relaxed text-muted">
          Las <strong className="text-ink">zonas de potencia</strong> son rangos de intensidad calculados a partir de tu FTP para dosificar el esfuerzo; el <strong className="text-ink">TSS</strong> estima la carga de una sesión combinando su duración y su intensidad relativa.
        </p>
      </div>

      <div className="mt-8 overflow-hidden rounded-[24px] border border-line bg-paper shadow-[0_18px_45px_rgb(23_53_43/0.08)]">
        <div aria-hidden="true" className="flex items-center gap-2 border-b border-line/70 bg-canvas/80 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-signal/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-warning/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
          <span className="ml-2 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Calculadoras técnicas</span>
        </div>

        <div className="bg-canvas/60 px-2 pt-2 sm:px-3">
          <div role="tablist" aria-label="Herramientas disponibles" className="tab-scroll flex items-end gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={activeTool === tab.id}
                aria-controls={`panel-${tab.id}`}
                onClick={() => selectTool(tab.id)}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-t-xl border px-3.5 py-2.5 text-sm font-bold transition-colors ${
                  activeTool === tab.id
                    ? "relative z-10 -mb-px border-line border-b-paper bg-paper text-ink shadow-[0_-2px_8px_rgb(23_53_43/0.06)]"
                    : "border-transparent text-muted hover:border-line/70 hover:bg-paper/70 hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-line p-5 sm:p-8">
          <div role="tabpanel" id={`panel-${activeTool}`} aria-labelledby={`tab-${activeTool}`} className="grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
            <form onSubmit={(event) => void submit(event)} className="rounded-2xl border border-line bg-paper p-5">
          <div className="flex items-center gap-2">
            <ToolsIcon className="h-5 w-5 text-signal" />
            <h2 className="text-lg font-bold">{tabs.find((tab) => tab.id === activeTool)?.label}</h2>
          </div>

          {activeTool === "power_zones" ? (
            hasFtp ? (
              <div className="mt-5">
                <label htmlFor="ftp" className="mb-2 block text-sm font-bold">FTP en vatios</label>
                <input id="ftp" type="number" min="50" max="2000" required value={ftp} onChange={(event) => setFtp(event.target.value)} className={inputClass} />
                <p className="mt-2 text-xs text-muted">Valor precargado desde tu perfil. Podés ajustarlo antes de calcular.</p>
              </div>
            ) : (
              <MissingFtpMessage profileHref={profileHref} />
            )
          ) : null}

          {activeTool === "tss" ? (
            hasFtp ? (
              <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="duration" className="mb-2 block text-sm font-bold">Duración en minutos</label>
                <input id="duration" type="number" min="1" max="1440" required value={duration} onChange={(event) => setDuration(event.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="tss-ftp" className="mb-2 block text-sm font-bold">FTP en vatios</label>
                <input id="tss-ftp" type="number" min="50" max="2000" required value={tssFtp} onChange={(event) => setTssFtp(event.target.value)} className={inputClass} />
                <p className="mt-2 text-xs text-muted">Valor precargado desde tu perfil. Podés ajustarlo antes de calcular.</p>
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
            ) : (
              <MissingFtpMessage profileHref={profileHref} />
            )
          ) : null}

          {activeTool === "weekly_plan" ? (
            <div className="mt-5 space-y-4">
              {hasPlanDefaults ? (
                <p className="rounded-xl border border-line bg-canvas/60 p-3 text-sm leading-relaxed text-muted">
                  Los datos disponibles de nivel, días, objetivo y horas semanales se cargaron desde tu perfil. Podés cambiarlos para este cálculo.
                </p>
              ) : null}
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
                <select id="goal" value={goal} onChange={(event) => setGoal(event.target.value as PlanGoal)} className={inputClass}>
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
              </div>
            </div>
          ) : null}

          {error ? <p role="alert" className="mt-4 rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
          {!((activeTool === "power_zones" || activeTool === "tss") && !hasFtp) ? (
            <button type="submit" disabled={pending} className="mt-6 min-h-12 w-full rounded-xl bg-signal px-5 font-bold text-white hover:bg-ink disabled:opacity-60">
              {pending ? "Calculando…" : "Calcular y visualizar"}
            </button>
          ) : null}
        </form>

        <div>
          {artifacts ? (
            <>
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-4xl font-bold">Resultado</h2>
                  <p className="text-sm text-muted">Calculado con datos ingresados en este formulario.</p>
                </div>
                {activeTool === "weekly_plan" ? (
                  <Link href="/calendar" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-control bg-paper px-4 text-sm font-bold hover:border-ink">
                    <CalendarIcon className="h-5 w-5" /> Abrir calendario
                  </Link>
                ) : null}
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
      </div>
      </div>

      <dialog
        ref={levelDialogRef}
        aria-labelledby="level-change-title"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-paper p-0 text-ink shadow-overlay backdrop:bg-ink/60"
        onClose={() => {
          setLevelDialogOpen(false);
          setPendingPlanPayload(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) levelDialogRef.current?.close();
        }}
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id="level-change-title" className="font-display text-2xl font-bold">Nivel del plan modificado</h2>
            <button type="button" onClick={() => levelDialogRef.current?.close()} aria-label="Cerrar" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-control transition-colors hover:border-ink">
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Tu perfil tiene nivel <strong>{levelLabel(profileLevel)}</strong> y seleccionaste <strong>{levelLabel(level)}</strong>. ¿Querés actualizar el nivel en tu perfil?
          </p>
          <p className="mt-2 text-xs text-muted">El cálculo se hará con el nivel seleccionado en ambos casos.</p>
          <div className="mt-5 flex flex-col gap-2">
            <button type="button" onClick={() => void resolveLevelChange(true)} className="min-h-11 rounded-xl bg-signal px-4 font-bold text-white transition-colors hover:bg-ink">
              Sí, actualizar nivel
            </button>
            <button type="button" onClick={() => void resolveLevelChange(false)} className="min-h-11 rounded-xl border border-control px-4 font-semibold transition-colors hover:border-ink">
              No, solo calcular
            </button>
          </div>
        </div>
      </dialog>
    </main>
  );
}
