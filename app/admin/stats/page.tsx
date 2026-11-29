import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { AdminStatsView } from "@/components/admin/admin-stats-view";
import { requireAdminPage } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Estadísticas" };

export default function StatsPage() {
  return <Suspense fallback={<div className="min-h-[30vh] text-muted">Cargando estadísticas…</div>}><StatsContent /></Suspense>;
}

async function StatsContent() {
  await connection();
  await requireAdminPage();
  return <AdminStatsView />;
}
