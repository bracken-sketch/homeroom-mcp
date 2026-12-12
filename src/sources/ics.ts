import { zonedTime } from "../dates.js";
import { UnsupportedError, type Announcement, type CanvasSource, type Course, type Gradebook, type WorkItem } from "../types.js";

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * No-token mode. Reads the Canvas "Calendar Feed" (.ics link) that every student can copy from the Calendar page,
 * even at schools that turn off access tokens. It only has due dates, so grades, missing work and announcements
 * are not available in this mode.
 */
export class IcsSource implements CanvasSource {
  readonly kind = "ics" as const;
  readonly capabilities = { grades: false, missing: false, announcements: false };
  private cache: { at: number; items: WorkItem[] } | null = null;

  constructor(
    private readonly icsUrl: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  private async load(): Promise<WorkItem[]> {
    if (this.cache && Date.now() - this.cache.at < 5 * 60_000) return this.cache.items;
    const res = await this.fetchImpl(this.icsUrl, { headers: { Accept: "text/calendar" } });
    if (!res.ok) throw new Error(`Couldn't read the calendar feed (HTTP ${res.status}). Copy the link again from Canvas > Calendar > Calendar Feed.`);
    const items = parseCanvasIcs(await res.text());
    this.cache = { at: Date.now(), items };
    return items;
  }

  async listCourses(): Promise<Course[]> {
    const items = await this.load();
    const seen = new Map<string, Course>();
    for (const item of items) {
      if (!item.courseName) continue;
      const key = item.courseId ?? item.courseName;
      if (!seen.has(key)) seen.set(key, { id: key, name: item.courseName, code: null, currentScore: null, currentGrade: null });
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  async upcomingWork(start: Date, end: Date): Promise<WorkItem[]> {
    const items = await this.load();
    return items.filter((i) => {
      if (!i.dueAt) return false;
      const t = new Date(i.dueAt).getTime();
      return t >= start.getTime() && t <= end.getTime();
    });
  }

  async missingWork(): Promise<WorkItem[]> {
    throw new UnsupportedError("Missing work");
  }

  async gradebook(_courseId: string): Promise<Gradebook> {
    throw new UnsupportedError("Grades");
  }

  async announcements(_start: Date, _end: Date): Promise<Announcement[]> {
    throw new UnsupportedError("Announcements");
  }
}

interface Prop {
  params: Record<string, string>;
  value: string;
}

/** Parses a Canvas calendar feed into work items. */
export function parseCanvasIcs(text: string): WorkItem[] {
  const lines = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const items: WorkItem[] = [];
  let event: Map<string, Prop> | null = null;

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      event = new Map();
      continue;
    }
    if (line === "END:VEVENT") {
      if (event) {
        const item = toWorkItem(event);
        if (item) items.push(item);
      }
      event = null;
      continue;
    }
    if (!event) continue;
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const [name, ...paramParts] = line.slice(0, colon).split(";");
    const params: Record<string, string> = {};
    for (const p of paramParts) {
      const eq = p.indexOf("=");
      if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
    }
    event.set(name.toUpperCase(), { params, value: line.slice(colon + 1) });
  }
  return items.sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
}

function unescapeText(value: string): string {
  return value.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1").trim();
}

function toWorkItem(event: Map<string, Prop>): WorkItem | null {
  const summary = unescapeText(event.get("SUMMARY")?.value ?? "");
  const start = event.get("DTSTART");
  if (!summary || !start) return null;

  const match = summary.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
  const title = match ? match[1] : summary;
  const courseName = match ? match[2] : "";
  const url = event.get("URL")?.value ?? null;
  const uid = event.get("UID")?.value ?? "";
  const courseId = url?.match(/\/courses\/(\d+)/)?.[1] ?? null;
  const assignmentId = url?.match(/\/assignments\/(\d+)/)?.[1] ?? uid.match(/assignment-(\d+)/)?.[1] ?? null;
  const isAssignment = Boolean(assignmentId) || /assignment/i.test(uid);

  return {
    id: assignmentId ?? (uid || summary),
    courseId,
    courseName,
    title,
    type: isAssignment ? (/quiz/i.test(title) ? "quiz" : "assignment") : "event",
    dueAt: parseIcsDate(start),
    pointsPossible: null,
    submitted: false,
    missing: false,
    late: false,
    graded: false,
    url: url && /^https:\/\//.test(url) ? url : null,
  };
}

/** Handles UTC times (Z), all-day dates (VALUE=DATE) and local times with a TZID. */
export function parseIcsDate(prop: Prop): string | null {
  const v = prop.value.trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (!h) {
    // All-day: treat as due at the end of that day (11:59 PM UTC keeps the same calendar date in the Americas).
    return new Date(Date.UTC(+y, +mo - 1, +d, 23, 59)).toISOString();
  }
  if (z || !prop.params.TZID) return new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)).toISOString();
  return zonedTime(+y, +mo, +d, +h, +mi, +s, prop.params.TZID).toISOString();
}
