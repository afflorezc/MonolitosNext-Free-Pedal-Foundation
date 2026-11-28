import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { AdminStatsView } from "@/components/admin/admin-stats-view";
import { requireAdminPage } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Estadísticas" };

export default function StatsPage() {
  return <Suspense fallback={<div className="min-h-screen p-8 text-muted">Cargando estadísticas…</div>}><StatsContent /></Suspense>;
}

async function StatsContent() {
  await connection();
  const user = await requireAdminPage();
  return <AdminPageShell user={user}><AdminStatsView /></AdminPageShell>;
}
