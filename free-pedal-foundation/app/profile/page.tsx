import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { ProfileEditor } from "@/components/profile/profile-editor";
import { requireActiveUserPage } from "@/lib/auth/dal";
import { getPersonalProfile } from "@/lib/data/profiles";
import { ONBOARDING_DESCRIPTION } from "@/lib/profiles/onboarding-copy";
import type { RiderProfile } from "@/lib/types";

export const metadata: Metadata = { title: "Perfil" };

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function levelLabel(level: RiderProfile["level"]): string {
  return level ? capitalize(level) : "Sin definir";
}

function ftpLabel(profile: RiderProfile): string {
  if (profile.ftpStatus === "measured") return `${profile.ftpWatts ?? "—"} W`;
  if (profile.ftpStatus === "estimated") {
    return `${profile.ftpEstimatedMinWatts ?? "—"}–${profile.ftpEstimatedMaxWatts ?? "—"} W`;
  }
  return "Desconocido";
}

function trainingBasisLabel(basis: RiderProfile["trainingBasis"]): string {
  if (basis === "power") return "Potencia";
  if (basis === "heart_rate") return "Frecuencia cardíaca";
  return "RPE";
}

function sameTimestamp(left: string, right: string): boolean {
  const leftTime = Date.parse(left);
  const rightTime = Date.parse(right);
  return Number.isFinite(leftTime) && Number.isFinite(rightTime) && leftTime === rightTime;
}

function hasProfileData(profile: RiderProfile): boolean {
  return Boolean(
    profile.level
    || profile.modality
    || profile.goal
    || profile.availableDays !== null
    || profile.weeklyHours !== null
    || profile.weeklyRides !== null
    || profile.avgRideMinutes !== null
    || profile.experienceMonths !== null
    || profile.weightKg !== null
    || profile.ftpStatus !== "unknown"
    || profile.limitations
    || profile.trainingBasis !== "rpe"
    || Object.keys(profile.equipment).length > 0
    || Object.keys(profile.preferences).length > 0,
  );
}

function shouldAskForOnboarding(profile: RiderProfile): boolean {
  return !profile.onboardingCompleted
    && sameTimestamp(profile.createdAt, profile.updatedAt)
    && !hasProfileData(profile);
}

export default function ProfilePage() {
  return <Suspense fallback={<div className="min-h-screen p-8 text-muted">Cargando tu perfil…</div>}><ProfileContent /></Suspense>;
}

async function ProfileContent() {
  await connection();
  const user = await requireActiveUserPage();
  if (user.role !== "USER") redirect("/admin");
  const profile = await getPersonalProfile(user.id);
  const askForOnboarding = shouldAskForOnboarding(profile);

  return (
    <AppShell user={user}>
      <main className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Tu contexto ciclista</p><h1 className="mt-2 font-display text-5xl font-bold sm:text-6xl">Perfil de entrenamiento</h1></div>
        </div>

        {askForOnboarding ? (
          <section className="mt-6 rounded-[20px] border border-warning/40 bg-warning/10 p-5 sm:p-6">
            <h2 className="font-display text-2xl font-bold text-warning sm:text-3xl">Advertencia: No has completado el onboarding</h2>
            <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-2xl leading-relaxed text-muted">{ONBOARDING_DESCRIPTION}</p>
              <Link href="/onboarding" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-control bg-paper px-4 font-bold transition-colors hover:border-signal hover:text-signal sm:ml-auto">
                Completar onboarding
              </Link>
            </div>
          </section>
        ) : null}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            ["Nivel", levelLabel(profile.level)],
            ["FTP", ftpLabel(profile)],
            ["Base de Entrenamiento", trainingBasisLabel(profile.trainingBasis)],
          ].map(([label, value]) => (
            <div key={label} className="relative overflow-hidden rounded-2xl border border-line bg-paper p-4 shadow-[0_8px_24px_rgb(23_53_43/0.05)] transition-colors hover:border-signal/50">
              <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-signal/75" />
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
              <p className="mt-2 text-2xl font-bold text-ink">{value}</p>
            </div>
          ))}
        </div>
        <div className="mt-8 rounded-[20px] border border-line bg-paper p-5 sm:p-8"><ProfileEditor profile={profile} /></div>
      </main>
    </AppShell>
  );
}
