import { AppError } from "@/lib/errors";
import { uuidSchema } from "@/lib/validation/schemas";

export async function routeId(context: { params: Promise<{ id: string }> }): Promise<string> {
  const { id } = await context.params;
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) {
    throw new AppError("El identificador no es válido.", 400, "INVALID_ID");
  }
  return parsed.data;
}
