#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { createServer } from "./server.js";
import { ApiSource } from "./sources/api.js";
import { DemoSource } from "./sources/demo.js";
import { IcsSource } from "./sources/ics.js";
import type { CanvasSource } from "./types.js";

async function main() {
  const config = loadConfig();
  let source: CanvasSource;
  if (config.mode === "api") source = new ApiSource(config.baseUrl!, config.token!);
  else if (config.mode === "ics") source = new IcsSource(config.icsUrl!);
  else source = new DemoSource(config.timeZone);

  const server = createServer(source, { timeZone: config.timeZone });
  await server.connect(new StdioServerTransport());
  // stdout is the MCP channel, so status goes to stderr. Never print the token.
  console.error(`Homeroom is running (${config.mode} mode, ${config.timeZone}).`);
}

main().catch((err) => {
  console.error(`Homeroom couldn't start: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
