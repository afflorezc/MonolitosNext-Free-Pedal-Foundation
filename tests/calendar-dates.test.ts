import { describe, expect, it } from "vitest";
import {
  addDaysToDateOnly,
  formatDateOnlyLabel,
  formatDateOnlyWeekday,
  getTodayInTimeZone,
  getWeekDates,
  isValidDateOnly,
  isValidTimeZone,
  startOfWeek,
} from "@/lib/calendar/dates";

describe("calendar date arithmetic", () => {
  it("adds days across month and year boundaries without UTC drift", () => {
    expect(addDaysToDateOnly("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDaysToDateOnly("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToDateOnly("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("normalizes any date to its Monday-based week", () => {
    expect(startOfWeek("2026-11-23")).toBe("2026-11-23");
    expect(startOfWeek("2026-11-29")).toBe("2026-11-23");
    expect(getWeekDates("2026-11-23")).toEqual([
      "2026-11-23",
      "2026-11-24",
      "2026-11-25",
      "2026-11-26",
      "2026-11-27",
      "2026-11-28",
      "2026-11-29",
    ]);
  });

  it("formats date-only labels from their components without timezone shifts", () => {
    const zones = ["UTC", "America/Argentina/Buenos_Aires", "Pacific/Kiritimati"];
    const labels = zones.map((zone) => formatDateOnlyLabel("2026-11-23", zone));
    const weekdays = zones.map(() => formatDateOnlyWeekday("2026-11-23"));
    expect(new Set(labels).size).toBe(1);
    expect(labels[0]).toContain("23");
    expect(new Set(weekdays).size).toBe(1);
    expect(weekdays[0]).toBe("lunes");
  });

  it("validates real dates and IANA time zones", () => {
    expect(isValidDateOnly("2026-02-30")).toBe(false);
    expect(isValidDateOnly("2026-11-27")).toBe(true);
    expect(isValidTimeZone("America/Argentina/Buenos_Aires")).toBe(true);
    expect(isValidTimeZone("Not/AZone")).toBe(false);
    expect(getTodayInTimeZone("UTC")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(formatDateOnlyLabel("2026-11-23", "UTC")).toContain("23");
  });
});
