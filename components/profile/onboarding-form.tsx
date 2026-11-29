"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiRequest } from "@/lib/client/api";
import type { RiderProfile } from "@/lib/types";

const inputClass = "min-h-12 w-full rounded-xl border border-control bg-paper px-4 focus:border-signal";

export function OnboardingForm({ successPath = "/profile" }: { successPath?: string }) {
  const router = useRouter();
  const [modality, setModality] = useState("ruta");
  const [goal, setGoal] = useState("resistencia");
  const [availableDays, setAvailableDays] = useState("3");
  const [weeklyRides, setWeeklyRides] = useState("3");
  const [avgRideMinutes, setAvgRideMinutes] = useState("60");
  const [weightKg, setWeightKg] = useState("");
  const [weeklyHours, setWeeklyHours] = useState("");
  const [experienceMonths, setExperienceMonths] = useState("12");
  const [limitations, setLimitations] = useState("");
  const [knownFtpWatts, setKnownFtpWatts] = useState("");
  const [estimateFtp, setEstimateFtp] = useState(false);
  const [trainingBasis, setTrainingBasis] = useState("");
  const [hasPowerMeter, setHasPowerMeter] = useState(false);
  const [hasHeartRateMonitor, setHasHeartRateMonitor] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await apiRequest<{ profile: RiderProfile }>("/api/profile/me/onboarding", {
        method: "POST",
        body: JSON.stringify({
          modality,
          goal,
          availableDays: Number(availableDays),
          weeklyRides: Number(weeklyRides),
          avgRideMinutes: Number(avgRideMinutes),
          weightKg: weightKg ? Number(weightKg) : null,
          weeklyHours: weeklyHours ? Number(weeklyHours) : null,
          experienceMonths: Number(experienceMonths),
          limitations: limitations || null,
          knownFtpWatts: knownFtpWatts ? Number(knownFtpWatts) : null,
          estimateFtp,
          trainingBasis: trainingBasis || null,
          equipment: { has_power_meter: hasPowerMeter, has_heart_rate_monitor: hasHeartRateMonitor },
          preferences: {},
          units: "metric",
        }),
      });
      router.push(successPath);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar el perfil.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="modality" className="mb-2 block text-sm font-bold">Modalidad</label>
          <select id="modality" value={modality} onChange={(event) => setModality(event.target.value)} className={inputClass}>
            <option value="ruta">Ruta</option><option value="mtb">MTB</option><option value="gravel">Gravel</option><option value="indoor">Indoor</option>
          </select>
        </div>
        <div>
          <label htmlFor="goal" className="mb-2 block text-sm font-bold">Objetivo</label>
          <select id="goal" value={goal} onChange={(event) => setGoal(event.target.value)} className={inputClass}>
            <option value="fondo">Fondo</option><option value="resistencia">Resistencia</option><option value="potencia">Potencia</option><option value="velocidad">Velocidad</option><option value="general">General</option><option value="salud">Salud</option>
          </select>
        </div>
        <div>
          <label htmlFor="availableDays" className="mb-2 block text-sm font-bold">Días disponibles</label>
          <input id="availableDays" type="number" min="1" max="7" required value={availableDays} onChange={(event) => setAvailableDays(event.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="weeklyRides" className="mb-2 block text-sm font-bold">Salidas por semana</label>
          <input id="weeklyRides" type="number" min="0" max="14" required value={weeklyRides} onChange={(event) => setWeeklyRides(event.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="avgRideMinutes" className="mb-2 block text-sm font-bold">Minutos por salida</label>
          <input id="avgRideMinutes" type="number" min="10" max="600" required value={avgRideMinutes} onChange={(event) => setAvgRideMinutes(event.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="experienceMonths" className="mb-2 block text-sm font-bold">Meses de experiencia</label>
          <input id="experienceMonths" type="number" min="0" max="960" required value={experienceMonths} onChange={(event) => setExperienceMonths(event.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="weightKg" className="mb-2 block text-sm font-bold">Peso (kg, opcional)</label>
          <input id="weightKg" type="number" min="30" max="200" step="0.1" value={weightKg} onChange={(event) => setWeightKg(event.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="weeklyHours" className="mb-2 block text-sm font-bold">Horas semanales (opcional)</label>
          <input id="weeklyHours" type="number" min="1" max="40" step="0.5" value={weeklyHours} onChange={(event) => setWeeklyHours(event.target.value)} className={inputClass} />
        </div>
      </div>

      <fieldset className="rounded-2xl border border-line bg-paper p-5">
        <legend className="px-2 text-sm font-bold">Equipamiento</legend>
        <div className="flex flex-col gap-3 sm:flex-row sm:gap-6">
          <label className="flex items-center gap-2"><input type="checkbox" checked={hasPowerMeter} onChange={(event) => setHasPowerMeter(event.target.checked)} className="h-5 w-5 accent-signal" /> Potenciómetro</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={hasHeartRateMonitor} onChange={(event) => setHasHeartRateMonitor(event.target.checked)} className="h-5 w-5 accent-signal" /> Pulsómetro</label>
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="knownFtpWatts" className="mb-2 block text-sm font-bold">FTP medido (opcional)</label>
          <input id="knownFtpWatts" type="number" min="50" max="2000" value={knownFtpWatts} onChange={(event) => setKnownFtpWatts(event.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="trainingBasis" className="mb-2 block text-sm font-bold">Base de entrenamiento</label>
          <select id="trainingBasis" value={trainingBasis} onChange={(event) => setTrainingBasis(event.target.value)} className={inputClass}>
            <option value="">Detectar automáticamente</option><option value="power">Potencia</option><option value="heart_rate">Frecuencia cardíaca</option><option value="rpe">RPE</option>
          </select>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={estimateFtp} onChange={(event) => setEstimateFtp(event.target.checked)} className="h-5 w-5 accent-signal" /> Estimar FTP desde peso y nivel si no tengo una medición</label>
      <div>
        <label htmlFor="limitations" className="mb-2 block text-sm font-bold">Limitaciones o consideraciones</label>
        <textarea id="limitations" value={limitations} onChange={(event) => setLimitations(event.target.value)} maxLength={5000} rows={3} className={`${inputClass} py-3`} placeholder="Opcional. No incluyas diagnósticos médicos." />
      </div>
      {error ? <p role="alert" className="rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
      <button type="submit" disabled={pending} className="min-h-12 rounded-xl bg-signal px-6 font-bold text-white hover:bg-ink disabled:opacity-60">{pending ? "Guardando…" : "Completar onboarding"}</button>
    </form>
  );
}
