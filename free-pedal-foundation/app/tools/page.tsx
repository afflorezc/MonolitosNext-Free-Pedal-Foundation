import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/app-shell";
import { ToolsWorkspace } from "@/components/tools/tools-workspace";
import { requireActiveUserPage } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Herramientas" };

export default function ToolsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen p-8 text-muted">Cargando herramientas…</div>}>
      <ToolsContent />
    </Suspense>
  );
}

async function ToolsContent() {
  await connection();
  const user = await requireActiveUserPage();
  return (
    <AppShell user={user}>
      <ToolsWorkspace />
    </AppShell>
  );
}
