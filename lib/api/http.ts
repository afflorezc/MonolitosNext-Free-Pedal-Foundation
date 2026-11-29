import { z, type ZodType } from "zod";
import { AppError } from "@/lib/errors";

export const MAX_JSON_BODY_BYTES = 64 * 1024;

function payloadTooLarge(): AppError {
  return new AppError(
    `El cuerpo de la solicitud supera el límite de ${MAX_JSON_BODY_BYTES} bytes.`,
    413,
    "PAYLOAD_TOO_LARGE",
  );
}

export async function readJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const declaredBytes = Number(contentLength);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_JSON_BODY_BYTES) {
      throw payloadTooLarge();
    }
  }

  if (!request.body) {
    throw new AppError("El cuerpo de la solicitud no es JSON válido.", 400, "INVALID_JSON");
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        await reader.cancel();
        throw payloadTooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new AppError("El cuerpo de la solicitud no es JSON válido.", 400, "INVALID_JSON");
  }

  const result = schema.safeParse(body);
  if (!result.success) {
    throw new AppError("Revisa los datos enviados.", 400, "VALIDATION_ERROR", z.flattenError(result.error));
  }
  return result.data;
}
