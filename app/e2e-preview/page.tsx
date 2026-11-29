import { connection } from "next/server";
import { AppShell } from "@/components/app-shell";
import { CalendarView } from "@/components/calendar/calendar-view";
import { E2EStressPreview } from "@/components/e2e-stress-preview";
import { ChatRoom } from "@/components/chat-room";
import { ToolsWorkspace } from "@/components/tools/tools-workspace";
import { OnboardingForm } from "@/components/profile/onboarding-form";
import { ProfileEditor } from "@/components/profile/profile-editor";
import { AdminUsers } from "@/components/admin/admin-users";
import { AdminTestProfiles } from "@/components/admin/admin-test-profiles";
import { AssistantSettingsForm } from "@/components/admin/assistant-settings-form";
import { AdminStatsView } from "@/components/admin/admin-stats-view";
import { AdminAudit } from "@/components/admin/admin-audit";
import {
  adminPreviewUser,
  calendarSessions,
  richMessages,
  stressCalendarSessions,
  stressMessage,
  testAdminUser,
  testAssistantSettings,
  testAuditLogs,
  testConversation,
  testRiderProfile,
  testTestProfile,
  testUser,
} from "@/e2e/fixtures";

export const instant = false;
export const metadata = { title: "E2E preview", robots: { index: false } };

export default async function E2EPreviewPage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  await connection();
  const params = await searchParams;
  const view = Array.isArray(params.view) ? params.view[0] : params.view;

  if (view === "stress") {
    return <AppShell user={testUser}><E2EStressPreview message={stressMessage} sessions={stressCalendarSessions} /></AppShell>;
  }
  if (view === "calendar") {
    return <AppShell user={testUser}><CalendarView initialSessions={calendarSessions} weekStart="2026-11-23" timeZone="America/Argentina/Buenos_Aires" /></AppShell>;
  }
  if (view === "tools") {
    return (
      <AppShell user={testUser}>
        <ToolsWorkspace
          defaultFtpWatts={testRiderProfile.ftpWatts}
          profileDefaults={{
            level: testRiderProfile.level,
            availableDays: testRiderProfile.availableDays,
            goal: testRiderProfile.goal,
            weeklyHours: testRiderProfile.weeklyHours,
          }}
        />
      </AppShell>
    );
  }
  if (view === "onboarding") {
    return <AppShell user={testUser}><main className="mx-auto w-full max-w-4xl px-5 py-10 sm:px-8"><h1 className="font-display text-5xl font-bold">Onboarding</h1><div className="mt-8 rounded-2xl border border-line bg-paper p-5"><OnboardingForm successPath="/e2e-preview?view=profile" /></div></main></AppShell>;
  }
  if (view === "profile") {
    return <AppShell user={testUser}><main className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8"><h1 className="font-display text-5xl font-bold">Perfil</h1><div className="mt-8 rounded-2xl border border-line bg-paper p-5"><ProfileEditor profile={testRiderProfile} /></div></main></AppShell>;
  }
  if (view === "admin-users") {
    return <AppShell user={adminPreviewUser}><main className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8"><AdminUsers initialUsers={[testAdminUser]} /></main></AppShell>;
  }
  if (view === "admin-test-profiles") {
    return <AppShell user={adminPreviewUser}><main className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8"><AdminTestProfiles initialProfiles={[testTestProfile]} /></main></AppShell>;
  }
  if (view === "admin-assistant") {
    return <AppShell user={adminPreviewUser}><main className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8"><AssistantSettingsForm settings={testAssistantSettings} /></main></AppShell>;
  }
  if (view === "admin-stats") {
    return <AppShell user={adminPreviewUser}><main className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8"><AdminStatsView /></main></AppShell>;
  }
  if (view === "admin-audit") {
    return <AppShell user={adminPreviewUser}><main className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8"><AdminAudit initialLogs={testAuditLogs} /></main></AppShell>;
  }

  return <ChatRoom user={testUser} conversation={testConversation} conversations={[testConversation]} initialMessages={richMessages} />;
}
