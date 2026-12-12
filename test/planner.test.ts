import { describe, expect, it } from "vitest";
import { estimateMinutes, planWeek } from "../src/logic/planner.js";
import type { WorkItem } from "../src/types.js";

const tz = "America/Denver";
const now = new Date("2026-12-14T17:00:00Z"); // Mon Dec 14, 10 AM in Denver

const item = (id: string, dueAt: string | null, extra: Partial<WorkItem> = {}): WorkItem => ({
  id,
  courseId: "1",
  courseName: "Chem",
  title: `Item ${id}`,
  type: "assignment",
  dueAt,
  pointsPossible: 10,
  submitted: false,
  missing: false,
  late: false,
  graded: false,
  url: null,
  ...extra,
});

describe("planWeek", () => {
  it("puts overdue work first, today", () => {
    const plan = planWeek([item("a", "2026-12-17T06:59:00Z")], [item("m", "2026-12-12T06:59:00Z", { missing: true })], { now, days: 7, minutesPerDay: 120, timeZone: tz });
    expect(plan.days[0].tasks[0].item.id).toBe("m");
    expect(plan.days[0].tasks[0].overdue).toBe(true);
  });

  it("schedules work the day before it's due when today is full", () => {
    const big = item("big", "2026-12-15T06:59:00Z", { pointsPossible: 200 }); // due end of Mon
    const later = item("later", "2026-12-18T06:59:00Z", { pointsPossible: 100 }); // due end of Thu
    const plan = planWeek([big, later], [], { now, days: 7, minutesPerDay: 120, timeZone: tz });
    expect(plan.days[0].tasks.map((t) => t.item.id)).toEqual(["big"]);
    expect(plan.days[1].tasks.map((t) => t.item.id)).toEqual(["later"]);
  });

  it("skips submitted work and calendar events, and de-duplicates", () => {
    const dup = item("x", "2026-12-16T06:59:00Z", { missing: true });
    const plan = planWeek([dup, item("s", "2026-12-16T06:59:00Z", { submitted: true }), item("e", "2026-12-16T06:59:00Z", { type: "event" })], [dup], { now, days: 7, minutesPerDay: 120, timeZone: tz });
    expect(plan.days.flatMap((d) => d.tasks).map((t) => t.item.id)).toEqual(["x"]);
  });

  it("warns when a day is over budget", () => {
    const plan = planWeek([item("1", "2026-12-15T06:59:00Z", { pointsPossible: 200 })], [], { now, days: 3, minutesPerDay: 60, timeZone: tz });
    expect(plan.warnings.some((w) => w.startsWith("Today needs about 120 minutes"))).toBe(true);
  });
});

describe("estimateMinutes", () => {
  it("scales with points and treats big quizzes as tests", () => {
    expect(estimateMinutes(item("1", null, { pointsPossible: 5 }))).toBe(20);
    expect(estimateMinutes(item("1", null, { pointsPossible: 100 }))).toBe(90);
    expect(estimateMinutes(item("1", null, { type: "quiz", pointsPossible: 100 }))).toBe(60);
    expect(estimateMinutes(item("1", null, { type: "quiz", pointsPossible: 10 }))).toBe(30);
  });
});
