import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ToolsWorkspace } from "@/components/tools/tools-workspace";
import { requireActiveUserPage } from "@/lib/auth/dal";
import { getPersonalProfile } from "@/lib/data/profiles";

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
  if (user.role === "ADMIN") redirect("/admin");

  const profile = await getPersonalProfile(user.id);
  let defaultFtpWatts: number | null = null;
  if (profile.ftpStatus === "measured" && profile.ftpWatts !== null) {
    defaultFtpWatts = profile.ftpWatts;
  } else if (profile.ftpStatus === "estimated") {
    defaultFtpWatts = profile.ftpEstimatedWatts;
  }

  return (
    <AppShell user={user}>
      <ToolsWorkspace
        defaultFtpWatts={defaultFtpWatts}
        profileDefaults={{
          level: profile.level,
          availableDays: profile.availableDays,
          goal: profile.goal,
          weeklyHours: profile.weeklyHours,
        }}
      />
    </AppShell>
  );
}
