# Homeroom 🎒

**Ask Claude what's due, what you're missing, and what to do tonight, straight from Canvas.**

Homeroom is an [MCP](https://modelcontextprotocol.io) server that connects Claude (Desktop or Code) to [Canvas LMS](https://www.instructure.com/canvas). It's built for students, especially high schoolers: seven focused tools instead of a hundred, a homework planner that fits your evenings, and a way in even when your school blocks API tokens.

> "What should I work on tonight?"
> "Am I missing anything?"
> "If I don't turn in the chem lab, how bad is it?"

<!-- Add your recording here (see "Recording the demo" below), then uncomment:
![Homeroom demo](docs/demo.gif)
-->

## Why Homeroom

There are other Canvas MCP servers, and some are great for professors and power users. Homeroom is different on purpose:

- **Small and student-first.** Seven read-only tools, so Claude picks the right one and your context window stays clean.
- **It plans, not just lists.** `plan_my_week` spreads your work across days to fit a time budget, puts overdue work first and finishes things the day before they're due.
- **It answers "does this matter?"** `grade_impact` shows your grade at 100%, 90%, 80%, 70% and 0 on any assignment, using your course's real category weights.
- **Works when tokens are blocked.** Lots of K-12 districts turn off student access tokens. Homeroom can read your Canvas **Calendar Feed** link instead, which every student can copy.
- **Try it in 10 seconds.** Demo mode has a made-up junior's schedule, no account needed.
- **Read-only and careful.** It only sends `GET` requests, never follows a link off your school's Canvas with your token, and labels teacher announcements as information, not instructions.

## Tools

| Tool | What it does |
| --- | --- |
| `list_courses` | Your current courses and grades |
| `get_upcoming_work` | Assignments, quizzes and discussions due soon |
| `get_missing_work` | Everything Canvas marks as missing |
| `get_grades` | Every course's grade, or one course's category breakdown |
| `get_announcements` | Recent teacher announcements |
| `plan_my_week` | A day-by-day homework plan within your time budget |
| `grade_impact` | How much one assignment can move your grade |

Plus a `weekly_plan` prompt: in Claude Desktop, pick it from the prompts menu for a full "here's your week" rundown.

Course and assignment names work as well as ids, so "chem" finds Chemistry.

## Quick start

You need [Node.js](https://nodejs.org) 20.19 or newer.

### Try the demo first

```bash
git clone https://github.com/bracken-sketch/homeroom-mcp.git
cd homeroom-mcp
npm install
npm run demo
```

That prints what every tool returns for the sample student, so you can see it work before connecting anything.

### Claude Desktop (one click)

1. Download `homeroom.mcpb` from the [latest release](https://github.com/bracken-sketch/homeroom-mcp/releases).
2. Double-click it, and Claude Desktop offers to install it.
3. Fill in your Canvas address and token (or your Calendar Feed link, or turn on demo mode).

### Claude Desktop (manual)

Add this to your `claude_desktop_config.json` (Settings > Developer > Edit Config):

```json
{
  "mcpServers": {
    "homeroom": {
      "command": "npx",
      "args": ["-y", "homeroom-mcp"],
      "env": {
        "CANVAS_BASE_URL": "https://yourschool.instructure.com",
        "CANVAS_API_TOKEN": "paste-your-token-here"
      }
    }
  }
}
```

Restart Claude Desktop. Running from a clone instead of npm? Use `"command": "node"` and `"args": ["/full/path/to/homeroom-mcp/dist/index.js"]` after `npm run build`.

### Claude Code

```bash
claude mcp add homeroom \
  -e CANVAS_BASE_URL=https://yourschool.instructure.com \
  -e CANVAS_API_TOKEN=paste-your-token-here \
  -- npx -y homeroom-mcp
```

Then ask: *"What's due this week?"*

## Connecting to your Canvas

Homeroom reads these settings from environment variables. Nothing is hard-coded, and the token is never printed or logged.

| Variable | What it is |
| --- | --- |
| `CANVAS_BASE_URL` | Your school's Canvas address, like `https://yourschool.instructure.com` |
| `CANVAS_API_TOKEN` | Your personal access token (full access) |
| `CANVAS_ICS_URL` | Your Calendar Feed link (no-token mode) |
| `HOMEROOM_DEMO` | Set to `1` to use sample data |
| `HOMEROOM_TIMEZONE` | Your time zone, like `America/Denver` (defaults to your computer's) |

**Your Canvas address:** log in to Canvas in a browser and copy the start of the address bar, like `https://yourschool.instructure.com`. Some schools use their own address, like `https://canvas.yourschool.edu`. If you sign in through a separate login page, use the address you land on *after* signing in.

### Getting a token

1. In Canvas, click **Account**, then **Settings**.
2. Under **Approved Integrations**, click **+ New Access Token**.
3. Type a purpose like "Homeroom", set an expiration date if you'd like, and click **Generate Token**.
4. Copy the token right away. Canvas only shows it once.

Treat the token like a password: anyone with it can see your Canvas. Don't paste it into a chat, a screenshot or a GitHub file. You can delete it any time from the same settings page.

### If your school blocks tokens

If there's no **New Access Token** button, your school only lets admins make tokens. You have two options:

- **Use the Calendar Feed (works for almost everyone).** In Canvas, click **Calendar**, then **Calendar Feed** in the sidebar, and copy the link. Set it as `CANVAS_ICS_URL` and leave the token out. You get courses, due dates, `get_upcoming_work` and `plan_my_week`. Grades, missing work and announcements need a token. The feed link is private too, so keep it to yourself.
- **Ask.** A teacher, counselor or your district's Canvas admin may be able to turn tokens on or make one for you. It helps to say it's read-only.

Homeroom doesn't use your Canvas password or browser cookies, on purpose.

## Example questions

- "What should I do tonight? I have about 90 minutes."
- "Am I missing anything? Which one hurts my grade the most?"
- "Break down my Chemistry grade."
- "If I get an 80 on the Unit 5 test, what does my Algebra grade become?"
- "Any announcements about late work in Chemistry?"
- "Plan my week, but I have wrestling practice until 6 on Tuesday and Thursday."

## Privacy and safety

- **Runs on your computer.** Homeroom talks only to your school's Canvas. There's no server in the middle, no analytics and no account.
- **Read-only.** It can't submit, change or delete anything in Canvas.
- **Token stays put.** Pagination links are only followed on your Canvas host, so the token is never sent anywhere else.
- **Grade math is an estimate.** It mirrors how Canvas counts current grades and weights, but doesn't apply "drop lowest" rules or late penalties. Canvas's own number wins.
- **Teacher text is data.** Announcement text is passed to Claude marked as information, so a stray instruction in a post isn't treated as a command.

## Development

```bash
npm install
npm test          # tests: grade math, planner, calendar feed parsing, Canvas API mapping, full server
npm run typecheck
npm run demo      # run every tool against sample data
npm run inspect   # open the MCP Inspector on demo data
npm run build     # compile to dist/
npm run pack:mcpb # build homeroom.mcpb for Claude Desktop
```

Project layout:

```
src/
  index.ts          stdio entry point
  server.ts         tools and prompt
  config.ts         environment variables
  sources/          api.ts (Canvas REST), ics.ts (Calendar Feed), demo.ts (sample data)
  logic/            grades.ts (weights and what-ifs), planner.ts (weekly plan)
test/               vitest tests, no network needed
scripts/demo.ts     prints every tool's output in demo mode
```

### Recording the demo

A short GIF does more for a README than anything else. One way:

1. Install the extension with **demo mode** on, so no real grades show.
2. In Claude Desktop, ask: *"I've got 90 minutes tonight. What should I do, and how bad is it if I skip the chem lab?"*
3. Record the screen while Claude calls `plan_my_week` and `grade_impact` (QuickTime or OBS, then a GIF converter like [Gifski](https://gif.ski)).
4. Save it as `docs/demo.gif`. Keep it under 20 seconds.

## Roadmap

Ideas, not promises. PRs welcome.

- Parent and observer accounts (see a student's work from a Canvas Parent login)
- Module and page reading, to help study from class materials
- A "study for this test" tool that gathers the unit's assignments and announcements
- Optional writes, like marking a planner item done, behind an explicit opt-in

## Contributing

Issues and pull requests are welcome. Please run `npm test` and `npm run typecheck` first, and never include a real token, Calendar Feed link or anyone's grades in an issue.

## License

[MIT](LICENSE)

*Homeroom is a student project and isn't affiliated with or endorsed by Instructure. Canvas is a trademark of Instructure, Inc.*
