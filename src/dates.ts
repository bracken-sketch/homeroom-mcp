/** Small time-zone-aware date helpers, built on Intl so there are no extra dependencies. */

const keyFormatters = new Map<string, Intl.DateTimeFormat>();

/** Calendar day of a moment in a time zone, as YYYY-MM-DD. */
export function dayKey(date: Date, timeZone: string): string {
  let fmt = keyFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    keyFormatters.set(timeZone, fmt);
  }
  return fmt.format(date);
}

/** Whole days from one YYYY-MM-DD key to another. */
export function daysBetween(fromKey: string, toKey: string): number {
  const a = Date.UTC(+fromKey.slice(0, 4), +fromKey.slice(5, 7) - 1, +fromKey.slice(8, 10));
  const b = Date.UTC(+toKey.slice(0, 4), +toKey.slice(5, 7) - 1, +toKey.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

/** Adds days to a YYYY-MM-DD key. */
export function addDaysToKey(key: string, days: number): string {
  const d = new Date(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/** "Mon Dec 15" for a YYYY-MM-DD key. */
export function formatDayKey(key: string): string {
  const d = new Date(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10), 12));
  return d.toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
}

/** "Mon Dec 15, 11:59 PM" in the given time zone. */
export function formatDue(iso: string | null, timeZone: string): string {
  if (!iso) return "no due date";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "no due date";
  return d.toLocaleString("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** "today", "tomorrow", "in 3 days", "2 days ago". */
export function relativeDay(iso: string | null, now: Date, timeZone: string): string {
  if (!iso) return "";
  const diff = daysBetween(dayKey(now, timeZone), dayKey(new Date(iso), timeZone));
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff === -1) return "yesterday";
  return diff > 0 ? `in ${diff} days` : `${-diff} days ago`;
}

/** Milliseconds that a time zone is ahead of UTC at a given moment. */
export function tzOffsetMs(timeZone: string, at: Date): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(at);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
    return asUtc - Math.floor(at.getTime() / 1000) * 1000;
  } catch {
    return 0;
  }
}

/** The moment when the wall clock in `timeZone` reads the given local date and time. */
export function zonedTime(year: number, month: number, day: number, hour: number, minute: number, second: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  const first = guess - tzOffsetMs(timeZone, new Date(guess));
  // Second pass handles days when daylight saving time changes.
  return new Date(guess - tzOffsetMs(timeZone, new Date(first)));
}
