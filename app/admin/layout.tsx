import type { ReactNode } from "react";
import { Suspense } from "react";
import { connection } from "next/server";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { requireAdminPage } from "@/lib/auth/dal";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-dvh p-8 text-muted">Cargando administración…</div>}>
      <AdminLayoutContent>{children}</AdminLayoutContent>
    </Suspense>
  );
}

async function AdminLayoutContent({ children }: { children: ReactNode }) {
  await connection();
  const user = await requireAdminPage();
  return <AdminPageShell user={user}>{children}</AdminPageShell>;
}
