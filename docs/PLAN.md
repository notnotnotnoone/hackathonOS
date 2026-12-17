# HackathonOS: The Plan

Ten phases, each a version, from the working v0 to a tool the three of us can run a whole hackathon on.

**How to read the sources.** `T123` means line 123 of the original brainstorm, kept at [sources/brainstorm-transcript.md](sources/brainstorm-transcript.md). `S1` to `S15` are later decisions, listed in [sources/session-decisions.md](sources/session-decisions.md). When a T line and an S decision disagree, the S decision wins because it came later. The task-level version of this plan lives in the roadmap: open [roadmap/index.html](roadmap/index.html) for the map and [roadmap/tasks.html](roadmap/tasks.html) for the task board.

---

## 1. What this is for

The last hackathon broke in a specific way. Ideas went into GitHub issues, Jeremy's agents executed them, and Jeremy ended up juggling about 80 chats while the owner tried to review everything (T7). Gemini's first answers were generic teamwork advice, which the owner rejected (T45).

The real problem is **trust**. The owner has the strongest ideas and taste, so until now the only safe way to let Gretzky and Jeremy into the repo was to build the whole app first. They waited, and the first hour was dead air (T824). HackathonOS changes the order (S1):

1. **The stack is settled well before the event.** Tools, structure and deploy are decided calmly.
2. **The owner lays out the abstract.** The whole app as boxes and connections. These are the decisions the owner keeps.
3. **The owner builds a semi-detailed thin slice.** One path through the app that works end to end and shows how everything should look and connect.
4. **Everyone else starts.** Every other box already has a place and an example to copy, so they can go deep without inventing the big picture.

The map is therefore more than a picture of the project. It is **the line between the owner's decisions and everyone else's**. The owner owns the top-level boxes, the connections and the shared data shapes. Teammates and their agents own what's inside a box. Anything that tries to cross the line ends up in the owner's "needs you" list.

Everything else in this plan, such as levels, ghosts, goals and narration, either supports that line or makes the team faster once it holds. A feature that does neither gets cut.

The zoomable map itself comes from T133: start at the whole app, zoom into systems, then features, then states, then individual details. HackathonOS is also meant to be reusable for any hackathon (T7) and to be a strong portfolio piece in its own right (T156).

## 2. The team and their tools

| Person | Role | Budget | Harness |
|---|---|---|---|
| Owner | Architect and creative director. Owns the frame and the taste. | About $40 of compute (T7) | Claude Code and OpenCode (S6) |
| Gretzky | Fills in mid-level detail, tests, owns the pitch story | About $20 (T7) | Antigravity, run directly, not through T3 Code (S6) |
| Jeremy | Heavy execution | About $350 (T7) | Claude Code (S6) |

Two consequences shape every phase:

- **Gretzky's budget is tiny.** Anything that burns tokens automatically, such as reviews or blast-radius maps, must be routable to whoever has the most fuel left.
- **Antigravity is the odd one out.** Every agent-facing feature has to work by pasting a prompt and running a shell command, because that is the only interface all three harnesses share.

### 2.1 Budget for building HackathonOS

The same budgets that build HackathonOS also have to fund the event, so building it must not drain them. The working split:

| Person | Spend before the event | Kept for the event |
|---|---|---|
| Jeremy | Most of the backend and prompt work, the bulk of the test runs | At least half |
| Owner | Taste Boss drafts and judging, prompt tuning | At least half |
| Gretzky | Only the Antigravity tests in 0.2, one small run per check | Almost all of it |

Whether each plan's quota resets before mid-January changes these numbers a lot. Check each person's reset date in the first week and adjust. The trial run and the red-team cost measurement in 0.3 should run mostly on Jeremy's budget.

## 3. Rules every phase follows

These hold across all ten phases. If a task breaks one, the task is wrong.

1. **One Taste Boss per phase (S7).** UI craft needs the owner's eyes and is the real bottleneck. Each phase has exactly one major UI piece. Other UI in the phase reuses existing styles and needs no new design.
2. **Backend is free coal (S7).** Servers, scripts, schemas and compilers are agent labor. A phase can carry as much backend work as needed underneath its boss.
3. **Pure meat proxy (T639–T672, S8).** HackathonOS never runs an agent. It builds prompts; a human copies them and pastes them into their own harness. That includes the red team and every other review. Plain scripts, such as the rules compiler and git hooks, are fine because they don't call a model. No SDK wrappers, no T3 Code integration, no quota surprises.
4. **Agents report themselves (T715–T728, S8).** Status reaches the map because agents run a tiny `hos` command, not because HackathonOS reads harness logs. A CLI costs no baseline tokens and works in any harness that can run shell commands (T728).
5. **Local network only (T1494–T1514, S9).** One laptop serves HackathonOS; the others open it over the table's network. No cloud, no accounts, no Vercel.
6. **The Plaintext Test (T1462–T1466).** If typing one sentence to an agent solves it, it does not get a button.
7. **Skeleton and skin (T1278–T1280).** Project state lives in plain files under `.canvas/data/` that stay readable even if the UI breaks. The UI under `.canvas/ui/` can be rewritten by agents freely. One `git checkout .canvas/ui/` must always restore a working UI.
8. **Just LLM it (T1259–T1272).** Prefer an agent prompt that writes JSON over a hand-written parser. The agent that just wrote the code knows more about it than any parser (T236–T243).
9. **Move fast, soft locks (T806–T812, T733).** No permission gates. Locks are warnings with a "copy anyway" override. Visual shame is allowed, hard blocks are not (T798).
10. **Every phase ends usable.** Each version is something the three of us could pick up and use for real, not a half-built layer.

## 4. The shape of the system

This is the target architecture. The v0 already has the first three pieces in rough form (S11).

| Piece | What it is | Arrives |
|---|---|---|
| **Server** | One Node file, no dependencies. Serves the UI, stores the map, pushes live updates to every open page. | v0, hardened in 0.1 |
| **Map store** | `.canvas/data/map.json`: boxes, connections, the slice, claims, the needs-you list. Plain JSON that agents can edit. | v0, moved in 0.1 |
| **Prompt builder** | Turns a place on the map into a ready-to-paste prompt: idea, box, notes, connections, rules. | v0, grows every phase |
| **`hos` command** | What agents run to claim boxes, report progress and raise questions. | 0.2 |
| **Rules compiler** | Writes `AGENTS.md` and per-folder `AGENTS.md` files from the map. | 0.2 |
| **Git scanner** | Reports branches, worktrees and drift for each laptop. | 0.3 |
| **Text stores** | Behaviors, goals, rubric, bounties, graveyard: plain Markdown or JSON under `.canvas/data/`. | 0.4 to 0.8 |
| **Sandboxes** | Isolated previews of a single component or backend piece, served from whichever laptop built it. | 0.7 |

**A box** has an id, a parent, a title, a note, a status (`ghost`, `building`, `solid`, later `stale`), an owner, a position, and from 0.3 the list of file paths it owns. Zooming in means looking at a box's children. The top level is the app itself, with Behaviors, Goals and Narration as side modules rather than parents (T350, T356).

**The owner's line, in data terms.** The owner decides each top-level box's identity (its name and what it's for), the connections between boxes, and anything marked as a shared shape. Teammates can claim and build top-level boxes once the map is open; they just can't rename, delete or rewire them. In the v0 this is only a UI convention: the page hides buttons based on a name picked from a menu, and the server checks nothing. From 0.1 the server enforces it: each person gets their own key, the server knows who sent each change, and owner-only changes from anyone else become needs-you requests instead. Agents are told the same in `AGENTS.md`, and from 0.3 the red team checks code-level changes to shared shapes.

**Map, Behaviors, Goals and Narration** are side modules of the app at the top level, not children of any box (T350–T356, T421).

### 4.1 Data formats

Everything lives under `.canvas/data/` as plain text, so an agent can read or fix any of it with ordinary file tools and Git can diff it. The UI is only a view of these files (T1278–T1280). Formats grow phase by phase; fields a phase doesn't use yet are simply absent.

**`map.json`** is the heart of the system. A trimmed example after 0.3:

```json
{
  "revision": 214,
  "idea": "Study app: you talk to it and it quizzes you back.",
  "open": true,
  "boxes": [
    {
      "id": "b7f2", "parent": null, "path": "voice",
      "title": "Voice", "note": "Hold to talk, release to send. Under 1s is a mis-tap.",
      "status": "solid", "owner": "", "shared": false,
      "x": 40, "y": 60, "files": ["src/voice/**"],
      "claim": null
    },
    {
      "id": "c19a", "parent": "b7f2", "path": "voice/waveform",
      "title": "Waveform", "note": "", "status": "building", "owner": "Jeremy",
      "claim": { "agent": "Jeremy-Claude-2", "since": "2027-01-15T10:42:00Z", "last": "2027-01-15T10:51:30Z", "state": "editing" }
    }
  ],
  "links": [["b7f2", "e044"]],
  "slice": ["b7f2", "e044", "a310"],
  "needs": [{ "id": "n31", "from": "Jeremy-Claude-2", "box": "c19a", "text": "Need to change the transcript shape. OK?", "at": "..." }]
}
```

Field notes:

- **`revision`** goes up on every save. A save that names an older revision is rejected and retried on top of the newer map (0.1), so two people dragging boxes at once can't erase each other.
- **`path`** is the human name agents use (`voice/waveform`). It is derived from titles and kept unique among siblings; renaming a box changes its path and the server keeps the old path as an alias for a day so running agents don't break.
- **`shared`** marks a box whose data shape is part of the owner's line even if it isn't top level, such as a message format used by three systems.
- **`files`** are glob patterns the box owns (0.3). They let the red team check that a change stayed inside its box and let blast radius (0.5) start from real files.
- **`claim`** records the agent, when it claimed, when it last reported and its state (`editing`, `review`, `waiting`). Expiry rules read `last`.
- **`kind`** (`frontend` or `backend`), **`importance`** (`hero`, `core` or `sidequest`), **`category`** (a rubric category) and **`tasteLocked`** are set by the owner from the box detail panel. They arrive in 0.5 and 0.6, when goals and the roulette first need them.
- **`level`** and **`sealed`** arrive in 0.6.
- **Claim states.** `editing` is set by `hos claim` and `report`, `review` by `hos review`, and `waiting` by `hos need`.
- **`neverLock`** and **`protected`** are top-level lists of file patterns (0.3): shared plumbing that can't be locked, and files that define shared data shapes.

**`events.jsonl`** is an append-only log, one JSON object per line: `{"at": "...", "who": "Jeremy-Claude-2", "kind": "claim", "box": "voice/waveform", "text": "..."}`. The kill feed (0.4), catch-me-up (0.6), level history (0.9) and the Devpost recorder (1.0) all read it. It is never edited, only appended, so it doubles as an audit trail.

**`behaviors/*.md`** are one file per behavior in the V1 format chosen at T587:

```text
# Voice submit
ON @Voice.release(audio):
  IF audio.duration < @Voice.minDuration:
    @Voice.reset()
    RETURN
  IF @Network.offline:
    @Quiz.saveDraft(audio)
    @Voice.setState("retry")
    RETURN
  question = @Quiz.next(audio.transcript)
  @Screen.show(question)
```

Thresholds like `minDuration` are references, not numbers, so the numbers can live in the component's config and be tuned with knobs later (T508, T576).

**`goals.json`** (0.5) holds up to five top-level goals, each with at most one level of sub-goals (T1119), plus the computed touch list: `{"id": "g1", "title": "No dead air while the model thinks", "children": [], "touch": {"direct": ["quiz"], "ripple": ["screen"], "why": {"screen": "loading state changes"}, "at": "..."}}`.

**`rubric.json`** and **`bounties.json`** (0.5) are copied from the hackathon's own pages once at Hour 0: rubric categories with weights that sum to 100, and bounties with sponsor, prize, requirement text and the tagged boxes.

**`graveyard.md`** (0.8) is a plain list: `- 3D spinner (composted Gen 1A, Hour 6): ran at 6 fps on the demo laptop.` It is compiled into `AGENTS.md` so agents read it.

**`batons/<path>.md`** (0.2) are handoff notes, ten lines or fewer, with a fixed shape: goal, what's done, what's next, files touched, traps found, how to verify.

**`fuel.json`** (0.2) holds per-person fuel: `{"Gretzky": {"level": "low", "cooldownUntil": "2027-01-15T14:00:00Z"}}`. Levels are `full`, `ok`, `low` and `out`, set by hand. The bar shows them honestly rather than pretending to know exact quota.

**`reviews.jsonl`** (0.3) records every red-team verdict with box, commit, pass or fail, round number and the short reason.

**`levels.json`** (0.6) maps each box to its list of levels, each with a commit hash and time. 0.9 builds snapshots from it.

### 4.2 The `hos` command

Agents talk to HackathonOS only through this command (T728). It is a single Node script with no dependencies, so it runs on all three laptops and in every harness that can run shell commands. It reads three settings from the environment or from `.canvas/hos.json`:

- **`HOS_URL`**, the server address, such as the team link printed by the server.
- **`HOS_KEY`**, the team key.
- **`HOS_AGENT`**, the session label such as `Jeremy-Claude-2`. If missing, `hos` makes one from the person's name and a short random suffix and prints it, so the agent can reuse it.

| Command | What it does | Phase |
|---|---|---|
| `hos init <team link>` | Saves the server address, key and person name in the home folder | 0.1 |
| `hos claim <path>` | Claims a box, sets it to `building` and starts the claim clock | 0.1 |
| `hos report <path> "<text>"` | Updates the box's latest report and refreshes the claim | 0.1 |
| `hos need "<text>" [--box <path>]` | Adds an item to the needs-you list | 0.1 |
| `hos done <path>` | Marks the work finished and adds a "check it" item | 0.1 |
| `hos map-import <file>` | Adds a drafted set of boxes to the map, checking and repairing them | 0.1 |
| `hos ping <path>` | Refreshes a claim without a message, for long builds | 0.2 |
| `hos release <path>` | Gives up a claim without finishing | 0.2 |
| `hos baton <path>` | Prints the required shape of a handoff note | 0.2 |
| `hos baton-save <path> <file>`, `hos baton-show <path>` | Stores or prints a box's handoff note on the server | 0.2 |
| `hos files <path> <globs...>` | Records which files a box owns | 0.3 |
| `hos review <path> pass\|fail "<reason>"` | Records a red-team verdict | 0.3 |
| `hos watch` | Runs on a person's own laptop, started by them, and sends a git scan on a timer | 0.3 |
| `hos review-status` | Tells the pre-push hook whether the commit has a recorded pass | 0.3 |
| `hos box <path>` | Prints the box's note, links, files and owner, for agents that want context | 0.3 |
| `hos behavior-show <name>`, `hos behavior-save <name> <file>` | Reads or writes a behavior on the server | 0.4 |
| `hos where <file>` | Prints which box owns a file | 0.3 |
| `hos goal-touch <goal> --direct ... --ripple ... --why ...` | Saves a goal's blast radius | 0.5 |
| `hos bounty-tag <bounty> <paths...>` | Tags boxes that could win a bounty | 0.5 |
| `hos sprout <path> <n>` | Creates `n` ghost prototypes, each with its own worktree, branch and port | 0.8 |
| `hos compost <ghost> "<reason>"` | Removes a prototype and writes its graveyard line | 0.8 |
| `hos graduate <ghost>` | Merges a prototype, makes it solid and composts its siblings | 0.8 |
| `hos level-build <path> <level>` | Builds and serves a past level's sandbox | 0.9 |
| `hos preset save <path> <name>` | Saves a demo preset | 1.0 |
| `hos new <folder>` | Starts a new hackathon repo from the template | 1.0 |

Design rules for the command:

- **Short output.** Most commands print one line; the few that print context (`hos box`, `hos baton-show`) stay brief. Long text such as `hos need` messages can be read from standard input, which avoids quoting differences between PowerShell and bash.
- **Errors explain the fix.** "No box named voice/wavform. Did you mean voice/waveform?" is better than a stack trace, because agents act on what they read.
- **Reports never block work.** If the server can't be reached, `report`, `need` and `done` are queued in an outbox folder in the user's home and the command exits successfully; the next successful call sends the backlog. An agent should never stop coding because the table's Wi-Fi blinked.
- **Claims are the exception.** `hos claim` with no server fails with a clear message, because a claim nobody else can see is worse than none: two agents would both believe they hold the box.
- **It respects the owner's line.** Anyone can claim and build a box once the map is open, including top-level ones. Renaming, deleting or relinking a top-level box, or changing a protected file, from anyone but the owner becomes a needs-you request.

### 4.3 Anatomy of a copied prompt

Every Copy button builds its prompt in the same order, so agents learn the shape and humans can skim it:

1. **Homing tag.** `[hos:voice/waveform]` on the first line, the "homing beacon" from T676. It tells the agent which box it is working on and lets humans see at a glance which box a chat belongs to.
2. **The rules reminder.** One line: "Read AGENTS.md. Report with hos. Stay inside your box." This is the fallback for harnesses that skip `AGENTS.md`.
3. **The idea.** One or two sentences about the whole app, so the agent knows what world it lives in (T171).
4. **The box.** Its path, note, owned files and connections, with the parent chain so context is inherited (T171).
5. **What matters here.** Behaviors that mention the box, goals that touch it and, later, any demo preset or knob values.
6. **The task.** The actual ask: build, improve, review, apply values.
7. **The fence.** What not to touch: top-level boxes, connections, shared shapes, never-lock files the task doesn't need.
8. **The finish.** How to verify, what to report, and that a change to a behavior must update its file.

Prompts stay short on purpose. Anything long belongs in `AGENTS.md` or in a file the prompt points to, because the same files are read by every agent and stay current, while a pasted prompt is frozen the moment it's copied.

### 4.4 The table network

Sharing over the network is plain HTTP with a team key in the link. That is fine on a phone hotspot that only the three of you use, and not fine on open venue Wi-Fi where anyone could watch traffic. The server only listens on the network when started with `--share`, and the printed link is the only way in. Treat the link like a password; keys are never written into prompts or the repo, only into each person's home folder by `hos init`. When the event ends, stop the server; nothing needs to stay online.

A phone hotspot carries both the table's traffic and every agent's model traffic for 36 hours. Check its data allowance and device limit, keep it on a charger, and consider a small travel router for the table with the phone as its internet link: the router keeps local addresses stable even when the phone reconnects.

### 4.5 Where data lives

There is exactly one copy of the project state: `.canvas/data/` on the laptop running the server. It is gitignored. Everything else is a view or a delivery path:

- **People** change it through the page.
- **Agents** change it only through `hos`, which sends each change to the server. They never edit `.canvas/data/` files directly, because the files on their own laptop aren't the real ones.
- **Generated files that belong in the repo**, such as `AGENTS.md` and folder-level rule files, are written into the working tree by the rules compiler and committed like any code.
- **Failover.** `hos export` saves a snapshot of the whole state to a file; the server also keeps rolling snapshots. If the server laptop dies, any laptop can start the server from the latest snapshot. Snapshots don't go into Git, so pulls never conflict on them.

### 4.6 The git workflow

- The repo has a single shared remote, such as GitHub, with `main` as the branch everyone builds from.
- Each claimed box is worked on a branch named after its path. Small fixes can go straight to `main` after review.
- Whoever finished the work merges it after the red team passes, and the pre-push hook checks for that pass (0.3).
- At the freeze (section 11), the owner tags the demo commit and nothing else merges.

## 5. How the phases are balanced

| Version | Taste Boss (max 1) | Backend (cheap) | Agent prompts | Plain UI |
|---|---|---|---|---|
| **0.1 Face** | Visual identity | LAN serving, per-person keys, install, minimal `hos`, sturdy store, live push | Draw my map, Build slice | Copy dialog |
| **0.2 Dive** | Zoom camera with fly-to | Full `hos` command, claim timers, fuel and handoff store | Report protocol, handoff notes (the rules compiler is a script) | Needs-you list, box reports, fuel bar |
| **0.3 War room** | Agent cursors and lock boxes | Lock states, never-lock and protected lists, git scanner, pre-push review check | Red-team reviewer | Hygiene counts |
| **0.4 Laws** | Behaviors with clickable `@` | `@` parser, behavior store | Agents keep Behaviors current | Kill feed |
| **0.5 North star** | Goals rail and blast threads | Goals, rubric and bounty stores | Blast radius, bounty tagging | Bounty badges |
| **0.6 Spin** | Task roulette card | Priority scoring, backend ceilings, level tags | Quick-hit and open-ended tasks | Level text, catch me up |
| **0.7 Knobs** | Sandboxes with Vibe Knobs (and the test bench, same component) | Sandbox serving and registry, backend test runner | Apply these values | — |
| **0.8 Ghosts** | Sprouts with seed card and leash | Worktree and preview per prototype | Leash setting, graveyard | Side-by-side compare |
| **0.9 Time machine** | Live level scrubbing | Level snapshots and builds | Restore an old level | Table display screen |
| **1.0 Showtime** | Narration line, stops and script cards | Demo presets, seed state, reusable template | Devpost recorder, mock hackathon | Rehearse stepping, stopwatch |

**Dependencies run forward.** Sync (0.1) and self-reporting (0.2) come before agent cursors (0.3). Behaviors (0.4) come before blast radius (0.5), which reads them. Goals (0.5) come before the roulette (0.6) and ghosts (0.8), which they steer. Sandboxes (0.7) come before side-by-side compare (0.8), the time machine (0.9) and demo presets (1.0).

**What must exist before New Hacks.** The event is about 30 days away, around mid-January 2027 (T7). Phases 0.1 to 0.4 are the hackathon kit: map, slice, live status, red team and Behaviors. Aim to finish 0.4 with a few days to spare for the trial run in section 9. Phases 0.5 to 1.0 are the portfolio half and can be reordered if one gets boring, as long as the dependencies above hold.

**Testing app.** Every phase is checked against the same sample idea, a voice study app ("talk to it, it quizzes you back"). Using one stable test idea keeps phase results comparable.

---

## 6. The phases

### 0.1 Face

**After this phase:** three laptops at one table open the same map, the owner turns a messy idea into boxes, traces a slice and hands an agent one prompt that builds it.

**Head start.** The v0 already does dump, trace, build, open, claim and needs-you (S11). This phase makes it trustworthy and gives it a look.

**Taste Boss: visual identity.** This is the style everything later copies, so it comes first.

- One stylesheet of tokens: type scale, colors, spacing, the four box states (ghost, building, solid, stale), connection lines, the slice path and focus rings.
- Direction from the brainstorm: tactile, instrument-like controls in the Teenage Engineering spirit (T216), a dot-matrix flavor (T964, T1162) and an explicit ban on purple gradients and generic SaaS look (T964).
- Good looks like: you can tell a box's state from a metre away, a busy map still reads calmly, and nothing glows unless it means something.
- The owner signs off on the stylesheet before any later phase adds UI.

**Backend:**

- **LAN serving with per-person keys.** Make `--share` the normal team mode. The server prints one link per person (owner, Jeremy, Gretzky), each with its own key, and keeps the keys in a gitignored file so they survive restarts. Because the server knows who sent each change, it enforces the owner's line itself (section 4). A QR code is a stretch. Test across all three laptops, including the Windows firewall prompt the first time Node listens on the network.
- **Install and bootstrap.** A one-line install copies the server, UI and `hos` into a project's `.canvas/` folder (moving the v0's root `server.js`, `index.html` and `canvas/` into that layout). `hos init <team link>` saves the address, key and person name in the user's home folder, never in the repo. Install adds a `hos.cmd` shim for Windows alongside the plain script, so the same command works in PowerShell and bash.
- **Minimal `hos`.** `claim`, `report`, `need` and `done` arrive here rather than in 0.2, because the 0.1 prompts already use them (section 4.2). The full command set follows in 0.2.
- **Harness permissions.** The template allowlists `hos` in Claude Code's project settings and documents Antigravity's terminal allow list, so agents don't stop to ask before every report.
- **Copy that works on plain HTTP.** Browsers block the clipboard API on a network address without HTTPS. Replace the v0's prompt-box fallback, which can truncate long prompts, with a dialog holding a selectable text area and a working copy button.
- **Sturdy store.** Move the map to `.canvas/data/map.json` on the server laptop (T1279). Every change goes through the server as an operation, never as a direct file edit, so changes from many people and agents can't overwrite each other (section 4.5). Keep the last 50 versions in `.canvas/data/history/`.
- **Bad-input safety.** When an agent sends a malformed map draft or a box that doesn't fit, the server rejects or repairs what it safely can and puts the problem in the needs-you list instead of crashing. If someone hand-edits the file and breaks it, the server keeps serving the last good version.
- **Live push.** Replace the v0's 1.5-second polling with a server-sent event stream so changes appear on every screen immediately. Browser event streams can't send custom headers, so the stream takes the key in its URL; keep a slow poll as a fallback for flaky networks.

**Agent prompts:**

- **Draw my map.** Turns the idea into 3 to 7 top-level ghost boxes with notes and connections. Tighten the v0 prompt with an exact schema and spacing rules so the result never needs hand repair.
- **Build slice.** Builds the traced path end to end, leaves labelled placeholders for every other box, writes the rules teammates' agents must follow into `AGENTS.md`, and marks the slice boxes solid (S1, S3).

**Done when:**

- On a phone hotspot, a box added on one laptop appears on the other two within one second.
- Draw my map turns the study-app idea into a usable map three times in a row with no hand fixes.
- Build slice produces a slice that runs, from one paste, on the study app.
- A deliberately broken `map.json` doesn't take the page down.
- The owner has approved the stylesheet.

**Risks and cuts:** venue Wi-Fi often blocks laptops from seeing each other, so plan on a phone hotspot from day one. If the visual identity runs long, ship the phase with the v0 look and finish the identity at the start of 0.2; don't let it block LAN testing.

**Sources:** T7, T133, T824, T1278–T1280, T1494–T1514, S1, S3, S9, S11.

#### 0.1 in depth

**Build order.**

1. **Day 1, plumbing first.** Agents move the store to `.canvas/data/`, route every change through the server, add history and bad-input safety, the per-person keys, minimal `hos`, the install step and the copy dialog, and swap polling for the live stream. None of this needs the owner's eyes, so it runs while the owner works on the look. The v0's behavior must not change; the test at the end of the day is the same click-through that passed before.
2. **Day 1–2, network.** Start the server with `--share` on the owner's laptop, connect the other two over a phone hotspot, and note every snag: firewall prompts, a laptop that picks the venue network instead of the hotspot, a copy button that fails because browsers block the clipboard on plain HTTP addresses (the v0 already falls back to a copy dialog for this). Fix each snag in code or in the README, not in memory.
3. **Day 2–4, the Taste Boss.** The owner designs the stylesheet against the real map, not a mockup. Start from the four box states, because they carry the most meaning, then lines and the slice path, then type and spacing. Each state should be distinguishable without color too (dashed, solid, double, faded), since a projector or a tired eye will lose subtle hues.
4. **Day 4–5, prompts.** Run Draw my map and Build slice against the study app until both work three times in a row without hand repair. Every failure becomes a sentence in the prompt.

**Who does what at the table.** The owner owns the stylesheet and signs off on the prompts. Jeremy's agents take the plumbing in parallel, one box each, which is also the first real use of HackathonOS to build HackathonOS. Gretzky runs the cross-laptop tests and keeps the list of snags.

**Draft: Draw my map.** The prompt the button copies should read close to this:

```text
[hos:map]
Draw the map of this app. Write no app code.

IDEA:
<the owner's words>

Write the boxes to map-draft.json in this exact shape, then run
hos map-import map-draft.json. Keep every existing box and link.
Add 3 to 7 top-level boxes. Each is one system a user would recognise
(for example "Voice", "Quiz brain", "Screen"), not a technical layer
("API", "Utils"). Give each a one- or two-sentence note saying what it
does for the user. Lay them out left to right in the order a user meets
them, 210 px apart, rows 130 px apart. Add a link for every pair that
passes data. Set "status" to "ghost" and leave "owner" empty.
```

The rule about user-facing systems matters: a map made of technical layers is useless for dividing work, because every feature cuts across every layer.

**Draft: Build slice.** The v0 prompt already lists the path in order and the boxes outside the slice. Add three instructions: write the folder structure so each box has its own folder that later agents can own; write `AGENTS.md` with the stack, the folder rule, the style rules and the report protocol; and finish with a short "how to run it" section in the README so teammates can start the slice on their own laptops without asking.

**Edge cases to handle.**

- Two people drag the same box at once: the later save is rebased on the newer revision, so the last drop wins and nothing else is lost.
- An agent's draft has a box with a missing id or a parent that doesn't exist: `hos map-import` fixes what it safely can (new id, parent cleared) and reports what it changed.
- The map file is deleted: the server starts from the latest history snapshot rather than an empty map.
- A teammate's agent tries to rename a top-level box: the server turns it into a needs-you request for the owner.
- The owner's laptop sleeps: the pages show "server unreachable" and keep their last view, and reconnect on their own.

**Test script.** On a hotspot, with all three laptops: open the team link on each; add a box on Gretzky's and watch it appear on the other two; drag the same box on two laptops at once; corrupt `map.json` by hand and confirm the page stays up; send an owner-only change with Jeremy's key and confirm it becomes a request; run Draw my map on the study idea three times from empty; run Build slice once and start the result on Jeremy's laptop from the README alone.

### 0.2 Dive

**After this phase:** you can fly from the whole app down to a single detail and back, and every agent working anywhere on the map says what it is doing without being asked twice.

**Taste Boss: the infinite zoom camera.** This is the core gesture of the whole product (T133).

- **Semantic zoom (T358).** Boxes don't just scale; as you zoom in, a box opens to show its children, and as you zoom out, children collapse back into their parent.
- **Depth.** Level 0 is the app, with side modules for Narration, Constraints and Behaviors (T350–T356, T421). Below it come systems, features, states and details (T360–T366). Raw code is an emergency hatch, not a level you normally visit (T366–T370).
- **Navigation.** Scroll zooms toward the cursor. Double-click dives into a box. Escape climbs one level. Breadcrumbs always show where you are. "Fly to" animates the camera to any box, which the needs-you list, `@` pills and goals will all reuse later.
- **Scope.** The boss is the camera with fly-to and breadcrumbs. Semantic zoom, where children open inside their parent's outline, is the stretch part of this boss; the event works with v0-style double-click entry.
- Good looks like: smooth motion, no layout jumps, and you never lose your place.

**Backend:**

- **The full `hos` command.** 0.1's four commands grow into the full set (T728): `release`, `baton`, `ping`, path aliases after renames, "did you mean" suggestions, and the offline outbox. Boxes are named by path such as `chat/mic/submit`, so agents never handle ids.
- **Who's who.** Each Copy prompt names its agent on line 2 (for example `You are Jeremy-Claude-2; add --as Jeremy-Claude-2 to every hos command`). Agent shells often forget environment variables between commands, so the label travels in the command itself. Without `--as`, `hos` falls back to the person's name.
- **Stale and released claims.** A claimed box with no report or ping for 10 minutes turns `stale`; after 30 minutes the claim is released. The protocol asks agents to report at least every 10 minutes and before any long build. These are the only timers in the plan (S8).
- **Fuel and handoff store.** Fuel is a person-level setting: a rough "fuel left" level and a cooldown end time that each person updates by hand. Quota data from the harnesses is unreliable, so the bar doesn't pretend to be exact. A handoff note is a short state summary per box in `.canvas/data/batons/` (T1305).

**Agent prompts:**

- **Rules compiler (T989–T999).** A plain script, not an agent. It writes a clearly marked generated block into the root `AGENTS.md` with the owner's line, the report protocol and the graveyard, and leaves hand-written content (such as the stack rules Build slice wrote) untouched. It also writes a folder-level `AGENTS.md` for each box that has notes. It runs when someone presses Sync Rules or as a pre-commit step, never on every keystroke (T999). `CLAUDE.md` imports `AGENTS.md` so every harness reads the same rules (T995).
- **Report protocol.** Part of `AGENTS.md`: claim on start, report at each milestone, `hos need` when blocked or about to cross the owner's line, `done` when finished. The Copy prompt footer repeats it in one line, for harnesses that skip `AGENTS.md`.
- **Handoff.** A prompt that makes an agent write a 10-line handoff note when it's about to run out of quota, and a matching prompt that makes another agent continue from that note alone (T1305).

**Plain UI:** the needs-you list fed by `hos need` and `hos done`, the latest report line shown on each box, and a fuel bar for the three people.

**Done when:**

- An agent in each of Claude Code, OpenCode and Antigravity follows the report protocol from a pasted prompt, three runs out of three, with no reminders.
- Zooming from the app to a detail and back takes under two seconds with no visual jumps.
- A task half done on one laptop is finished on another laptop from its handoff note alone.

**Risks and cuts:** Antigravity may not read `AGENTS.md`, or may ask permission before every shell command (Claude Code asks too unless `hos` is allowlisted, which 0.1's template does). Test it on Gretzky's laptop in the first days of the phase; if it fails, the one-line footer becomes the main mechanism for Gretzky. If the camera runs long, cut semantic zoom down to "double-click to enter, breadcrumbs to exit" (what v0 does) and keep the smooth camera for later.

**Sources:** T133, T350–T370, T715–T733, T989–T999, T1305, S6, S8.

#### 0.2 in depth

**Build order.**

1. **Day 1, the Antigravity test.** Before anything else, Gretzky pastes a test prompt into Antigravity that asks the agent to read `AGENTS.md` and run a fake `hos report`. Record whether it reads the file, whether it runs the command without asking, and how it behaves when the command fails. The results decide how much weight the Copy prompt footer has to carry for Gretzky.
2. **Day 1–2, `hos`.** Agents extend 0.1's command with the outbox for offline use, aliases and path resolution with "did you mean" suggestions. Every command gets a test that runs against a temporary server.
3. **Day 2–3, rules compiler and protocol.** The compiler reads the map and writes `AGENTS.md` at the root and one per box folder that has notes. It runs on a button and as a pre-commit step, never continuously, so working trees don't go dirty on every keystroke (T999).
4. **Day 2–5, the Taste Boss.** The owner builds the camera. Start with the cheapest version that feels right: smooth pan and zoom on a flat canvas. Then add the semantic part, where zooming past a threshold on a box replaces it with its children laid out inside its bounds. Then fly-to, which every later phase reuses.
5. **Day 5, plain UI and handoff.** Needs-you items, reports on boxes and the fuel bar use the 0.1 stylesheet as is.

**Who does what.** The owner owns the camera. Jeremy's agents build `hos`, the compiler and the stores. Gretzky runs the harness tests, which matter most for his own laptop.

**Draft: the report protocol in `AGENTS.md`.**

```text
## Reporting (required)
You are one of several agents working at once. Others can only see you
through these commands. Run them; they are one line each.
- Before you change anything: hos claim <box path from the prompt's first line> --as <your name>
- After each meaningful step, at least every 10 minutes, and before any
  long build: hos report <box> "<what you just did>" --as <your name>
- If you need to change anything outside your box, a connection or a
  shared data shape: stop and run hos need "<what and why>", then wait.
- When finished and verified: hos done <box>
- If you are about to run out of budget: write the handoff note that
  hos baton <box> describes, save it with hos baton-save <box> <file>,
  then hos release <box>.
```

**Draft: continue from a handoff note.**

```text
[hos:<box>]
Another agent started this and ran out of budget. Print its handoff
note with hos baton-show <box>. Read it and AGENTS.md, check the current
code matches what the note says, then continue from "what's next".
If the note and the code disagree, trust the code and say so in your
first report.
```

**Edge cases.**

- An agent claims a box another agent already holds: `hos claim` refuses, prints who holds it and how long ago it reported, and suggests the roulette (later) or a sibling box.
- A box is renamed while an agent works in it: the old path stays as an alias for a day, so the agent's commands still land.
- Two boxes have the same title under different parents: paths include the parent, so `chat/submit` and `billing/submit` never collide.
- Semantic zoom on a box with fifty children: lay children out in a grid inside the parent and show a count badge beyond a threshold; deep maps should be navigable, not exhaustive.

**Test script.** Paste the same small task into Claude Code, OpenCode and Antigravity; confirm each claims, reports at least twice and finishes without reminders. Kill one halfway and confirm the box turns stale after 10 minutes and is released after 30. Write a handoff note from a half-finished task and finish it on another laptop. Zoom from the whole study app to a third-level box and back with a stopwatch.

**What this phase teaches.** If agents don't report reliably by the end of 0.2, everything visual in 0.3 and later shows a false picture. Fix reporting before moving on, even at the cost of camera polish.

### 0.3 War room

**After this phase:** everyone at the table can see which agents are where, nobody walks into someone else's work by accident, and nothing reaches the main branch without an independent review.

**Taste Boss: agent cursors and lock boxes.**

- **Agent cursors (T699–T703).** Each active agent gets a small labelled cursor that glides to the box it claimed, with a status pill from its latest report. Human cursors are not needed; people can see each other's screens (T1506).
- **Lock boxes (T704, T733).** A claimed box gets hazard-tape edging: red while an agent is changing it, amber while its work waits for review or merge, and a "behind main" tag when the viewer's laptop hasn't pulled the latest work (T753–T756). Copying a prompt from a locked box warns you and offers "copy anyway" (T733).
- **Bigger locks (T757).** A large refactor can claim a parent box; its children dim instead of each getting tape.
- Good looks like: calm when nothing is happening, and six agent cursors never turn into noise. Cursors on the same box stack neatly.

**Backend:**

- **Lock states.** Locks follow the claim timers from 0.2 (stale at 10 minutes, released at 30), so a crashed agent can't hold a box forever (T728). `hos review` moves a lock to amber, and the git scanner clears it once the box's branch is merged.
- **Never-lock list (T732).** A `neverLock` list of file patterns in `map.json`: shared plumbing such as `index.html`, `package.json`, global styles and root layouts. Git handles small overlapping edits to them fine.
- **Protected shapes.** A `protected` list of file patterns that define shared data shapes, set by the owner. The red team compares a change against it, because a shape change shows up in code while connections live in the map, where the server already guards them.
- **File ownership.** Each box lists the file paths it owns. Agents fill this in with `hos files <box> <paths>`, so later phases can tell which box a change touched.
- **Git scanner.** Each person starts `hos watch` once on their laptop; it scans on a timer and reports branch, commits behind `origin/main`, worktrees, merged-but-not-deleted branches and stray uncommitted files (T777–T782). When your laptop is behind, Copy prompt adds `git pull` to the top (T756).

**Agent prompts: the red-team reviewer (T1311, T1332, S4).**

- A fresh agent that didn't write the code reviews every change before it can be pushed, on whichever laptop finished the work. A person launches it by pasting the red-team prompt; HackathonOS never starts it (rule 3).
- **The gate is a script, not an agent.** A git pre-push hook asks `hos review-status` whether the commit being pushed has a recorded pass, and refuses the push if not. A new commit after a pass needs a new pass. The hook can be skipped in an emergency, so skipping is a team agreement, not a lock (section 12).
- Start from an existing review skill rather than writing one from scratch (T1332). Package it once so Claude Code, OpenCode and Antigravity can all run it.
- It checks: the build and tests pass; the change stayed inside its box's files; it didn't change a top-level box, a connection or a shared data shape (the owner's line); it follows the taste rules in `AGENTS.md`.
- A pass is silent. A failure goes back to the same agent for up to two rounds of fixes, then lands in the needs-you list. The verdict is recorded with `hos review`.
- Reviews cost tokens. If Gretzky's fuel is low, the needs-you item says so and suggests who has fuel to run it.

**Plain UI: repo hygiene list (T769–T798).** One text line per person, inside the existing right-hand column below the needs-you list: counts of zombie worktrees, stale branches, floor trash and drift. "Sweep" copies a prompt that cleans the safe items; "Triage" copies a prompt for mystery leftovers (T786–T788). It is purely visual and never blocks anything (T798). The screen keeps two columns at most: the needs-you column on the right (hygiene and later the kill feed live inside it) and, from 0.5, the goals rail on the left. The animated flies around a messy teammate's cursor (T784) are a stretch goal, built only if the boss finishes early.

**Done when:**

- Two agents claiming neighboring boxes show up as cursors on all three screens within a second.
- Killing an agent mid-task marks its box stale at 10 minutes and frees the lock at 30.
- Pushing an unreviewed commit is refused by the hook.
- The red team catches a planted bug that changes a shared data shape, and passes a clean change silently, three times out of three each.
- The hygiene list matches `git worktree list` and `git branch --merged` on all three laptops.

**Risks and cuts:** a strict red team slows everything down; keep the two-round cap and tune its checklist after the trial run. If the cursors run long, keep lock boxes and show agents as a static label on the box.

**Sources:** T699–T812, T1311, T1332, T1506, S4, S6, S8.

#### 0.3 in depth

**Build order.**

1. **Day 1–2, backend.** Lock expiry, the never-lock list, `hos files`, `hos where` and the git scanner. The scanner runs `git status`, `git worktree list`, `git branch --merged origin/main` and a behind count, and sends a compact summary. It never changes anything on its own.
2. **Day 1–3, the red team.** Pick an existing review skill as a base (T1332), strip what doesn't apply, and add the HackathonOS checks. Package it as a plain Markdown instruction file in `.canvas/skills/red-team.md` that any harness can be pointed at, plus a Claude Code skill wrapper. Measure what one review costs on a typical change; this number decides whether Gretzky can afford to run reviews.
3. **Day 2–5, the Taste Boss.** Cursors and lock tape. Build the states in this order: editing (red), review (amber), behind main (tag). Then make several cursors on one box stack instead of overlap. Then the motion: a cursor should glide to a new box over a short, consistent duration, and stay still otherwise.
4. **Day 5, hygiene list.** Plain rows per person with counts, plus Sweep and Triage buttons that copy prompts.

**Who does what.** The owner owns cursors and tape. Jeremy's agents own the scanner and the lock rules. Gretzky owns the red-team checklist, because writing "what could go wrong" lists is the job the brainstorm gave him (T431), and he tests it against planted bugs.

**Draft: the red-team instructions.**

```text
# Red team
You did not write this change. Your job is to find what's wrong with it
before it reaches main. Be specific and brief.

Check, in order, and stop at the first hard failure:
1. It builds and its tests pass. Run them; don't assume.
   If the project has no tests yet, build it and run the smoke check
   from the README instead.
2. It stayed inside its box: run hos where <file> for each changed file.
   Files on the never-lock list are allowed.
3. It didn't change the owner's line: no new or renamed top-level
   folders and no edits to files on the protected list unless the owner
   approved it in the needs-you list. If it did, that's a hard failure
   even if it works.
4. If behaviors exist (from 0.4): for each behavior that mentions this
   box, the code still does what it says, or the behavior file was
   updated.
5. It follows AGENTS.md's style rules.

If everything passes: run hos review <box> pass "ok" and say nothing else.
If anything fails: write the smallest fix instruction, run
hos review <box> fail "<one line>", and hand the fix back.
```

**How the two-round cap works.** The red team's fail message is pasted back to the agent that wrote the change. If the second review still fails, `hos review` adds a needs-you item for the owner with both reasons. Three rounds of an agent arguing with itself is where tokens and time go to die.

**Edge cases.**

- A change legitimately needs to cross the line, for example adding a field to a shared shape. The agent asks with `hos need`; the owner approves by marking the needs-you item, which the next review reads, so the check passes.
- Two agents edit the same never-lock file. Git merges small edits; if it can't, the second agent resolves the conflict. The map shows nothing, by design.
- A laptop's scanner hasn't reported in a while: its hygiene row fades, rather than showing old numbers as current.
- A lock outlives its agent because the agent crashed mid-report: the box turns stale at 10 minutes and the lock clears at 30.

**Test script.** Plant three bad changes on the study app (a renamed shared field, an edit outside the box, a broken behavior) and one clean change; run the red team on each, three times. Start two agents on neighbouring boxes and watch the cursors. Kill one and time the stale mark and the release. Compare each laptop's hygiene row with its real `git worktree list`.

### 0.4 Laws

**After this phase:** the app's rules live as short readable text where every mentioned part is a live link, and agents keep that text true.

**Taste Boss: Behaviors with clickable `@` (T411–T615).**

- **The format is "V1" (T451–T472, chosen at T587):** short `ON`/`IF` blocks referring to parts of the app as `@Box.member`. It is plain text, not a fake programming language (T441), and not so high level that it loses the branches (T493–T537).
- **Pills (T595–T599).** Each `@` reference renders as a pill. Hover shows a peek of that box; click flies the camera there. A reference to a box that doesn't exist yet shows as a dashed ghost pill; clicking it creates that box as a ghost.
- **Highlight to prompt (T609–T615).** Select a few lines and press Copy: the prompt contains those lines plus the files behind every box they mention. Editing a Behavior never starts an agent by itself.
- Good looks like: it reads like a note, pills don't clutter the text, and select-and-copy feels like one gesture.

**Backend:** an `@` parser that resolves `Box.member` paths to boxes (unknown names become ghost references); a store of one Markdown file per behavior in `.canvas/data/behaviors/` on the server, which agents read with `hos behavior-show` and write with `hos behavior-save`; and an index of which behaviors mention which box, so a box can list its behaviors.

**Agent prompts: Behaviors stay true (S5).** `AGENTS.md` tells agents that if their change makes a behavior untrue, they update that behavior file in the same change. The red team from 0.3 gains one check: behavior changed in code but not in text means a failure.

**Plain UI: the kill feed (T1351, kept at T1375).** A small list inside the right-hand column, below the needs-you list, of live events from `hos`: claimed, done, review failed, cleaned up. Each line links to its box.

**Done when:**

- A five-line highlighted behavior, pasted into an agent, gets implemented without the agent asking clarifying questions, two times out of three.
- The red team catches a planted change where code and behavior disagree.
- Every `hos` event appears in the kill feed within a second.

**Risks and cuts:** agents may "fix" behaviors to match buggy code. The red team should flag any behavior edit in the same change as a code edit for the owner to glance at. If the editor runs long, show behaviors as read-only rendered text with pills and copy, and edit them in a normal text editor.

**After 0.4: trial run.** See section 9.

**Sources:** T411–T615, T1351, T1375, S5.

#### 0.4 in depth

**Build order.**

1. **Day 1, parser and store.** The parser reads `@Name.member(args)` and `@Name.member` and resolves `Name` by box title or path, ignoring case. Ambiguous names resolve to the nearest box in the map tree from the behavior's own home, and the editor shows which one it picked. Unknown names become ghost references.
2. **Day 1–2, the kill feed and events.** Every `hos` command already appends to `events.jsonl`; the feed is a view of its tail.
3. **Day 2–5, the Taste Boss.** Pills first, as plain styled spans on read-only text. Then hover peeks, reusing a small version of the box card. Then click-to-fly, which reuses the 0.2 camera. Then highlight-to-copy. Editing comes last and can stay in a plain text editor if time runs out.
4. **Day 5, agents keep it true.** Add the rule to `AGENTS.md` and the check to the red team, then plant a drift and confirm it's caught.

**Where Behaviors sit on the map.** Behaviors is a side module of the app, next to Narration and Constraints (T350, T421), not a child of any box. Each box also lists the behaviors that mention it, so you can reach them from either direction: from the module to read the whole rulebook, or from a box to see only its rules.

**Who writes behaviors.** The owner writes the first few during Hour 0, because they describe the frame. After that, Gretzky turns edge cases he finds into new behaviors; this is the "chaos goblin" role from T431, but in the agreed form of plain pseudocode rather than invented stories (T441). Agents only edit behaviors to keep them true after a change, never to add new rules on their own.

**Draft: the highlight-to-copy prompt.**

```text
[hos:voice]
Implement exactly this behavior. Each @ name is a part of our app;
the files for each are listed below. If a part it names doesn't exist
yet, create it as a small placeholder in its own folder and tell me.

BEHAVIOR (voice-submit; edit it with hos behavior-save if it's wrong):
<highlighted lines>

PARTS:
- @Voice: src/voice/**  (note: hold to talk, release to send)
- @Quiz: src/quiz/**
- @Screen: src/screen/**

Stay inside these parts. If the behavior is wrong, fix it with
hos behavior-save and say why in your report.
```

**Edge cases.**

- A behavior references a box that was deleted: the pill turns into a warning ghost, and the behavior shows in the owner's needs-you list once, not on every render.
- Two behaviors contradict each other (one says retry, the other says discard): the red team can't settle this, so it raises a needs-you item naming both files.
- Someone writes a behavior with real numbers instead of references: allowed, but the editor shows a quiet hint pointing to the knob convention, since numbers in text go stale when the code changes (T508).

**Test script.** Write the voice-submit behavior for the study app. Highlight five lines, paste them into an agent, and check whether it asks questions; repeat three times. Change the code so mis-taps are no longer ignored without touching the behavior, and confirm the red team fails it. Run `hos` commands from two laptops and watch the kill feed.

**Then run the trial.** This is the end of the hackathon kit, and the trial run is 0.4's last task. Section 9 describes it; 0.4 isn't done, and 0.5 doesn't start, until its notes are written down.

### 0.5 North star

**After this phase:** the team's goals sit beside the map, and hovering a goal shows exactly which parts of the app it would touch.

**Taste Boss: the goals rail and blast threads (T1223–T1245).**

- Goal cards sit on a side rail, opposite the needs-you list (T1229).
- **Hover** draws threads from the card into the map: bright on boxes the goal changes directly, a dashed amber ring on boxes it would knock into (T1234–T1236).
- **Click** locks the view and opens the goal's touch list: each box, its status, whether someone has it locked, and a Copy button for a prompt fenced to exactly those boxes (T1237).
- When a "simple" goal lights up most of the map, that's the warning to split it (T1245).
- Goals stay shallow, two levels at most (T1152, T1205), and only the owner edits them (T1151).
- Good looks like: threads stay readable over a busy map and hover feels instant.

**Backend:** a goals store (the owner types goals straight into the rail, reusing the box note editor), a judging rubric store with the official weights (T1426–T1427), a sponsor bounty store from the prize list (T1347), and each goal's touch list with a one-line reason per box and the time it was computed.

**Agent prompts:**

- **Blast radius (T1266–T1272).** The agent reads the repo, the map and the behaviors and writes each goal's direct and ripple boxes, with reasons. A plain import scanner would miss links like "switching the mic to polling makes the ticker stutter and wrecks demo beat two" (T1271).
- **Rubric and prize import.** Paste the event's judging rubric or prize list into a prompt; the agent writes `rubric.json` or `bounties.json` through `hos`. No import UI.
- **Bounty tagging (T1347).** Paste the prize list once; the agent tags the boxes that could qualify for each bounty and writes the smallest extra work needed to qualify.

**Plain UI: bounty badges (kept at T1374).** A small `$` badge on qualifying boxes; hover shows the prize and how close you are.

**Done when:** for three goals on the study app, the blast radius matches what the owner would have picked and finds at least one ripple the owner hadn't thought of; pasting a real past prize list produces sensible badges.

**Risks and cuts:** blast data goes stale as code changes. Show "computed 40 min ago" and a recompute button. Route recomputes to whoever has the most fuel. If threads run long, highlight boxes without drawing threads.

**Sources:** T1089–T1245, T1259–T1272, T1347, T1374, T1426–T1427.

#### 0.5 in depth

**Build order.**

1. **Day 1, stores.** Goals, rubric and bounties as JSON with small validators. The rubric's weights must add up to 100; the validator says so instead of failing quietly.
2. **Day 1–2, prompts.** Blast radius and bounty tagging. Each writes into its store through a small `hos goal-touch` or `hos bounty-tag` command, rather than editing JSON by hand, so the result is always valid.
3. **Day 2–5, the Taste Boss.** The rail first, as a column of cards. Then hover highlighting without threads, which is useful on its own. Then threads, then the click-to-lock touch list. If threads become unreadable on a dense map, try bundling threads that go to the same parent, or show threads only to top-level boxes and highlight the children.
4. **Day 5, badges.** Small, quiet, and only on boxes with a real tag.

**Goals versus ideas, once more.** The brainstorm spent a long stretch on this (T1089–T1182) and settled on a simple split: goals are the target and ideas are the ammunition (T1140). Goals are few, slow, and owned by the owner. Ideas are many, fast and disposable, and they live as ghosts on the map (0.8). A goal never becomes a box; an idea that wins does.

**Draft: blast radius.**

```text
[hos:goals/g1]
Goal: "<goal title>"
Work out which parts of our app this goal would change.

Read: .canvas/data/map.json (boxes and their files), the behaviors in
.canvas/data/behaviors/, and the code they point to.

Return two lists:
- direct: boxes whose code must change to meet the goal
- ripple: boxes that don't need to change but could break or behave
  differently because of the direct changes (timing, loading states,
  shared data, the demo path)
Give one line of reason per box. Prefer fewer, surer entries.
Save with: hos goal-touch g1 --direct a,b --ripple c --why "c: ..."
```

**Draft: bounty tagging.** "Here is the sponsor prize list. For each prize, name the boxes that already qualify or nearly qualify, and the smallest piece of work that would make us eligible. Skip prizes that would need a new top-level system; list them separately for the owner."

**Edge cases.**

- A goal touches nothing: the rail shows it dim with "no parts yet." That's useful information, not an error (T1207).
- A goal lights up most of the map: the card shows a warning and suggests splitting it (T1245).
- The touch list is older than the latest commits to its boxes: the card shows its age and offers a recompute, routed to whoever has the most fuel.

**Test script.** Write three goals for the study app: one narrow, one broad, one that should ripple into something non-obvious. Compute blast radius for each and compare with the owner's own guess written down beforehand. Paste a real prize list from a past hackathon and check the badges against what the team would have chosen.

### 0.6 Spin

**After this phase:** nobody waits for the owner to hand out work. Anyone with a free agent presses one button and gets the most useful next task, already written as a prompt.

**Taste Boss: levels and the task roulette.**

- **The boss is the roulette (T824, T843–T845).** One button with two appetites: Quick Hit for small, scoped passes and Open-ended for bigger, thinking tasks (T870–T872). The result is one card with the box, why it was picked, its score breakdown and a Copy button.
- **Levels stay plain (T857–T868).** Frontend boxes show `Lv. 4` as text in the existing box style, with no ceiling. Backend boxes show `Sealed` as text once their behaviors pass and the owner confirms; sealed boxes leave the roulette and random agents can't "refactor for fun" (T867). Visual health bars and a heat map coloring the top-level map (T846–T847) are stretch goals.
- Good looks like: rolling is quick and decisive, and the card makes the reason for the pick obvious.

**Backend:**

- **Priority score.** Importance (Hero, Core or Sidequest; T869) times rubric weight from 0.5 times hunger (how low its level is) plus bounty value. Boxes on the narration line become Hero automatically once 1.0 exists.
- **Eligibility.** Never roll a sealed box, a box someone has locked, or a taste-locked box for visual work (T849).
- **Level counting.** A level goes up when a reviewed change to that box is merged, and the merge commit is tagged `level/<path>/<n>`. Tagging the merge rather than the reviewed branch commit survives squash and rebase merges, which 0.9 depends on. For frontend boxes only changes the reviewer marks as visible count, so typo fixes don't farm levels.
- **Who rolls what (T874).** Open-ended frontend rolls go to the owner. Others get them only into a sandbox, once 0.7 exists.

**Agent prompts:** templates for quick-hit and open-ended tasks that include the box, its behaviors, its goals and the instruction to audit, find the weakest point and improve it (T845).

**Plain UI: catch me up (T1351, kept at T1375).** A button that summarises the last stretch of the kill feed and git history into four bullets, for when someone steps away.

**Done when:** ten rolls on the study app never pick a sealed or locked box and favor hungry Hero boxes; each roll card shows its score breakdown; catch-me-up after 20 minutes away is accurate in the owner's judgment.

**Risks and cuts:** a badly tuned score sends agents to the wrong places. Showing the breakdown on every card makes bad weights easy to spot. If the card runs long, ship the roulette as a plain list of the top three picks with their scores.

**Sources:** T824–T874, T1351, T1375, T1426–T1470.

#### 0.6 in depth

**Build order.**

1. **Day 1–2, scoring and eligibility.** Write the score as a small pure function with tests, so it can be tuned without touching anything else. Start simple: `importance (Hero 3, Core 2, Sidequest 1) × rubric weight of the box's category × hunger (1 / (level + 1)) + bounty bonus`. Every term is shown on the roll card.
2. **Day 2, level counting.** On merge of a reviewed branch: increment the box's level, tag the merge commit and record it in `levels.json`. Backend boxes count toward their ceiling instead and seal when their behaviors pass and the owner confirms.
3. **Day 2–5, the Taste Boss.** The roll button and card, then plain level text on boxes. Health bars and the heat map only if time remains. The roll should take under a second and feel decisive: one clear result, not a list.
4. **Day 5, catch me up.** A copy-prompt button, not a built-in summarizer: it gathers the last stretch of `events.jsonl` and `git log` into a prompt that asks for four bullets. By the Plaintext Test, the only part worth building is the gathering.

**Why backend has a ceiling and frontend doesn't.** This was the owner's sharpest insight in the brainstorm (T857, T863). With cheap agent labor, the danger isn't too little work but too much: agents "improving" a working backend until it breaks. A sealed backend box is off-limits to random improvement until someone edits its behaviors. A frontend box can always get better, because polish is what judges feel, but every frontend level still has to pass the red team.

**Who may roll what (T874).** Anyone can roll Quick Hits anywhere and Open-ended backend work. Open-ended frontend work is the owner's, or goes into a sandbox (once 0.7 exists) where the owner can take the good part and discard the rest. Taste-locked boxes only offer logic work to non-owners (T849).

**Draft: open-ended roll.**

```text
[hos:screen]
Open-ended improvement. Current level: 2. Why this was picked:
Hero (on the demo path), Design is 30% of the rubric, low level.

Audit this part against its behaviors, the goals that touch it and
AGENTS.md. Find its single biggest weakness for a judge seeing it for
the first time. Improve that one thing well. Don't spread thin.
When done, the red team reviews; a pass raises the level.
```

**Edge cases.**

- Nothing is eligible: the button says why ("everything is sealed, locked or taste-locked") instead of rolling nothing.
- One box keeps winning: hunger falls as its level rises, so it naturally drops; if it still dominates, the breakdown shows which weight to adjust.
- A box climbs many levels without getting better: the level text and roll history make that visible, and the owner decides whether to rethink it (T847).

**Test script.** Set importance and rubric weights on the study app, then roll ten times and record each pick with its breakdown. Lock one box and seal another and confirm neither appears. Step away for 20 minutes during real work and judge the catch-me-up summary.

### 0.7 Knobs

**After this phase:** zooming all the way into a component shows it running on its own with sliders for its real values, and when it looks right one click copies a prompt with the exact numbers.

**Taste Boss: sandboxes with Vibe Knobs (T183–T308).**

- **The sandbox (T286–T308).** At the deepest zoom, a UI box shows its component running alone in a frame, served by the project's own dev server so it has the real fonts and styles.
- **The knobs.** Dials, switches, color swatches and text fields for the component's tunable values (T194, T216). Changes apply live.
- **Before and after (T280, T289–T292).** The current version sits next to the tweaked one.
- **Apply.** Copies a prompt like "Update SubmitButton: duration 300ms → 140ms, background #222 → #18181b" (T292). The knobs never edit code themselves (T259–T270).
- Good looks like: dragging feels instant, the difference is obvious, and the controls feel like hardware.

**Backend:**

- **Sandbox convention.** Every UI box exports a default config object and a standalone preview (T300–T304). The project's `AGENTS.md` requires it, and a small check script reports boxes that are missing one (T304).
- **Sandbox serving.** The page frames the preview from whichever laptop is running it on the local network (T1509), and sends knob values to it with in-page messages. A sandbox registry in `.canvas/data/sandboxes.json` records which laptop and port serves each box. The project template's dev-server settings listen on the network and accept the team's hostnames (Vite and webpack refuse both by default), and the `Preview` convention includes the message listener that applies knob values.
- **Backend test runner (T380–T399).** For backend boxes: a saved test input, the knobs (for example temperature or timeout), a Fire button, and a record of output, latency and cost. Fault knobs like "simulate an outage" or "add 4 seconds of delay" are a stretch (T392).

**Agent prompts:** Apply these values (above), and a prompt that adds the sandbox export to a box that doesn't have one.

**The test bench is part of the boss, not a second one.** Backend boxes reuse the same knob component and before/after layout, with a saved input instead of a rendered component and text output instead of a picture (T397–T399). Fire sends the input to the app's own test endpoint; that is the app calling its model, not HackathonOS running an agent, so it doesn't break rule 3.

**Done when:** three components of the study app have working knobs; the Apply prompt changes the code to the exact values three times out of three; the test bench fires a real model call and shows latency.

**Risks and cuts:** framing another laptop's dev server can hit firewall or cross-origin problems, so test that on day one. If the boss runs long, ship sandboxes and Apply without the before/after split.

**Sources:** T183–T308, T380–T403, T1509.

#### 0.7 in depth

**Build order.**

1. **Day 1, the convention.** Write the sandbox rule into the project template's `AGENTS.md`: every UI box exports `defaultConfig` (a plain object of tunable values with a short comment on each giving its safe range) and a `Preview` that renders the component alone with that config and listens for knob messages. Add a check script that lists UI boxes missing either. This is the 95%-of-the-time rule from T304; the check catches the other 5%.
2. **Day 1–2, serving.** The app's dev server exposes `/__sandbox/<box path>` (T308), which renders the box's `Preview` with values read from the URL or from in-page messages. The HackathonOS page frames that route from whichever laptop is running it.
3. **Day 2, the test runner.** Saved inputs per backend box live in `.canvas/data/bench/<path>.json`. Fire sends the input with the chosen knob values to a small endpoint the box exposes for testing, and records output, latency and, where known, cost.
4. **Day 2–5, the Taste Boss.** Knob controls first, generated from `defaultConfig`: numbers become dials or sliders using the commented range, colors become swatches, booleans become switches, short strings become text fields. Then before/after. Then Apply.
5. **Day 5, test bench.** The same knob component pointed at a backend box's saved input.

**Why knobs never edit code.** The brainstorm went back and forth on this (T245–T270). Writing directly into source files needs fragile line tracking, and agents may restructure the file a minute later. Knobs are a fast way to find the values you want; an agent then makes the change properly, in context, and the red team checks it. The cost is one prompt per accepted tweak, which is cheap (T253).

**Draft: Apply these values.**

```text
[hos:voice/submit]
Change these values in the Submit button's defaultConfig, exactly:
- duration: 300 → 140
- background: #222222 → #18181b
- pressScale: 0.98 → 0.96
Change nothing else. Check the sandbox still renders, then report.
```

**Draft: add a sandbox.** "This box has no sandbox. Add `defaultConfig` with every value a designer might want to tune, each with a one-line comment giving a safe range, and a `Preview` that renders the component alone with realistic sample data. Don't change how the component behaves in the app."

**Edge cases.**

- A component needs data from its parent to render: the `Preview` provides realistic sample data, which also becomes the start of its demo preset in 1.0.
- A knob range is wrong and breaks the layout at one end: the agent's comment was wrong; fix the comment, because the next agent will read it.
- The laptop serving a sandbox sleeps: the frame shows "Jeremy's laptop is offline" rather than a blank box.
- Backend fault knobs (simulate outage, add delay) are a stretch from T392. They need the box's code to cooperate, so they belong in the box's test endpoint, never in production paths.

**Test script.** Add sandboxes to three study-app components. Tune each with knobs, Apply, and check the code holds the exact numbers. Frame a sandbox served by Gretzky's laptop on the owner's screen. Fire the quiz box's test input with two different temperature values and compare.

### 0.8 Ghosts

**After this phase:** wild ideas sprout straight off the boxes they would change, several competing versions can be tried at once, and choosing one is a single click.

**Taste Boss: ghost sprouts on the map (T1182–T1203).**

- There is one map, not separate maps for ideas and goals (T1095, T1182). An idea is a **sprout**: a translucent box budding off the box it would change, or floating in the margin if it has no home yet (T1194–T1196). Sprouts are a different kind from planned `ghost` boxes, which are real parts of the app not built yet, so they get their own look.
- **The boss includes the seed card and its leash dial**, since starting a sprout is part of the same interaction. Mutating a winner into a new generation is a stretch.
- **Graduate** turns a ghost solid and makes it a real child box. **Compost** shrinks losers into small tombstone dots that point to the graveyard (T1201).
- A single key hides every sprout for when you only want reality (T1202). Planned ghost boxes stay visible.
- Good looks like: a busy brainstorm never makes the real app hard to read.

**Backend:**

- **Prototype isolation.** Each competing prototype gets its own worktree, branch and local preview port, so three variants can run at once (T1200). Composting removes its worktree and branch; graduating merges it.
- **Limits.** At most three live prototypes per box. The 0.3 hygiene list shows any leftovers.
- **Graveyard store (T965, T1072).** Every composted idea and dropped feature with a one-line reason.

**Agent prompts:**

- **Seed cards with a leash (T1060–T1068).** Tight refines the idea safely, loose pushes it somewhere new while keeping the intent, feral builds three different prototypes in isolation. Each pass increases the seed's generation number (T1061).
- **The graveyard reaches agents.** Graveyard reasons are compiled into `AGENTS.md` so no agent resurrects a dead idea at 3 AM (T965).

**Plain UI: side-by-side compare.** Two or three prototype sandboxes next to each other, reusing the 0.7 sandbox frame (T1069–T1072).

**Done when:** a feral seed on the study app produces three running prototypes on one laptop, all viewable from the owner's screen over the network; composting removes the worktree and keeps the branch under `graveyard/`; graduating merges the winner and the box goes solid.

**Risks and cuts:** worktrees pile up fast. Keep the cap and let the hygiene list nag. If the sprout visuals run long, show ghosts as a list attached to the box.

**Sources:** T1050–T1203, T965, S1.

#### 0.8 in depth

**Build order.**

1. **Day 1–2, isolation.** A `hos sprout <path> <n>` command, run on one laptop, creates `n` worktrees from current main, each on a branch named `sprout/<path>/<gen><letter>`, copies the project's `.env` into each, installs dependencies, picks a free port per worktree, registers the sandboxes, and reports the disk and install time it used. `hos compost <sprout>` removes the worktree, renames the branch to `graveyard/...` (kept until the end of the event, so composting is reversible) and writes a graveyard line with the given reason. `hos graduate <sprout>` pushes the branch, merges it through the team's normal review and merge path, removes the worktree, turns the sprout into a solid box and composts its siblings.
2. **Day 2, graveyard into rules.** The rules compiler gains a "Don't revive" section listing graveyard entries.
3. **Day 2–5, the Taste Boss.** Ghost styling first, extending the 0.1 ghost state. Then budding: ghosts sit on a short stem off their parent box. Then graduate and compost transitions. Then the hide-all key.
4. **Day 5, compare.** Two or three sandbox frames side by side, using 0.7 unchanged.

**Seeds and the leash (T1060–T1068).** A seed is a short idea card dropped on a box or in the margin. Before copying its prompt, someone sets the leash:

- **Tight** keeps the box's structure and refines toward the idea. One branch.
- **Loose** may restructure the inside of the box but keeps its connections and behaviors. One branch.
- **Feral** builds three different takes in isolation. Three branches, each a ghost.

The owner picks winners. Generations count passes: a feral seed starts at Gen 1 with A, B and C; mutating B starts Gen 2 from B (T1061, T1071).

**Draft: feral prompt (one per variant).**

```text
[hos:screen/sprout-1B]
You are one of three agents trying different takes on the same idea.
Don't look at the others. Work only in this worktree.

IDEA: "<seed text>"
PART: Screen (note: shows one quiz question and the answer field)
Your take must be clearly different from an obvious implementation.
Keep its connections and behaviors working.
Finish with a working sandbox. Report with hos as usual.
```

**Who seeds what.** Anyone can drop seeds; that's the point of moving brainstorming off the owner (T824). Only the owner graduates seeds on top-level boxes or on taste-locked boxes. On other boxes, the box's owner can graduate.

**Edge cases.**

- A ghost's branch falls far behind main while it waits: graduating first rebases it; if that fails, the needs-you list says so and the ghost stays a ghost.
- Someone composts the only working version: its branch is kept as `graveyard/...` until the end of the event, so it can be restored.
- Two laptops each start dev servers on the same port: `hos sprout` picks free ports per laptop and records them in the sandbox registry.

**Test script.** Drop a feral seed on the study app's screen box; run the three variants on Jeremy's laptop; compare them side by side from the owner's screen; graduate one and confirm the other two worktrees are gone, their branches moved under `graveyard/`, and the graveyard has two new lines; check `AGENTS.md` now lists them under "Don't revive."

### 0.9 Time machine

**After this phase:** you can scrub any component back through its past levels live, compare them, and bring an old look back without losing new logic.

**Taste Boss: live level scrubbing (T1384–T1395).**

- A hidden developer drawer in the running app (T1391) and in the sandbox: drag a slider across a component's levels and watch each one render.
- **Implementation change.** The brainstorm suggested keeping files like `Mic.lv1.tsx` side by side (T1391). That clutters the repo (S12), and Vercel previews are out (S9). Instead each level is the tagged merge commit from 0.6, and the scrubber shows a local build of that commit in the sandbox frame.
- Mixing levels of different components in one live app (T1394) is a stretch, because each mix needs its own build.
- Good looks like: scrubbing feels like a video timeline, and showing it to judges is a real flex (T1395).

**Backend:** a builder that checks out a level's commit in a temporary worktree, builds the component's sandbox, caches the result and serves it on the local network. Levels that no longer build show as a broken frame rather than disappearing.

**Agent prompts: restore a level (T1354).** "Keep the logic from level 7, bring the look back to level 5."

**Plain UI: table display screen (T1510).** A read-only view for a spare monitor or tablet in the middle of the table: the map, the kill feed and the fuel bar.

**Done when:** five levels of one study-app component scrub smoothly, each loading within three seconds once cached; the restore prompt brings back an old look without losing new logic two times out of three; the table screen runs for an hour without slowing down.

**Risks and cuts:** old levels may not build against today's data shapes. Show those honestly instead of hiding them. If scrubbing runs long, ship a static filmstrip of screenshots per level (T1353).

**Sources:** T1353–T1395, T1510, S9, S12.

#### 0.9 in depth

**Build order.**

1. **Day 1–2, the builder.** `hos level-build <path> <level>` looks up the commit in `levels.json`, creates a temporary worktree there, installs dependencies from a shared cache, builds only what the sandbox route needs, and serves it on a free port. Results are cached by commit hash, so each level builds once. Old worktrees are cleaned after the event or when the cache passes a size limit.
2. **Day 2, warm-up.** A person can run `hos level-build --all` on their own laptop to prepare every level in advance, so scrubbing later is instant. The server never tells a laptop to build anything; it only asks.
3. **Day 2–5, the Taste Boss.** The scrubber is a horizontal track of level marks under the sandbox, with the current production level highlighted. Dragging swaps the frame. Holding a modifier key shows two levels side by side. In the running app, a hidden drawer opened by a key combination (T1391) lists boxes that have levels and opens the same scrubber.
4. **Day 5, table display.** A read-only page that shows the map at top zoom, the kill feed and the fuel bar, sized for a spare monitor or tablet, with no controls to bump by accident.

**Why commits instead of files.** The brainstorm's version kept `Mic.lv1.tsx` through `Mic.lv7.tsx` side by side behind a wrapper (T1391). It made mixing easy but filled the repo with near-copies that drift from today's data shapes (S12). The plan's version keeps the repo clean and relies on Git history, which already holds every level. The price is build time and losing easy live mixing, which becomes a stretch goal.

**Draft: restore a level.**

```text
[hos:voice/waveform]
Bring back the look of level 5 (commit <hash>) while keeping everything
level 7 does. Compare the two with git diff <hash5> HEAD -- <files>.
Take styling, layout and motion from level 5; keep logic, data handling
and fixes from level 7. If something can't be separated cleanly, ask
with hos need instead of guessing.
```

**Edge cases.**

- A level doesn't build anymore (a dependency changed, a shared shape changed): show a broken frame with the build error's first line. Hiding it would make history look tidier than it was.
- A level needs data the current app no longer provides: the sandbox's sample data from that commit is used, since it was checked in with it.
- A teammate scrubs to an old level and forgets: the scrubber only changes what that person sees; production never changes without a graduate or an agent's commit.

**Test script.** Give one study-app component five levels through real review passes. Scrub through all five and time each load after the first build. Restore level 2's look on top of level 5 and check the logic survived, three times. Leave the table display running for an hour beside real work and watch memory in the browser's task manager.

### 1.0 Showtime

**After this phase:** the team can rehearse the exact demo, reset the app to any demo moment in one click, produce a submission draft from what already happened, and start the next hackathon from a template.

**Taste Boss: the narration line with its stops and script cards (T882–T925).** Rehearse mode, the stopwatch and the red alarm reuse the camera, card and stale styles that already exist, so they are plain work here.

- **Loose pins, then a line (T888–T895).** Before roughly half the app works, narration is three or four floating beats with no wires. After that, the owner draws a glowing line through the map from box to box, with numbered stops.
- **Script cards.** Each stop has what to say, what to click and a timestamp against the three-minute limit (T895).
- **Effects.** Boxes on the line become Hero priority in the roulette (T899). If a box on the line breaks or gets locked near demo time, the line turns red at that stop (T900).
- **Rehearse (T901).** Arrow keys move the camera from stop to stop, showing the script and the live sandbox, with a stopwatch.
- Good looks like: the line reads clearly over the whole map, and rehearsal feels like a teleprompter.

**Backend:**

- **Demo presets (T917–T923).** Each sandbox on the line can save a "golden state" with realistic data, so rehearsing stop three doesn't need logging in and clicking through stops one and two.
- **Seed demo state (T925, both chosen at T933).** A script that puts the real app into the state of any stop for the live judging run.
- **Reusable template (T7).** A command that starts a new hackathon repo with HackathonOS, the rules and an empty map, so it works for any event.

**Agent prompts:**

- **Devpost recorder (T1313–T1314, kept at T1334).** Compiles a submission draft from the goals, the graveyard (the "challenges" section), the narration script and the kill feed into `.canvas/submission/`.
- **Mock hackathon.** A compressed dress rehearsal: about six hours, a fresh idea, all three people, every phase in use.

**Plain UI:** rehearse stepping with arrow keys and the existing fly-to, a plain-text stopwatch, and red stops using the existing stale style. The venue fallback key is a stretch.

**Done when:** the mock hackathon is finished end to end; the three-minute path rehearses smoothly using presets; the Devpost draft needs less than 15 minutes of editing; a new repo from the template works in under five minutes.

**Risks and cuts:** narration only matters once half the app works (T882–T895), so it's fine to build this phase last. If rehearse mode runs long, ship the line and script cards and rehearse by clicking stops.

**Sources:** T882–T933, T1305–T1314, T1334, T7.

#### 1.0 in depth

**Build order.**

1. **Day 1–2, presets and seeding.** A preset is the sandbox's sample data plus knob values plus, for backend boxes, a recorded response. `hos preset save <path> <name>` stores it under `.canvas/data/presets/`. The seed script reads the narration stops and calls a small seeding endpoint in the app that loads each stop's state, so the live app can jump to any stop.
2. **Day 2, recorder.** A copy-prompt that gathers goals, the graveyard, the narration script and the event log and asks for a Devpost draft with the usual sections: what it does, how it was built, challenges, accomplishments, what's next. Challenges come from the graveyard and from red-team failures that took more than one round, because those are the honest stories.
3. **Day 2–3, template.** `hos new <folder>` creates a repo with `server.js`, the UI, an empty `.canvas/data/`, the rules compiler's `AGENTS.md` skeleton, the red-team file and roadmap-free defaults.
4. **Day 2–5, the Taste Boss.** Pins first, then the line and stops, then script cards, then rehearse mode with its stopwatch, then the broken-track alarm.
5. **Day 6, the mock hackathon.**

**The 50% rule (T882–T895).** Narration has two modes on purpose. Before about half the app works, any detailed script describes features that may not survive, so narration is just a few floating beats like "the hook" and "the magic moment." After that, the owner draws the line through real boxes and writes stops. The line then steers the rest of the event: Hero priority in the roulette, red alarms when a stop breaks, and the shortlist of presets to perfect.

**Rehearse mode.** Arrow keys step through stops. At each stop the camera flies to the box, its sandbox loads the stop's preset, and the script card shows what to say and do with a target time. A stopwatch runs; going over a stop's time turns its card amber. Practising the hardest stop ten times in a row should take minutes, not an hour of clicking through login and setup (T921).

**The venue fallback (T923).** If the venue network fails during judging, a key switches the current stop's backend box to replay its preset's recorded response. Use this only as a parachute, and say so if a judge asks.

**The mock hackathon.** About six hours, on an idea none of the three has seen, picked by someone else if possible. All three people, every phase in use: Hour 0 flow, red team, Behaviors, goals, roulette, knobs, ghosts, levels and narration. Afterwards, write down every moment of waiting, confusion or silly manual copying. That list is the last input before the real event and is worth more than any feature on the cut list.

**Edge cases.**

- A stop's box is renamed or graduated into a different box: the line follows the box's id, not its title.
- A judge asks to see something off the line: the map is right there, and fly-to works from any box.
- The template is used for a hackathon with different rules: rubric and bounties are per event, so they start empty.

**Test script.** Draw a narration line through the study app, save presets on each stop, rehearse the full path three times with the stopwatch, and seed the live app to stop three. Generate the Devpost draft and time the edit. Create a new repo from the template on Gretzky's laptop and get to a drawn map within five minutes.

---

## 7. What's cut, and why

| Cut | Why | Source |
|---|---|---|
| Scope guillotine ("demo survival mode") | Owner: not much purpose | T1316, T1335 |
| Schema-drift wires | Owner: a non-problem | T1308, T1333 |
| Oversized-file alarms | Owner: meh | T1356, T1377 |
| Venue simulator (projector, noise, bad Wi-Fi) | Owner: no | T1359, T1378 |
| Old-repo code transplant | Plain sentence to an agent does it | T1423, T1450 |
| Inspiration drops | Same; like a "talk to your PDF" button | T1429, T1452 |
| Fake demo data button | A plain prompt | T1432, T1453 |
| Judge Q&A deck | A plain prompt | T1435, T1454 |
| Separate idea and goal maps | Merged into one map plus a goals rail | T1095, T1182, T1223 |
| Hard-block hygiene ("bouncer mode") | Visual only | T790, T798 |
| T3 Code as mascot or integration | Own brand; pure meat proxy | T617, S8 |
| Harness log readers and T3 replies | Agents report themselves | S8 |
| Cloud hosting and Vercel previews | Same table, local network | S9 |
| Versioned component files | Repo clutter; levels are commits instead | S12 |
| Agent status over MCP | A shell command works in every harness for zero baseline tokens | T728 |

The separate harness log viewer the owner wants to build someday (T156) is a different project and stays in the backlog.

## 8. Open questions

- **Does Antigravity cooperate?** It needs to read `AGENTS.md` and run `hos` without asking permission each time. Test this on Gretzky's laptop at the start of 0.2; the whole self-reporting design depends on it.
- **New Hacks rules.** Many hackathons ban code written before the event. HackathonOS is a tool, which is usually fine, but a pre-built starter or slice template might not be. Check the rules before relying on one.
- **Which laptop serves?** The owner's laptop is the natural server. If it sleeps or its battery dies, everyone loses the map. A keep-awake setting and a second laptop that can take over from `.canvas/data/` in Git are cheap insurance.
- **Budget for reviews.** A red-team pass on every change could drain Gretzky's $20 quickly. The trial run should measure what a review actually costs.

## 9. The trial run after 0.4

Don't wait for the mock hackathon in 1.0 to learn what's wrong. Once 0.4 is done, the three of you run a three-to-four-hour mini hackathon on a toy idea using only what exists: the map, the slice, live status, the red team and Behaviors. Write down every moment someone was confused, waiting or copying something by hand that felt silly. Those notes reorder and reshape 0.5 to 1.0 more reliably than any plan can.

## 10. The 30-day schedule

This assumes New Hacks lands around 15 January 2027, about 30 days from the start of planning (T7). Check the real date and shift the whole block; the order matters more than the days. The holidays fall inside this window, so the schedule leaves slack rather than packing every day.

| Dates | Work | Notes |
|---|---|---|
| 17–21 Dec | **0.1 Face** | Plumbing and network on day 1, identity over days 2–4, prompts on day 5 |
| 22–28 Dec | **0.2 Dive** | Antigravity test first. Holiday week, so seven days for five days of work |
| 29 Dec – 4 Jan | **0.3 War room** | Measure red-team cost early; it decides how reviews are routed |
| 5–9 Jan | **0.4 Laws** | End of the hackathon kit |
| 10 Jan | **Trial run** | Three to four hours, toy idea, all three people (section 9). It is the last task of 0.4 |
| 11–13 Jan | **Fix the trial notes** | Only fixes and cuts. No new features |
| 14 Jan | **Freeze** | Tag the version you'll use, rehearse Hour 0, charge everything |
| ~15 Jan | **New Hacks** | Run the event with 0.4 (section 11) |
| After the event | **Retro, then 0.5 to 1.0** | Roughly one phase a week, reordered by what the event taught |

**Rules for the schedule.**

- **Two lanes inside each phase.** What the event needs is mostly backend and prompts: `hos`, claims, the rules compiler, the red team and the behavior store. Do that **kit lane** first in every phase. The Taste Boss is the **boss lane** and may slip. A boss that isn't done by its phase's last date is skipped for the event and finished afterwards; the event can run on the v0 look, double-click zoom, labels instead of cursors and plain-text behaviors.
- **Buffer.** 11–13 January is the buffer for the whole pre-event block. If a kit lane runs late, it eats the buffer before anything else moves.
- **A phase isn't done until its "done when" checks pass.** If a phase runs over, cut its Taste Boss down to the fallback named in its risks section, rather than letting the next phase start on a shaky base.
- **The freeze is real.** On 14 January, stop changing HackathonOS. A tool that changed the night before is a tool nobody trusts at Hour 3.
- **The other 18 agents keep doing their jobs.** The owner's applications, portfolio and submissions stay with the existing agent setup (T7). HackathonOS work doesn't borrow their attention.
- **Burnout check.** Every phase mixes one visual piece with backend and prompt work on purpose (S10). If a week feels like a grind anyway, swap the order of two later phases rather than pushing through; the dependencies in section 5 say which swaps are safe.

## 11. Running New Hacks with HackathonOS

A runbook for the event itself, using only what 0.4 provides. Times are hours from the start of hacking. It assumes a 36-hour event, as the brainstorm did; scale the times if New Hacks is shorter.

### Before the start

- **Laptops.** All three charged, chargers packed, the phone hotspot tested with all three laptops connected at once. The owner's laptop set not to sleep while plugged in.
- **Repo.** An empty repository with HackathonOS installed, the stack decided long before (S1) and the red-team file in place. If the event bans pre-written project code, keep the starter to tooling only and check with organizers.
- **Accounts.** Each harness signed in and tested with a "hello, run `hos report`" prompt on its own laptop.
- **Inputs ready to paste.** The judging rubric and the sponsor prize list, once the event publishes them, so Hour 0 doesn't wait on finding them.

### Hour 0 to 1: frame and slice

- **0:00–0:10, talk.** The three of you talk through ideas out loud. The owner decides. This is the conversation, not a document (S1).
- **0:10–0:20, map.** The owner types the idea into Dump idea and pastes the prompt into their agent; boxes appear. The owner edits titles and notes, deletes what's wrong, adds what's missing, and connects boxes. Meanwhile Gretzky starts on the riskiest unknown that doesn't need the frame: a sponsor API that might not work, or a model call that might be too slow. Jeremy sets up keys, the database and the dev server.
- **0:20–0:25, behaviors.** The owner writes the two or three behaviors that define the slice's path. Short, in the V1 format.
- **0:25–0:30, slice.** The owner traces the slice and copies the Build slice prompt into their best agent.
- **0:30–1:00, slice builds.** While it builds, the owner refines notes on the non-slice boxes, because notes are how the owner's intent reaches every later agent. Gretzky and Jeremy review the boxes and ask questions now, while answers are cheap.
- **~1:00, open.** When the slice runs and the owner has checked it, Sync Rules, then Open to team.

The whole point is that minute 60 now looks like minute 180 used to: a working frame, rules in place and two people ready to build (T824).

### Hour 1 to 12: build out

- **Claiming.** Jeremy and Gretzky claim boxes and copy their prompts. Jeremy can run several agents at once, each on its own box, and his cursors show on everyone's map. A sensible cap is three active agents per person; more than that and the needs-you list outruns the owner.
- **The owner's loop.** Watch the needs-you list. Answer questions about the line quickly; that's the only thing only the owner can do. Spend the rest of the time on the boxes that carry taste: the main screen, the first impression, the slice's polish.
- **Reviews.** Every finished box goes through the red team on whichever laptop finished it. A pass merges quietly. A double failure lands with the owner.
- **Behaviors grow.** Gretzky turns edge cases into new behaviors and copies them to agents.
- **Every two hours, a demo check.** Everyone stops, the owner clicks through the app from the start, and whatever breaks becomes the next priority (T812).

### Hour 12 to 24: deepen

- **Sleep in shifts.** Agents keep working while people sleep, but someone has to read the needs-you list. Agree shifts before Hour 12, not at Hour 20.
- **Handoffs.** When anyone's fuel runs low, their agents leave handoff notes and release claims, and the person with fuel picks them up.
- **Hygiene.** At each demo check, each person glances at their hygiene row and sweeps.
- **Cut early.** Around Hour 18, the owner looks at every box that isn't solid and decides which will never make the demo. Composting them now is cheaper than abandoning them at Hour 32.

### Hour 24 to 36: demo and submit

- **Hour ~24, the demo path.** Even without narration tools, write the demo path as a plain behavior-like list of stops and paste it into `AGENTS.md` as the priority. Boxes on it get the remaining effort.
- **Hour ~30, polish only on the path.** No new boxes. Red team stays on.
- **Hour ~33, rehearse.** Three full run-throughs of the demo with a timer. Fix only what breaks in rehearsal.
- **Hour ~34, submission.** Gretzky owns the Devpost draft, written with an agent from the event log, the cut boxes and the demo path. The owner reads it once.
- **Hour ~35, freeze.** Tag the commit you'll demo. Nothing merges after this.

### After the event

Run a 30-minute retro the next day, while it's fresh. Three questions: when did someone wait, when was someone confused, and what did someone copy by hand that felt silly? The answers reorder 0.5 to 1.0.

## 12. Working agreements at the table

The tool only works if the three of you use it the same way. These agreements are short on purpose; read them aloud at the start of the trial run and the event.

1. **The map is the source of truth for structure.** If a box isn't on the map, nobody builds it. If you think it should exist, add it as a ghost and tell the owner.
2. **Claim before you start.** Every agent claims its box. Every person checks the box isn't claimed before copying a prompt from it.
3. **The owner's line is the owner's.** Top boxes, connections and shared shapes change only with the owner's yes. Ask through the needs-you list, or out loud if it's urgent; you're at the same table (T1494).
4. **Talk first, then click.** When something is unclear, ask the person next to you. The tool is for what you can't see by turning your head: what agents are doing, what's stale, what's waiting (T1504–T1507).
5. **Red team or it didn't happen.** Nothing merges without a review pass, including the owner's changes. Skipping the pre-push hook is for real emergencies only, and you say so out loud.
6. **Report honestly.** A box marked done that isn't done costs everyone more than one marked stuck.
7. **Clean as you go.** Sweep your hygiene row at each demo check.
8. **No hard locks, no gatekeeping.** Locks are warnings; override them knowingly and say so out loud.

## 13. When things go wrong

A list of the likely failures, what you'll see, and what to do. Most of them have already shown up somewhere in the plan; this puts them in one place for 3 AM.

| Failure | What you see | What to do |
|---|---|---|
| Server laptop sleeps or dies | Every page shows "server unreachable" | Wake or replace it. Any laptop can start the server from the latest `hos export` snapshot (section 4.5). Agents keep working; reports queue in the outbox, but new claims wait until the server is back |
| Hotspot drops | Same as above, plus agents can't reach their model providers | Reconnect. If the venue network works and doesn't block laptops from each other, use it as a backup |
| An agent stops reporting | Its box turns stale after 10 minutes, its cursor stops | Check the chat. If it crashed, release the claim (it releases itself at 30 minutes) and restart from a handoff note or from scratch |
| An agent ignores `AGENTS.md` | Changes appear without claims or reports | Paste the rules reminder line again. If it keeps happening in one harness, put the full protocol in that person's prompt footer |
| Red team fails everything | Needs-you list fills with double failures | Check the most common reason. Usually one rule is too strict or `AGENTS.md` is out of date; fix the rule, not the agents |
| Red team passes bad work | Bugs reach main | Add the missed case to the red-team checklist immediately, with the example |
| A shared shape changed without approval | Several boxes break at once | Revert that commit first, discuss second. Then add the shape to the box's `shared` flag so the red team guards it |
| The map is wrong about the code | Boxes say solid but the feature is broken | The map is a plan, not a test. Mark the box building and roll a quick hit on it |
| Someone's budget runs out | Their fuel shows out | Their agents leave handoff notes and release claims; the others pick them up |
| Merge conflicts pile up | Agents spend time resolving conflicts | Two agents are in the same files. Check box file ownership; split the box or serialise the work |
| Too many ghosts (from 0.8) | The map is hard to read | Hide ghosts with the hotkey; compost anything older than two demo checks |
| The owner becomes the bottleneck | Needs-you list keeps growing | Answer only line questions; for everything else, say "your call" and let the box owner decide |

## 14. Glossary

The brainstorm used many nicknames. One name per idea keeps prompts and code consistent, which the brainstorm itself pointed out (T966).

- **Box.** One part of the app on the map. Has children, a note, files, a status and maybe an owner. Not a "node," "block" or "card" in prompts or code.
- **Ghost, building, solid, stale.** Box statuses. Ghost is planned or proposed, building is being worked on, solid is done and reviewed, stale means claimed with no recent report.
- **Path.** A box's readable name built from its parents, like `voice/waveform`. What agents type.
- **Slice.** The thin path through the app the owner builds first, so teammates copy its structure and look (S1).
- **The owner's line.** Top-level boxes, connections and shared data shapes. The owner decides these (S1).
- **Claim.** An agent saying "I'm working on this box." Shows as a cursor and a lock.
- **Lock.** A soft warning on a claimed box: red while editing, amber in review, a tag when your laptop is behind main. Never a hard block (T733).
- **Report.** One line from an agent about what it just did, sent with `hos report`.
- **Needs you.** The owner's list of things only the owner can decide or check.
- **`hos`.** The command agents run to talk to HackathonOS.
- **Meat proxy.** A person copying a prompt from HackathonOS into their own harness. HackathonOS never runs an agent itself (T645).
- **Taste Boss.** The one major UI piece in a phase that needs the owner's eye (S7).
- **Red team.** The reviewer agent that checks every change before it merges (S4).
- **Behavior.** A short V1-format rule about how part of the app acts, with `@` references to boxes (T587).
- **Pill.** The clickable rendering of an `@` reference.
- **Kill feed.** The live list of events in a corner of the map (T1351).
- **Fuel.** A person's rough remaining model budget, set by hand.
- **Handoff note.** A short state summary an agent leaves so another can continue (T1305, called a "baton" in the brainstorm).
- **Goal.** A target from the goals rail. Few, slow, owner-owned (T1140).
- **Blast radius.** The boxes a goal would change directly or knock into (T1233).
- **Rubric and bounties.** The official judging weights and sponsor prizes for this event.
- **Level.** How many reviewed improvements a frontend box has had. Each is a commit.
- **Sealed.** A backend box that reached its ceiling and is off-limits to random improvement (T867).
- **Roulette.** The roll button that picks the most useful next task (T843).
- **Quick Hit, Open-ended.** The two kinds of rolled task (T870).
- **Sandbox.** A component or backend piece running alone at the deepest zoom (T286).
- **Knob.** A control for a tunable value in a sandbox. Knobs never edit code; Apply copies a prompt (T270).
- **Seed.** A short idea card that starts ghosts (T1061).
- **Leash.** How far a seed may stray: tight, loose or feral (T1065).
- **Graduate, compost.** Choosing a ghost to keep, or discarding it with a reason (T1070–T1072).
- **Graveyard.** The list of composted ideas and dropped features, compiled into rules so agents don't revive them (T965).
- **Narration line.** The demo path drawn across the map (T888).
- **Preset.** A saved golden state for a sandbox, used in rehearsal and seeding (T919).

## 15. Why the big decisions went the way they did

The brainstorm wandered, as good brainstorms do. This section traces each major decision from where it started to where it landed, so a future reader, or a future agent, doesn't reopen a settled question without knowing why it was settled.

**From tickets to a map.** The first idea was a pipeline: the owner writes short epics, Gretzky compiles them into exact task files, Jeremy's agents execute them (T53–T119). The owner rejected it as too rigid and asked to brainstorm instead (T133). The map came from the owner's own picture of zooming into Gemini: chat, sidebar and billing, then microphone and streaming, then submit, then its animation (T133). Its strength is that everyone works at their own zoom level and every agent inherits context from the boxes above it (T145–T146, T171).

**From a T3 Code fork to its own tool.** The owner first wanted a fork of T3 Code, because T3 already drives several harnesses and handles worktrees (T156–T171). Then quota worries surfaced: Antigravity through T3 reportedly uses far more quota, and Claude Code through wrappers carried extra overhead (T609, T625–T627). That led to the meat proxy: HackathonOS builds prompts, humans paste them (T639–T672). A later session briefly revisited T3 Code as the command center (S13) before settling on the meat proxy for good (S8). T3 Code remains a fine harness for anyone who likes it; HackathonOS just doesn't depend on it.

**From log watching to self-reporting.** Once agents run in ordinary harnesses, HackathonOS has to learn what they're doing somehow. The first answer was reading each harness's session logs from disk (T676–T683). The owner pushed toward agent-first: let agents tell the tool directly (T715). A small MCP server was considered and rejected in favor of a shell command, because a command costs nothing until used and every harness can run one (T726–T728). The session confirmed this and dropped log readers entirely (S8).

**From hard locks to soft ones.** Lockdown boxes started as real locks (T704). The owner spotted that shared files would then be locked all the time (T715). The fix was two rules: never lock shared plumbing, and make locks warnings rather than walls (T731–T733). Git's realities added the amber and behind-main states (T743–T756).

**From a cloud server to the table.** Multiplayer started as a hosted real-time server with Figma-style cursors (T693–T705). The owner then remembered that all three sit at the same table (T1494). Human cursors became pointless and the cloud became a liability on venue Wi-Fi; the local network became the plan (T1504–T1514). A later session considered Vercel previews and a hosted dashboard (S14), and the final rebalancing settled on local only (S9).

**From three maps to one.** The brainstorm grew an app map, then a goal map, then an idea map (T1089–T1176). The owner asked to merge ideas into the app map (T1182), which gave ghosts. Goals became a side rail that highlights parts of the one map (T1205–T1245). One map is easier to build and much easier to keep in your head at 3 AM.

**From knobs that edit code to knobs that write prompts.** Knobs started as direct edits by line number (T245). The owner questioned whether they were needed at all, since a sentence to an agent is cheap (T253). The answer was that knobs win on speed of judgment, not cost, and that they should produce a prompt with exact values rather than editing code (T259–T292).

**From whole-app planning to the slice.** The owner used to spend the first hour planning alone and building enough that teammates couldn't break anything (T824). The session found the real reason: trust (S1). The answer is to build only the frame and a thin slice, then open the rest. This is the single idea the whole tool exists to support.

**From many features to the Plaintext Test.** The brainstorm generated far more features than any tool should have. The owner applied one test repeatedly: if a sentence to an agent does it, it doesn't get a button (T1450–T1466). That test is why the cut list in section 7 is long and why several "features" in this plan are copy-prompt buttons rather than built-in machinery.

**From an even workload to one Taste Boss per phase.** The first phase table balanced phases by apparent size. The owner pointed out that backend work is cheap agent labor while UI craft needs the owner's eye, so phases must be balanced by taste work (S7). That rule shaped the current table: every phase has exactly one major visual piece and as much backend as it needs.

## 16. How to tell if HackathonOS is working

A tool like this can feel productive while slowing a team down. These measures, taken at the trial run, the event and the mock hackathon, say whether it actually helps. None needs instrumentation beyond the event log and a stopwatch.

- **Time to open.** Minutes from the start to the owner pressing Open to team. The old way was about 60 minutes of solo work before anyone else touched the repo (T824). Target: under 60 minutes with a working slice, falling with practice.
- **Idle minutes.** Times someone sat waiting for the owner. Write them down by hand during the trial. Target: near zero after Hour 1.
- **Owner interruptions.** Needs-you items per hour. Too few may mean agents are crossing the line silently; too many means the owner is the bottleneck. Watch the trend, not a target.
- **Report coverage.** Share of agent sessions that claimed, reported and finished through `hos`. Below about 90% the map lies too often to trust.
- **Review effect.** Red-team failures that caught a real problem, versus failures that were noise. If noise dominates, tighten the checklist.
- **Line crossings caught.** Changes that tried to alter the owner's line and were stopped. This is the trust measure.
- **Merge pain.** Time spent resolving conflicts. Should fall as box file ownership fills in.
- **Rework.** Boxes that went solid and then had to be reopened. High rework means slices or notes were too thin.
- **Demo reliability.** Rehearsal runs that completed without a stumble, out of the last three.

After each use, compare with the previous one. A tool that improves these numbers is earning its keep, however simple it looks. One that doesn't should lose features until it does.

## 17. The portfolio story

HackathonOS is also a project in its own right, and the owner expects it to help with hackathon applications (T156). The story that makes it stand out is not "a task board with animations." It's this:

- **The problem is real and specific.** A three-person team with very uneven compute budgets and taste, coordinating many AI agents, hit a wall where one person had to build everything before others could safely help (T7, S1).
- **The design idea is clear.** The map is the line between one person's decisions and everyone else's. A thin working slice turns that line into something teammates can copy.
- **It respects the tools people already use.** No wrapper, no lock-in, nothing that changes how a harness bills. Any harness that can run a shell command can join.
- **It's built the way it describes.** HackathonOS's own development uses its own map, slice, red team and roadmap. The roadmap-gen board for this plan is part of the repo.
- **It has evidence.** The measures in section 16 from the trial, the event and the mock hackathon, before and after.

For a portfolio entry, show three things: a 60-second screen recording of Hour 0 (idea to boxes to slice to open), a still of the map mid-event with agent cursors and lock tape, and one honest paragraph about something that didn't work and what changed because of it.

## 18. Risk register

The roadmap holds the short version of these as tracked risks. This is the longer form, with what triggers each one and what you'd do.

**The hotspot can't carry the load.** Three laptops and many agent sessions for 36 hours may exceed a phone's data allowance, device limit or battery. Trigger: the trial run. Response: a travel router for the table with the phone as its internet link, a charger, and a data plan check before the event.

**Antigravity won't play along.** If Gretzky's agent won't read `AGENTS.md` or keeps asking before running `hos`, his work is invisible on the map. Trigger: the first-day test in 0.2. Response: put the full protocol in his prompt footer and, if needed, have Gretzky run `hos` commands himself at milestones. It's clumsier, but it keeps the map honest. Don't solve it by routing his harness through a wrapper; that's the quota problem again (S6).

**The network fights back.** Venue Wi-Fi commonly stops devices from seeing each other. Trigger: trying `--share` at the venue. Response: the phone hotspot is the default, not the fallback. Test it with all three laptops and all agents running, because a hotspot that handles three idle laptops may choke on many agent sessions streaming from model providers.

**Reviews cost too much.** A red-team pass on every change could cost more than the change. Trigger: the cost measured in 0.3. Response: review per box rather than per commit, keep the checklist short, and route reviews to whoever has fuel.

**The owner becomes the bottleneck again.** The whole design asks teammates to ask when they reach the owner's line. If the line is drawn too wide, everything becomes a question. Trigger: needs-you items piling up during the trial. Response: narrow the line. Fewer shared shapes, more decisions delegated with "your call."

**The map drifts from reality.** If agents don't report, or boxes stay solid after features break, the map becomes decoration. Trigger: report coverage below about 90% or a demo check that contradicts the map. Response: fix reporting first; it's the foundation for everything visual.

**Scope creep in HackathonOS itself.** The brainstorm produced more ideas than ten phases can hold, and the tool invites more. Trigger: a phase that's run more than a few days over. Response: take the phase's named fallback, and apply the Plaintext Test to anything new.

**Pre-written code rules.** If New Hacks forbids code written before the event, a prepared starter or slice template could disqualify the project. Trigger: reading the rules. Response: keep prepared material to tooling, which most events allow, and ask organizers when in doubt.

**Burnout before the event.** Building a tool for 30 days and then hacking for 36 hours is a lot. Trigger: the owner dreading the next phase. Response: swap phase order where dependencies allow, and remember that 0.4 is enough for the event. The rest can wait.

## 19. Taste Boss briefs

Taste work is the bottleneck (S7), so each boss gets a short brief: the question it answers, what to judge it by, and the slop it's most likely to drift into when an agent drafts it. The owner can paste a brief into an agent to get a first draft, then judge the draft against it.

**0.1 Visual identity.** *Question:* can you read the state of the whole project at a glance, from a metre away, at 3 AM? *Judge by:* the four box states are distinct in shape as well as color; nothing animates without a reason; text is readable on a dim screen; the map looks like an instrument, not a marketing page. *Likely slop:* gradients, glows, soft shadows on everything, rounded pastel cards, emoji labels, uppercase tracked micro-labels. *Reference points from the brainstorm:* Teenage Engineering controls (T216), dot-matrix tickers (T964, T1162), no purple gradients (T964).

**0.2 Zoom camera.** *Question:* can you move through the app's structure as fast as you can think? *Judge by:* zoom anchors on the cursor; entering a box shows its children where the box was, so your eye doesn't hunt; climbing out returns you to the same place; motion is quick and never makes you wait. *Likely slop:* long eased animations that look nice once and are annoying the tenth time; zoom that recenters unpredictably; children appearing in a different layout from the parent's outline.

**0.3 Agent cursors and lock boxes.** *Question:* can you tell which agents are where and which boxes to avoid, without reading anything? *Judge by:* a quiet map stays quiet; cursors move only when an agent changes box; lock states are distinct without color; six agents on one box still read as "busy" rather than as a pile of labels. *Likely slop:* constantly bobbing cursors, pulsing borders, toast notifications for every event.

**0.4 Behaviors with pills.** *Question:* does a behavior read like a note while still working as a map of the app? *Judge by:* pills sit inline without breaking the line rhythm; hover is fast and dismisses cleanly; select-and-copy works with the usual text gestures. *Likely slop:* a code editor look with line numbers and syntax colors, which makes it feel like programming rather than describing.

**0.5 Goals rail.** *Question:* can you see the reach of a goal before you commit to it? *Judge by:* threads stay readable on a dense map; direct and ripple effects are clearly different; the rail doesn't compete with the needs-you list on the other side. *Likely slop:* curvy glowing threads everywhere, animated particles along threads, cards that expand into dashboards.

**0.6 Levels and roulette.** *Question:* does the map show where effort went, and does rolling feel decisive? *Judge by:* levels read as numbers, not trophies; sealed backend boxes look finished, not disabled; the roll result is one clear card. *Likely slop:* game-show slot-machine animations, confetti, XP bars and badges that turn the tool into a toy.

**0.7 Sandboxes and knobs.** *Question:* can you find the right value faster than you could describe it? *Judge by:* dragging updates the preview immediately; before and after are easy to compare; controls look and feel physical; Apply is obvious. *Likely slop:* a generic settings form with dozens of inputs, or skeuomorphic knobs that are hard to drag precisely.

**0.8 Ghost sprouts.** *Question:* can ideas be loud without drowning out reality? *Judge by:* ghosts are clearly secondary to solid boxes; one key hides them; graduating feels like a small, satisfying change of state; composted ghosts leave a trace without clutter. *Likely slop:* ghosts styled as glowing holograms, which pull more attention than the real app.

**0.9 Level scrubbing.** *Question:* can you see how a component evolved, and pick a moment, in seconds? *Judge by:* scrubbing feels like a timeline; broken levels are honest; production is always clearly marked. *Likely slop:* fancy carousel transitions between levels, which slow down comparison.

**1.0 Narration and rehearse.** *Question:* can you practise the demo until it's calm? *Judge by:* the line is visible over the whole map without hiding it; stops are numbered and in order; rehearse mode shows exactly one thing to say and do at a time, with time pressure that helps rather than panics. *Likely slop:* a presentation-software look with slide transitions, which takes you out of the real app.

### A note for agents drafting UI

Agents draft UI quickly, and that's good: the owner's time goes to judging rather than building from scratch. But agents trend toward the same generic look. Every UI prompt should include the 0.1 stylesheet, the relevant brief above and one line: "Match the existing stylesheet exactly; don't add colors, shadows, gradients or animations it doesn't define." After a draft, the owner judges it against the brief, writes one or two lines of specific feedback ("the stale state is too close to ghost; make it fainter and add a clock mark"), and sends it back. Specific, short feedback beats long descriptions of a vibe (T105).

## 20. Closing

The brainstorm started with a team that couldn't work together without one person doing everything first (T7), and ended with an overflowing list of features (T1300–T1480) and the owner's own conclusion that a working version would teach more than further brainstorming (T1528). This plan tries to honour both: it keeps the one idea that matters, the owner's line made visible on a shared map and proved by a thin slice, and builds everything else in small, useful steps on top of it.

If only one thing from this plan survives contact with the real event, it should be this: at minute 60 of New Hacks, the owner presses Open to team, and Gretzky and Jeremy start building things the owner trusts, without the owner having built the whole app first.
