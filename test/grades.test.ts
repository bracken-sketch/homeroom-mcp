import { describe, expect, it } from "vitest";
import { computeGrade, gradeScenarios } from "../src/logic/grades.js";
import type { AssignmentGroup } from "../src/types.js";

const a = (id: string, pp: number, score: number | null, extra = {}) => ({ id, name: `A${id}`, pointsPossible: pp, score, excused: false, omitFromFinal: false, dueAt: null, ...extra });

describe("computeGrade", () => {
  it("uses total points when the course isn't weighted, skipping ungraded work", () => {
    const groups: AssignmentGroup[] = [
      { id: "1", name: "HW", weight: 0, assignments: [a("1", 10, 8), a("2", 10, null)] },
      { id: "2", name: "Tests", weight: 0, assignments: [a("3", 90, 72)] },
    ];
    expect(computeGrade(groups, false).percent).toBeCloseTo(80);
  });

  it("re-balances weights over groups that have grades", () => {
    const groups: AssignmentGroup[] = [
      { id: "1", name: "HW", weight: 20, assignments: [a("1", 10, 10)] },
      { id: "2", name: "Tests", weight: 60, assignments: [a("2", 100, 70)] },
      { id: "3", name: "Final", weight: 20, assignments: [a("3", 100, null)] },
    ];
    // (100*20 + 70*60) / 80 = 77.5
    expect(computeGrade(groups, true).percent).toBeCloseTo(77.5);
  });

  it("ignores excused and omitted work", () => {
    const groups: AssignmentGroup[] = [
      { id: "1", name: "All", weight: 0, assignments: [a("1", 10, 10), a("2", 10, 0, { excused: true }), a("3", 10, 0, { omitFromFinal: true })] },
    ];
    expect(computeGrade(groups, false).percent).toBe(100);
  });

  it("returns null with nothing graded", () => {
    expect(computeGrade([{ id: "1", name: "x", weight: 0, assignments: [a("1", 10, null)] }], false).percent).toBeNull();
  });
});

describe("gradeScenarios", () => {
  it("shows the effect of each score on an assignment", () => {
    const target = a("2", 100, null);
    const groups: AssignmentGroup[] = [{ id: "1", name: "All", weight: 0, assignments: [a("1", 100, 80), target] }];
    const { before, scenarios } = gradeScenarios(groups, false, target);
    expect(before).toBeCloseTo(80);
    expect(scenarios[0].percent).toBeCloseTo(90); // 100%
    expect(scenarios.at(-1)!.percent).toBeCloseTo(40); // zero
    expect(scenarios.at(-1)!.change).toBeCloseTo(-40);
  });

  it("supports a custom score", () => {
    const target = a("2", 50, null);
    const groups: AssignmentGroup[] = [{ id: "1", name: "All", weight: 0, assignments: [a("1", 50, 50), target] }];
    const { scenarios } = gradeScenarios(groups, false, target, 25);
    expect(scenarios).toHaveLength(1);
    expect(scenarios[0].percent).toBeCloseTo(75);
  });
});
