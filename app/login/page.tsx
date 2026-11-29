import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  return (
    <AuthShell>
      <h1 className="font-display text-5xl font-bold tracking-[-0.025em]">Retoma tu entrenamiento</h1>
      <p className="mt-3 mb-8 leading-relaxed text-muted">Inicia sesión para consultar tus conversaciones y tu plan.</p>
      <Suspense fallback={null}>
        <LoginNotice searchParams={searchParams} />
      </Suspense>
      <AuthForm mode="login" />
      <p className="mt-6 text-sm text-muted">¿Aún no tienes cuenta? <Link href="/register" className="font-bold text-signal underline underline-offset-4">Regístrate</Link></p>
    </AuthShell>
  );
}

async function LoginNotice({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  const { error } = await searchParams;
  if (error !== "auth-unavailable") return null;
  return (
    <p role="alert" className="mb-6 rounded-xl border border-signal/30 bg-signal/5 p-4 text-sm font-semibold text-signal">
      No pudimos validar la sesión porque el servicio de autenticación no está disponible. Inténtalo nuevamente en unos minutos.
    </p>
  );
}
