export const DEFAULT_TIME_ZONE = "America/Argentina/Buenos_Aires";

export function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function addDaysToDateOnly(value: string, amount: number): string {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + amount));
  return date.toISOString().slice(0, 10);
}

export function startOfWeek(value: string): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  const weekday = date.getUTCDay();
  const offset = (weekday + 6) % 7;
  return addDaysToDateOnly(value, -offset);
}

export function getWeekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDaysToDateOnly(weekStart, index));
}

export function getTodayInTimeZone(timeZone = DEFAULT_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function dateOnlyAsUtc(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}

export function formatDateOnlyLabel(value: string, _timeZone = "UTC"): string {
  void _timeZone;
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(dateOnlyAsUtc(value));
}

export function formatDateOnlyWeekday(value: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    timeZone: "UTC",
  }).format(dateOnlyAsUtc(value));
}

export function formatWeekRange(weekStart: string, timeZone = DEFAULT_TIME_ZONE): string {
  const end = addDaysToDateOnly(weekStart, 6);
  const startLabel = formatDateOnlyLabel(weekStart, timeZone);
  const endLabel = formatDateOnlyLabel(end, timeZone);
  return `${startLabel} – ${endLabel}`;
}

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("es-AR", { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}
