import { describe, expect, it } from "vitest";
import { ApiSource, nextLink } from "../src/sources/api.js";

function mockFetch(routes: Record<string, { body: unknown; link?: string; status?: number }>) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fn = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const u = new URL(url);
    const key = Object.keys(routes).find((k) => (u.pathname + u.search).startsWith(k) || u.pathname === k);
    if (!key) return new Response("not found", { status: 404 });
    const r = routes[key];
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200, headers: r.link ? { link: r.link } : {} });
  };
  return { fn, calls };
}

describe("ApiSource", () => {
  it("sends the token, follows same-host pagination and maps courses", async () => {
    const { fn, calls } = mockFetch({
      "/api/v1/courses?page=2": { body: [{ id: 2, name: "Algebra II", enrollments: [{ type: "student", computed_current_score: 93.2, computed_current_grade: "A" }] }] },
      "/api/v1/courses": {
        body: [{ id: 1, name: "Chemistry", course_code: "CHEM", enrollments: [{ type: "student", computed_current_score: 80.8, computed_current_grade: "B-" }] }, { id: 9, access_restricted_by_date: true }],
        link: '<https://school.instructure.com/api/v1/courses?page=2&per_page=100>; rel="next"',
      },
    });
    const source = new ApiSource("https://school.instructure.com/", "secret-token", fn);
    const courses = await source.listCourses();
    expect(courses.map((c) => c.name)).toEqual(["Chemistry", "Algebra II"]);
    expect(courses[0].currentGrade).toBe("B-");
    expect(calls).toHaveLength(2);
    expect((calls[0].init!.headers as Record<string, string>).Authorization).toBe("Bearer secret-token");
    expect(calls[0].init!.method).toBe("GET");
  });

  it("never follows a pagination link to another host", async () => {
    const { fn, calls } = mockFetch({
      "/api/v1/courses": { body: [{ id: 1, name: "Chemistry" }], link: '<https://evil.example.com/steal>; rel="next"' },
    });
    await new ApiSource("https://school.instructure.com", "t", fn).listCourses();
    expect(calls.map((c) => new URL(c.url).host)).toEqual(["school.instructure.com"]);
  });

  it("maps planner items and their submission status", async () => {
    const { fn } = mockFetch({
      "/api/v1/planner/items": {
        body: [
          { plannable_id: 5, plannable_type: "assignment", course_id: 1, context_name: "Chemistry", html_url: "/courses/1/assignments/5", plannable: { title: "Lab", due_at: "2026-12-16T06:59:00Z", points_possible: 50 }, submissions: { submitted: true, graded: false } },
          { plannable_id: 6, plannable_type: "quiz", course_id: 1, context_name: "Chemistry", plannable: { title: "Quiz" }, plannable_date: "2026-12-17T16:00:00Z", submissions: false },
        ],
      },
    });
    const items = await new ApiSource("https://school.instructure.com", "t", fn).upcomingWork(new Date(), new Date());
    expect(items[0]).toMatchObject({ id: "5", title: "Lab", submitted: true, pointsPossible: 50, url: "https://school.instructure.com/courses/1/assignments/5" });
    expect(items[1]).toMatchObject({ type: "quiz", dueAt: "2026-12-17T16:00:00Z", submitted: false });
  });

  it("builds a gradebook with weights and scores", async () => {
    const { fn } = mockFetch({
      "/api/v1/courses/1/assignment_groups": {
        body: [{ id: 10, name: "Labs", group_weight: 30, assignments: [{ id: 5, name: "Lab", points_possible: 50, submission: { score: 40, workflow_state: "graded" } }] }],
      },
      "/api/v1/courses/1": { body: { id: 1, name: "Chemistry", apply_assignment_group_weights: true, enrollments: [] } },
    });
    const book = await new ApiSource("https://school.instructure.com", "t", fn).gradebook("1");
    expect(book.weighted).toBe(true);
    expect(book.groups[0]).toMatchObject({ name: "Labs", weight: 30 });
    expect(book.groups[0].assignments[0]).toMatchObject({ id: "5", score: 40, pointsPossible: 50 });
  });

  it("turns a 401 into a helpful message", async () => {
    const { fn } = mockFetch({ "/api/v1/courses": { body: {}, status: 401 } });
    await expect(new ApiSource("https://school.instructure.com", "t", fn).listCourses()).rejects.toThrow(/token is invalid or expired/);
  });
});

describe("nextLink", () => {
  it("finds rel=next among other links", () => {
    expect(nextLink('<https://a/x?page=1>; rel="current",<https://a/x?page=2>; rel="next"')).toBe("https://a/x?page=2");
    expect(nextLink(null)).toBeNull();
  });
});
