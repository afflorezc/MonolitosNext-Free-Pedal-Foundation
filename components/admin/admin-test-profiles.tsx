"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiRequest } from "@/lib/client/api";
import { CloseIcon } from "@/components/icons";
import { RiderProfileForm, type ProfileFormSubmission } from "@/components/profile/rider-profile-form";
import type { RiderProfile } from "@/lib/types";

function ftpLabel(profile: RiderProfile): string {
  if (profile.ftpStatus === "measured") return `${profile.ftpWatts} W`;
  if (profile.ftpStatus === "estimated") {
    return `${profile.ftpEstimatedMinWatts ?? "—"}–${profile.ftpEstimatedMaxWatts ?? "—"} W`;
  }
  return "Desconocido";
}

export function AdminTestProfiles({ initialProfiles }: { initialProfiles: RiderProfile[] }) {
  const [profiles, setProfiles] = useState(initialProfiles);
  const [draftName, setDraftName] = useState("");
  const [formProfile, setFormProfile] = useState<RiderProfile | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!dialogOpen) return;
    const bodyOverflow = document.body.style.overflow;
    const htmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = htmlOverflow;
    };
  }, [dialogOpen]);

  async function reload() {
    const result = await apiRequest<{ profiles: RiderProfile[] }>("/api/admin/test-profiles");
    setProfiles(result.profiles);
  }

  function openCreate() {
    setFormProfile(null);
    setFormKey((current) => current + 1);
    setDialogOpen(true);
    dialogRef.current?.showModal();
  }

  function openEdit(profile: RiderProfile) {
    setFormProfile(profile);
    setFormKey((current) => current + 1);
    setDialogOpen(true);
    dialogRef.current?.showModal();
  }

  function closeModal() {
    setDialogOpen(false);
    dialogRef.current?.close();
  }

  async function submitProfile(values: ProfileFormSubmission) {
    if (formProfile) {
      await apiRequest(`/api/admin/test-profiles/${formProfile.id}`, {
        method: "PATCH",
        body: JSON.stringify(values),
      });
    } else {
      await apiRequest("/api/admin/test-profiles", {
        method: "POST",
        body: JSON.stringify(values),
      });
      setDraftName("");
    }
    await reload();
  }

  async function action(id: string, kind: "duplicate" | "delete" | "default") {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      if (kind === "duplicate") await apiRequest(`/api/admin/test-profiles/${id}/duplicate`, { method: "POST", body: "{}" });
      else if (kind === "delete") await apiRequest(`/api/admin/test-profiles/${id}`, { method: "DELETE" });
      else await apiRequest(`/api/admin/test-profiles/${id}`, { method: "PATCH", body: JSON.stringify({ isDefault: true }) });
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo completar la acción.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Conversaciones de prueba</p>
      <h1 className="mt-2 font-display text-5xl font-bold">Perfiles de prueba</h1>
      <p className="mt-3 max-w-2xl text-muted">Solo el administrador propietario puede usar estos perfiles. Cada conversación guarda un registro inmutable.</p>
      {error ? <p role="alert" className="mt-4 rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}

      <form
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          openCreate();
        }}
        className="mt-6 flex flex-col gap-3 rounded-2xl border border-line bg-paper p-5 sm:flex-row sm:items-center"
      >
        <input
          value={draftName}
          onChange={(event) => setDraftName(event.target.value)}
          placeholder="Nombre"
          aria-label="Nombre del perfil"
          maxLength={80}
          className="min-h-11 flex-1 rounded-xl border border-control bg-paper px-3"
        />
        <button type="submit" className="min-h-11 rounded-xl bg-signal px-4 font-bold text-white transition-colors hover:bg-ink">Nuevo perfil</button>
      </form>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {profiles.map((profile) => (
          <article key={profile.id} className="rounded-2xl border border-line bg-paper p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="font-display text-3xl font-bold">{profile.label}</h2>
              {profile.isDefault ? <span className="rounded-lg bg-signal/10 px-2 py-1 text-xs font-bold uppercase tracking-wide text-signal">Predeterminado</span> : null}
            </div>
            <p className="mt-2 text-sm text-muted">
              {profile.level ?? "Sin nivel"} · FTP {ftpLabel(profile)}
              {profile.levelConfidence ? ` · Confianza ${profile.levelConfidence}` : ""}
              {profile.levelSource ? ` · Fuente ${profile.levelSource}` : ""}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => openEdit(profile)} className="min-h-10 rounded-lg border border-control px-3 text-sm font-bold">Editar</button>
              <button type="button" onClick={() => void action(profile.id, "duplicate")} className="min-h-10 rounded-lg border border-control px-3 text-sm font-bold">Duplicar</button>
              {!profile.isDefault ? <button type="button" onClick={() => void action(profile.id, "default")} className="min-h-10 rounded-lg border border-control px-3 text-sm font-bold">Hacer predeterminado</button> : null}
              <button type="button" onClick={() => void action(profile.id, "delete")} className="min-h-10 rounded-lg px-3 text-sm font-bold text-signal">Eliminar</button>
            </div>
          </article>
        ))}
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="profile-dialog-title"
        className="m-auto w-[calc(100%-2rem)] max-w-3xl rounded-2xl border border-line bg-paper p-0 text-ink shadow-overlay backdrop:bg-ink/60"
        onClose={() => setDialogOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeModal();
        }}
      >
        <div className="max-h-[90dvh] overflow-y-auto p-5 sm:p-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Perfil de prueba</p>
              <h2 id="profile-dialog-title" className="mt-1 font-display text-3xl font-bold">
                {formProfile ? "Editar perfil" : "Nuevo perfil"}
              </h2>
            </div>
            <button type="button" onClick={closeModal} aria-label="Cerrar" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-control transition-colors hover:border-ink">
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-5">
            <RiderProfileForm
              key={formKey}
              mode="admin"
              initialProfile={formProfile}
              initialLabel={draftName}
              submitLabel={formProfile ? "Guardar cambios" : "Crear perfil"}
              onSubmit={submitProfile}
              onSuccess={closeModal}
              onCancel={closeModal}
            />
          </div>
        </div>
      </dialog>
    </div>
  );
}
