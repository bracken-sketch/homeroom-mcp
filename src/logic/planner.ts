import { addDaysToKey, dayKey, daysBetween, formatDayKey } from "../dates.js";
import type { WorkItem } from "../types.js";

export interface PlannedTask {
  item: WorkItem;
  minutes: number;
  overdue: boolean;
  dueDayKey: string | null;
}

export interface PlanDay {
  key: string;
  tasks: PlannedTask[];
  minutes: number;
}

export interface Plan {
  days: PlanDay[];
  warnings: string[];
  totalMinutes: number;
}

/** Rough time estimate so the plan can spread work out. Students can tell Claude to adjust it. */
export function estimateMinutes(item: WorkItem): number {
  if (item.type === "quiz") return (item.pointsPossible ?? 0) >= 50 ? 60 : 30; // big quizzes are usually tests: study time
  if (item.type === "discussion") return 25;
  const pts = item.pointsPossible;
  if (pts === null) return 30;
  if (pts <= 10) return 20;
  if (pts <= 30) return 40;
  if (pts <= 60) return 60;
  if (pts <= 100) return 90;
  return 120;
}

/**
 * Builds a day-by-day plan. Overdue work goes first, then everything else by due date,
 * placed on the earliest day that has room and still finishes the day before it's due.
 */
export function planWeek(
  upcoming: WorkItem[],
  missing: WorkItem[],
  opts: { now: Date; days: number; minutesPerDay: number; timeZone: string },
): Plan {
  const { now, days, minutesPerDay, timeZone } = opts;
  const todayKey = dayKey(now, timeZone);
  const planDays: PlanDay[] = Array.from({ length: days }, (_, i) => ({ key: addDaysToKey(todayKey, i), tasks: [], minutes: 0 }));
  const warnings: string[] = [];

  const seen = new Set<string>();
  const todo: PlannedTask[] = [];
  for (const item of [...missing, ...upcoming]) {
    const key = `${item.courseId}:${item.id}`;
    if (seen.has(key) || item.submitted || item.type === "event") continue;
    seen.add(key);
    const dueDayKey = item.dueAt ? dayKey(new Date(item.dueAt), timeZone) : null;
    const overdue = item.missing || (item.dueAt !== null && new Date(item.dueAt).getTime() < now.getTime());
    todo.push({ item, minutes: estimateMinutes(item), overdue, dueDayKey });
  }

  todo.sort((a, b) => {
    if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
    const ad = a.item.dueAt ?? "9999";
    const bd = b.item.dueAt ?? "9999";
    if (ad !== bd) return ad.localeCompare(bd);
    return (b.item.pointsPossible ?? 0) - (a.item.pointsPossible ?? 0);
  });

  for (const task of todo) {
    let latest = days - 1;
    if (task.overdue) latest = 0;
    else if (task.dueDayKey) {
      const dueIndex = daysBetween(todayKey, task.dueDayKey);
      // Finish the day before it's due, unless it's due today.
      latest = Math.min(days - 1, Math.max(0, dueIndex - 1));
    }
    let placed = false;
    for (let i = 0; i <= latest; i++) {
      if (planDays[i].minutes + task.minutes <= minutesPerDay) {
        planDays[i].tasks.push(task);
        planDays[i].minutes += task.minutes;
        placed = true;
        break;
      }
    }
    if (!placed) {
      planDays[latest].tasks.push(task);
      planDays[latest].minutes += task.minutes;
    }
  }

  planDays.forEach((day, i) => {
    if (day.minutes > minutesPerDay) {
      const label = i === 0 ? "Today" : formatDayKey(day.key);
      warnings.push(`${label} needs about ${day.minutes} minutes, more than your ${minutesPerDay}-minute budget. Something may need to start earlier, or a teacher may give an extension.`);
    }
  });
  const overdueCount = todo.filter((t) => t.overdue).length;
  if (overdueCount > 0) warnings.unshift(`${overdueCount} overdue item${overdueCount === 1 ? " is" : "s are"} scheduled first. Check whether late work is still accepted.`);

  return { days: planDays, warnings, totalMinutes: todo.reduce((s, t) => s + t.minutes, 0) };
}
