import { AppError } from "@/lib/errors";

interface SessionRevocationClient {
  auth: {
    admin: {
      generateLink(input: { type: "magiclink"; email: string }): Promise<{
        data: { properties: { hashed_token?: string } | null; user: unknown } | null;
        error: { message: string } | null;
      }>;
      signOut(jwt: string, scope: "global"): Promise<{ error: { message: string } | null }>;
    };
    verifyOtp(input: { token_hash: string; type: "magiclink" }): Promise<{
      data: { session: { access_token: string } | null };
      error: { message: string } | null;
    }>;
  };
}

export async function revokeAllUserSessions(client: SessionRevocationClient, email: string): Promise<void> {
  const link = await client.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash) {
    throw new AppError("No se pudo preparar la revocación de sesiones.", 502, "SESSION_REVOCATION_FAILED");
  }

  const verified = await client.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (verified.error || !verified.data.session?.access_token) {
    throw new AppError("No se pudo validar la revocación de sesiones.", 502, "SESSION_REVOCATION_FAILED");
  }

  const revoked = await client.auth.admin.signOut(verified.data.session.access_token, "global");
  if (revoked.error) {
    throw new AppError("No se pudieron revocar las sesiones.", 502, "SESSION_REVOCATION_FAILED");
  }
}
