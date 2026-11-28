import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { ProfileEditor } from "@/components/profile/profile-editor";
import { requireActiveUserPage } from "@/lib/auth/dal";
import { getPersonalProfile } from "@/lib/data/profiles";

export const metadata: Metadata = { title: "Perfil" };

export default function ProfilePage() {
  return <Suspense fallback={<div className="min-h-screen p-8 text-muted">Cargando tu perfil…</div>}><ProfileContent /></Suspense>;
}

async function ProfileContent() {
  await connection();
  const user = await requireActiveUserPage();
  if (user.role !== "USER") redirect("/admin");
  const profile = await getPersonalProfile(user.id);
  return (
    <AppShell user={user}>
      <main className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Tu contexto ciclista</p><h1 className="mt-2 font-display text-5xl font-bold sm:text-6xl">Perfil de entrenamiento</h1></div>
          {!profile.onboardingCompleted ? <Link href="/onboarding" className="inline-flex min-h-11 items-center rounded-xl border border-control px-4 font-bold">Completar onboarding</Link> : null}
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[["Nivel", profile.level ?? "Sin definir"], ["FTP", profile.ftpStatus === "measured" ? `${profile.ftpWatts} W` : profile.ftpStatus === "estimated" ? `${profile.ftpEstimatedMinWatts}–${profile.ftpEstimatedMaxWatts} W` : "Desconocido"], ["Base", profile.trainingBasis]].map(([label, value]) => <div key={label} className="rounded-2xl border border-line bg-paper p-4"><p className="text-sm text-muted">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p></div>)}
        </div>
        <div className="mt-8 rounded-[20px] border border-line bg-paper p-5 sm:p-8"><ProfileEditor profile={profile} /></div>
      </main>
    </AppShell>
  );
}
