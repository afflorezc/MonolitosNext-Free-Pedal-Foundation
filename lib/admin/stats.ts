import type { AdminStats, StatsPeriod } from "@/lib/types";

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
}

function number(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function normalizeGroup(value: unknown, keys: string[]): Record<string, number> {
  const source = record(value);
  return Object.fromEntries(keys.map((key) => [key, number(source[key])]));
}

export function normalizeAdminStats(group: string, raw: unknown): AdminStats {
  const source = record(raw);
  const periodRaw = record(source.period);
  const period: StatsPeriod = {
    days: number(periodRaw.days),
    start: String(periodRaw.start ?? ""),
    end: String(periodRaw.end ?? ""),
  };
  const base = { generatedAt: String(source.generatedAt ?? period.end), period };
  if (group === "conversations" || group === "messages") {
    const keys = group === "conversations"
      ? ["total", "active", "archived", "createdInPeriod", "averageMessages"]
      : ["total", "user", "assistant", "inPeriod"];
    return { ...base, real: normalizeGroup(source.real, keys), test: normalizeGroup(source.test, keys) };
  }
  if (group === "scope") {
    return {
      ...base,
      totalScopedMessages: number(source.totalScopedMessages),
      inScope: number(source.inScope),
      outOfScope: number(source.outOfScope),
      outOfScopeRate: number(source.outOfScopeRate),
      categories: Object.fromEntries(Object.entries(record(source.categories)).map(([key, value]) => [key, number(value)])),
    };
  }
  return { ...source, ...base } as AdminStats;
}
