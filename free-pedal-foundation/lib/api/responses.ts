import { z } from "zod";
import { AppError } from "@/lib/errors";

export function errorResponse(error: unknown) {
  if (error instanceof z.ZodError) {
    const flattened = z.flattenError(error);
    return Response.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Revisá los datos enviados.",
          details: flattened,
        },
      },
      { status: 400 },
    );
  }

  if (error instanceof AppError) {
    const details = error.details;
    const retryAfterSeconds = error.status === 429 &&
      details !== null &&
      typeof details === "object" &&
      "retryAfterSeconds" in details &&
      typeof details.retryAfterSeconds === "number"
      ? details.retryAfterSeconds
      : null;
    return Response.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      },
      {
        status: error.status,
        ...(retryAfterSeconds !== null ? { headers: { "Retry-After": String(retryAfterSeconds) } } : {}),
      },
    );
  }

  console.error("Unhandled API error", error instanceof Error ? error.name : "UnknownError");
  return Response.json(
    { error: { code: "INTERNAL_ERROR", message: "No se pudo completar la operación." } },
    { status: 500 },
  );
}

export function ok<T>(data: T, status = 200) {
  return Response.json(data, { status });
}
