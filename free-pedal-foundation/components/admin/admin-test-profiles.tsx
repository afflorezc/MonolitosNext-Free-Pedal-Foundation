"use client";

import { useState, type FormEvent } from "react";
import { apiRequest } from "@/lib/client/api";
import type { RiderProfile } from "@/lib/types";

const inputClass = "min-h-11 rounded-xl border border-control bg-paper px-3";

export function AdminTestProfiles({ initialProfiles }: { initialProfiles: RiderProfile[] }) {
  const [profiles, setProfiles] = useState(initialProfiles);
  const [label, setLabel] = useState("");
  const [level, setLevel] = useState("");
  const [ftpStatus, setFtpStatus] = useState("unknown");
  const [ftpWatts, setFtpWatts] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [importJson, setImportJson] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    const result = await apiRequest<{ profiles: RiderProfile[] }>("/api/admin/test-profiles");
    setProfiles(result.profiles);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true); setError(null);
    try {
      await apiRequest("/api/admin/test-profiles", { method: "POST", body: JSON.stringify({ label, level: level || null, ftpStatus, ftpWatts: ftpWatts ? Number(ftpWatts) : null, isDefault, trainingBasis: ftpStatus === "measured" ? "power" : "rpe", equipment: {} }) });
      setLabel(""); setFtpWatts(""); setIsDefault(false); await reload();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "No se pudo crear el perfil."); }
    finally { setPending(false); }
  }

  async function action(id: string, kind: "duplicate" | "delete" | "default") {
    if (pending) return;
    setPending(true); setError(null);
    try {
      if (kind === "duplicate") await apiRequest(`/api/admin/test-profiles/${id}/duplicate`, { method: "POST", body: "{}" });
      else if (kind === "delete") await apiRequest(`/api/admin/test-profiles/${id}`, { method: "DELETE" });
      else await apiRequest(`/api/admin/test-profiles/${id}`, { method: "PATCH", body: JSON.stringify({ isDefault: true }) });
      await reload();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "No se pudo completar la acción."); }
    finally { setPending(false); }
  }

  async function saveEdit(profile: RiderProfile) {
    if (pending) return;
    setPending(true); setError(null);
    try {
      await apiRequest(`/api/admin/test-profiles/${profile.id}`, { method: "PATCH", body: JSON.stringify({ label: profile.label, level: profile.level, ftpStatus: profile.ftpStatus, ftpWatts: profile.ftpWatts }) });
      setEditingId(null); await reload();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "No se pudo editar el perfil."); }
    finally { setPending(false); }
  }

  async function importProfiles() {
    if (pending) return;
    setPending(true); setError(null);
    try {
      const parsed = JSON.parse(importJson) as { profiles: unknown[] };
      await apiRequest("/api/admin/test-profiles/import", { method: "POST", body: JSON.stringify(parsed) });
      setImportJson(""); await reload();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "No se pudieron importar los perfiles."); }
    finally { setPending(false); }
  }

  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Conversaciones de prueba</p>
      <h1 className="mt-2 font-display text-5xl font-bold">Perfiles de prueba</h1>
      <p className="mt-3 max-w-2xl text-muted">Solo el administrador propietario puede usar estos perfiles. Cada conversación guarda un registro inmutable.</p>
      {error ? <p role="alert" className="mt-4 rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
      <form onSubmit={(event) => void create(event)} className="mt-6 grid gap-3 rounded-2xl border border-line bg-paper p-5 sm:grid-cols-2 lg:grid-cols-5">
        <input required value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Etiqueta" className={inputClass} />
        <select value={level} onChange={(event) => setLevel(event.target.value)} className={inputClass}><option value="">Sin nivel</option><option value="principiante">Principiante</option><option value="intermedio">Intermedio</option><option value="avanzado">Avanzado</option><option value="experto">Experto</option></select>
        <select value={ftpStatus} onChange={(event) => setFtpStatus(event.target.value)} className={inputClass}><option value="unknown">FTP desconocido</option><option value="measured">FTP medido</option><option value="estimated">FTP estimado</option></select>
        <input type="number" min="50" max="2000" value={ftpWatts} onChange={(event) => setFtpWatts(event.target.value)} placeholder="FTP W" className={inputClass} />
        <button type="submit" disabled={pending} className="min-h-11 rounded-xl bg-signal px-4 font-bold text-white disabled:opacity-60">Crear perfil</button>
        <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2"><input type="checkbox" checked={isDefault} onChange={(event) => setIsDefault(event.target.checked)} className="h-5 w-5 accent-signal" /> Predeterminado</label>
      </form>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {profiles.map((profile) => <article key={profile.id} className="rounded-2xl border border-line bg-paper p-5">
          {editingId === profile.id ? <div className="grid gap-3 sm:grid-cols-2"><input value={profile.label} onChange={(event) => setProfiles((current) => current.map((item) => item.id === profile.id ? { ...item, label: event.target.value } : item))} className={inputClass} /><select value={profile.level ?? ""} onChange={(event) => setProfiles((current) => current.map((item) => item.id === profile.id ? { ...item, level: event.target.value as RiderProfile["level"] } : item))} className={inputClass}><option value="">Sin nivel</option><option value="principiante">Principiante</option><option value="intermedio">Intermedio</option><option value="avanzado">Avanzado</option><option value="experto">Experto</option></select><select value={profile.ftpStatus} onChange={(event) => setProfiles((current) => current.map((item) => item.id === profile.id ? { ...item, ftpStatus: event.target.value as RiderProfile["ftpStatus"] } : item))} className={inputClass}><option value="unknown">Desconocido</option><option value="measured">Medido</option><option value="estimated">Estimado</option></select><input type="number" min="50" max="2000" value={profile.ftpWatts ?? ""} onChange={(event) => setProfiles((current) => current.map((item) => item.id === profile.id ? { ...item, ftpWatts: event.target.value ? Number(event.target.value) : null } : item))} className={inputClass} /><button type="button" onClick={() => void saveEdit(profile)} className="min-h-11 rounded-xl bg-ink px-4 font-bold text-white">Guardar</button></div> : <><h2 className="font-display text-3xl font-bold">{profile.label}</h2><p className="mt-2 text-sm text-muted">{profile.level ?? "Sin nivel"} · FTP {profile.ftpStatus}{profile.ftpWatts ? ` (${profile.ftpWatts} W)` : ""}</p></>}
          <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => setEditingId(profile.id)} className="min-h-10 rounded-lg border border-control px-3 text-sm font-bold">Editar</button><button type="button" onClick={() => void action(profile.id, "duplicate")} className="min-h-10 rounded-lg border border-control px-3 text-sm font-bold">Duplicar</button>{!profile.isDefault ? <button type="button" onClick={() => void action(profile.id, "default")} className="min-h-10 rounded-lg border border-control px-3 text-sm font-bold">Hacer predeterminado</button> : null}<button type="button" onClick={() => void action(profile.id, "delete")} className="min-h-10 rounded-lg px-3 text-sm font-bold text-signal">Eliminar</button></div>
        </article>)}
      </div>

      <details className="mt-8 rounded-2xl border border-line bg-paper p-5"><summary className="cursor-pointer font-bold">Importar perfiles JSON</summary><textarea value={importJson} onChange={(event) => setImportJson(event.target.value)} rows={8} placeholder={'{"profiles":[{"label":"Perfil","level":"intermedio","ftpStatus":"measured","ftpWatts":220}]}'} className="mt-4 min-h-48 w-full rounded-xl border border-control p-3 font-mono text-xs" /><button type="button" onClick={() => void importProfiles()} className="mt-3 min-h-11 rounded-xl bg-ink px-4 font-bold text-white">Importar</button></details>
    </div>
  );
}
