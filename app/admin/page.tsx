import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  ChartIcon,
  ClipboardIcon,
  ProfileIcon,
  SparklesIcon,
  UsersIcon,
} from "@/components/icons";
import { requireAdminPage } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Administración" };

export default function AdminPage() {
  return <Suspense fallback={<div className="min-h-[30vh] text-muted">Cargando administración…</div>}><AdminContent /></Suspense>;
}

async function AdminContent() {
  await connection();
  await requireAdminPage();
  const cards = [
    { href: "/admin/users", title: "Usuarios", description: "Roles, estado y recuperación de cuentas.", icon: UsersIcon },
    { href: "/admin/test-profiles", title: "Perfiles de prueba", description: "Ciclistas sintéticos para conversaciones ADMIN.", icon: ProfileIcon },
    { href: "/admin/assistant", title: "Asistente", description: "Modelo, prompts y parámetros de inferencia.", icon: SparklesIcon },
    { href: "/admin/stats", title: "Estadísticas", description: "Usuarios, perfiles, conversaciones, mensajes y alcance.", icon: ChartIcon },
    { href: "/admin/audit", title: "Auditoría", description: "Historial de cambios administrativos.", icon: ClipboardIcon },
  ];
  return (
    <>
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Control operativo</p>
      <h1 className="mt-2 font-display text-5xl font-bold sm:text-6xl">Administración</h1>
      <p className="mt-3 max-w-2xl text-muted">Las acciones sensibles quedan registradas. Las estadísticas no exponen texto privado de conversaciones.</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ href, title, description, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group rounded-2xl border border-line bg-paper p-5 transition-colors hover:border-signal/60 hover:bg-canvas/40"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-signal/20 bg-signal/10 text-signal transition-colors group-hover:bg-signal group-hover:text-white">
              <Icon className="h-5 w-5" />
            </span>
            <h2 className="mt-4 font-display text-3xl font-bold">{title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{description}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
