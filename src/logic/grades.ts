import type { AssignmentGroup, GradedAssignment } from "../types.js";

export interface GroupResult {
  name: string;
  weight: number;
  earned: number;
  possible: number;
  /** Percent in this group, or null when nothing in it is graded yet. */
  percent: number | null;
}

export interface GradeResult {
  /** Overall percent, or null when nothing is graded yet. */
  percent: number | null;
  groups: GroupResult[];
}

function counts(a: GradedAssignment): boolean {
  return a.score !== null && !a.excused && !a.omitFromFinal;
}

/**
 * Works out a course percent from graded work, the way Canvas does for "current score":
 * ungraded work is left out, and weighted courses re-balance over the groups that have grades.
 * It does not apply "drop lowest" rules, so treat it as an estimate.
 */
export function computeGrade(groups: AssignmentGroup[], weighted: boolean): GradeResult {
  const results: GroupResult[] = groups.map((g) => {
    let earned = 0;
    let possible = 0;
    for (const a of g.assignments) {
      if (!counts(a)) continue;
      earned += a.score ?? 0;
      possible += a.pointsPossible;
    }
    return { name: g.name, weight: g.weight, earned, possible, percent: possible > 0 ? (earned / possible) * 100 : null };
  });

  const totalWeight = results.filter((r) => r.percent !== null).reduce((sum, r) => sum + r.weight, 0);
  if (weighted && totalWeight > 0) {
    const sum = results.reduce((acc, r) => (r.percent === null ? acc : acc + r.percent * r.weight), 0);
    return { percent: sum / totalWeight, groups: results };
  }

  const earned = results.reduce((s, r) => s + r.earned, 0);
  const possible = results.reduce((s, r) => s + r.possible, 0);
  return { percent: possible > 0 ? (earned / possible) * 100 : null, groups: results };
}

/** Returns the groups with one assignment's score swapped for a hypothetical one. */
export function withScore(groups: AssignmentGroup[], assignmentId: string, score: number): AssignmentGroup[] {
  return groups.map((g) => ({
    ...g,
    assignments: g.assignments.map((a) => (a.id === assignmentId ? { ...a, score, excused: false } : a)),
  }));
}

export interface Scenario {
  label: string;
  points: number;
  percent: number | null;
  change: number | null;
}

/** What the course grade would be at several scores on one assignment. */
export function gradeScenarios(
  groups: AssignmentGroup[],
  weighted: boolean,
  assignment: GradedAssignment,
  customPoints?: number,
): { before: number | null; scenarios: Scenario[] } {
  // "Before" leaves this assignment out, so the scenarios show its full effect even if it is already graded.
  const withoutIt = groups.map((g) => ({
    ...g,
    assignments: g.assignments.map((a) => (a.id === assignment.id ? { ...a, score: null } : a)),
  }));
  const before = computeGrade(withoutIt, weighted).percent;
  const pp = assignment.pointsPossible;

  const targets: Array<{ label: string; points: number }> =
    customPoints !== undefined
      ? [{ label: `${round(customPoints)}/${round(pp)}`, points: customPoints }]
      : [
          { label: "100%", points: pp },
          { label: "90%", points: pp * 0.9 },
          { label: "80%", points: pp * 0.8 },
          { label: "70%", points: pp * 0.7 },
          { label: "0 (not turned in)", points: 0 },
        ];

  return {
    before,
    scenarios: targets.map((t) => {
      const percent = computeGrade(withScore(groups, assignment.id, t.points), weighted).percent;
      return { label: t.label, points: t.points, percent, change: percent !== null && before !== null ? percent - before : null };
    }),
  };
}

export function round(n: number, places = 1): number {
  const f = 10 ** places;
  return Math.round(n * f) / f;
}
