import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { OnboardingForm } from "@/components/profile/onboarding-form";
import { requireActiveUserPage } from "@/lib/auth/dal";
import { getPersonalProfile } from "@/lib/data/profiles";

export const metadata: Metadata = { title: "Onboarding" };

export default function OnboardingPage() {
  return <Suspense fallback={<div className="min-h-screen p-8 text-muted">Cargando onboarding…</div>}><OnboardingContent /></Suspense>;
}

async function OnboardingContent() {
  await connection();
  const user = await requireActiveUserPage();
  if (user.role !== "USER") redirect("/admin");
  const profile = await getPersonalProfile(user.id);
  return (
    <AppShell user={user}>
      <main className="mx-auto w-full max-w-4xl px-5 py-10 sm:px-8 sm:py-14">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Primero, tu contexto</p>
        <h1 className="mt-2 font-display text-5xl font-bold sm:text-6xl">Armá tu base de entrenamiento</h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-muted">Estos datos alimentan el snapshot de cada conversación. El FTP puede quedar desconocido; el coach no lo va a inventar.</p>
        <div className="mt-8 rounded-[20px] border border-line bg-paper p-5 sm:p-8"><OnboardingForm /></div>
        <p className="mt-4 text-xs text-muted">Perfil actual: {profile.label}</p>
      </main>
    </AppShell>
  );
}
