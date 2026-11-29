import { describe, expect, it } from "vitest";
import { FixedWindowRateLimiter } from "@/lib/rate-limit";
import { AppError } from "@/lib/errors";
import { errorResponse } from "@/lib/api/responses";

describe("per-user message rate limits", () => {
  it("enforces a fixed window and returns Retry-After seconds", () => {
    const limiter = new FixedWindowRateLimiter({ limit: 2, windowMs: 1000, maxConcurrent: 2 });
    const first = limiter.acquire("user-a", 0);
    const second = limiter.acquire("user-a", 100);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (first.ok) first.release();
    if (second.ok) second.release();

    const blocked = limiter.acquire("user-a", 101);
    expect(blocked).toEqual({ ok: false, retryAfterSeconds: 1 });
    expect(limiter.acquire("user-a", 1000).ok).toBe(true);
  });

  it("bounds concurrent requests without consuming an extra window slot", () => {
    const limiter = new FixedWindowRateLimiter({ limit: 2, windowMs: 1000, maxConcurrent: 1 });
    const first = limiter.acquire("user-a", 0);
    expect(first.ok).toBe(true);
    expect(limiter.acquire("user-a", 0)).toEqual({ ok: false, retryAfterSeconds: 1 });
    if (first.ok) first.release();
    expect(limiter.acquire("user-a", 0).ok).toBe(true);
  });

  it("adds the Retry-After response header for 429 AppErrors", async () => {
    const response = errorResponse(new AppError("Limit", 429, "RATE_LIMITED", { retryAfterSeconds: 12 }));
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("12");
  });
});
