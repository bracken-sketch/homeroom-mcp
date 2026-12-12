/**
 * Runs every Homeroom tool against the built-in demo data and prints what Claude would see.
 * Handy for recording a GIF or checking changes:  npm run demo
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";
import { DemoSource } from "../src/sources/demo.js";

const timeZone = process.env.HOMEROOM_TIMEZONE || Intl.DateTimeFormat().resolvedOptions().timeZone;
const server = createServer(new DemoSource(timeZone), { timeZone });
const client = new Client({ name: "homeroom-demo", version: "0.0.0" });
const [a, b] = InMemoryTransport.createLinkedPair();
await Promise.all([server.connect(a), client.connect(b)]);

const { tools } = await client.listTools();
console.log(`Tools: ${tools.map((t) => t.name).join(", ")}\n`);

const calls: Array<[string, Record<string, unknown>]> = [
  ["list_courses", {}],
  ["get_missing_work", {}],
  ["get_upcoming_work", { days: 7 }],
  ["plan_my_week", { days: 7, minutes_per_day: 90 }],
  ["get_grades", { course: "chem" }],
  ["grade_impact", { course: "chem", assignment: "reaction rates" }],
  ["get_announcements", { days: 7 }],
];
for (const [name, args] of calls) {
  const res = await client.callTool({ name, arguments: args });
  const body = (res.content as Array<{ text: string }>).map((c) => c.text).join("\n");
  console.log(`━━━ ${name} ${JSON.stringify(args)}\n${body}\n`);
}
await client.close();
