import { errorResponse, ok } from "@/lib/api/responses";
import { requireActiveUser } from "@/lib/auth/dal";

export async function GET() {
  try {
    const user = await requireActiveUser();
    return ok({ user });
  } catch (error) {
    return errorResponse(error);
  }
}
