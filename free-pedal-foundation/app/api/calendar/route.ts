import { AppError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { requireActiveUser } from "@/lib/auth/dal";
import { listTrainingSessions } from "@/lib/data/calendar";
import { DEFAULT_TIME_ZONE, startOfWeek } from "@/lib/calendar/dates";
import { dateOnlySchema } from "@/lib/validation/schemas";
import { isE2EPreviewRequest } from "@/lib/e2e-preview";

export async function GET(request: Request) {
  try {
    const week = new URL(request.url).searchParams.get("week");
    const parsedWeek = dateOnlySchema.safeParse(week);
    if (!parsedWeek.success) {
      return errorResponse(new AppError("La semana indicada no es válida.", 400, "INVALID_WEEK"));
    }
    const weekStart = startOfWeek(parsedWeek.data);
    if (isE2EPreviewRequest(request)) {
      const { calendarSessions } = await import("@/e2e/fixtures");
      return ok({ weekStart, timeZone: DEFAULT_TIME_ZONE, sessions: calendarSessions });
    }
    const user = await requireActiveUser();
    const sessions = await listTrainingSessions(user.id, weekStart);
    return ok({ weekStart, timeZone: DEFAULT_TIME_ZONE, sessions });
  } catch (error) {
    return errorResponse(error);
  }
}
