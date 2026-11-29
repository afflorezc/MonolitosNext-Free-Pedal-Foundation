import { errorResponse, ok } from "@/lib/api/responses";
import { requireAdmin } from "@/lib/auth/dal";
import { listAuditLogs } from "@/lib/data/admin";
import { auditListQuerySchema } from "@/lib/validation/schemas";

export async function GET(request: Request) {
  try {
    await requireAdmin();
    const parsed = auditListQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) return errorResponse(parsed.error);
    return ok({ logs: await listAuditLogs(parsed.data) });
  } catch (error) {
    return errorResponse(error);
  }
}
