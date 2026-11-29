"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { CalendarIcon, ChatIcon, CloseIcon, MenuIcon, ProfileIcon, ShieldIcon, ToolsIcon, UserIcon } from "@/components/icons";
import { apiRequest } from "@/lib/client/api";
import type { SessionUser } from "@/lib/types";

const userNavigation = [
  { href: "/chat", label: "Chat", icon: ChatIcon },
  { href: "/calendar", label: "Calendario", icon: CalendarIcon },
  { href: "/tools", label: "Herramientas", icon: ToolsIcon },
  { href: "/profile", label: "Perfil", icon: UserIcon },
];

const adminNavigation = [
  { href: "/chat", label: "Chat", icon: ChatIcon },
  { href: "/admin/test-profiles", label: "Perfiles", icon: ProfileIcon },
  { href: "/admin", label: "Admin", icon: ShieldIcon },
];

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? "";
}

export function AppHeader({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  const displayName = firstName(user.fullName);
  const navigation = user.role === "ADMIN" ? adminNavigation : userNavigation;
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
    <header className="sticky top-0 z-30 shrink-0 border-b border-line/80 bg-canvas/90 backdrop-blur-md shadow-[0_1px_3px_rgb(23_53_43/0.03)]">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Brand />
        <nav aria-label="Navegación de la aplicación" className="hidden items-center gap-1.5 md:flex">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-all duration-150 ${active
                    ? "bg-ink text-paper shadow-sm"
                    : "text-ink/90 hover:bg-paper hover:text-ink"
                  }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-sky" : "text-muted"}`} />
                {item.label}
              </Link>
            );
          })}
          <div className="ml-2 hidden items-center gap-2 rounded-xl border border-line bg-paper/80 px-2.5 py-1 text-xs font-semibold text-ink xl:flex">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ink/10 text-[10px] font-bold text-ink">
              {displayName ? displayName.charAt(0).toUpperCase() : "U"}
            </span>
            <span className="max-w-28 truncate">{displayName || "Usuario"}</span>
            <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${user.role === "ADMIN" ? "bg-signal/15 text-signal" : "bg-ink/5 text-muted"
              }`}>
              {user.role}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            disabled={pending}
            className="ml-1 inline-flex min-h-11 items-center rounded-xl border border-control px-3.5 text-sm font-semibold text-ink transition-colors hover:border-signal hover:text-signal disabled:opacity-60"
          >
            {pending ? "Saliendo…" : "Salir"}
          </button>
        </nav>
        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-control transition-colors hover:border-ink md:hidden"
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
                className={`flex min-h-12 items-center gap-3 rounded-xl px-4 font-semibold ${isActive(item.href) ? "bg-ink text-paper" : "hover:bg-canvas"
                  }`}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-6 border-t border-line pt-4">
          <p className="truncate text-sm text-muted">{displayName || "Usuario"}</p>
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
