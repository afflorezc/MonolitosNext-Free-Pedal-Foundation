"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { CalendarIcon, ChatIcon, CloseIcon, MenuIcon, ShieldIcon, ToolsIcon, UserIcon } from "@/components/icons";
import { apiRequest } from "@/lib/client/api";
import type { SessionUser } from "@/lib/types";

const baseNavigation = [
  { href: "/chat", label: "Chat", icon: ChatIcon },
  { href: "/calendar", label: "Calendario", icon: CalendarIcon },
  { href: "/tools", label: "Herramientas", icon: ToolsIcon },
  { href: "/profile", label: "Perfil", icon: UserIcon },
];

export function AppHeader({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  const navigation = user.role === "ADMIN"
    ? [...baseNavigation, { href: "/admin", label: "Admin", icon: ShieldIcon }]
    : baseNavigation;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dialogRef.current?.close();
  }, [pathname]);

  async function logout() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
      window.location.replace("/login");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo cerrar la sesión.");
    } finally {
      setPending(false);
    }
  }

  function isActive(href: string) {
    return pathname === href || (href !== "/chat" && pathname.startsWith(`${href}/`));
  }

  return (
    <header className="shrink-0 border-b border-line bg-canvas/95">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Brand />
        <nav aria-label="Navegación de la aplicación" className="hidden items-center gap-1 md:flex">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors ${
                  isActive(item.href) ? "bg-ink text-paper" : "text-ink hover:bg-paper"
                }`}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
          <span className="ml-2 hidden max-w-40 truncate text-sm text-muted xl:block">{user.fullName}</span>
          <button
            type="button"
            onClick={() => void logout()}
            disabled={pending}
            className="ml-1 inline-flex min-h-11 items-center rounded-lg border border-control px-3 text-sm font-semibold hover:border-ink disabled:opacity-60"
          >
            {pending ? "Saliendo…" : "Salir"}
          </button>
        </nav>
        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-control md:hidden"
          aria-label="Abrir navegación"
          onClick={() => dialogRef.current?.showModal()}
        >
          <MenuIcon className="h-5 w-5" />
        </button>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="mobile-navigation-title"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-line bg-paper p-5 text-ink shadow-overlay backdrop:bg-ink/60"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="mobile-navigation-title" className="font-display text-3xl font-bold">Navegación</h2>
          <button
            type="button"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-control"
            aria-label="Cerrar navegación"
            onClick={() => dialogRef.current?.close()}
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>
        <nav aria-label="Navegación móvil" className="mt-5 space-y-2">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                onClick={() => dialogRef.current?.close()}
                className={`flex min-h-12 items-center gap-3 rounded-xl px-4 font-semibold ${
                  isActive(item.href) ? "bg-ink text-paper" : "hover:bg-canvas"
                }`}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-6 border-t border-line pt-4">
          <p className="truncate text-sm text-muted">{user.fullName}</p>
          <button
            type="button"
            onClick={() => void logout()}
            disabled={pending}
            className="mt-3 min-h-11 w-full rounded-xl border border-control px-4 font-semibold hover:border-ink disabled:opacity-60"
          >
            {pending ? "Saliendo…" : "Cerrar sesión"}
          </button>
        </div>
      </dialog>

      {error ? (
        <p role="alert" className="border-t border-signal/20 bg-signal/5 px-4 py-2 text-center text-sm font-semibold text-signal">
          {error}
        </p>
      ) : null}
    </header>
  );
}
