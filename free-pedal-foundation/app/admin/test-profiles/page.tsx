import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { AdminTestProfiles } from "@/components/admin/admin-test-profiles";
import { requireAdminPage } from "@/lib/auth/dal";
import { listTestProfiles } from "@/lib/data/profiles";

export const metadata: Metadata = { title: "Perfiles de prueba" };

export default function TestProfilesPage() {
  return <Suspense fallback={<div className="min-h-screen p-8 text-muted">Cargando perfiles…</div>}><ProfilesContent /></Suspense>;
}

async function ProfilesContent() {
  await connection();
  const user = await requireAdminPage();
  const profiles = await listTestProfiles(user.id);
  return <AdminPageShell user={user}><AdminTestProfiles initialProfiles={profiles} /></AdminPageShell>;
}
