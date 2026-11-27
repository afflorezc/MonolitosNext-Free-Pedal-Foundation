import { connection } from "next/server";
import { AppShell } from "@/components/app-shell";
import { CalendarView } from "@/components/calendar/calendar-view";
import { E2EStressPreview } from "@/components/e2e-stress-preview";
import { ChatRoom } from "@/components/chat-room";
import { ToolsWorkspace } from "@/components/tools/tools-workspace";
import { calendarSessions, richMessages, stressCalendarSessions, stressMessage, testConversation, testUser } from "@/e2e/fixtures";

export const instant = false;
export const metadata = { title: "E2E preview", robots: { index: false } };

export default async function E2EPreviewPage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  await connection();
  const params = await searchParams;
  const view = Array.isArray(params.view) ? params.view[0] : params.view;

  if (view === "stress") {
    return (
      <AppShell user={testUser}>
        <E2EStressPreview message={stressMessage} sessions={stressCalendarSessions} />
      </AppShell>
    );
  }

  if (view === "calendar") {
    return (
      <AppShell user={testUser}>
        <CalendarView initialSessions={calendarSessions} weekStart="2026-11-23" timeZone="America/Argentina/Buenos_Aires" />
      </AppShell>
    );
  }

  if (view === "tools") {
    return (
      <AppShell user={testUser}>
        <ToolsWorkspace />
      </AppShell>
    );
  }

  return (
    <ChatRoom
      user={testUser}
      conversation={testConversation}
      conversations={[testConversation]}
      initialMessages={richMessages}
    />
  );
}
