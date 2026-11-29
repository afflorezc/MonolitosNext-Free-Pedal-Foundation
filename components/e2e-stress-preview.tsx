"use client";

import { AssistantMessage } from "@/components/assistant-message";
import { CalendarView } from "@/components/calendar/calendar-view";
import type { ChatMessage, TrainingSession } from "@/lib/types";

export function E2EStressPreview({
  message,
  sessions,
}: {
  message: ChatMessage;
  sessions: TrainingSession[];
}) {
  return (
    <main className="mx-auto w-full min-w-0 max-w-[1240px] space-y-8 px-5 py-10 sm:px-8">
      <AssistantMessage message={message} onFollowUp={() => undefined} />
      <CalendarView initialSessions={sessions} weekStart="2026-11-23" timeZone="UTC" />
    </main>
  );
}
