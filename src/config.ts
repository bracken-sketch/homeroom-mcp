export type Mode = "api" | "ics" | "demo";

export interface Config {
  mode: Mode;
  baseUrl?: string;
  token?: string;
  icsUrl?: string;
  timeZone: string;
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Reads settings from environment variables. Nothing is hard-coded and the token is never logged.
 *
 *   CANVAS_BASE_URL   e.g. https://yourschool.instructure.com
 *   CANVAS_API_TOKEN  a personal access token from Canvas > Account > Settings
 *   CANVAS_ICS_URL    the Calendar Feed link (no-token mode)
 *   HOMEROOM_DEMO=1   use built-in sample data, no Canvas account needed
 *   HOMEROOM_TIMEZONE IANA time zone for "today" and due dates (defaults to the computer's)
 */
/** Treats blank values, and placeholders an installer didn't fill in, as unset. */
function clean(value: string | undefined): string | undefined {
  const v = value?.trim();
  if (!v || /^\$\{.*\}$/.test(v)) return undefined;
  return v;
}

export function loadConfig(rawEnv: NodeJS.ProcessEnv = process.env): Config {
  const env = Object.fromEntries(Object.entries(rawEnv).map(([k, v]) => [k, clean(v)])) as Record<string, string | undefined>;
  const timeZone = env.HOMEROOM_TIMEZONE || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
  } catch {
    throw new Error(`HOMEROOM_TIMEZONE "${timeZone}" is not a valid time zone, like America/Denver.`);
  }

  const demo = ["1", "true", "yes"].includes(String(env.HOMEROOM_DEMO ?? "").toLowerCase());
  if (demo) return { mode: "demo", timeZone };

  const token = env.CANVAS_API_TOKEN?.trim();
  const rawBase = env.CANVAS_BASE_URL?.trim();
  if (token) {
    if (!rawBase) throw new Error("CANVAS_API_TOKEN is set but CANVAS_BASE_URL is missing, e.g. https://yourschool.instructure.com");
    if (!isHttpsUrl(rawBase)) throw new Error("CANVAS_BASE_URL must start with https://");
    const baseUrl = new URL(rawBase).origin;
    return { mode: "api", baseUrl, token, timeZone };
  }

  const icsUrl = env.CANVAS_ICS_URL?.trim();
  if (icsUrl) {
    if (!isHttpsUrl(icsUrl)) throw new Error("CANVAS_ICS_URL must start with https://");
    return { mode: "ics", icsUrl, timeZone };
  }

  throw new Error(
    "Homeroom isn't set up yet. Set CANVAS_BASE_URL and CANVAS_API_TOKEN, or CANVAS_ICS_URL for no-token mode, " +
      "or HOMEROOM_DEMO=1 to try it with sample data.",
  );
}
