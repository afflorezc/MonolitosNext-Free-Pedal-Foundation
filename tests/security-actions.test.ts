import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  requireActiveUser: vi.fn(),
  getAdminUser: vi.fn(),
  countOtherActiveAdmins: vi.fn(),
  recordAdminAction: vi.fn(),
  createAdminAuditAttempt: vi.fn(),
  finalizeAdminAuditAttempt: vi.fn(),
  revokeAllUserSessions: vi.fn(),
  rpc: vi.fn(),
  updateUserById: vi.fn(),
  adminSignOut: vi.fn(),
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
  localSignOut: vi.fn(),
}));

vi.mock("@/lib/auth/dal", () => ({
  requireAdmin: mocks.requireAdmin,
  requireActiveUser: mocks.requireActiveUser,
}));
vi.mock("@/lib/data/admin", () => ({
  getAdminUser: mocks.getAdminUser,
  countOtherActiveAdmins: mocks.countOtherActiveAdmins,
  recordAdminAction: mocks.recordAdminAction,
  createAdminAuditAttempt: mocks.createAdminAuditAttempt,
  finalizeAdminAuditAttempt: mocks.finalizeAdminAuditAttempt,
  mapAdminUser: (row: Record<string, unknown>) => ({ id: row.id, email: row.email }),
}));
vi.mock("@/lib/auth/sessions", () => ({ revokeAllUserSessions: mocks.revokeAllUserSessions }));
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    rpc: mocks.rpc,
    auth: { admin: { updateUserById: mocks.updateUserById, signOut: mocks.adminSignOut } },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      signInWithPassword: mocks.signInWithPassword,
      updateUser: mocks.updateUser,
      signOut: mocks.localSignOut,
    },
  }),
}));

import { PATCH as updateUser } from "@/app/api/admin/users/[id]/route";
import { POST as resetPassword } from "@/app/api/admin/users/[id]/reset-password/route";
import { PATCH as changePassword } from "@/app/api/auth/password/route";

const admin = { id: "11111111-1111-4111-8111-111111111111", email: "admin@example.com", role: "ADMIN", isActive: true };
const target = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "rider@example.com",
  fullName: "Rider",
  role: "USER",
  isActive: true,
  createdAt: "",
  updatedAt: "",
  lastLoginAt: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdmin.mockResolvedValue(admin);
  mocks.requireActiveUser.mockResolvedValue({ ...target, id: "33333333-3333-4333-8333-333333333333", email: "self@example.com" });
  mocks.getAdminUser.mockResolvedValue(target);
  mocks.countOtherActiveAdmins.mockResolvedValue(1);
  mocks.recordAdminAction.mockResolvedValue(undefined);
  mocks.createAdminAuditAttempt.mockResolvedValue(42);
  mocks.finalizeAdminAuditAttempt.mockResolvedValue(undefined);
  mocks.revokeAllUserSessions.mockResolvedValue(undefined);
  mocks.rpc.mockResolvedValue({ data: { ...target, is_active: false }, error: null });
  mocks.updateUserById.mockResolvedValue({ data: { user: target }, error: null });
  mocks.adminSignOut.mockResolvedValue({ error: null });
  mocks.signInWithPassword.mockResolvedValue({ data: { session: { access_token: "jwt" } }, error: null });
  mocks.updateUser.mockResolvedValue({ error: null });
  mocks.localSignOut.mockResolvedValue({ error: null });
});

describe("security-sensitive session revocation", () => {
  it("revokes all sessions only after a successful role/active RPC", async () => {
    const response = await updateUser(new Request("http://localhost/api/admin/users/target", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ isActive: false }),
    }), { params: Promise.resolve({ id: "22222222-2222-4222-8222-222222222222" }) });

    expect(response.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("admin_update_user_rpc", expect.objectContaining({ p_user_id: "22222222-2222-4222-8222-222222222222" }));
    expect(mocks.revokeAllUserSessions).toHaveBeenCalledWith(expect.anything(), "rider@example.com");
    expect(mocks.rpc.mock.invocationCallOrder[0]).toBeLessThan(mocks.revokeAllUserSessions.mock.invocationCallOrder[0]!);
  });

  it("does not revoke sessions when the atomic user RPC fails", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: "audit failed" } });
    const response = await updateUser(new Request("http://localhost/api/admin/users/target", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ isActive: false }),
    }), { params: Promise.resolve({ id: "22222222-2222-4222-8222-222222222222" }) });
    expect(response.status).toBe(500);
    expect(mocks.revokeAllUserSessions).not.toHaveBeenCalled();
  });

  it("records a pending reset attempt before Auth and completes it after revocation", async () => {
    const response = await resetPassword(new Request("http://localhost/api/admin/users/target/reset-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ newPassword: "NewPassword123" }),
    }), { params: Promise.resolve({ id: "22222222-2222-4222-8222-222222222222" }) });
    expect(response.status).toBe(200);
    expect(mocks.createAdminAuditAttempt.mock.invocationCallOrder[0]).toBeLessThan(mocks.updateUserById.mock.invocationCallOrder[0]!);
    expect(mocks.updateUserById.mock.invocationCallOrder[0]).toBeLessThan(mocks.revokeAllUserSessions.mock.invocationCallOrder[0]!);
    expect(mocks.finalizeAdminAuditAttempt).toHaveBeenCalledWith({ id: 42, status: "completed" });
  });

  it("marks the durable audit failed when Supabase Auth rejects the reset", async () => {
    mocks.updateUserById.mockResolvedValueOnce({ data: null, error: { message: "auth rejected" } });
    const response = await resetPassword(new Request("http://localhost/api/admin/users/target/reset-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ newPassword: "NewPassword123" }),
    }), { params: Promise.resolve({ id: "22222222-2222-4222-8222-222222222222" }) });
    expect(response.status).toBe(502);
    expect(mocks.finalizeAdminAuditAttempt).toHaveBeenCalledWith(expect.objectContaining({ id: 42, status: "failed", errorCode: "AUTH_UPDATE_FAILED" }));
    expect(mocks.revokeAllUserSessions).not.toHaveBeenCalled();
  });

  it("returns a reconciliation error when audit finalization fails after Auth success", async () => {
    mocks.finalizeAdminAuditAttempt.mockRejectedValueOnce(new Error("audit unavailable"));
    const response = await resetPassword(new Request("http://localhost/api/admin/users/target/reset-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ newPassword: "NewPassword123" }),
    }), { params: Promise.resolve({ id: "22222222-2222-4222-8222-222222222222" }) });
    const payload = await response.json() as { error: { code: string; details: { auditId: number } } };
    expect(response.status).toBe(500);
    expect(payload.error.code).toBe("AUDIT_FINALIZATION_FAILED");
    expect(payload.error.details.auditId).toBe(42);
    expect(mocks.revokeAllUserSessions).toHaveBeenCalled();
  });

  it("globally revokes and clears the current client after self password change", async () => {
    const response = await changePassword(new Request("http://localhost/api/auth/password", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ currentPassword: "OldPassword123", newPassword: "NewPassword123" }),
    }));
    expect(response.status).toBe(200);
    expect(mocks.updateUser.mock.invocationCallOrder[0]).toBeLessThan(mocks.adminSignOut.mock.invocationCallOrder[0]!);
    expect(mocks.adminSignOut).toHaveBeenCalledWith("jwt", "global");
    expect(mocks.localSignOut).toHaveBeenCalledWith({ scope: "local" });
  });
});
