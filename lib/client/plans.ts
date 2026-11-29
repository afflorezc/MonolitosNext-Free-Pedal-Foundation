import type { CalendarPlanArtifactData } from "@/lib/artifacts/types";
import type { TrainingSession } from "@/lib/types";
import { apiRequest } from "@/lib/client/api";

export async function saveCalendarPlan(input: {
  artifact: CalendarPlanArtifactData;
  sourceKey: string;
  conversationId?: string;
  sourceMessageId?: string;
}): Promise<TrainingSession[]> {
  const result = await apiRequest<{ sessions: TrainingSession[] }>("/api/plans/save", {
    method: "POST",
    body: JSON.stringify({
      sourceKey: input.sourceKey,
      ...(input.conversationId ? { conversationId: input.conversationId } : {}),
      ...(input.sourceMessageId ? { sourceMessageId: input.sourceMessageId } : {}),
      timeZone: input.artifact.data.timeZone,
      sessions: input.artifact.data.sessions.map((session) => ({
        sourceKey: session.key,
        sessionDate: session.date,
        title: session.title,
        zone: session.zone,
        description: session.description,
        durationMinutes: session.durationMinutes,
        intensityFtpPct: session.intensityFtpPct,
        estimatedTss: session.estimatedTss,
      })),
    }),
  });
  return result.sessions;
}
