import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function RegisterPage() {
  return (
    <AuthShell>
      <h1 className="font-display text-5xl font-bold tracking-[-0.025em]">Empezá a pedalear con un plan</h1>
      <p className="mt-3 mb-8 leading-relaxed text-muted">Creá tu cuenta y conversá con tu coach de ciclismo.</p>
      <AuthForm mode="register" />
      <p className="mt-6 text-sm text-muted">¿Ya tenés cuenta? <Link href="/login" className="font-bold text-signal underline underline-offset-4">Iniciá sesión</Link></p>
    </AuthShell>
  );
}
