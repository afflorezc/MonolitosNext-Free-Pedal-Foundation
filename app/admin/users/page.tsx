import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { AdminUsers } from "@/components/admin/admin-users";
import { requireAdminPage } from "@/lib/auth/dal";
import { listAdminUsers } from "@/lib/data/admin";

export const metadata: Metadata = { title: "Usuarios" };

export default function AdminUsersPage() {
  return <Suspense fallback={<div className="min-h-[30vh] text-muted">Cargando usuarios…</div>}><UsersContent /></Suspense>;
}

async function UsersContent() {
  await connection();
  await requireAdminPage();
  const users = await listAdminUsers({ limit: 50, offset: 0 });
  return <AdminUsers initialUsers={users} />;
}
