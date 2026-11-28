import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { requireAdminPage } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Administración" };

export default function AdminPage() {
  return <Suspense fallback={<div className="min-h-screen p-8 text-muted">Cargando administración…</div>}><AdminContent /></Suspense>;
}

async function AdminContent() {
  await connection();
  const user = await requireAdminPage();
  const cards = [
    ["/admin/users", "Usuarios", "Roles, estado y recuperación de cuentas."],
    ["/admin/test-profiles", "Perfiles de prueba", "Ciclistas sintéticos para conversaciones ADMIN."],
    ["/admin/assistant", "Asistente", "Modelo, prompts y parámetros de inferencia."],
    ["/admin/stats", "Estadísticas", "Usuarios, perfiles, conversaciones, mensajes y alcance."],
    ["/admin/audit", "Auditoría", "Historial de cambios administrativos."],
  ];
  return (
    <AdminPageShell user={user}>
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Control operativo</p>
      <h1 className="mt-2 font-display text-5xl font-bold sm:text-6xl">Administración</h1>
      <p className="mt-3 max-w-2xl text-muted">Las acciones sensibles quedan registradas. Las estadísticas no exponen texto privado de conversaciones.</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(([href, title, description]) => <Link key={href} href={href} className="rounded-2xl border border-line bg-paper p-5 hover:border-ink"><h2 className="font-display text-3xl font-bold">{title}</h2><p className="mt-2 text-sm leading-relaxed text-muted">{description}</p></Link>)}
      </div>
    </AdminPageShell>
  );
}
