import { describe, expect, it } from "vitest";
import { assertAdminUserUpdate, assertUniqueLabels } from "@/lib/admin/rules";
import { normalizeAdminStats } from "@/lib/admin/stats";
import { mapAuditLogRow } from "@/lib/admin/mappers";
import { testAdminUser } from "@/e2e/fixtures";

describe("admin rules and stats mappings", () => {
  it("blocks self-demotion, self-deactivation, empty updates, and last-admin removal", () => {
    expect(() => assertAdminUserUpdate({ adminId: testAdminUser.id, user: testAdminUser, changes: { role: "USER" }, otherActiveAdmins: 1 })).toThrow(/propia cuenta/);
    expect(() => assertAdminUserUpdate({ adminId: "other", user: testAdminUser, changes: { isActive: false }, otherActiveAdmins: 0 })).toThrow(/último administrador/);
    expect(() => assertAdminUserUpdate({ adminId: "other", user: testAdminUser, changes: {}, otherActiveAdmins: 1 })).toThrow(/ningún cambio/);
  });

  it("rejects duplicate test-profile labels", () => {
    expect(() => assertUniqueLabels(["A", "A"], [])).toThrow();
    expect(() => assertUniqueLabels(["A"], ["A"])).toThrow();
    expect(() => assertUniqueLabels(["A", "B"], [])).not.toThrow();
  });

  it("includes administrator email from the joined profile", () => {
    expect(mapAuditLogRow({
      id: 1,
      admin_user_id: "admin",
      action: "user.updated",
      target_type: "user",
      target_id: "target",
      details: {},
      status: "completed",
      error_code: null,
      error_message: null,
      completed_at: "2026-11-28T00:00:00.000Z",
      created_at: "2026-11-28T00:00:00.000Z",
      profiles: { email: "admin@example.com" },
    }).adminEmail).toBe("admin@example.com");
  });

  it("normalizes real/test stats and defaults malformed values", () => {
    const stats = normalizeAdminStats("conversations", {
      generatedAt: "2026-11-28T00:00:00.000Z",
      period: { days: 30, start: "start", end: "end" },
      real: { total: 4, active: 3, archived: 1, createdInPeriod: 2, averageMessages: 6.5 },
      test: { total: "bad" },
    });
    expect(stats.real).toMatchObject({ total: 4, averageMessages: 6.5 });
    expect(stats.test).toMatchObject({ total: 0, active: 0 });
  });
});
