import { describe, expect, it, vi } from "vitest";
import { revokeAllUserSessions } from "@/lib/auth/sessions";

function clientWithCalls() {
  const calls: string[] = [];
  const client = {
    auth: {
      admin: {
        generateLink: vi.fn(async () => {
          calls.push("generateLink");
          return { data: { properties: { hashed_token: "token-hash" }, user: null }, error: null };
        }),
        signOut: vi.fn(async (): Promise<{ error: { message: string } | null }> => {
          calls.push("signOut");
          return { error: null };
        }),
      },
      verifyOtp: vi.fn(async () => {
        calls.push("verifyOtp");
        return { data: { session: { access_token: "jwt" } }, error: null };
      }),
    },
  };
  return { client, calls };
}

describe("all-session revocation", () => {
  it("generates a target-user session and revokes it with global scope", async () => {
    const { client, calls } = clientWithCalls();
    await revokeAllUserSessions(client, "rider@example.com");
    expect(calls).toEqual(["generateLink", "verifyOtp", "signOut"]);
    expect(client.auth.admin.signOut).toHaveBeenCalledWith("jwt", "global");
  });

  it("fails closed when the global sign-out call fails", async () => {
    const { client } = clientWithCalls();
    client.auth.admin.signOut.mockResolvedValueOnce({ error: { message: "failed" } });
    await expect(revokeAllUserSessions(client, "rider@example.com")).rejects.toMatchObject({ code: "SESSION_REVOCATION_FAILED" });
  });
});
