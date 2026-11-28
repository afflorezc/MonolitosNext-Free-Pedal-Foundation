import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { AdminAudit } from "@/components/admin/admin-audit";
import { requireAdminPage } from "@/lib/auth/dal";
import { listAuditLogs } from "@/lib/data/admin";

export const metadata: Metadata = { title: "Auditoría" };

export default function AuditPage() {
  return <Suspense fallback={<div className="min-h-screen p-8 text-muted">Cargando auditoría…</div>}><AuditContent /></Suspense>;
}

async function AuditContent() {
  await connection();
  const user = await requireAdminPage();
  const logs = await listAuditLogs({ limit: 50, offset: 0 });
  return <AdminPageShell user={user}><AdminAudit initialLogs={logs} /></AdminPageShell>;
}
