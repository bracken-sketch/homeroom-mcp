import { describe, expect, it } from "vitest";
import { IcsSource, parseCanvasIcs } from "../src/sources/ics.js";

const FEED = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "BEGIN:VEVENT",
  "DTSTART:20261216T065900Z",
  "DTEND:20261216T065900Z",
  "SUMMARY:Stoichiometry worksheet [Chemistry]",
  "UID:event-assignment-9013",
  "URL;VALUE=URI:https://school.instructure.com/courses/103/assignments/9013",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART;VALUE=DATE:20261218",
  "SUMMARY:No school - teacher work day [English 11]",
  "UID:event-calendar-event-55",
  "URL;VALUE=URI:https://school.instructure.com/courses/104/calendar_events/55",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART;TZID=America/Denver:20261217T093000",
  "SUMMARY:Unit 5 test\\, part 1 [Algebra II]",
  "UID:event-assignment-9015",
  "URL;VALUE=URI:https://school.instructure.com/courses/102/assign",
  " ments/9015",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("parseCanvasIcs", () => {
  const items = parseCanvasIcs(FEED);

  it("reads title, course and ids", () => {
    const ws = items.find((i) => i.id === "9013")!;
    expect(ws.title).toBe("Stoichiometry worksheet");
    expect(ws.courseName).toBe("Chemistry");
    expect(ws.courseId).toBe("103");
    expect(ws.type).toBe("assignment");
    expect(ws.dueAt).toBe("2026-12-16T06:59:00.000Z");
  });

  it("handles TZID times, escaped commas and folded lines", () => {
    const test = items.find((i) => i.id === "9015")!;
    expect(test.title).toBe("Unit 5 test, part 1");
    expect(test.dueAt).toBe("2026-12-17T16:30:00.000Z"); // 9:30 AM MST
    expect(test.url).toBe("https://school.instructure.com/courses/102/assignments/9015");
  });

  it("marks calendar events as events", () => {
    expect(items.find((i) => i.courseName === "English 11")!.type).toBe("event");
  });
});

describe("IcsSource", () => {
  const source = new IcsSource("https://school.instructure.com/feeds/calendars/user_x.ics", async () => new Response(FEED));

  it("lists courses from the feed", async () => {
    expect((await source.listCourses()).map((c) => c.name)).toEqual(["Algebra II", "Chemistry", "English 11"]);
  });

  it("explains that grades need a token", async () => {
    await expect(source.gradebook("103")).rejects.toThrow(/access token/);
  });
});
