"use client";

import { useState, type FormEvent } from "react";
import { apiRequest } from "@/lib/client/api";
import type { RiderProfile } from "@/lib/types";

const inputClass = "min-h-12 w-full rounded-xl border border-control bg-paper px-4 focus:border-signal";

export function ProfileEditor({ profile }: { profile: RiderProfile }) {
  const [ftpWatts, setFtpWatts] = useState(profile.ftpWatts?.toString() ?? "");
  const [weightKg, setWeightKg] = useState(profile.weightKg?.toString() ?? "");
  const [level, setLevel] = useState(profile.level ?? "");
  const [modality, setModality] = useState(profile.modality ?? "");
  const [goal, setGoal] = useState(profile.goal ?? "");
  const [availableDays, setAvailableDays] = useState(profile.availableDays?.toString() ?? "");
  const [weeklyHours, setWeeklyHours] = useState(profile.weeklyHours?.toString() ?? "");
  const [trainingBasis, setTrainingBasis] = useState(profile.trainingBasis);
  const [hasPowerMeter, setHasPowerMeter] = useState(Boolean(profile.equipment.has_power_meter));
  const [hasHeartRateMonitor, setHasHeartRateMonitor] = useState(Boolean(profile.equipment.has_heart_rate_monitor));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      await apiRequest("/api/profile/me", {
        method: "PATCH",
        body: JSON.stringify({
          ftpWatts: ftpWatts ? Number(ftpWatts) : null,
          weightKg: weightKg ? Number(weightKg) : null,
          level: level || null,
          modality: modality || null,
          goal: goal || null,
          availableDays: availableDays ? Number(availableDays) : null,
          weeklyHours: weeklyHours ? Number(weeklyHours) : null,
          trainingBasis,
          equipment: { ...profile.equipment, has_power_meter: hasPowerMeter, has_heart_rate_monitor: hasHeartRateMonitor },
        }),
      });
      setSaved(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo actualizar el perfil.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div><label htmlFor="profile-ftp" className="mb-2 block text-sm font-bold">FTP medido (W)</label><input id="profile-ftp" type="number" min="50" max="2000" value={ftpWatts} onChange={(event) => setFtpWatts(event.target.value)} className={inputClass} /></div>
        <div><label htmlFor="profile-weight" className="mb-2 block text-sm font-bold">Peso (kg)</label><input id="profile-weight" type="number" min="30" max="200" step="0.1" value={weightKg} onChange={(event) => setWeightKg(event.target.value)} className={inputClass} /></div>
        <div><label htmlFor="profile-level" className="mb-2 block text-sm font-bold">Nivel</label><select id="profile-level" value={level} onChange={(event) => setLevel(event.target.value)} className={inputClass}><option value="">Sin definir</option><option value="principiante">Principiante</option><option value="intermedio">Intermedio</option><option value="avanzado">Avanzado</option><option value="experto">Experto</option></select></div>
        <div><label htmlFor="profile-modality" className="mb-2 block text-sm font-bold">Modalidad</label><select id="profile-modality" value={modality} onChange={(event) => setModality(event.target.value)} className={inputClass}><option value="">Sin definir</option><option value="ruta">Ruta</option><option value="mtb">MTB</option><option value="gravel">Gravel</option><option value="indoor">Indoor</option></select></div>
        <div><label htmlFor="profile-goal" className="mb-2 block text-sm font-bold">Objetivo</label><select id="profile-goal" value={goal} onChange={(event) => setGoal(event.target.value)} className={inputClass}><option value="">Sin definir</option><option value="fondo">Fondo</option><option value="resistencia">Resistencia</option><option value="potencia">Potencia</option><option value="velocidad">Velocidad</option><option value="general">General</option><option value="salud">Salud</option></select></div>
        <div><label htmlFor="profile-days" className="mb-2 block text-sm font-bold">Días disponibles</label><input id="profile-days" type="number" min="1" max="7" value={availableDays} onChange={(event) => setAvailableDays(event.target.value)} className={inputClass} /></div>
        <div><label htmlFor="profile-hours" className="mb-2 block text-sm font-bold">Horas semanales</label><input id="profile-hours" type="number" min="1" max="40" step="0.5" value={weeklyHours} onChange={(event) => setWeeklyHours(event.target.value)} className={inputClass} /></div>
        <div><label htmlFor="profile-basis" className="mb-2 block text-sm font-bold">Base de entrenamiento</label><select id="profile-basis" value={trainingBasis} onChange={(event) => setTrainingBasis(event.target.value as RiderProfile["trainingBasis"])} className={inputClass}><option value="power">Potencia</option><option value="heart_rate">Frecuencia cardíaca</option><option value="rpe">RPE</option></select></div>
      </div>
      <div className="flex flex-wrap gap-5">
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={hasPowerMeter} onChange={(event) => setHasPowerMeter(event.target.checked)} className="h-5 w-5 accent-signal" /> Potenciómetro</label>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={hasHeartRateMonitor} onChange={(event) => setHasHeartRateMonitor(event.target.checked)} className="h-5 w-5 accent-signal" /> Pulsómetro</label>
      </div>
      {error ? <p role="alert" className="rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
      {saved ? <p role="status" className="rounded-xl border border-success/30 bg-success/5 p-3 text-sm font-semibold text-success">Perfil actualizado.</p> : null}
      <button type="submit" disabled={pending} className="min-h-12 rounded-xl bg-signal px-6 font-bold text-white hover:bg-ink disabled:opacity-60">{pending ? "Guardando…" : "Guardar cambios"}</button>
    </form>
  );
}
