"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { TagInput } from "@/components/profile/tag-input";
import { estimateFtpRange } from "@/lib/profiles/derivation";
import type { Confidence, FtpStatus, RiderLevel, RiderProfile, TrainingBasis } from "@/lib/types";

type Modality = NonNullable<RiderProfile["modality"]>;
type Goal = NonNullable<RiderProfile["goal"]>;
type LevelSource = NonNullable<RiderProfile["levelSource"]>;

export interface ProfileFormSubmission {
  label?: string;
  isDefault?: boolean;
  ftpStatus?: FtpStatus;
  ftpWatts?: number | null;
  ftpEstimatedWatts?: number | null;
  ftpEstimatedMinWatts?: number | null;
  ftpEstimatedMaxWatts?: number | null;
  ftpConfidence?: Confidence | null;
  weightKg: number | null;
  level: RiderLevel | null;
  levelSource?: LevelSource | null;
  levelConfidence?: Confidence | null;
  modality: Modality | null;
  goal: Goal | null;
  availableDays: number | null;
  weeklyRides: number | null;
  avgRideMinutes: number | null;
  trainingBasis?: TrainingBasis;
  equipment: Record<string, unknown>;
  preferences: Record<string, unknown>;
}

interface RiderProfileFormProps {
  mode: "admin" | "user";
  initialProfile?: RiderProfile | null;
  initialLabel?: string;
  submitLabel: string;
  onSubmit: (values: ProfileFormSubmission) => Promise<void>;
  onSuccess?: () => void;
  onCancel?: () => void;
}

const inputClass = "min-h-11 w-full rounded-xl border border-control bg-paper px-3 focus:border-signal";

function numberOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const number = Number(trimmed);
  return Number.isFinite(number) ? number : null;
}

function integerOrNull(value: string): number | null {
  const number = numberOrNull(value);
  return number === null ? null : Math.trunc(number);
}

function otherTags(value: Record<string, unknown> | null | undefined): string[] {
  if (!value || !Array.isArray(value.other)) return [];
  return value.other.filter((item): item is string => typeof item === "string");
}

function mergeOther(base: Record<string, unknown> | null | undefined, tags: string[]): Record<string, unknown> {
  const next = { ...(base ?? {}) };
  if (tags.length > 0) next.other = tags;
  else delete next.other;
  return next;
}

export function RiderProfileForm({
  mode,
  initialProfile = null,
  initialLabel = "",
  submitLabel,
  onSubmit,
  onSuccess,
  onCancel,
}: RiderProfileFormProps) {
  const isAdmin = mode === "admin";
  const [label, setLabel] = useState(initialProfile?.label ?? initialLabel);
  const [isDefault, setIsDefault] = useState(initialProfile?.isDefault ?? false);
  const [ftpStatus, setFtpStatus] = useState<FtpStatus>(initialProfile?.ftpStatus ?? "unknown");
  const [ftpWatts, setFtpWatts] = useState(
    initialProfile?.ftpStatus === "measured" ? initialProfile.ftpWatts?.toString() ?? "" : "",
  );
  const [weightKg, setWeightKg] = useState(initialProfile?.weightKg?.toString() ?? "");
  const [level, setLevel] = useState(initialProfile?.level ?? "");
  const [levelSource, setLevelSource] = useState<LevelSource>(initialProfile?.levelSource ?? "admin");
  const [levelConfidence, setLevelConfidence] = useState<Confidence>(initialProfile?.levelConfidence ?? (isAdmin ? "high" : "medium"));
  const [trainingBasis, setTrainingBasis] = useState<TrainingBasis>(initialProfile?.trainingBasis ?? "rpe");
  const [modality, setModality] = useState(initialProfile?.modality ?? "");
  const [goal, setGoal] = useState(initialProfile?.goal ?? "");
  const [availableDays, setAvailableDays] = useState(initialProfile?.availableDays?.toString() ?? "");
  const [weeklyRides, setWeeklyRides] = useState(initialProfile?.weeklyRides?.toString() ?? "");
  const [avgRideMinutes, setAvgRideMinutes] = useState(initialProfile?.avgRideMinutes?.toString() ?? "");
  const [equipmentTags, setEquipmentTags] = useState<string[]>(otherTags(initialProfile?.equipment));
  const [preferenceTags, setPreferenceTags] = useState<string[]>(otherTags(initialProfile?.preferences));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmMode, setConfirmMode] = useState<"estimate" | "power" | null>(null);
  const [pendingSubmission, setPendingSubmission] = useState<ProfileFormSubmission | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const confirmDialogRef = useRef<HTMLDialogElement>(null);

  const weight = numberOrNull(weightKg);
  const selectedLevel = (level || null) as RiderLevel | null;
  const estimate = ftpStatus === "estimated" ? estimateFtpRange(weight, selectedLevel) : null;
  const estimateForConfirmation = estimateFtpRange(weight, selectedLevel);

  useEffect(() => {
    if (!confirmOpen) return;
    const bodyOverflow = document.body.style.overflow;
    const htmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = htmlOverflow;
    };
  }, [confirmOpen]);

  function resetConfirmation() {
    setConfirmOpen(false);
    setConfirmMode(null);
    setPendingSubmission(null);
  }

  function openConfirmation(mode: "estimate" | "power", payload: ProfileFormSubmission) {
    setPendingSubmission(payload);
    setConfirmMode(mode);
    setConfirmOpen(true);
    confirmDialogRef.current?.showModal();
  }

  function closeConfirmation() {
    confirmDialogRef.current?.close();
    resetConfirmation();
  }

  async function commit(payload: ProfileFormSubmission) {
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      await onSubmit(payload);
      setSaved(true);
      onSuccess?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar el perfil.");
    } finally {
      setPending(false);
      setPendingSubmission(null);
    }
  }

  function confirmPowerMeter(usedPowerMeter: boolean) {
    if (!pendingSubmission) return;
    const payload = { ...pendingSubmission, ftpConfidence: usedPowerMeter ? "high" as const : "medium" as const };
    closeConfirmation();
    void commit(payload);
  }

  function confirmEstimate(shouldEstimate: boolean) {
    if (!pendingSubmission) return;
    const base = pendingSubmission;
    if (!shouldEstimate) {
      closeConfirmation();
      void commit(base);
      return;
    }
    if (!estimateForConfirmation) {
      closeConfirmation();
      setError("Para estimar el FTP necesitás peso y nivel.");
      return;
    }
    const [minimum, maximum, midpoint] = estimateForConfirmation;
    closeConfirmation();
    void commit({
      ...base,
      ftpStatus: "estimated",
      ftpWatts: null,
      ftpEstimatedWatts: midpoint,
      ftpEstimatedMinWatts: minimum,
      ftpEstimatedMaxWatts: maximum,
      ftpConfidence: "low",
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setSaved(false);

    try {
      const payload: ProfileFormSubmission = {
        weightKg: weight,
        level: selectedLevel,
        modality: (modality || null) as Modality | null,
        goal: (goal || null) as Goal | null,
        availableDays: integerOrNull(availableDays),
        weeklyRides: integerOrNull(weeklyRides),
        avgRideMinutes: integerOrNull(avgRideMinutes),
        trainingBasis,
        equipment: mergeOther(initialProfile?.equipment, equipmentTags),
        preferences: mergeOther(initialProfile?.preferences, preferenceTags),
      };

      if (isAdmin) {
        if (!label.trim()) throw new Error("Ingresá un nombre para el perfil.");
        payload.label = label.trim();
        payload.isDefault = isDefault;
        payload.levelSource = selectedLevel ? levelSource : null;
        payload.levelConfidence = selectedLevel ? levelConfidence : null;

        if (ftpStatus === "measured") {
          const ftp = numberOrNull(ftpWatts);
          if (ftp === null || ftp < 50 || ftp > 2000) throw new Error("El FTP medido debe estar entre 50 y 2000 W.");
          payload.ftpStatus = "measured";
          payload.ftpWatts = ftp;
          payload.ftpEstimatedWatts = null;
          payload.ftpEstimatedMinWatts = null;
          payload.ftpEstimatedMaxWatts = null;
          payload.ftpConfidence = "medium";
        } else if (ftpStatus === "estimated") {
          if (!estimate) throw new Error("Para estimar el FTP necesitás peso y nivel.");
          const [minimum, maximum, midpoint] = estimate;
          payload.ftpStatus = "estimated";
          payload.ftpWatts = null;
          payload.ftpEstimatedWatts = midpoint;
          payload.ftpEstimatedMinWatts = minimum;
          payload.ftpEstimatedMaxWatts = maximum;
          payload.ftpConfidence = "low";
        } else {
          payload.ftpStatus = "unknown";
          payload.ftpWatts = null;
          payload.ftpEstimatedWatts = null;
          payload.ftpEstimatedMinWatts = null;
          payload.ftpEstimatedMaxWatts = null;
          payload.ftpConfidence = null;
        }

        await commit(payload);
        return;
      }

      const ftp = numberOrNull(ftpWatts);
      if (ftp !== null) {
        if (ftp < 50 || ftp > 2000) throw new Error("El FTP medido debe estar entre 50 y 2000 W.");
        openConfirmation("power", {
          ...payload,
          ftpStatus: "measured",
          ftpWatts: ftp,
          ftpEstimatedWatts: null,
          ftpEstimatedMinWatts: null,
          ftpEstimatedMaxWatts: null,
          ftpConfidence: "medium",
        });
        return;
      }

      if (weight !== null && selectedLevel !== null) {
        openConfirmation("estimate", payload);
        return;
      }

      await commit(payload);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar el perfil.");
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5">
      {isAdmin ? (
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div>
            <label htmlFor="profile-label" className="mb-2 block text-sm font-bold">Nombre</label>
            <input id="profile-label" required maxLength={80} value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Nombre" className={inputClass} />
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={isDefault} onChange={(event) => setIsDefault(event.target.checked)} className="h-5 w-5 accent-signal" />
            Predeterminado
          </label>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isAdmin ? (
          <div>
            <label htmlFor="profile-ftp-status" className="mb-2 block text-sm font-bold">Tipo de FTP</label>
            <select id="profile-ftp-status" value={ftpStatus} onChange={(event) => setFtpStatus(event.target.value as FtpStatus)} className={inputClass}>
              <option value="unknown">Desconocido</option>
              <option value="measured">Medido</option>
              <option value="estimated">Estimado</option>
            </select>
          </div>
        ) : null}

        {isAdmin && ftpStatus === "measured" ? (
          <div>
            <label htmlFor="profile-ftp" className="mb-2 block text-sm font-bold">FTP medido (W)</label>
            <input id="profile-ftp" type="number" min="50" max="2000" value={ftpWatts} onChange={(event) => setFtpWatts(event.target.value)} className={inputClass} />
          </div>
        ) : null}

        {!isAdmin ? (
          <div>
            <label htmlFor="profile-ftp" className="mb-2 block text-sm font-bold">FTP medido (W)</label>
            <input id="profile-ftp" type="number" min="50" max="2000" value={ftpWatts} onChange={(event) => setFtpWatts(event.target.value)} className={inputClass} />
            <p className="mt-2 text-xs text-muted">Opcional. Si lo dejás vacío y tenés peso y nivel, te preguntaremos si querés estimarlo.</p>
          </div>
        ) : null}

        {isAdmin && ftpStatus === "estimated" ? (
          <div>
            <label htmlFor="profile-ftp-estimated" className="mb-2 block text-sm font-bold">FTP estimado (calculado)</label>
            <input id="profile-ftp-estimated" readOnly value={estimate ? `${estimate[2]} W` : ""} placeholder="Define el peso y nivel" className={`${inputClass} bg-canvas text-muted`} />
            {estimate ? <p className="mt-2 text-xs text-muted">Rango orientativo: {estimate[0]}–{estimate[1]} W.</p> : <p className="mt-2 text-xs text-muted">Necesitás peso y nivel para calcular el rango.</p>}
          </div>
        ) : null}

        <div>
          <label htmlFor="profile-weight" className="mb-2 block text-sm font-bold">Peso (kg)</label>
          <input id="profile-weight" type="number" min="30" max="200" step="0.1" value={weightKg} onChange={(event) => setWeightKg(event.target.value)} className={inputClass} />
        </div>

        <div>
          <label htmlFor="profile-level" className="mb-2 block text-sm font-bold">Nivel</label>
          <select id="profile-level" value={level} onChange={(event) => setLevel(event.target.value)} className={inputClass}>
            <option value="">Sin definir</option>
            <option value="principiante">Principiante</option>
            <option value="intermedio">Intermedio</option>
            <option value="avanzado">Avanzado</option>
            <option value="experto">Experto</option>
          </select>
        </div>

        {isAdmin ? (
          <>
            <div>
              <label htmlFor="profile-level-confidence" className="mb-2 block text-sm font-bold">Confianza del nivel</label>
              <select id="profile-level-confidence" value={levelConfidence} onChange={(event) => setLevelConfidence(event.target.value as Confidence)} className={inputClass}>
                <option value="low">Baja</option>
                <option value="medium">Media</option>
                <option value="high">Alta</option>
              </select>
            </div>
            <div>
              <label htmlFor="profile-level-source" className="mb-2 block text-sm font-bold">Fuente del nivel</label>
              <select id="profile-level-source" value={levelSource} onChange={(event) => setLevelSource(event.target.value as LevelSource)} className={inputClass}>
                <option value="derived">Derivado</option>
                <option value="self_reported">Autodeclarado</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
          </>
        ) : null}

        <div>
          <label htmlFor="profile-training-basis" className="mb-2 block text-sm font-bold">Base de entrenamiento</label>
          <select id="profile-training-basis" value={trainingBasis} onChange={(event) => setTrainingBasis(event.target.value as TrainingBasis)} className={inputClass}>
            <option value="power">Potencia</option>
            <option value="heart_rate">Frecuencia cardíaca</option>
            <option value="rpe">RPE</option>
          </select>
        </div>

        <div>
          <label htmlFor="profile-modality" className="mb-2 block text-sm font-bold">Modalidad</label>
          <select id="profile-modality" value={modality} onChange={(event) => setModality(event.target.value)} className={inputClass}>
            <option value="">Sin definir</option>
            <option value="ruta">Ruta</option>
            <option value="mtb">MTB</option>
            <option value="gravel">Gravel</option>
            <option value="indoor">Indoor</option>
          </select>
        </div>

        <div>
          <label htmlFor="profile-days" className="mb-2 block text-sm font-bold">Días disponibles</label>
          <input id="profile-days" type="number" min="1" max="7" value={availableDays} onChange={(event) => setAvailableDays(event.target.value)} className={inputClass} />
        </div>

        <div>
          <label htmlFor="profile-goal" className="mb-2 block text-sm font-bold">Objetivo</label>
          <select id="profile-goal" value={goal} onChange={(event) => setGoal(event.target.value)} className={inputClass}>
            <option value="">Sin definir</option>
            <option value="fondo">Fondo</option>
            <option value="resistencia">Resistencia</option>
            <option value="potencia">Potencia</option>
            <option value="velocidad">Velocidad</option>
            <option value="general">General</option>
            <option value="salud">Salud</option>
          </select>
        </div>

        <div>
          <label htmlFor="profile-weekly-rides" className="mb-2 block text-sm font-bold">Salidas semanales</label>
          <input id="profile-weekly-rides" type="number" min="0" max="14" value={weeklyRides} onChange={(event) => setWeeklyRides(event.target.value)} className={inputClass} />
        </div>

        <div>
          <label htmlFor="profile-avg-minutes" className="mb-2 block text-sm font-bold">Minutos por salida</label>
          <input id="profile-avg-minutes" type="number" min="10" max="600" value={avgRideMinutes} onChange={(event) => setAvgRideMinutes(event.target.value)} className={inputClass} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TagInput id="profile-equipment" label="Equipo" values={equipmentTags} onChange={setEquipmentTags} placeholder="Ej. potenciómetro, rodillo…" />
        <TagInput id="profile-preferences" label="Preferencias" values={preferenceTags} onChange={setPreferenceTags} placeholder="Ej. salidas largas, mañana…" />
      </div>

      {!isAdmin && initialProfile?.ftpStatus === "estimated" ? (
        <p className="rounded-xl border border-line bg-canvas/60 p-3 text-sm text-muted">
          Tu FTP actual es estimado ({initialProfile.ftpEstimatedMinWatts ?? "—"}–{initialProfile.ftpEstimatedMaxWatts ?? "—"} W). Si no ingresás un FTP medido, se conserva la estimación.
        </p>
      ) : null}

      {error ? <p role="alert" className="rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
      {saved ? <p role="status" className="rounded-xl border border-success/30 bg-success/5 p-3 text-sm font-semibold text-success">Perfil actualizado.</p> : null}

      <div className="flex flex-wrap justify-end gap-3">
        {onCancel ? <button type="button" onClick={onCancel} className="min-h-11 rounded-xl border border-control px-4 font-semibold transition-colors hover:border-ink">Cancelar</button> : null}
        <button type="submit" disabled={pending} className="min-h-11 rounded-xl bg-signal px-5 font-bold text-white transition-colors hover:bg-ink disabled:opacity-60">
          {pending ? "Guardando…" : submitLabel}
        </button>
      </div>

      <dialog
        ref={confirmDialogRef}
        aria-labelledby="ftp-confirm-title"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-paper p-0 text-ink shadow-overlay backdrop:bg-ink/60"
        onClose={() => resetConfirmation()}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeConfirmation();
        }}
      >
        <div className="p-5 sm:p-6">
          <h2 id="ftp-confirm-title" className="font-display text-2xl font-bold">
            {confirmMode === "estimate" ? "Estimar FTP" : "Confianza del FTP"}
          </h2>

          {confirmMode === "estimate" ? (
            <>
              <p className="mt-3 text-sm text-muted">
                No ingresaste un FTP. ¿Querés estimarlo a partir de tu peso y nivel?
              </p>
              {estimateForConfirmation ? (
                <p className="mt-3 rounded-xl border border-line bg-canvas/60 p-3 text-sm">
                  Rango orientativo: <strong>{estimateForConfirmation[0]}–{estimateForConfirmation[1]} W</strong>
                  <br />
                  Punto medio: <strong>{estimateForConfirmation[2]} W</strong>
                </p>
              ) : (
                <p className="mt-3 rounded-xl border border-warning/30 bg-warning/5 p-3 text-sm text-warning">
                  Necesitás peso y nivel para calcular la estimación.
                </p>
              )}
            </>
          ) : (
            <p className="mt-3 text-sm text-muted">
              ¿Usaste un potenciómetro en el test de FTP? Si respondés que sí, la confianza será alta; si no, será media.
            </p>
          )}

          <div className="mt-5 flex flex-col gap-2">
            {confirmMode === "estimate" ? (
              <>
                <button type="button" onClick={() => confirmEstimate(true)} className="min-h-11 rounded-xl bg-signal px-4 font-bold text-white transition-colors hover:bg-ink">
                  Sí, estimar FTP
                </button>
                <button type="button" onClick={() => confirmEstimate(false)} className="min-h-11 rounded-xl border border-control px-4 font-semibold transition-colors hover:border-ink">
                  No, guardar sin FTP
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => confirmPowerMeter(true)} className="min-h-11 rounded-xl bg-signal px-4 font-bold text-white transition-colors hover:bg-ink">
                  Sí, confianza alta
                </button>
                <button type="button" onClick={() => confirmPowerMeter(false)} className="min-h-11 rounded-xl border border-control px-4 font-semibold transition-colors hover:border-ink">
                  No, confianza media
                </button>
              </>
            )}
            <button type="button" onClick={closeConfirmation} className="min-h-11 rounded-xl border border-control px-4 font-semibold text-muted transition-colors hover:border-ink hover:text-ink">
              Cancelar
            </button>
          </div>
        </div>
      </dialog>
    </form>
  );
}
