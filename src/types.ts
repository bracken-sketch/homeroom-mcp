export type WorkType = "assignment" | "quiz" | "discussion" | "event" | "other";

export interface Course {
  id: string;
  name: string;
  code: string | null;
  /** Current score in percent as Canvas reports it, if the school shows it. */
  currentScore: number | null;
  /** Letter grade as Canvas reports it, if the course uses a grading scheme. */
  currentGrade: string | null;
}

export interface WorkItem {
  id: string;
  courseId: string | null;
  courseName: string;
  title: string;
  type: WorkType;
  /** ISO 8601 timestamp, or null when the item has no due date. */
  dueAt: string | null;
  pointsPossible: number | null;
  submitted: boolean;
  missing: boolean;
  late: boolean;
  graded: boolean;
  url: string | null;
}

export interface GradedAssignment {
  id: string;
  name: string;
  pointsPossible: number;
  /** Points earned, or null when not graded yet. */
  score: number | null;
  excused: boolean;
  omitFromFinal: boolean;
  dueAt: string | null;
}

export interface AssignmentGroup {
  id: string;
  name: string;
  /** Percent weight of this group (0-100). Only used when the course is weighted. */
  weight: number;
  assignments: GradedAssignment[];
}

export interface Gradebook {
  course: Course;
  weighted: boolean;
  groups: AssignmentGroup[];
}

export interface Announcement {
  id: string;
  courseId: string | null;
  courseName: string;
  title: string;
  postedAt: string | null;
  message: string;
  url: string | null;
}

export interface SourceCapabilities {
  grades: boolean;
  missing: boolean;
  announcements: boolean;
}

/** Where Homeroom reads data from: the Canvas API, a calendar feed, or built-in demo data. */
export interface CanvasSource {
  readonly kind: "api" | "ics" | "demo";
  readonly capabilities: SourceCapabilities;
  listCourses(): Promise<Course[]>;
  upcomingWork(start: Date, end: Date): Promise<WorkItem[]>;
  missingWork(): Promise<WorkItem[]>;
  gradebook(courseId: string): Promise<Gradebook>;
  announcements(start: Date, end: Date, courseIds?: string[]): Promise<Announcement[]>;
}

export class UnsupportedError extends Error {
  constructor(feature: string) {
    super(
      `${feature} needs a Canvas access token. You're connected with a calendar feed, which only has due dates. ` +
        `See "Getting a token" in the README, or ask your teacher or school IT whether student tokens can be turned on.`,
    );
    this.name = "UnsupportedError";
  }
}
