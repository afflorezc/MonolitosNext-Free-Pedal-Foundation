"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { apiRequest } from "@/lib/client/api";
import type { SessionUser } from "@/lib/types";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const submittingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  const isRegister = mode === "register";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setPending(true);
    setError(null);

    const form = new FormData(event.currentTarget);
    const body = isRegister
      ? {
          fullName: String(form.get("fullName") ?? ""),
          email: String(form.get("email") ?? ""),
          password: String(form.get("password") ?? ""),
        }
      : {
          email: String(form.get("email") ?? ""),
          password: String(form.get("password") ?? ""),
        };

    try {
      const result = await apiRequest<{ user: SessionUser | null; confirmationRequired?: boolean }>(
        `/api/auth/${mode}`,
        { method: "POST", body: JSON.stringify(body) },
      );
      if (result.confirmationRequired) {
        setConfirmationRequired(true);
        return;
      }
      router.push(isRegister ? "/onboarding" : "/chat");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo completar la solicitud.");
    } finally {
      submittingRef.current = false;
      setPending(false);
    }
  }

  if (confirmationRequired) {
    return (
      <div role="status" className="rounded-[20px] border border-line bg-sky/35 p-6">
        <h2 className="font-display text-3xl font-bold">Confirma tu correo electrónico</h2>
        <p className="mt-3 leading-relaxed text-muted">
          Te enviamos un enlace de confirmación. Ábrelo y luego inicia sesión para acceder a tu cuenta.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {isRegister ? (
        <div>
          <label htmlFor="fullName" className="mb-2 block text-sm font-bold">Nombre completo</label>
          <input id="fullName" name="fullName" type="text" autoComplete="name" required minLength={2} maxLength={80}
            className="min-h-12 w-full rounded-xl border border-line bg-paper px-4 text-ink placeholder:text-muted focus:border-signal" placeholder="Tu nombre" />
        </div>
      ) : null}
      <div>
        <label htmlFor="email" className="mb-2 block text-sm font-bold">Correo electrónico</label>
        <input id="email" name="email" type="email" autoComplete="email" required maxLength={254}
          className="min-h-12 w-full rounded-xl border border-line bg-paper px-4 text-ink placeholder:text-muted focus:border-signal" placeholder="correo@ejemplo.com" />
      </div>
      <div>
        <label htmlFor="password" className="mb-2 block text-sm font-bold">Contraseña</label>
        <input id="password" name="password" type="password" autoComplete={isRegister ? "new-password" : "current-password"} required minLength={isRegister ? 8 : 1} maxLength={72}
          className="min-h-12 w-full rounded-xl border border-line bg-paper px-4 text-ink placeholder:text-muted focus:border-signal" placeholder={isRegister ? "Mínimo 8 caracteres" : "Tu contraseña"} />
      </div>
      {error ? <p role="alert" className="rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
      <button type="submit" disabled={pending}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-signal px-5 font-bold text-white hover:bg-ink disabled:cursor-not-allowed disabled:opacity-60">
        {pending ? (isRegister ? "Creando cuenta…" : "Iniciando sesión…") : (isRegister ? "Crear cuenta" : "Iniciar sesión")}
      </button>
    </form>
  );
}
