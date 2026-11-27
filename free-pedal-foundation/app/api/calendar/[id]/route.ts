import { AppError } from "@/lib/errors";
import { errorResponse, ok } from "@/lib/api/responses";
import { readJson } from "@/lib/api/http";
import { routeId } from "@/lib/api/params";
import { requireActiveUser } from "@/lib/auth/dal";
import { deleteTrainingSession, updateTrainingSession } from "@/lib/data/calendar";
import { updateTrainingSessionSchema } from "@/lib/validation/schemas";
import { isE2EPreviewRequest } from "@/lib/e2e-preview";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const id = await routeId(context);
    const input = await readJson(request, updateTrainingSessionSchema);
    if (isE2EPreviewRequest(request)) {
      const { calendarSessions } = await import("@/e2e/fixtures");
      const session = calendarSessions.find((item) => item.id === id);
      if (!session) throw new AppError("La sesión no existe.", 404, "SESSION_NOT_FOUND");
      return ok({ session: { ...session, ...input } });
    }
    const user = await requireActiveUser();
    const session = await updateTrainingSession(user.id, id, input);
    return ok({ session });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    const id = await routeId(context);
    if (isE2EPreviewRequest(request)) return ok({ success: true });
    const user = await requireActiveUser();
    await deleteTrainingSession(user.id, id);
    return ok({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}
