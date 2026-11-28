import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { AdminUsers } from "@/components/admin/admin-users";
import { requireAdminPage } from "@/lib/auth/dal";
import { listAdminUsers } from "@/lib/data/admin";

export const metadata: Metadata = { title: "Usuarios" };

export default function AdminUsersPage() {
  return <Suspense fallback={<div className="min-h-screen p-8 text-muted">Cargando usuarios…</div>}><UsersContent /></Suspense>;
}

async function UsersContent() {
  await connection();
  const user = await requireAdminPage();
  const users = await listAdminUsers({ limit: 50, offset: 0 });
  return <AdminPageShell user={user}><AdminUsers initialUsers={users} /></AdminPageShell>;
}
