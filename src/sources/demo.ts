import { addDaysToKey, dayKey, zonedTime } from "../dates.js";
import type { Announcement, AssignmentGroup, CanvasSource, Course, Gradebook, WorkItem } from "../types.js";

const BASE = "https://demo.instructure.com";

/** Built-in sample data for a made-up high school junior, so anyone can try Homeroom (or record a demo) without a Canvas account. */
export class DemoSource implements CanvasSource {
  readonly kind = "demo" as const;
  readonly capabilities = { grades: true, missing: true, announcements: true };

  constructor(
    private readonly timeZone: string = "UTC",
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** A moment `days` from today at a local time (11:59 PM by default), in the student's time zone. */
  private at(days: number, hour = 23, minute = 59): string {
    const key = addDaysToKey(dayKey(this.now(), this.timeZone), days);
    return zonedTime(+key.slice(0, 4), +key.slice(5, 7), +key.slice(8, 10), hour, minute, 0, this.timeZone).toISOString();
  }

  private courses(): Course[] {
    return [
      { id: "101", name: "AP U.S. History", code: "APUSH-3", currentScore: 87.1, currentGrade: "B+" },
      { id: "102", name: "Algebra II", code: "ALG2-5", currentScore: 93.2, currentGrade: "A" },
      { id: "103", name: "Chemistry", code: "CHEM-2", currentScore: 80.8, currentGrade: "B-" },
      { id: "104", name: "English 11", code: "ENG11-1", currentScore: 91.4, currentGrade: "A-" },
      { id: "105", name: "Spanish II", code: "SPAN2-4", currentScore: 95.7, currentGrade: "A" },
    ];
  }

  private work(): WorkItem[] {
    const c = Object.fromEntries(this.courses().map((x) => [x.id, x.name]));
    const item = (id: string, courseId: string, title: string, type: WorkItem["type"], dueAt: string, points: number | null, extra: Partial<WorkItem> = {}): WorkItem => ({
      id,
      courseId,
      courseName: c[courseId],
      title,
      type,
      dueAt,
      pointsPossible: points,
      submitted: false,
      missing: false,
      late: false,
      graded: false,
      url: `${BASE}/courses/${courseId}/assignments/${id}`,
      ...extra,
    });
    return [
      item("9001", "103", "Lab report: Reaction rates", "assignment", this.at(-2), 50, { missing: true }),
      item("9002", "105", "Vocab practice 7B", "assignment", this.at(-1), 10, { missing: true }),
      item("9010", "102", "Homework 5.3: Logarithms", "assignment", this.at(0), 10),
      item("9011", "101", "Reading quiz: Chapter 14", "quiz", this.at(1, 8, 0), 20),
      item("9012", "104", "The Great Gatsby essay draft", "assignment", this.at(2), 100),
      item("9013", "103", "Stoichiometry worksheet", "assignment", this.at(3), 25),
      item("9014", "105", "Discussion: Mi rutina diaria", "discussion", this.at(3), 15),
      item("9015", "102", "Unit 5 test", "quiz", this.at(4, 9, 30), 100),
      item("9016", "101", "DBQ practice: Reconstruction", "assignment", this.at(6), 60),
      item("9017", "104", "Vocabulary quiz 9", "quiz", this.at(8, 8, 0), 20),
      item("9018", "102", "Homework 5.4: Exponential models", "assignment", this.at(-3), 10, { submitted: true, graded: true }),
    ];
  }

  async listCourses(): Promise<Course[]> {
    return this.courses();
  }

  async upcomingWork(start: Date, end: Date): Promise<WorkItem[]> {
    return this.work().filter((w) => {
      const t = new Date(w.dueAt!).getTime();
      return t >= start.getTime() && t <= end.getTime();
    });
  }

  async missingWork(): Promise<WorkItem[]> {
    return this.work().filter((w) => w.missing);
  }

  async gradebook(courseId: string): Promise<Gradebook> {
    const course = this.courses().find((c) => c.id === courseId);
    if (!course) throw new Error(`No demo course with id ${courseId}. Try 101-105.`);
    return { course, ...demoGroups(courseId, (d) => this.at(d)) };
  }

  async announcements(start: Date, end: Date, courseIds?: string[]): Promise<Announcement[]> {
    const all: Announcement[] = [
      { id: "7001", courseId: "103", courseName: "Chemistry", title: "Lab reports accepted until Friday", postedAt: this.at(-1, 15, 5), message: "If you missed the reaction rates lab report, you can still turn it in by Friday for 80% credit. Come to tutoring Thursday if you're stuck.", url: `${BASE}/courses/103/discussion_topics/7001` },
      { id: "7002", courseId: "102", courseName: "Algebra II", title: "Unit 5 test review sheet posted", postedAt: this.at(-2, 19, 30), message: "The review sheet is in Modules > Unit 5. Answers will be posted Wednesday night.", url: `${BASE}/courses/102/discussion_topics/7002` },
      { id: "7003", courseId: "104", courseName: "English 11", title: "Gatsby essay rubric", postedAt: this.at(-4, 7, 45), message: "Drafts should be 3-4 pages. Focus on your thesis and two body paragraphs. Peer review is in class on the due date.", url: `${BASE}/courses/104/discussion_topics/7003` },
    ];
    return all.filter((a) => {
      const t = new Date(a.postedAt!).getTime();
      return t >= start.getTime() && t <= end.getTime() && (!courseIds?.length || (a.courseId !== null && courseIds.includes(a.courseId)));
    });
  }
}

function demoGroups(courseId: string, at: (days: number) => string): { weighted: boolean; groups: AssignmentGroup[] } {
  const a = (id: string, name: string, pp: number, score: number | null, days: number) => ({
    id,
    name,
    pointsPossible: pp,
    score,
    excused: false,
    omitFromFinal: false,
    dueAt: at(days),
  });
  switch (courseId) {
    case "103":
      return {
        weighted: true,
        groups: [
          { id: "g1", name: "Labs", weight: 30, assignments: [a("8101", "Lab: Density", 50, 44, -30), a("8102", "Lab: Flame tests", 50, 38, -16), a("9001", "Lab report: Reaction rates", 50, null, -2)] },
          { id: "g2", name: "Homework", weight: 20, assignments: [a("8103", "Worksheet: Moles", 25, 23, -20), a("8104", "Worksheet: Balancing", 25, 25, -9), a("9013", "Stoichiometry worksheet", 25, null, 3)] },
          { id: "g3", name: "Tests", weight: 50, assignments: [a("8105", "Unit 3 test", 100, 74, -14)] },
        ],
      };
    case "102":
      return {
        weighted: true,
        groups: [
          { id: "g1", name: "Homework", weight: 25, assignments: [a("8201", "Homework 5.1", 10, 10, -10), a("8202", "Homework 5.2", 10, 9, -6), a("9018", "Homework 5.4: Exponential models", 10, 10, -3), a("9010", "Homework 5.3: Logarithms", 10, null, 0)] },
          { id: "g2", name: "Tests", weight: 75, assignments: [a("8203", "Unit 4 test", 100, 92, -21), a("9015", "Unit 5 test", 100, null, 4)] },
        ],
      };
    case "101":
      return {
        weighted: false,
        groups: [
          { id: "g1", name: "Assignments", weight: 0, assignments: [a("8301", "Reading quiz: Chapter 12", 20, 17, -14), a("8302", "Reading quiz: Chapter 13", 20, 18, -7), a("8303", "Essay: Manifest Destiny", 100, 87, -10), a("9011", "Reading quiz: Chapter 14", 20, null, 1), a("9016", "DBQ practice: Reconstruction", 60, null, 6)] },
        ],
      };
    case "104":
      return {
        weighted: false,
        groups: [
          { id: "g1", name: "Assignments", weight: 0, assignments: [a("8401", "Poetry analysis", 50, 46, -18), a("8402", "Vocabulary quiz 8", 20, 18, -6), a("9012", "The Great Gatsby essay draft", 100, null, 2)] },
        ],
      };
    default:
      return {
        weighted: false,
        groups: [
          { id: "g1", name: "Assignments", weight: 0, assignments: [a("8501", "Quiz: Preterite", 20, 19, -12), a("8502", "Oral presentation", 50, 48, -5), a("9002", "Vocab practice 7B", 10, null, -1), a("9014", "Discussion: Mi rutina diaria", 15, null, 3)] },
        ],
      };
  }
}
