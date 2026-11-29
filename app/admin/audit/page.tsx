import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { AdminAudit } from "@/components/admin/admin-audit";
import { requireAdminPage } from "@/lib/auth/dal";
import { listAuditLogs } from "@/lib/data/admin";

export const metadata: Metadata = { title: "Auditoría" };

export default function AuditPage() {
  return <Suspense fallback={<div className="min-h-[30vh] text-muted">Cargando auditoría…</div>}><AuditContent /></Suspense>;
}

async function AuditContent() {
  await connection();
  await requireAdminPage();
  const logs = await listAuditLogs({ limit: 50, offset: 0 });
  return <AdminAudit initialLogs={logs} />;
}
