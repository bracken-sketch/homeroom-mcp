import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { beforeAll, describe, expect, it } from "vitest";
import { createServer } from "../src/server.js";
import { DemoSource } from "../src/sources/demo.js";
import { loadConfig } from "../src/config.js";

const tz = "America/Denver";
const now = () => new Date("2026-12-14T17:00:00Z");
let client: Client;

async function call(name: string, args: Record<string, unknown> = {}) {
  const res = await client.callTool({ name, arguments: args });
  return { text: (res.content as Array<{ text: string }>).map((c) => c.text).join("\n"), isError: Boolean(res.isError) };
}

beforeAll(async () => {
  const server = createServer(new DemoSource(tz, now), { timeZone: tz, now });
  client = new Client({ name: "test", version: "0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
});

describe("Homeroom server (demo data)", () => {
  it("exposes seven read-only tools and a prompt", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["get_announcements", "get_grades", "get_missing_work", "get_upcoming_work", "grade_impact", "list_courses", "plan_my_week"]);
    expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true);
    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name)).toContain("weekly_plan");
  });

  it("lists courses", async () => {
    expect((await call("list_courses")).text).toContain("Chemistry (id 103)");
  });

  it("finds a course by part of its name", async () => {
    const { text } = await call("get_grades", { course: "chem" });
    expect(text).toContain("Weighted categories");
    expect(text).toContain("Labs (30% of grade)");
  });

  it("shows grade impact for an assignment", async () => {
    const { text } = await call("grade_impact", { course: "103", assignment: "9001" });
    expect(text).toMatch(/Score 0 \(not turned in\): 72\.6%/);
  });

  it("plans the week with overdue work first", async () => {
    const { text } = await call("plan_my_week", { days: 7, minutes_per_day: 120 });
    const firstTask = text.split("\n").find((l) => l.startsWith("- "))!;
    expect(firstTask).toContain("OVERDUE");
  });

  it("returns a clear error for an unknown course", async () => {
    const res = await call("get_grades", { course: "underwater basket weaving" });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("No course matches");
  });
});

describe("loadConfig", () => {
  it("prefers demo mode when asked", () => {
    expect(loadConfig({ HOMEROOM_DEMO: "1", HOMEROOM_TIMEZONE: tz }).mode).toBe("demo");
  });
  it("needs https and a base URL with a token", () => {
    expect(() => loadConfig({ CANVAS_API_TOKEN: "x" })).toThrow(/CANVAS_BASE_URL/);
    expect(() => loadConfig({ CANVAS_API_TOKEN: "x", CANVAS_BASE_URL: "http://school.instructure.com" })).toThrow(/https/);
    expect(loadConfig({ CANVAS_API_TOKEN: "x", CANVAS_BASE_URL: "https://school.instructure.com/courses" }).baseUrl).toBe("https://school.instructure.com");
  });
  it("supports calendar-feed mode", () => {
    expect(loadConfig({ CANVAS_ICS_URL: "https://school.instructure.com/feeds/calendars/user_x.ics" }).mode).toBe("ics");
  });
  it("ignores blank fields and unfilled installer placeholders", () => {
    expect(loadConfig({ CANVAS_API_TOKEN: "${user_config.canvas_api_token}", CANVAS_BASE_URL: "", HOMEROOM_DEMO: "true" }).mode).toBe("demo");
    expect(() => loadConfig({ CANVAS_API_TOKEN: "  ", CANVAS_ICS_URL: "${user_config.canvas_ics_url}" })).toThrow(/isn't set up yet/);
  });
  it("explains what to set when nothing is configured", () => {
    expect(() => loadConfig({})).toThrow(/HOMEROOM_DEMO=1/);
  });
});
