import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { requireActiveUser } from "@/lib/auth/dal";
import { savePlanSessions } from "@/lib/data/calendar";
import { savePlanSchema } from "@/lib/validation/schemas";
import { isE2EPreviewRequest } from "@/lib/e2e-preview";

export async function POST(request: Request) {
  try {
    const input = await readJson(request, savePlanSchema);
    if (isE2EPreviewRequest(request)) {
      const { calendarSessions } = await import("@/e2e/fixtures");
      return ok({ sessions: calendarSessions });
    }
    const user = await requireActiveUser();
    const sessions = await savePlanSessions(user.id, input);
    return ok({ sessions });
  } catch (error) {
    return errorResponse(error);
  }
}
