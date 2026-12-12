import type { Announcement, AssignmentGroup, CanvasSource, Course, Gradebook, WorkItem, WorkType } from "../types.js";
import { htmlToText } from "../text.js";

type Json = Record<string, any>;
type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const MAX_PAGES = 20;

/** Reads from the Canvas REST API with a personal access token. Read-only: it only sends GET requests. */
export class ApiSource implements CanvasSource {
  readonly kind = "api" as const;
  readonly capabilities = { grades: true, missing: true, announcements: true };
  private readonly origin: string;

  constructor(
    baseUrl: string,
    private readonly token: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {
    this.origin = new URL(baseUrl).origin;
  }

  /** GETs a Canvas endpoint and follows pagination. Only follows links on the same Canvas host, so the token never leaves it. */
  private async getAll(path: string, params: Record<string, string | string[]> = {}): Promise<Json[]> {
    const url = new URL(path, this.origin);
    for (const [key, value] of Object.entries(params)) {
      for (const v of Array.isArray(value) ? value : [value]) url.searchParams.append(key, v);
    }
    if (!url.searchParams.has("per_page")) url.searchParams.set("per_page", "100");

    const results: Json[] = [];
    let next: string | null = url.toString();
    for (let page = 0; next && page < MAX_PAGES; page++) {
      const res = await this.request(next);
      const body = await res.json();
      if (Array.isArray(body)) results.push(...body);
      else return [body];
      next = nextLink(res.headers.get("link"));
      if (next && new URL(next).origin !== this.origin) next = null;
    }
    return results;
  }

  private async getOne(path: string, params: Record<string, string | string[]> = {}): Promise<Json> {
    const [first] = await this.getAll(path, params);
    return first ?? {};
  }

  private async request(url: string): Promise<Response> {
    const res = await this.fetchImpl(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${this.token}`, Accept: "application/json" },
    });
    if (res.ok) return res;
    if (res.status === 401) throw new Error("Canvas said the access token is invalid or expired (401). Make a new token and update CANVAS_API_TOKEN.");
    if (res.status === 403) throw new Error("Canvas said this account isn't allowed to see that (403).");
    if (res.status === 404) throw new Error("Canvas couldn't find that (404). Check the course or assignment id.");
    if (res.status === 429) throw new Error("Canvas is rate limiting requests (429). Wait a minute and try again.");
    throw new Error(`Canvas returned HTTP ${res.status}.`);
  }

  private absolute(path: string | null | undefined): string | null {
    if (!path) return null;
    try {
      return new URL(path, this.origin).toString();
    } catch {
      return null;
    }
  }

  async listCourses(): Promise<Course[]> {
    const courses = await this.getAll("/api/v1/courses", {
      enrollment_state: "active",
      "include[]": ["total_scores"],
    });
    return courses.filter((c) => c.name && !c.access_restricted_by_date).map((c) => toCourse(c));
  }

  async upcomingWork(start: Date, end: Date): Promise<WorkItem[]> {
    const items = await this.getAll("/api/v1/planner/items", {
      start_date: start.toISOString(),
      end_date: end.toISOString(),
    });
    return items
      .filter((i) => i.plannable_type !== "planner_note" || i.plannable?.title)
      .map((i): WorkItem => {
        const sub = typeof i.submissions === "object" && i.submissions ? i.submissions : {};
        const p = i.plannable ?? {};
        return {
          id: String(i.plannable_id ?? p.id),
          courseId: i.course_id != null ? String(i.course_id) : null,
          courseName: i.context_name ?? "",
          title: p.title ?? p.name ?? "Untitled",
          type: plannerType(i.plannable_type),
          dueAt: p.due_at ?? p.todo_date ?? i.plannable_date ?? null,
          pointsPossible: typeof p.points_possible === "number" ? p.points_possible : null,
          submitted: Boolean(sub.submitted) || Boolean(sub.excused) || Boolean(i.planner_override?.marked_complete),
          missing: Boolean(sub.missing),
          late: Boolean(sub.late),
          graded: Boolean(sub.graded),
          url: this.absolute(i.html_url),
        };
      });
  }

  async missingWork(): Promise<WorkItem[]> {
    const items = await this.getAll("/api/v1/users/self/missing_submissions", {
      "include[]": ["course"],
      "filter[]": ["submittable"],
    });
    return items.map(
      (a): WorkItem => ({
        id: String(a.id),
        courseId: a.course_id != null ? String(a.course_id) : null,
        courseName: a.course?.name ?? "",
        title: a.name ?? "Untitled",
        type: a.is_quiz_assignment || a.quiz_id ? "quiz" : a.discussion_topic ? "discussion" : "assignment",
        dueAt: a.due_at ?? null,
        pointsPossible: typeof a.points_possible === "number" ? a.points_possible : null,
        submitted: false,
        missing: true,
        late: false,
        graded: false,
        url: this.absolute(a.html_url),
      }),
    );
  }

  async gradebook(courseId: string): Promise<Gradebook> {
    const id = encodeURIComponent(courseId);
    const [course, groups] = await Promise.all([
      this.getOne(`/api/v1/courses/${id}`, { "include[]": ["total_scores"] }),
      this.getAll(`/api/v1/courses/${id}/assignment_groups`, { "include[]": ["assignments", "submission"] }),
    ]);
    return {
      course: toCourse(course),
      weighted: Boolean(course.apply_assignment_group_weights),
      groups: groups.map(
        (g): AssignmentGroup => ({
          id: String(g.id),
          name: g.name ?? "Assignments",
          weight: Number(g.group_weight) || 0,
          assignments: (g.assignments ?? []).map((a: Json) => {
            const s = a.submission ?? {};
            return {
              id: String(a.id),
              name: a.name ?? "Untitled",
              pointsPossible: Number(a.points_possible) || 0,
              score: typeof s.score === "number" && s.workflow_state !== "pending_review" ? s.score : null,
              excused: Boolean(s.excused),
              omitFromFinal: Boolean(a.omit_from_final_grade),
              dueAt: a.due_at ?? null,
            };
          }),
        }),
      ),
    };
  }

  async announcements(start: Date, end: Date, courseIds?: string[]): Promise<Announcement[]> {
    const courses = await this.listCourses();
    const ids = courseIds?.length ? courseIds : courses.map((c) => c.id);
    if (ids.length === 0) return [];
    const names = new Map(courses.map((c) => [c.id, c.name]));
    const items = await this.getAll("/api/v1/announcements", {
      "context_codes[]": ids.map((id) => `course_${id}`),
      start_date: start.toISOString(),
      end_date: end.toISOString(),
    });
    return items.map((a): Announcement => {
      const courseId = String(a.context_code ?? "").replace(/^course_/, "") || null;
      return {
        id: String(a.id),
        courseId,
        courseName: (courseId && names.get(courseId)) || "",
        title: a.title ?? "Announcement",
        postedAt: a.posted_at ?? a.created_at ?? null,
        message: htmlToText(a.message ?? ""),
        url: this.absolute(a.html_url),
      };
    });
  }
}

function toCourse(c: Json): Course {
  const enrollment = (c.enrollments ?? []).find((e: Json) => e.type === "student" || e.type === "StudentEnrollment") ?? c.enrollments?.[0] ?? {};
  return {
    id: String(c.id),
    name: c.name ?? `Course ${c.id}`,
    code: c.course_code ?? null,
    currentScore: typeof enrollment.computed_current_score === "number" ? enrollment.computed_current_score : null,
    currentGrade: enrollment.computed_current_grade ?? null,
  };
}

function plannerType(type: string | undefined): WorkType {
  switch (type) {
    case "assignment":
      return "assignment";
    case "quiz":
      return "quiz";
    case "discussion_topic":
      return "discussion";
    case "calendar_event":
      return "event";
    default:
      return "other";
  }
}

/** Pulls the rel="next" URL out of a Link header. */
export function nextLink(header: string | null): string | null {
  if (!header) return null;
  for (const part of header.split(",")) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="?next"?/);
    if (match) return match[1];
  }
  return null;
}
