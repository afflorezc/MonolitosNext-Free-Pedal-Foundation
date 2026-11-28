import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { AssistantSettingsForm } from "@/components/admin/assistant-settings-form";
import { requireAdminPage } from "@/lib/auth/dal";
import { getAssistantSettings } from "@/lib/data/conversations";

export const metadata: Metadata = { title: "Asistente" };

export default function AssistantPage() {
  return <Suspense fallback={<div className="min-h-screen p-8 text-muted">Cargando configuración…</div>}><AssistantContent /></Suspense>;
}

async function AssistantContent() {
  await connection();
  const user = await requireAdminPage();
  const settings = await getAssistantSettings();
  return <AdminPageShell user={user}><p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Runtime</p><h1 className="mt-2 font-display text-5xl font-bold">Configuración del asistente</h1><p className="mt-3 text-muted">El servidor valida el modelo contra el proveedor seleccionado antes de guardar. Ollama sigue siendo el proveedor predeterminado.</p><div className="mt-8 rounded-[20px] border border-line bg-paper p-5 sm:p-8"><AssistantSettingsForm settings={settings} /></div></AdminPageShell>;
}
