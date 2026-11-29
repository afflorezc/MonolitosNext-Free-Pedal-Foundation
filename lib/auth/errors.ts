import { AppError } from "@/lib/errors";

type ErrorWithStatus = Error & { status?: number; code?: string };

function named(error: unknown, names: string[]): boolean {
  return error instanceof Error && names.includes(error.name);
}

export function isMissingSessionError(error: unknown): boolean {
  return named(error, [
    "AuthSessionMissingError",
    "AuthInvalidJwtError",
    "AuthRefreshDiscardedError",
  ]);
}

export function isAuthProviderFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const status = (error as ErrorWithStatus).status;
  return error.name === "AuthRetryableFetchError" || error.name === "TypeError" || (status !== undefined && status >= 500);
}

export function mapLoginError(error: unknown): AppError {
  if (isAuthProviderFailure(error)) {
    return new AppError("El servicio de autenticación no está disponible.", 503, "AUTH_PROVIDER_UNAVAILABLE");
  }
  return new AppError("El correo o la contraseña no son correctos.", 401, "INVALID_CREDENTIALS");
}

export function mapRegisterError(error: unknown): AppError {
  if (isAuthProviderFailure(error)) {
    return new AppError("El servicio de autenticación no está disponible.", 503, "AUTH_PROVIDER_UNAVAILABLE");
  }
  const authError = error as ErrorWithStatus | null;
  if (authError?.status === 409 || authError?.code === "user_already_exists") {
    return new AppError("Ya existe una cuenta con ese correo.", 409, "EMAIL_EXISTS");
  }
  return new AppError("No se pudo crear la cuenta.", 400, "REGISTRATION_FAILED");
}

export function authProviderUnavailableError(): AppError {
  return new AppError("El servicio de autenticación no está disponible.", 503, "AUTH_PROVIDER_UNAVAILABLE");
}
