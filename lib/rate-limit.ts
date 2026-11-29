interface RateLimiterOptions {
  limit: number;
  windowMs: number;
  maxConcurrent: number;
}

interface WindowEntry {
  count: number;
  resetAt: number;
}

export type RateLimitAcquisition =
  | { ok: true; release: () => void }
  | { ok: false; retryAfterSeconds: number };

export class FixedWindowRateLimiter {
  private readonly windows = new Map<string, WindowEntry>();
  private readonly active = new Map<string, number>();

  constructor(private readonly options: RateLimiterOptions) {}

  acquire(userId: string, now = Date.now()): RateLimitAcquisition {
    this.cleanup(now);
    const activeCount = this.active.get(userId) ?? 0;
    if (activeCount >= this.options.maxConcurrent) {
      return { ok: false, retryAfterSeconds: 1 };
    }

    const current = this.windows.get(userId);
    const window = !current || current.resetAt <= now
      ? { count: 0, resetAt: now + this.options.windowMs }
      : current;

    if (window.count >= this.options.limit) {
      return {
        ok: false,
        retryAfterSeconds: Math.max(1, Math.ceil((window.resetAt - now) / 1000)),
      };
    }

    window.count += 1;
    this.windows.set(userId, window);
    this.active.set(userId, activeCount + 1);
    let released = false;

    return {
      ok: true,
      release: () => {
        if (released) return;
        released = true;
        const nextActive = (this.active.get(userId) ?? 1) - 1;
        if (nextActive <= 0) this.active.delete(userId);
        else this.active.set(userId, nextActive);
      },
    };
  }

  private cleanup(now: number) {
    if (this.windows.size < 1000) return;
    for (const [userId, window] of this.windows) {
      if (window.resetAt <= now) this.windows.delete(userId);
    }
  }
}

export const messageRateLimiter = new FixedWindowRateLimiter({
  limit: 10,
  windowMs: 60_000,
  maxConcurrent: 2,
});
