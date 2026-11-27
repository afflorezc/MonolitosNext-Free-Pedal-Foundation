import { describe, expect, it } from "vitest";
import {
  isMissingSessionError,
  mapLoginError,
  mapRegisterError,
} from "@/lib/auth/errors";

function authError(name: string, status?: number, code?: string) {
  return Object.assign(new Error(name), { name, status, code });
}

describe("auth provider error mapping", () => {
  it("treats missing or invalid sessions as logged out", () => {
    expect(isMissingSessionError(authError("AuthSessionMissingError"))).toBe(true);
    expect(isMissingSessionError(authError("AuthInvalidJwtError"))).toBe(true);
    expect(isMissingSessionError(authError("AuthRetryableFetchError"))).toBe(false);
  });

  it("maps invalid credentials to 401", () => {
    const error = mapLoginError(authError("AuthInvalidCredentialsError", 400));
    expect(error.status).toBe(401);
    expect(error.code).toBe("INVALID_CREDENTIALS");
  });

  it("maps provider outages to 503 instead of invalid credentials", () => {
    const error = mapLoginError(authError("AuthRetryableFetchError"));
    expect(error.status).toBe(503);
    expect(error.code).toBe("AUTH_PROVIDER_UNAVAILABLE");
  });

  it("preserves duplicate registration mapping and provider outages", () => {
    expect(mapRegisterError(authError("AuthApiError", 409, "user_already_exists")).status).toBe(409);
    expect(mapRegisterError(authError("AuthRetryableFetchError")).status).toBe(503);
  });
});
