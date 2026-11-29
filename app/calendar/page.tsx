import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { CalendarView } from "@/components/calendar/calendar-view";
import { DEFAULT_TIME_ZONE, getTodayInTimeZone, startOfWeek } from "@/lib/calendar/dates";
import { listTrainingSessions } from "@/lib/data/calendar";
import { requireActiveUserPage } from "@/lib/auth/dal";
import { dateOnlySchema } from "@/lib/validation/schemas";

export const metadata: Metadata = { title: "Calendario" };

export default function CalendarPage({ searchParams }: { searchParams: Promise<{ week?: string | string[] }> }) {
  return (
    <Suspense fallback={<div className="min-h-screen p-8 text-muted">Cargando tu calendario…</div>}>
      <CalendarContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CalendarContent({ searchParams }: { searchParams: Promise<{ week?: string | string[] }> }) {
  await connection();
  const user = await requireActiveUserPage();
  if (user.role === "ADMIN") redirect("/admin");
  const params = await searchParams;
  const requestedWeek = Array.isArray(params.week) ? params.week[0] : params.week;
  const parsedWeek = dateOnlySchema.safeParse(requestedWeek ?? getTodayInTimeZone(DEFAULT_TIME_ZONE));
  const weekStart = startOfWeek(parsedWeek.success ? parsedWeek.data : getTodayInTimeZone(DEFAULT_TIME_ZONE));
  const sessions = await listTrainingSessions(user.id, weekStart);

  return (
    <AppShell user={user}>
      <CalendarView key={weekStart} initialSessions={sessions} weekStart={weekStart} timeZone={DEFAULT_TIME_ZONE} />
    </AppShell>
  );
}
