window.ROADMAP_DATA = {
  "schema": 4,
  "project": "HackathonOS",
  "now": "Planning ten phases from the working v0 to a full hackathon command center",
  "prd": "../PLAN.md",
  "repo": "https://github.com",
  "updated": "2026-12-18",
  "activeRelease": "0.2.0",
  "highways": [
    {
      "id": "taste",
      "title": "Taste Boss",
      "areas": [
        "taste"
      ]
    },
    {
      "id": "mine",
      "title": "Backend",
      "areas": [
        "mine"
      ]
    },
    {
      "id": "brain",
      "title": "Agent Prompts",
      "areas": [
        "brain"
      ]
    },
    {
      "id": "plain",
      "title": "Plain UI",
      "areas": [
        "plain"
      ]
    }
  ],
  "releases": [
    {
      "version": "0.0.1",
      "status": "released",
      "title": "Working v0",
      "text": "First working map with idea dump, slice tracing, build prompt, opening to the team, claiming and a needs-you list.",
      "date": "2026-12-16",
      "validation": "Flow tested in the browser with no console errors; dragging and real agents untested.",
      "highways": [
        "taste",
        "mine",
        "brain",
        "plain"
      ]
    },
    {
      "version": "0.1.0",
      "status": "released",
      "title": "Face",
      "text": "Version 0.1.0, Face, turns the first working map into something a whole team can share. The map is now a React page served by one small server, with a safe data store that keeps history and survives a broken file. Everyone joins from one shared team link by typing a name, has the same rights as everyone else, sees who is here live, and can undo a mistake in one click. Changes appear on every laptop through a live stream. The Draw my map and Build slice prompts turn an idea into boxes and then into one build prompt, and the hos command lets any AI agent claim boxes, report progress and ask for help. A playgrounds page and a demo guide let anyone try each feature on fake data. Real three-laptop and fresh-chat runs are still to be done by hand.",
      "date": "2026-12-18",
      "validation": "All seven automated test scripts pass; owner accepted the release without running the demo guide, so the three-laptop test and fresh AI chat runs were not done by hand.",
      "highways": [
        "taste",
        "mine",
        "brain",
        "plain"
      ]
    },
    {
      "version": "0.2.0",
      "status": "next",
      "title": "Dive",
      "text": "Dive delivers the core gesture of the product, the zoom camera, as its taste work: double-click flies in to frame a box and its children, Escape climbs one level, and a leaf frames itself close. Underneath it sits the hos command that agents run to claim boxes, send a two-line status with a percent, ping one person, and leave a handoff note that points to a pushed branch. Claims go quiet after twenty minutes and are released at forty-five, with buttons to nudge or keep them. A rules compiler writes AGENTS.md blocks from the map, and the map shows live status by zoom. Fuel is a placeholder that may move to the command center."
    },
    {
      "version": "0.3.0",
      "status": "planned",
      "title": "War Room",
      "text": "War Room makes agent activity visible and safe. Its taste work is agent cursors and lock boxes: small labelled cursors glide to the box an agent claimed, and claimed boxes get hazard-tape edges that move from red to amber to a behind-main tag, with a copy-anyway override instead of a hard block. Agents build the plumbing underneath: locks expire when agents go silent, shared files can never be locked, boxes record which files they own, and a git scanner reports branches, worktrees and drift on each laptop. The red-team reviewer, adapted from an existing review skill, checks every change before it can be opened as a pull request and stays silent when it passes."
    },
    {
      "version": "0.4.0",
      "status": "planned",
      "title": "Laws",
      "text": "Laws gives the app a readable rulebook. Its taste work is the Behaviors view in the V1 format the owner chose: short ON and IF blocks where every reference to a part of the app is a pill that peeks on hover, flies the camera there on click, and shows as a dashed ghost when that part doesn't exist yet. Highlighting a few lines copies them as a prompt with the files behind every part they mention. Agents build the parser and the store of one Markdown file per behavior, and the red team gains a check that code and behavior agree, because agents keep behaviors current. A small kill feed shows live events. A trial run follows this phase."
    },
    {
      "version": "0.5.0",
      "status": "planned",
      "title": "Command Center",
      "text": "Command Center reads what agents are actually doing instead of waiting for them to say. Its taste work is the overview of every agent session, running now and in the past, with live activity per person and per box. Agents build log readers for Claude Code and OpenCode first and Antigravity as a timeboxed attempt, a small watcher on each laptop that sends summaries to the shared map, and fuel readings from the same logs. The quiet and stale clocks switch from reports to real activity, while hos update stays the explicit signal of which box and how far along. This reverses the earlier decision to rely on self-reports alone, because the owner wants the command center built on logs."
    },
    {
      "version": "0.6.0",
      "status": "planned",
      "title": "North Star",
      "text": "North Star puts the team's goals next to the map. Its taste work is the goals rail with blast threads: hovering a goal card draws threads into the boxes it changes directly and dashed amber rings around the boxes it would knock into, and clicking it opens a touch list with a prompt fenced to exactly those boxes. When a simple goal lights up most of the map, that is the warning to split it. Agents build stores for goals, the judging rubric and sponsor bounties, and an agent prompt computes each goal's blast radius from the repo, the map and the behaviors rather than from imports alone. Bounty badges mark boxes that could win a sponsor prize."
    },
    {
      "version": "0.7.0",
      "status": "planned",
      "title": "Spin",
      "text": "Spin removes the owner as the person who hands out work. Its taste work is the task roulette: one button with Quick Hit and Open-ended appetites that returns a single card with the chosen box, its score breakdown and a ready prompt. Levels stay plain text on boxes, with no ceiling for frontend boxes, while backend boxes seal once their behaviors pass. Agents build the priority score from importance, rubric weight, hunger and bounties, the rules that keep sealed, locked and taste-locked boxes out, and level counting that tags the merge commit each time a reviewed visible change lands. A catch-me-up button summarises what happened while someone was away."
    },
    {
      "version": "0.8.0",
      "status": "planned",
      "title": "Knobs",
      "text": "Knobs lets the owner tune instead of describe. Its taste work is the sandbox with Vibe Knobs: at the deepest zoom a component runs alone, served by the project's dev server with real fonts, next to dials, switches and swatches for its tunable values and a before and after view. Apply copies a prompt with the exact new values instead of editing code directly. Agents build the convention that every UI box exports a config and a preview, a check for boxes missing one, sandbox serving across laptops on the local network, and a backend test runner that fires saved inputs and records output, latency and cost. Backend boxes reuse the same knob component as a test bench."
    },
    {
      "version": "0.9.0",
      "status": "planned",
      "title": "Ghosts",
      "text": "Ghosts brings ideas onto the one map. Its taste work is ghost sprouts: translucent dashed boxes budding off the box an idea would change, graduating into solid children when chosen and shrinking into tombstones when composted, with one key to hide them all. Agents build isolation so each competing prototype gets its own worktree, branch and preview port, with a cap of three per box and cleanup on compost, plus a graveyard of dead ideas with reasons. Seed cards carry a leash setting from tight to feral, and graveyard reasons are compiled into AGENTS.md so dead ideas stay dead. Prototypes are compared side by side in the existing sandbox frames."
    },
    {
      "version": "0.10.0",
      "status": "planned",
      "title": "Time Machine",
      "text": "Time Machine lets the team see a component's whole history live. Its taste work is level scrubbing: a hidden drawer in the app and the sandbox where dragging a slider renders each past level. Instead of keeping versioned files in the repo, every level is the commit recorded when it passed review, and agents build a cached local builder that checks out that commit in a temporary worktree and serves its sandbox, showing levels that no longer build as broken frames. A restore prompt brings back an old look while keeping new logic. A read-only table display shows the map, kill feed and fuel on a spare screen."
    },
    {
      "version": "1.0.0",
      "status": "planned",
      "title": "Showtime",
      "essay": [
        "Showtime is the release where HackathonOS stops being a planning tool and becomes the thing the team stands behind in front of judges. Everything before it was about trust and speed: the owner sets the frame, proves it with a thin slice, and the team fills it in while agents report their own progress, reviews guard the owner's line, and goals and levels say what to do next. Showtime aims all of that at the three minutes that actually decide a hackathon. Its single piece of taste work is the narration line and rehearse mode, because the demo is the one thing every judge sees and the place where a sleep-deprived team most often falls apart in public.",
        "The narration line grows in two stages, as the brainstorm decided. Until roughly half of the app works, narration is only three or four floating beats with no wires, because writing a script for features that may not survive is fan fiction. After that, the owner draws a glowing line across the map from box to box with numbered stops. Each stop carries a script card with the words to say, the thing to click and a timestamp against the time limit. Boxes on the line automatically become top priority in the task roulette, so the team's remaining effort flows to what judges will see, and if a box on the line breaks or gets locked near demo time the line turns red at that stop instead of failing silently on stage.",
        "Underneath, agents build the machinery that makes the demo repeatable. Every sandbox on the line can save a demo preset, a golden state with realistic data, so rehearsing the third stop does not mean logging in and clicking through the first two every time. A seed script puts the real running app into the state of any stop for the live judging run. A Devpost recorder compiles a submission draft from what already happened: the goals become the story, the graveyard becomes the challenges section, and the narration script becomes the walkthrough. Finally, a reusable template starts a fresh hackathon repository with HackathonOS, its rules and an empty map, so the whole system carries over to any event rather than living in one project.",
        "The release is finished only when the team has used all of it together. That means a compressed mock hackathon of about six hours on a fresh idea, with all three people and every phase in play, ending in a rehearsed three-minute path that runs smoothly on presets, a submission draft that needs less than fifteen minutes of editing, and a new repository from the template that works within five minutes. Whatever breaks during that rehearsal is the last and most valuable input before a real event. If any part runs long, the cut is clear: ship the line and script cards and rehearse by clicking stops, because a team that can walk its demo calmly beats a team with a prettier tool."
      ]
    }
  ],
  "releasePlans": {
    "0.1.0": {
      "title": "Face",
      "goal": "Three laptops share one map, and an idea becomes boxes, a traced slice and one build prompt.",
      "done_when": "Draw my map works three times in a row without hand fixes, Build slice produces a running slice, a box added on one laptop appears on the others within a second, and the owner approves the stylesheet.",
      "scope": "medium"
    },
    "0.2.0": {
      "title": "Dive",
      "goal": "Fly from the whole app to any detail, and every agent reports what it is doing.",
      "done_when": "Agents in Claude Code, OpenCode and Antigravity follow the report protocol 3 of 3 times each on one tiny job judged on the map, zoom to a detail and back takes under two seconds, and a task finishes on another laptop from its handoff note.",
      "scope": "medium"
    },
    "0.3.0": {
      "title": "War Room",
      "goal": "See where every agent is, avoid each other's work, and review every change before it lands.",
      "done_when": "Agent cursors appear within a second, a killed agent's lock clears within two minutes, the red team catches a planted shape change and passes clean work silently, and the hygiene list matches git.",
      "scope": "medium"
    },
    "0.4.0": {
      "title": "Laws",
      "goal": "The app's rules become readable text where every part named is a live link.",
      "done_when": "A highlighted five-line behavior gets built without clarifying questions 2 of 3 times, the red team catches behavior drift, and the kill feed shows every event within a second.",
      "scope": "medium"
    },
    "0.6.0": {
      "title": "North Star",
      "goal": "Goals sit beside the map and show exactly which parts they would touch.",
      "done_when": "Blast radius for three study-app goals matches the owner's picks and finds one non-obvious ripple, and a real prize list produces sensible bounty badges.",
      "scope": "medium"
    },
    "0.7.0": {
      "title": "Spin",
      "goal": "Anyone with a free agent gets the most useful next task in one press.",
      "done_when": "Ten rolls never pick a sealed or locked box and favor hungry Hero boxes, every card shows its score, and catch-me-up is accurate after 20 minutes away.",
      "scope": "medium"
    },
    "0.8.0": {
      "title": "Knobs",
      "goal": "Zoom into a component and tune its real values live, then copy the exact numbers.",
      "done_when": "Three study-app components have working knobs, Apply changes the code to the exact values 3 of 3 times, and the test bench fires a real model call with latency shown.",
      "scope": "medium"
    },
    "0.9.0": {
      "title": "Ghosts",
      "goal": "Ideas sprout off the parts they would change, and competing versions run side by side.",
      "done_when": "A feral seed produces three running prototypes viewable from the owner's screen, composting removes their worktrees and branches, and graduating merges the winner.",
      "scope": "medium"
    },
    "0.10.0": {
      "title": "Time Machine",
      "goal": "Scrub any component back through its levels and bring an old look back.",
      "done_when": "Five levels of a component scrub smoothly within three seconds each once cached, restore keeps new logic 2 of 3 times, and the table screen runs an hour without slowing.",
      "scope": "medium"
    },
    "1.0.0": {
      "title": "Showtime",
      "goal": "Rehearse the exact demo, reset to any demo moment, draft the submission and reuse the system for any hackathon.",
      "done_when": "A six-hour mock hackathon is completed end to end, rehearsal runs on presets, the Devpost draft needs under 15 minutes of editing, and the template works in under five minutes.",
      "scope": "large"
    },
    "0.5.0": {
      "title": "Command Center",
      "goal": "One overview shows every agent session, live and past, read from the harness logs.",
      "done_when": "Claude Code and OpenCode sessions on two laptops appear in the overview within ten seconds, and a silent agent is detected from its logs without any report.",
      "scope": "medium"
    }
  },
  "stories": {
    "1": "The owner sets the frame and teammates start within the first hour.",
    "2": "Everyone sees what every agent is doing without asking.",
    "3": "Nothing crosses the owner's line without review.",
    "4": "The team always knows the most useful next thing to build.",
    "5": "The demo is rehearsed and holds up in front of judges."
  },
  "tasks": [
    {
      "id": "v0-map",
      "title": "Build the v0 map with dump, trace, build, open, claim and needs-you",
      "label": "v0 Map",
      "area": "plain",
      "targetRelease": "0.0.1",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "server.js",
        "index.html"
      ],
      "completed": "2026-12-16",
      "shippedIn": "0.0.1"
    },
    {
      "id": "visual-identity",
      "stage": 1,
      "title": "Design the HackathonOS visual identity stylesheet with box states, lines and focus rings",
      "label": "Visual Identity",
      "area": "taste",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/index.css",
        "web/src/map/layout.ts",
        "web/src/map/Map.tsx"
      ],
      "notes": "Owner approved the visual identity stylesheet (white cells, section colour wash, wider spacing, folded parts).",
      "completed": "2026-12-17",
      "shippedIn": "0.1.0"
    },
    {
      "id": "wire-react-map-to-server",
      "targetRelease": "0.1.0",
      "title": "Wire the React map to the server so boxes, claims and needs load from and save to the shared map",
      "status": "done",
      "area": "plain",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "React Map Wiring",
      "completed": "2026-12-18",
      "refs": [
        "server.js",
        "web/src/map/api.ts",
        "web/src/playgrounds/wire-react-map-to-server.tsx"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "playgrounds-page",
      "targetRelease": "0.1.0",
      "title": "Add a /playgrounds page where each finished feature gets a sandboxed preview with fake data and its own link",
      "status": "done",
      "area": "plain",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Playgrounds Page",
      "completed": "2026-12-18",
      "refs": [
        "web/src/playgrounds/",
        "web/src/App.tsx"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "lan-team-mode",
      "stage": 2,
      "title": "Make LAN sharing the normal team mode with per-person keys and server-enforced owner line",
      "label": "LAN Team Mode",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "dropped",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "server.js",
        "docs/NETWORK.md",
        "scripts/test_team.js"
      ],
      "notes": "DeepSeek V4.1 Flash max. 150 checks pass; Owner/Jeremy/wrong-key pages checked in a headless browser. Needs the real three-laptop test on a phone hotspot (docs/NETWORK.md).\nDropped: Superseded by the equal-rights team model: one shared link, names, no owner.",
      "completed": "2026-12-18"
    },
    {
      "id": "install-bootstrap",
      "stage": 3,
      "title": "Install into .canvas/, add hos init and a Windows hos.cmd shim",
      "label": "Install & Bootstrap",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "install.js",
        "server.js",
        "docs/INSTALL.md",
        "scripts/test_install.js"
      ],
      "notes": "DeepSeek V4.1 Flash high. 72 install checks pass and the five other test scripts still pass; installed server serves ./ui and ./data, hos adds a box, re-install keeps data.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "hos-minimal",
      "stage": 4,
      "title": "Ship minimal hos: claim, report, need, done and map-import",
      "label": "Minimal hos",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "tools/hos.js",
        "tools/hos.cmd",
        "server.js",
        "scripts/test_hos.js"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "harness-allowlist",
      "stage": 5,
      "title": "Allowlist hos in Claude Code settings and document Antigravity's terminal allow list",
      "label": "Harness Allowlist",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        ".claude/settings.json",
        "docs/HARNESS-ALLOWLIST.md"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "copy-dialog",
      "stage": 6,
      "title": "Replace the prompt-box copy fallback with a selectable text dialog",
      "label": "Copy Dialog",
      "area": "plain",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/map/copy.ts",
        "web/src/map/CopyDialog.tsx",
        "web/src/map/prompts.ts",
        "docs/PROMPT-TESTS.md"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "canvas-data-store",
      "stage": 7,
      "title": "Make the server laptop's .canvas/data the only state, changed only through the server, with history",
      "label": "Canvas Data Store",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "server.js",
        "scripts/test_store.js"
      ],
      "notes": "DeepSeek V4.1 Flash high. node scripts/test_store.js passes: 20 concurrent writes, revisions, history capped at 50, restore, recovery from deleted file.",
      "completed": "2026-12-17",
      "shippedIn": "0.1.0"
    },
    {
      "id": "bad-file-safety",
      "stage": 8,
      "title": "Reject or repair bad map drafts and survive a broken map file",
      "label": "Bad-Input Safety",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "server.js",
        "scripts/test_store.js"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "live-push",
      "stage": 9,
      "title": "Replace polling with a server-sent event stream keyed in its URL",
      "label": "Live Push",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "server.js",
        "web/src/map/api.ts",
        "scripts/test_live.js"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "draw-map-prompt",
      "stage": 10,
      "title": "Harden the Draw my map prompt with an exact schema and spacing rules",
      "label": "Draw Map Prompt",
      "area": "brain",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/map/copy.ts",
        "web/src/map/CopyDialog.tsx",
        "web/src/map/prompts.ts",
        "docs/PROMPT-TESTS.md"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "build-slice-prompt",
      "stage": 11,
      "title": "Harden the Build slice prompt so it builds the path, leaves placeholders and writes AGENTS.md",
      "label": "Build Slice Prompt",
      "area": "brain",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/map/copy.ts",
        "web/src/map/CopyDialog.tsx",
        "web/src/map/prompts.ts",
        "docs/PROMPT-TESTS.md"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "move-the-page-to-react-with-vite-typescript-tailwind-and-shadcn-in-web",
      "targetRelease": "0.1.0",
      "title": "Move the page to React with Vite, TypeScript, Tailwind and shadcn in web/",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner approved the React page; builds and renders the map in web/.",
      "label": "React Stack",
      "completed": "2026-12-17",
      "refs": [
        "web/package.json",
        "web/src/App.tsx",
        "web/src/index.css"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "pull-the-flow-canvas-and-approval-inbox-parts-from-21st-dev-and-restyle-them-to-the-sharper-dark-look",
      "targetRelease": "0.1.0",
      "title": "Pull the Flow canvas and Approval Inbox parts from 21st.dev and restyle them to the sharper dark look",
      "status": "dropped",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Dropped: Owner dropped it: the map look is already done.",
      "label": "21st Parts"
    },
    {
      "id": "prototype-the-light-top-down-tree-map-with-spring-camera-momentum-pan-and-zoom-revealed-depth",
      "targetRelease": "0.1.0",
      "title": "Prototype the light top-down tree map with spring camera, momentum pan and zoom-revealed depth",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Tree Map Prototype",
      "completed": "2026-12-18",
      "refs": [
        "web/src/map/Map.tsx",
        "web/src/map/camera.ts",
        "web/src/map/layout.ts",
        "web/src/map/data.ts"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "react-map-critique-fixes",
      "targetRelease": "0.1.0",
      "title": "Fix the top critique issues on the React map: glance view, outlines, status colours, calm effects, team actions",
      "status": "done",
      "area": "taste",
      "stories": [],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Map Glance Fixes",
      "completed": "2026-12-18",
      "refs": [
        "web/src/map/Map.tsx",
        "web/src/map/team.ts",
        "web/src/map/TeamUI.tsx",
        "docs/CRITIQUE-HANDOFF.md"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "react-map-critique-handoff",
      "targetRelease": "0.1.0",
      "title": "Finish the critique handoff fixes on the React map: accessibility, focus, camera, feed, dev mode, contrast, responsive chrome and states",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Critique Handoff Fixes",
      "completed": "2026-12-18",
      "refs": [
        "web/src/map/Map.tsx",
        "web/src/map/camera.ts",
        "web/src/map/Dev.tsx",
        "web/src/map/TeamUI.tsx",
        "web/src/map/data.ts",
        "web/src/theme/live.ts",
        "web/src/theme/field.ts",
        "web/src/index.css",
        "web/src/App.tsx",
        "docs/CRITIQUE-HANDOFF.md"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "demo-guide-page",
      "targetRelease": "0.1.0",
      "title": "Add a /demo page with a step-by-step guide to try every feature, one collapsible section per release",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Demo Guide",
      "completed": "2026-12-18",
      "refs": [
        "web/src/demo/guides.ts",
        "web/src/demo/Demo.tsx",
        "CLAUDE.md"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "share-qr-codes",
      "targetRelease": "0.1.0",
      "title": "Print scannable QR codes for each person's share-mode link in the terminal and show them in an owner-only Share dialog on the map",
      "status": "dropped",
      "area": "mine",
      "stories": [
        1
      ],
      "notes": "Share mode prints terminal QR codes per person and Owner gets an in-app Share dialog with QR codes and copy links. QR encoding verified against a reference generator and decoded with jsQR; tests pass. Owner to scan with a phone on the LAN to verify.\nDropped: Superseded: one shared QR code replaces the per-person codes (see Share And Undo).",
      "label": "Share QR Codes",
      "completed": "2026-12-18",
      "refs": [
        "qr.js",
        "server.js",
        "web/src/map/ShareDialog.tsx",
        "web/src/map/Map.tsx",
        "web/src/map/api.ts",
        "scripts/test_qr.js",
        "scripts/test_team.js",
        "docs/NETWORK.md"
      ]
    },
    {
      "id": "equal-rights-team-server-one-shared-team-key-name-based-identity-no-owner-rules-port-fallback",
      "targetRelease": "0.1.0",
      "title": "Equal-rights team server: one shared team key, name-based identity, no owner rules, port fallback",
      "status": "done",
      "area": "mine",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Equal Rights Server",
      "completed": "2026-12-18",
      "refs": [
        "server.js",
        "tools/hos.js",
        "docs/NETWORK.md",
        "scripts/test_team.js"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "join-screen-pick-a-name-on-first-open-colour-picked-from-the-name-no-hard-coded-people",
      "targetRelease": "0.1.0",
      "title": "Join screen: pick a name on first open, colour picked from the name, no hard-coded people",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Join By Name",
      "completed": "2026-12-18",
      "refs": [
        "web/src/map/TeamUI.tsx",
        "web/src/map/team.ts"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "live-who-s-here-strip-with-n-overflow-and-a-full-team-list",
      "targetRelease": "0.1.0",
      "title": "Live who's-here strip with +N overflow and a full team list",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Who's Here",
      "completed": "2026-12-18",
      "refs": [
        "web/src/map/PeopleUI.tsx"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "one-code-share-dialog-shared-needs-attention-list-and-undo-last-change-button",
      "targetRelease": "0.1.0",
      "title": "One-code Share dialog, shared Needs attention list and Undo last change button",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Share And Undo",
      "completed": "2026-12-18",
      "refs": [
        "web/src/map/ShareDialog.tsx",
        "web/src/map/undo.ts"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "rewrite-team-tests-demo-steps-and-the-team-playground-for-the-equal-rights-model",
      "targetRelease": "0.1.0",
      "title": "Rewrite team tests, demo steps and the team playground for the equal-rights model",
      "status": "done",
      "area": "plain",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Equal Rights Tests",
      "completed": "2026-12-18",
      "refs": [
        "scripts/test_team.js",
        "web/src/demo/guides.ts",
        "web/src/playgrounds/lan-team-mode.tsx"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "zoom-camera",
      "stage": 1,
      "title": "Build the zoom camera: double-click dives to frame a box and its children, Escape climbs, a leaf frames itself close",
      "label": "Zoom Camera",
      "area": "taste",
      "targetRelease": "0.2.0",
      "status": "todo",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek V4.1 Flash max (frontend). Camera only: no hidden children. Single click unchanged; breadcrumbs already exist. Dive and back under two seconds."
    },
    {
      "id": "hos-command",
      "stage": 2,
      "title": "Complete hos with update (two lines and a percent), handoff, ping, release, aliases and suggestions, plus the offline rules",
      "label": "Full hos Command",
      "area": "mine",
      "targetRelease": "0.2.0",
      "status": "todo",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek V4.1 Flash high. update replaces report (report stays an alias). claim, release, handoff and done fail loudly offline; report, need, ping and update queue. handoff keeps baton as an alias. ping goes to one named person. Unknown boxes get did-you-mean suggestions, never a guess."
    },
    {
      "id": "stale-claims",
      "stage": 3,
      "title": "Mark claims quiet after 20 minutes without a signal and release them at 45, with a Still working reset",
      "label": "Claim Timers",
      "area": "mine",
      "targetRelease": "0.2.0",
      "status": "todo",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek V4.1 Flash high. No hooks: the host gets Copy nudge and Still working buttons. Server sweeps and records lastSignal on each box."
    },
    {
      "id": "fuel-handoff-store",
      "stage": 4,
      "title": "Store per-box handoff notes pointing to a pushed branch; fuel is a placeholder that may move to the command center",
      "label": "Fuel & Handoff Store",
      "area": "mine",
      "targetRelease": "0.2.0",
      "status": "todo",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek V4.1 Flash high. handoff refuses if there is unpushed work and never commits for the agent. Fuel stays a stub field."
    },
    {
      "id": "rules-compiler",
      "stage": 5,
      "title": "Script that writes a marked generated block into AGENTS.md and per-folder rule files",
      "label": "Rules Compiler",
      "area": "mine",
      "targetRelease": "0.2.0",
      "status": "todo",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek V4.1 Flash high. Writes a marked block into AGENTS.md (protocol and box outline) and folder files only for boxes that name a folder. Never guesses folders; re-running with no change changes nothing."
    },
    {
      "id": "report-protocol",
      "stage": 6,
      "title": "Write the report protocol into AGENTS.md and the Copy prompt footer: report with hos update after every major step",
      "label": "Report Protocol",
      "area": "brain",
      "targetRelease": "0.2.0",
      "status": "todo",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek V4.1 Flash high. Trust system, no hooks, no clock. Test Antigravity first."
    },
    {
      "id": "handoff-prompts",
      "stage": 7,
      "title": "Write prompts to leave and continue from a handoff note",
      "label": "Handoff Prompts",
      "area": "brain",
      "targetRelease": "0.2.0",
      "status": "todo",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek V4.1 Flash high. Leave writes the note and branch; continue starts from that branch."
    },
    {
      "id": "needs-reports-fuel",
      "stage": 8,
      "title": "Show live box status by zoom, quiet claims with Copy nudge and Still working, pings, and a placeholder fuel bar",
      "label": "Needs, Reports, Fuel",
      "area": "plain",
      "targetRelease": "0.2.0",
      "status": "todo",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek V4.1 Flash high (frontend). Zoomed out: activity dot. Mid: progress bar labelled as the agent estimate. Close: the two-line status. Only hos done turns a box green."
    },
    {
      "id": "run-the-3-by-3-report-protocol-test-one-tiny-job-per-harness-three-runs-each-judged-on-the-map",
      "targetRelease": "0.2.0",
      "title": "Run the 3 by 3 report protocol test: one tiny job per harness, three runs each, judged on the map",
      "status": "todo",
      "area": "brain",
      "stories": [
        2
      ],
      "notes": "",
      "label": "Protocol Test"
    },
    {
      "id": "agent-cursors-locks",
      "stage": 1,
      "title": "Draw agent cursors and red, amber and behind-main lock boxes",
      "label": "Cursors & Locks",
      "area": "taste",
      "targetRelease": "0.3.0",
      "status": "todo",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Opus. T699-T757, T1506."
    },
    {
      "id": "lock-expiry",
      "stage": 2,
      "title": "Drive lock colors from claim timers, review records and merges",
      "label": "Lock States",
      "area": "mine",
      "targetRelease": "0.3.0",
      "status": "todo",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T728."
    },
    {
      "id": "never-lock-list",
      "stage": 3,
      "title": "Add neverLock and protected file-pattern lists to the map",
      "label": "Never-Lock & Protected",
      "area": "mine",
      "targetRelease": "0.3.0",
      "status": "todo",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T732."
    },
    {
      "id": "hos-watch",
      "stage": 4,
      "title": "Add hos watch, a person-started background git scan",
      "label": "hos watch",
      "area": "mine",
      "targetRelease": "0.3.0",
      "status": "todo",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. The server never sends commands to laptops."
    },
    {
      "id": "prepush-review-check",
      "stage": 5,
      "title": "Refuse pushes without a recorded red-team pass via a git hook",
      "label": "Pre-Push Review Check",
      "area": "mine",
      "targetRelease": "0.3.0",
      "status": "todo",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. A script, not an agent."
    },
    {
      "id": "box-file-ownership",
      "stage": 6,
      "title": "Record which file paths each box owns through hos files",
      "label": "Box File Ownership",
      "area": "mine",
      "targetRelease": "0.3.0",
      "status": "todo",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek."
    },
    {
      "id": "git-scanner",
      "stage": 7,
      "title": "Scan branches, worktrees, drift and stray files on each laptop",
      "label": "Git Scanner",
      "area": "mine",
      "targetRelease": "0.3.0",
      "status": "todo",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T756, T777-T782."
    },
    {
      "id": "red-team-reviewer",
      "stage": 8,
      "title": "Adapt an existing review skill into the red-team reviewer for all three harnesses",
      "label": "Red-Team Reviewer",
      "area": "brain",
      "targetRelease": "0.3.0",
      "status": "todo",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T1311, T1332, S4. Silent on pass, two fix rounds."
    },
    {
      "id": "hygiene-list",
      "stage": 9,
      "title": "Show per-person hygiene counts with Sweep and Triage prompts in the right column",
      "label": "Hygiene Counts",
      "area": "plain",
      "targetRelease": "0.3.0",
      "status": "todo",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T769-T798. Flies are a stretch."
    },
    {
      "id": "behaviors-pills",
      "stage": 1,
      "title": "Render Behaviors with hover, fly-to and ghost @ pills plus highlight-to-copy",
      "label": "Behavior Pills",
      "area": "taste",
      "targetRelease": "0.4.0",
      "status": "todo",
      "stories": [
        "3",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Opus. T411-T615, V1 chosen at T587."
    },
    {
      "id": "at-parser",
      "stage": 2,
      "title": "Parse @Box.member references and resolve them to boxes or ghosts",
      "label": "@ Parser",
      "area": "mine",
      "targetRelease": "0.4.0",
      "status": "todo",
      "stories": [
        "3",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek."
    },
    {
      "id": "behavior-store",
      "stage": 3,
      "title": "Store behaviors on the server with hos behavior-show/save and a mentions index",
      "label": "Behavior Store",
      "area": "mine",
      "targetRelease": "0.4.0",
      "status": "todo",
      "stories": [
        "3",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek."
    },
    {
      "id": "behaviors-stay-true",
      "stage": 4,
      "title": "Make agents update behaviors they make untrue and add the red-team check",
      "label": "Behaviors Stay True",
      "area": "brain",
      "targetRelease": "0.4.0",
      "status": "todo",
      "stories": [
        "3",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. S5."
    },
    {
      "id": "kill-feed",
      "stage": 5,
      "title": "Show a live kill feed of hos events linked to boxes",
      "label": "Kill Feed",
      "area": "plain",
      "targetRelease": "0.4.0",
      "status": "todo",
      "stories": [
        "3",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T1351, kept at T1375."
    },
    {
      "id": "trial-run",
      "stage": 6,
      "title": "Run a three-to-four-hour mini hackathon with 0.1 to 0.4",
      "label": "Trial Run",
      "area": "brain",
      "targetRelease": "0.4.0",
      "status": "todo",
      "stories": [
        "3",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: none (team event). Plan section 9. A human event; last task of 0.4."
    },
    {
      "id": "goals-rail-threads",
      "stage": 1,
      "title": "Build the goals rail with hover blast threads and click-to-lock touch lists",
      "label": "Goals Rail",
      "area": "taste",
      "targetRelease": "0.6.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Opus. T1223-T1245."
    },
    {
      "id": "goals-store",
      "stage": 2,
      "title": "Store owner-only goals at most two levels deep with touch lists",
      "label": "Goals Store",
      "area": "mine",
      "targetRelease": "0.6.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T1119, T1151-T1152."
    },
    {
      "id": "rubric-bounty-stores",
      "stage": 3,
      "title": "Store judging rubric weights and sponsor bounties",
      "label": "Rubric & Bounties",
      "area": "mine",
      "targetRelease": "0.6.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T1347, T1427."
    },
    {
      "id": "blast-radius-prompt",
      "stage": 4,
      "title": "Compute each goal's direct and ripple boxes with reasons by agent",
      "label": "Blast Radius",
      "area": "brain",
      "targetRelease": "0.6.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T1266-T1272. Route to most fuel."
    },
    {
      "id": "bounty-tagging",
      "stage": 5,
      "title": "Tag boxes that could qualify for each bounty from a pasted prize list",
      "label": "Bounty Tagging",
      "area": "brain",
      "targetRelease": "0.6.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T1347."
    },
    {
      "id": "rubric-import",
      "stage": 6,
      "title": "Prompt that turns a pasted rubric or prize list into store entries through hos",
      "label": "Rubric Import",
      "area": "brain",
      "targetRelease": "0.6.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. No import UI."
    },
    {
      "id": "bounty-badges",
      "stage": 7,
      "title": "Show bounty badges on qualifying boxes",
      "label": "Bounty Badges",
      "area": "plain",
      "targetRelease": "0.6.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. Kept at T1374."
    },
    {
      "id": "levels-roulette",
      "stage": 1,
      "title": "Design the roulette button and roll card with score breakdown",
      "label": "Roulette Card",
      "area": "taste",
      "targetRelease": "0.7.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Opus. T824-T874. Health bars and heat map are stretch."
    },
    {
      "id": "priority-score",
      "stage": 2,
      "title": "Score boxes by importance, rubric weight, hunger and bounty",
      "label": "Priority Score",
      "area": "mine",
      "targetRelease": "0.7.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T869."
    },
    {
      "id": "roll-eligibility",
      "stage": 3,
      "title": "Exclude sealed, locked and taste-locked boxes from rolls",
      "label": "Roll Eligibility",
      "area": "mine",
      "targetRelease": "0.7.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T849, T867."
    },
    {
      "id": "level-counting",
      "stage": 4,
      "title": "Count a level on merge of a reviewed visible change and tag the merge commit",
      "label": "Level Counting",
      "area": "mine",
      "targetRelease": "0.7.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. Needed by 0.9. Survives squash merges."
    },
    {
      "id": "roll-prompts",
      "stage": 5,
      "title": "Write quick-hit and open-ended task prompt templates",
      "label": "Roll Prompts",
      "area": "brain",
      "targetRelease": "0.7.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T845, T870-T872."
    },
    {
      "id": "level-text",
      "stage": 6,
      "title": "Show plain level and sealed text on boxes",
      "label": "Level Text",
      "area": "plain",
      "targetRelease": "0.7.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T857-T868."
    },
    {
      "id": "catch-me-up",
      "stage": 7,
      "title": "Add a catch-me-up summary of recent events and commits",
      "label": "Catch Me Up",
      "area": "plain",
      "targetRelease": "0.7.0",
      "status": "todo",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T1351, kept at T1375."
    },
    {
      "id": "sandbox-knobs",
      "stage": 1,
      "title": "Build component sandboxes with live knobs, before/after and Apply, reused as the backend test bench",
      "label": "Sandbox Knobs",
      "area": "taste",
      "targetRelease": "0.8.0",
      "status": "todo",
      "stories": [
        "4",
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Opus. T183-T308, T397-T399."
    },
    {
      "id": "sandbox-convention",
      "stage": 2,
      "title": "Require a default config and preview per UI box and check for it",
      "label": "Sandbox Convention",
      "area": "mine",
      "targetRelease": "0.8.0",
      "status": "todo",
      "stories": [
        "4",
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T300-T304."
    },
    {
      "id": "sandbox-serving",
      "stage": 3,
      "title": "Frame sandboxes across laptops with a sandbox registry and dev-server network settings",
      "label": "Sandbox Serving",
      "area": "mine",
      "targetRelease": "0.8.0",
      "status": "todo",
      "stories": [
        "4",
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T1509. Test firewall early."
    },
    {
      "id": "test-runner",
      "stage": 4,
      "title": "Run saved backend inputs and record output, latency and cost",
      "label": "Test Runner",
      "area": "mine",
      "targetRelease": "0.8.0",
      "status": "todo",
      "stories": [
        "4",
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T380-T399. Fault knobs are a stretch."
    },
    {
      "id": "apply-values-prompt",
      "stage": 5,
      "title": "Write the Apply these values prompt and the add-a-sandbox prompt",
      "label": "Apply Prompt",
      "area": "brain",
      "targetRelease": "0.8.0",
      "status": "todo",
      "stories": [
        "4",
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T292."
    },
    {
      "id": "ghost-sprouts",
      "stage": 1,
      "title": "Draw sprouts with the seed card, leash dial, graduate, compost and hide-all",
      "label": "Sprouts & Seeds",
      "area": "taste",
      "targetRelease": "0.9.0",
      "status": "todo",
      "stories": [
        "4",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Opus. T1182-T1203. Mutate is a stretch."
    },
    {
      "id": "prototype-isolation",
      "stage": 2,
      "title": "Give each prototype its own worktree, branch, env copy and port on one laptop",
      "label": "Prototype Isolation",
      "area": "mine",
      "targetRelease": "0.9.0",
      "status": "todo",
      "stories": [
        "4",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T1200. Cap three per box. Composted branches kept under graveyard/."
    },
    {
      "id": "graveyard-store",
      "stage": 3,
      "title": "Store composted ideas and dropped features with reasons",
      "label": "Graveyard Store",
      "area": "mine",
      "targetRelease": "0.9.0",
      "status": "todo",
      "stories": [
        "4",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T965, T1072."
    },
    {
      "id": "leash-seeds",
      "stage": 4,
      "title": "Write tight, loose and feral seed prompts with generations",
      "label": "Leash Seeds",
      "area": "brain",
      "targetRelease": "0.9.0",
      "status": "todo",
      "stories": [
        "4",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T1060-T1068."
    },
    {
      "id": "graveyard-rules",
      "stage": 5,
      "title": "Compile graveyard reasons into AGENTS.md",
      "label": "Graveyard Rules",
      "area": "brain",
      "targetRelease": "0.9.0",
      "status": "todo",
      "stories": [
        "4",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T965."
    },
    {
      "id": "side-by-side",
      "stage": 6,
      "title": "Compare prototypes side by side in sandbox frames",
      "label": "Side-by-Side",
      "area": "plain",
      "targetRelease": "0.9.0",
      "status": "todo",
      "stories": [
        "4",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Sonnet. T1069-T1072."
    },
    {
      "id": "level-scrubber",
      "stage": 1,
      "title": "Build the level scrubbing drawer in the app and sandbox",
      "label": "Level Scrubber",
      "area": "taste",
      "targetRelease": "0.10.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Opus. T1384-T1395. Mixing is a stretch."
    },
    {
      "id": "level-builder",
      "stage": 2,
      "title": "Build, cache and serve a sandbox for any recorded level commit",
      "label": "Level Builder",
      "area": "mine",
      "targetRelease": "0.10.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. S9, S12."
    },
    {
      "id": "restore-level",
      "stage": 3,
      "title": "Write the restore-a-level prompt",
      "label": "Restore Level",
      "area": "brain",
      "targetRelease": "0.10.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T1354."
    },
    {
      "id": "table-display",
      "stage": 4,
      "title": "Add a read-only table display of map, kill feed and fuel",
      "label": "Table Display",
      "area": "plain",
      "targetRelease": "0.10.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Sonnet. T1510."
    },
    {
      "id": "narration-rehearse",
      "stage": 1,
      "title": "Build the narration line with loose pins, numbered stops and script cards",
      "label": "Narration Line",
      "area": "taste",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Opus. T882-T933."
    },
    {
      "id": "demo-presets",
      "stage": 2,
      "title": "Save golden demo states per sandbox",
      "label": "Demo Presets",
      "area": "mine",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T917-T923."
    },
    {
      "id": "seed-demo-state",
      "stage": 3,
      "title": "Seed the real app into any demo stop",
      "label": "Seed Demo State",
      "area": "mine",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T925, T933."
    },
    {
      "id": "reusable-template",
      "stage": 4,
      "title": "Start a new hackathon repo from a HackathonOS template",
      "label": "Reusable Template",
      "area": "mine",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T7."
    },
    {
      "id": "devpost-recorder",
      "stage": 5,
      "title": "Compile a Devpost draft from goals, graveyard, narration and events",
      "label": "Devpost Recorder",
      "area": "brain",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. T1313-T1314, kept at T1334."
    },
    {
      "id": "mock-hackathon",
      "stage": 6,
      "title": "Run a six-hour mock hackathon with every phase",
      "label": "Mock Hackathon",
      "area": "brain",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: none (team event)."
    },
    {
      "id": "script-cards",
      "stage": 7,
      "title": "Rehearse by stepping stops with arrow keys, a text stopwatch and red stops",
      "label": "Rehearse Stepping",
      "area": "plain",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Sonnet. T901. Venue fallback key is a stretch."
    },
    {
      "id": "read-claude-code-and-opencode-logs-per-laptop-into-the-command-center-overview-with-antigravity-as-a-timeboxed-attempt",
      "targetRelease": "0.5.0",
      "title": "Read Claude Code and OpenCode logs per laptop into the command center overview, with Antigravity as a timeboxed attempt",
      "status": "todo",
      "area": "mine",
      "stories": [
        2
      ],
      "notes": "",
      "label": "Log Readers"
    },
    {
      "id": "show-every-agent-session-live-and-past-with-fuel-readings-from-the-logs",
      "targetRelease": "0.5.0",
      "title": "Show every agent session, live and past, with fuel readings from the logs",
      "status": "todo",
      "area": "plain",
      "stories": [
        2
      ],
      "notes": "",
      "label": "Command Overview"
    }
  ],
  "decisions": [
    {
      "date": "2026-12-16",
      "text": "Sized phases by UI taste work: one Taste Boss per phase, backend piled underneath (S7)."
    },
    {
      "date": "2026-12-16",
      "text": "Pure meat proxy, agents self-report, local network only (S8, S9)."
    },
    {
      "date": "2026-12-16",
      "text": "Levels are review-passed commits, not versioned component files (S12)."
    }
  ],
  "risks": [
    {
      "status": "open",
      "text": "Antigravity may not read AGENTS.md or may prompt before every hos command."
    },
    {
      "status": "open",
      "text": "Venue Wi-Fi may block laptop-to-laptop traffic; plan on a phone hotspot."
    },
    {
      "status": "open",
      "text": "Red-team reviews may drain Gretzky's small budget."
    },
    {
      "status": "open",
      "text": "New Hacks may ban code written before the event, including starter templates."
    }
  ],
  "log": [
    {
      "date": "2026-12-18",
      "text": "Added task show-every-agent-session-live-and-past-with-fuel-readings-from-the-logs toward 0.5.0: Show every agent session, live and past, with fuel readings from the logs"
    },
    {
      "date": "2026-12-18",
      "text": "Added task read-claude-code-and-opencode-logs-per-laptop-into-the-command-center-overview-with-antigravity-as-a-timeboxed-attempt toward 0.5.0: Read Claude Code and OpenCode logs per laptop into the command center overview, with Antigravity as a timeboxed attempt"
    },
    {
      "date": "2026-12-18",
      "text": "Added task run-the-3-by-3-report-protocol-test-one-tiny-job-per-harness-three-runs-each-judged-on-the-map toward 0.2.0: Run the 3 by 3 report protocol test: one tiny job per harness, three runs each, judged on the map"
    },
    {
      "date": "2026-12-18",
      "text": "Grilled 0.2.0 Dive with the owner: camera-only dive, hos update with a percent, trust-based reporting with no hooks, quiet at 20 and release at 45 minutes, handoff to a pushed branch, ping to a person, fuel parked as a placeholder. Added planned release 0.5.0 Command Center for log readers; the old 0.5.0 to 0.9.0 destinations moved up one minor."
    },
    {
      "date": "2026-12-18",
      "text": "Shipped 0.1.0 Face."
    },
    {
      "date": "2026-12-18",
      "text": "Released 0.1.0 after validation: All seven automated test scripts pass; owner accepted the release without running the demo guide, so the three-laptop test and fresh AI chat runs were not done by hand."
    },
    {
      "date": "2026-12-18",
      "text": "Owner accepted every unverified 0.1.0 task as good, without running the demo guide."
    },
    {
      "date": "2026-12-18",
      "text": "Completed rewrite-team-tests-demo-steps-and-the-team-playground-for-the-equal-rights-model toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed one-code-share-dialog-shared-needs-attention-list-and-undo-last-change-button toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed live-who-s-here-strip-with-n-overflow-and-a-full-team-list toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed join-screen-pick-a-name-on-first-open-colour-picked-from-the-name-no-hard-coded-people toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed equal-rights-team-server-one-shared-team-key-name-based-identity-no-owner-rules-port-fallback toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed demo-guide-page toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed react-map-critique-handoff toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed react-map-critique-fixes toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed prototype-the-light-top-down-tree-map-with-spring-camera-momentum-pan-and-zoom-revealed-depth toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed build-slice-prompt toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed draw-map-prompt toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed live-push toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed bad-file-safety toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed copy-dialog toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed harness-allowlist toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed hos-minimal toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed playgrounds-page toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed wire-react-map-to-server toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Dropped the stale Flow canvas and Approval Inbox task."
    },
    {
      "date": "2026-12-18",
      "text": "Dropped pull-the-flow-canvas-and-approval-inbox-parts-from-21st-dev-and-restyle-them-to-the-sharper-dark-look: Owner dropped it: the map look is already done."
    },
    {
      "date": "2026-12-18",
      "text": "Merged the equal-rights UI: join by name, who's here, one-code share, needs attention, undo. Real-server check passed."
    },
    {
      "date": "2026-12-18",
      "text": "Marked rewrite-team-tests-demo-steps-and-the-team-playground-for-the-equal-rights-model implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Started rewrite-team-tests-demo-steps-and-the-team-playground-for-the-equal-rights-model toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Marked one-code-share-dialog-shared-needs-attention-list-and-undo-last-change-button implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Started one-code-share-dialog-shared-needs-attention-list-and-undo-last-change-button toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Marked live-who-s-here-strip-with-n-overflow-and-a-full-team-list implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Started live-who-s-here-strip-with-n-overflow-and-a-full-team-list toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Marked join-screen-pick-a-name-on-first-open-colour-picked-from-the-name-no-hard-coded-people implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Started join-screen-pick-a-name-on-first-open-colour-picked-from-the-name-no-hard-coded-people toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Merged the equal-rights team server; the map page still needs its update."
    },
    {
      "date": "2026-12-18",
      "text": "Marked equal-rights-team-server-one-shared-team-key-name-based-identity-no-owner-rules-port-fallback implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Started equal-rights-team-server-one-shared-team-key-name-based-identity-no-owner-rules-port-fallback toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Planned the equal-rights team model: 5 new 0.1.0 tasks, dropped lan-team-mode and share-qr-codes as superseded."
    },
    {
      "date": "2026-12-18",
      "text": "Dropped share-qr-codes: Superseded: one shared QR code replaces the per-person codes (see Share And Undo)."
    },
    {
      "date": "2026-12-18",
      "text": "Dropped lan-team-mode: Superseded by the equal-rights team model: one shared link, names, no owner."
    },
    {
      "date": "2026-12-18",
      "text": "Added task rewrite-team-tests-demo-steps-and-the-team-playground-for-the-equal-rights-model toward 0.1.0: Rewrite team tests, demo steps and the team playground for the equal-rights model"
    },
    {
      "date": "2026-12-18",
      "text": "Added task one-code-share-dialog-shared-needs-attention-list-and-undo-last-change-button toward 0.1.0: One-code Share dialog, shared Needs attention list and Undo last change button"
    },
    {
      "date": "2026-12-18",
      "text": "Added task live-who-s-here-strip-with-n-overflow-and-a-full-team-list toward 0.1.0: Live who's-here strip with +N overflow and a full team list"
    },
    {
      "date": "2026-12-18",
      "text": "Added task join-screen-pick-a-name-on-first-open-colour-picked-from-the-name-no-hard-coded-people toward 0.1.0: Join screen: pick a name on first open, colour picked from the name, no hard-coded people"
    },
    {
      "date": "2026-12-18",
      "text": "Added task equal-rights-team-server-one-shared-team-key-name-based-identity-no-owner-rules-port-fallback toward 0.1.0: Equal-rights team server: one shared team key, name-based identity, no owner rules, port fallback"
    },
    {
      "date": "2026-12-18",
      "text": "Marked share-qr-codes implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Started share-qr-codes toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Added task share-qr-codes toward 0.1.0: Print scannable QR codes for each person's share-mode link in the terminal and show them in an owner-only Share dialog on the map"
    },
    {
      "date": "2026-12-18",
      "text": "Added the /demo guide page and the rule that every release adds a demo section while older ones collapse."
    },
    {
      "date": "2026-12-18",
      "text": "Marked demo-guide-page implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Added task demo-guide-page toward 0.1.0: Add a /demo page with a step-by-step guide to try every feature, one collapsible section per release"
    },
    {
      "date": "2026-12-18",
      "text": "Merged the installer: node install.js copies server, UI and hos into a project's .canvas folder; old v0 page removed."
    },
    {
      "date": "2026-12-18",
      "text": "Completed install-bootstrap toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Merged LAN team mode with per-person keys and the owner line, and live push over a server-sent event stream."
    },
    {
      "date": "2026-12-18",
      "text": "Started install-bootstrap toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Marked live-push implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked lan-team-mode implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Started team keys and live push: one agent does LAN keys with the owner line, then the live stream."
    },
    {
      "date": "2026-12-17",
      "text": "Started live-push toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started lan-team-mode toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Merged the minimal hos command and fixed the importer so links written by title are kept and re-importing the same draft adds nothing twice."
    },
    {
      "date": "2026-12-17",
      "text": "Marked hos-minimal implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Merged the copy dialog, Draw my map and Build slice prompts, and the draft checker; prompt acceptance runs wait for the owner."
    },
    {
      "date": "2026-12-17",
      "text": "Marked build-slice-prompt implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Marked draw-map-prompt implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Marked copy-dialog implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Merged the sturdy store: map lives in .canvas/data with revisions, 50-version history, restore, and survives a broken map file."
    },
    {
      "date": "2026-12-17",
      "text": "Marked bad-file-safety implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Completed canvas-data-store toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-17",
      "text": "Merged the harness allowlist: hos rules for Claude Code and a guide for T3 Code, OpenCode and Antigravity."
    },
    {
      "date": "2026-12-17",
      "text": "Marked harness-allowlist implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Started the plumbing batch: store, bad-file safety, hos, copy dialog, both map prompts and the harness allowlist, each with an agent in its own worktree."
    },
    {
      "date": "2026-12-17",
      "text": "Started harness-allowlist toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started build-slice-prompt toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started draw-map-prompt toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started copy-dialog toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started hos-minimal toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started bad-file-safety toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started canvas-data-store toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Merged the React map wiring: the page now loads and saves the shared map through server.js, which serves the web build."
    },
    {
      "date": "2026-12-17",
      "text": "Marked wire-react-map-to-server implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Merged the playgrounds page: hash routes, sandbox frame with fake-data badge, reset, error boundary, template and two seed playgrounds."
    },
    {
      "date": "2026-12-17",
      "text": "Marked playgrounds-page implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Ignored the .inspiration/ folder where agents keep downloaded reference images."
    },
    {
      "date": "2026-12-17",
      "text": "Started playgrounds-page toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started wire-react-map-to-server toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Added wire-react-map-to-server and playgrounds-page as the first 0.1 tasks so the React look and the shared map meet, and every finished feature gets a fake-data preview."
    },
    {
      "date": "2026-12-17",
      "text": "Added task playgrounds-page toward 0.1.0: Add a /playgrounds page where each finished feature gets a sandboxed preview with fake data and its own link"
    },
    {
      "date": "2026-12-17",
      "text": "Added task wire-react-map-to-server toward 0.1.0: Wire the React map to the server so boxes, claims and needs load from and save to the shared map"
    },
    {
      "date": "2026-12-17",
      "text": "Completed visual-identity toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-17",
      "text": "Completed move-the-page-to-react-with-vite-typescript-tailwind-and-shadcn-in-web toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-17",
      "text": "Give every 0.x phase its own destination sign on the roadmap map and widen unshipped regions so task grids use up to four columns."
    },
    {
      "date": "2026-12-17",
      "text": "Finished the critique handoff fixes on the React map: accessible boxes and panel focus, Escape order, resize refit, panel-aware framing, live activity log, quieter field, dev-mode chrome, responsive controls, contrast, undo, states, legend and help."
    },
    {
      "date": "2026-12-17",
      "text": "Marked react-map-critique-handoff implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Started react-map-critique-handoff toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Added task react-map-critique-handoff toward 0.1.0: Finish the critique handoff fixes on the React map: accessibility, focus, camera, feed, dev mode, contrast, responsive chrome and states"
    },
    {
      "date": "2026-12-17",
      "text": "Fixed the top critique issues on the React map and wrote docs/CRITIQUE-HANDOFF.md for the rest."
    },
    {
      "date": "2026-12-17",
      "text": "Marked react-map-critique-fixes implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Added task react-map-critique-fixes toward 0.1.0: Fix the top critique issues on the React map: glance view, outlines, status colours, calm effects, team actions"
    },
    {
      "date": "2026-12-16",
      "text": "Fixed scroll lag: grid shares the boxes' layer, nothing repaints or breathes while the camera moves, and zoom no longer re-renders the whole map."
    },
    {
      "date": "2026-12-16",
      "text": "Fixed the box title scramble replaying while zooming."
    },
    {
      "date": "2026-12-16",
      "text": "Removed the named cursors. Background now draws in the same frame as the boxes so it no longer trails them."
    },
    {
      "date": "2026-12-16",
      "text": "Background grid no longer rebuilds on zoom: zoom only magnifies it. Added a pin-to-screen switch."
    },
    {
      "date": "2026-12-16",
      "text": "Live STUDIO/0 grid now pans and zooms with the map; added its water, sparks, glitch, shake and sound effects, named cursors, and a dev tuning panel (D)."
    },
    {
      "date": "2026-12-16",
      "text": "Full STUDIO/0 overhaul: static dot-matrix background ported from STUDIO/0, its tokens and fonts, folder boxes, hardware keys. Replaces the moving colour wash."
    },
    {
      "date": "2026-12-16",
      "text": "Restyled the map: calm STUDIO/0-inspired colour wash, square cells, larger two-to-a-row boxes."
    },
    {
      "date": "2026-12-16",
      "text": "Marked visual-identity implementation complete; verification is pending."
    },
    {
      "date": "2026-12-16",
      "text": "Started visual-identity toward 0.1.0."
    },
    {
      "date": "2026-12-16",
      "text": "Started the git repo with an initial commit of the v0 app, plan and roadmap."
    },
    {
      "date": "2026-12-16",
      "text": "Living map: Simulate replays a scripted hour (claims tick, stale claims breathe and release at 30 min, parts get built); each built part sends a pulse up the lines that rings every card it reaches; activity feed; card faces now switch by timed fade with hysteresis."
    },
    {
      "date": "2026-12-16",
      "text": "Tree map input: trackpad two-finger scroll pans, pinch and mouse wheel zoom at the cursor (eased), Shift+wheel pans; gestures classified once per stream so Windows touchpads stop zooming; shorter throw; cards no longer shrink or lift while dragging."
    },
    {
      "date": "2026-12-16",
      "text": "Tree map: drag now starts anywhere (cards included); level of detail cross-fades with skeleton labels; section colours, icons, avatars, per-part progress strips, flowing demo path, fuller notes and a grow-out intro."
    },
    {
      "date": "2026-12-16",
      "text": "Built the light top-down tree map prototype in web/ following the apple-design skill."
    },
    {
      "date": "2026-12-16",
      "text": "Marked prototype-the-light-top-down-tree-map-with-spring-camera-momentum-pan-and-zoom-revealed-depth implementation complete; verification is pending."
    },
    {
      "date": "2026-12-16",
      "text": "Added task prototype-the-light-top-down-tree-map-with-spring-camera-momentum-pan-and-zoom-revealed-depth toward 0.1.0: Prototype the light top-down tree map with spring camera, momentum pan and zoom-revealed depth"
    },
    {
      "date": "2026-12-16",
      "text": "Scaffolded web/ in React; pulled 21st.dev Flow (panelui) as the map canvas. Approval Inbox blocked by 21st free daily limit until 2026-12-18."
    },
    {
      "date": "2026-12-16",
      "text": "Started pull-the-flow-canvas-and-approval-inbox-parts-from-21st-dev-and-restyle-them-to-the-sharper-dark-look toward 0.1.0."
    },
    {
      "date": "2026-12-16",
      "text": "Marked move-the-page-to-react-with-vite-typescript-tailwind-and-shadcn-in-web implementation complete; verification is pending."
    },
    {
      "date": "2026-12-16",
      "text": "Chose the sharper dark canvas look, switched the page to React, picked two 21st.dev parts."
    },
    {
      "date": "2026-12-16",
      "text": "Added task pull-the-flow-canvas-and-approval-inbox-parts-from-21st-dev-and-restyle-them-to-the-sharper-dark-look toward 0.1.0: Pull the Flow canvas and Approval Inbox parts from 21st.dev and restyle them to the sharper dark look"
    },
    {
      "date": "2026-12-16",
      "text": "Added task move-the-page-to-react-with-vite-typescript-tailwind-and-shadcn-in-web toward 0.1.0: Move the page to React with Vite, TypeScript, Tailwind and shadcn in web/"
    },
    {
      "date": "2026-12-16",
      "text": "Assigned a model to every task (DeepSeek, Sonnet or Opus) and added PLAN-SHORT.md."
    },
    {
      "date": "2026-12-16",
      "text": "Planned ten phases from PLAN.md and recorded the v0 as 0.0.1."
    }
  ]
};
