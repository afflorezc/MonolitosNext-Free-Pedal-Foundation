import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  return (
    <AuthShell>
      <h1 className="font-display text-5xl font-bold tracking-[-0.025em]">Volvé a tu entrenamiento</h1>
      <p className="mt-3 mb-8 leading-relaxed text-muted">Entrá para retomar tus conversaciones y tu plan.</p>
      <Suspense fallback={null}>
        <LoginNotice searchParams={searchParams} />
      </Suspense>
      <AuthForm mode="login" />
      <p className="mt-6 text-sm text-muted">¿Todavía no tenés cuenta? <Link href="/register" className="font-bold text-signal underline underline-offset-4">Registrate</Link></p>
    </AuthShell>
  );
}

async function LoginNotice({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  const { error } = await searchParams;
  if (error !== "auth-unavailable") return null;
  return (
    <p role="alert" className="mb-6 rounded-xl border border-signal/30 bg-signal/5 p-4 text-sm font-semibold text-signal">
      No pudimos validar la sesión porque el servicio de autenticación no está disponible. Intentá nuevamente en unos minutos.
    </p>
  );
}
