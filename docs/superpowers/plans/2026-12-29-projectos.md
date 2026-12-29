# ProjectOS Overhaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn HackathonOS into ProjectOS: a map of ideas showing your chats and roadmap tasks, with hackathon features behind a mode.

**Architecture:** The map gains a `mode`. A new chats store (`chats.json`) is filled only by `hos wrap`. The server reads `docs/roadmap/roadmap.js` read-only; all roadmap writes go through `scripts/roadmap.py`. The React map draws chips, stickers, a bench and flowcharts from those two feeds.

**Tech Stack:** Node 18+ dependency-free server and `hos`; React, TypeScript, Vite, Tailwind, `motion`; `mermaid` (new, web only, lazy-loaded); Python for roadmap-gen.

**Spec:** `docs/superpowers/specs/2026-12-29-projectos-design.md`

**When:** After New Hacks (about 2027-01-15). Phases 1 to 3 are usable on their own.

| Phase | Tasks | You get |
|---|---|---|
| 1 Foundation | 1-3 | Modes, roadmap on the server, task-to-idea links |
| 2 Reporting | 4-5 | "Update ProjectOS" works end to end |
| 3 The map | 6-8 | Chips, versions, stickers, bench, flowcharts |
| 4 Product | 9-11 | Onboarding, rename, reskin |

## Execution
Subagent-driven (owner's choice), one worktree per build task.

| Tasks | Builder |
|---|---|
| 2, 3, 4, 9, 10 (contained, fully tested) | DeepSeek V4.1 Flash in OpenCode |
| 1, 5 (cross the server, `hos` and protocol) | Claude Sonnet |
| 6, 7, 8, 11 (what you look at) | Claude Opus |

Each task is reviewed by a fresh Claude Sonnet agent before the next starts.

## Global Constraints
- `server.js` and `tools/*.js` stay dependency-free.
- ProjectOS never starts, messages or nags an agent. No log or file reading to decide which idea a chat touched.
- A map with no `mode` is `hackathon`; existing behaviour and tests do not change in that mode.
- The command stays `hos`, the folder `.canvas/`.
- Prompts and skills: commands, decisions and hard limits only.
- Roadmap writes only through `scripts/roadmap.py`; the server never writes `roadmap.js`.
- Every commit adds a roadmap log entry and passes `python scripts/check_roadmap.py`.
- Every feature adds its steps to `web/src/demo/guides.ts` in the same commit.
- A new file in `tools/` is added to `install.js`'s copy list and asserted in `scripts/test_install.js`.

## Review Focus
1. Project with no `roadmap.js`, or a broken one: the map loads with no chips and one plain warning; a broken file keeps the last good copy. (Task 2)
2. The same chat reporting twice: one sticker, ideas merged, no duplicate tasks or decisions. (Task 4)
3. A report naming an unknown idea or task: nothing is saved and near matches are listed. (Task 5)
4. Server unreachable during a report: it queues and the roadmap is still updated once, not twice. (Task 5)
5. An invalid or hostile mermaid block: the text is shown instead; no script runs. (Task 8)

## Known limit
Only Claude Code exposes a chat id (`CLAUDE_CODE_SESSION_ID`, `tools/hos.js:28`). Other harnesses put a `chat` slug in the report, so their logged sessions cannot be matched to it and may also appear on the bench. Task 7 hides non-Claude sessions from the bench for that reason.

## File Structure
| File | Responsibility |
|---|---|
| `tools/roadmap-read.js` (new) | Parse `roadmap.js` into a small read model |
| `tools/chats.js` (new) | Store and merge chat reports |
| `web/src/map/project/useProject.ts` (new) | Fetch and stream roadmap and chats |
| `web/src/map/project/projectView.ts` (new) | Pure rules: chips, sticker state, bench |
| `web/src/map/project/{Chips,Versions,Stickers,Bench}.tsx` (new) | One view each |
| `web/src/map/flow/Flowchart.tsx` (new) | Render one mermaid chart |
| `tools/skills/onboard/SKILL.md` (new) | First map of an existing project |

`Map.tsx` is 2,513 lines: it only gets mount points; all new logic goes in the new folders.

---

## Phase 1: Foundation

### Task 1: Project mode
**Files:** Modify `server.js` (`apply` :162, `validateOp` :1198, `normalizeMap` :655), `tools/hos.js`, `web/src/map/api.ts` (`ServerMap`, `MapOp`, `normalizeServerMap`), `web/src/map/Map.tsx`. Test `scripts/test_mode.js`.

**Produces:** `ServerMap.mode: 'project' | 'hackathon'`; `MapOp {op:'mode', mode}`; `hos mode [project|hackathon]`.

- [ ] Add destination 2.0.0 "ProjectOS" to `releases` and `releasePlans` in `roadmap.js` (scope `large`, essay per the checker), and `retarget` the tasks `roadmap-on-map`, `roadmap-reskin`, `projectos-mode`, `flowchart-view` to it.
- [ ] Write failing tests, starting the server as `scripts/test_sessions.js` does:
  ```js
  assert.equal((await get('/api/map')).mode, 'hackathon')
  await op({ op: 'mode', mode: 'project' })
  assert.equal((await get('/api/map')).mode, 'project')
  assert.equal((await op({ op: 'mode', mode: 'x' })).status, 400)
  const r = hos('claim', 'voice'); assert.equal(r.code, 0)
  assert.match(r.out, /Project mode: no claims/)
  assert.equal((await get('/api/map')).boxes[0].owner, '')
  ```
- [ ] Run `node scripts/test_mode.js`; expect FAIL.
- [ ] Implement. In project mode `claim`, `release`, `handoff`, `ping` print `Project mode: no claims; report with hos wrap.` and exit 0. The claim sweeper skips project maps.
- [ ] In `Map.tsx`, when `mode === 'project'` do not mount: who's-here strip, agent cursors, lock tape, claim strip, quiet and ping cards, hygiene card, goals rail, roulette, share dialog button.
- [ ] Run `node scripts/test_mode.js`, `node scripts/test_claims.js`, `npx tsc --noEmit -p web/tsconfig.app.json`; expect PASS. Commit.

### Task 2: Roadmap on the server
**Files:** Create `tools/roadmap-read.js`. Modify `server.js`, `install.js`. Test `scripts/test_roadmap_read.js`.

**Produces:**
```ts
readRoadmap(repoRoot: string): RoadmapView
type RoadmapView = { present: boolean; problem: string | null; active: string | null;
  versions: { version: string; title: string; shipped: boolean }[];
  tasks: { id: string; label: string; status: string; version: string; ideas: string[] }[] }
```
`GET /api/roadmap` returns it; stream event `roadmap` on change (checked on the existing sweep timer by file mtime).

- [ ] Write failing tests with temp folders:
  ```js
  assert.deepEqual(readRoadmap(empty).present, false)
  assert.equal(readRoadmap(good).tasks[0].label, 'Magic Link')   // label, else title
  assert.deepEqual(readRoadmap(good).tasks[0].ideas, [])         // field absent
  assert.match(readRoadmap(broken).problem, /could not be read/)
  ```
  plus a server test: break the file after a good read; `/api/roadmap` still lists the old tasks and has `problem` set.
- [ ] Run; expect FAIL. Implement: match `window.<NAME> = {...};`, `JSON.parse`, never evaluate the file.
- [ ] Run; expect PASS. Commit.

### Task 3: Tasks belong to ideas
**Files:** Modify `scripts/roadmap.py`, `scripts/check_roadmap.py`, and the same two in `c:\projects\tools\roadmap-gen\{scripts,template\scripts}`. Test `scripts/test_roadmap_ideas.py`.

**Produces:** optional `task.ideas: string[]` of box ids; `add-task ... --idea ID` (repeatable); `roadmap.py link TASK_ID --idea ID [--idea ID]` (replaces the list).

- [ ] Write failing tests (copy `roadmap.js` to a temp path, call `main(argv, path=tmp)`):
  ```python
  assert main(["link", tid, "--idea", "b1", "--idea", "b2"], path=tmp) == 0
  assert task(tmp, tid)["ideas"] == ["b1", "b2"]
  assert main(["link", tid, "--idea", "b1", "--idea", "b1"], path=tmp) == 0
  assert task(tmp, tid)["ideas"] == ["b1"]
  assert check({**data, "tasks": [{**data["tasks"][0], "ideas": "b1"}]})  # errors
  ```
- [ ] Run `python scripts/test_roadmap_ideas.py`; expect FAIL. Implement; run; expect PASS.
- [ ] Commit here and in roadmap-gen.

## Phase 2: Reporting

### Task 4: Chats store
**Files:** Create `tools/chats.js`. Modify `server.js`, `install.js`. Test `scripts/test_chats.js`.

**Produces:**
```ts
type ChatReport = { chat: string; title: string; finished?: boolean;
  ideas: { id: string; done: string; next: string }[]; tasksDone?: string[]; decisions?: string[] }
type Chat = ChatReport & { firstAt: string; lastAt: string; ackedAt: string | null }
merge(chats: Chat[], report: ChatReport, now: string): Chat[]
```
`POST /api/chats` (report), `POST /api/chats/:chat/ack`, `GET /api/chats`, stream event `chats`. Stored in `.canvas/data/chats.json`, never trimmed by age.

- [ ] Write failing tests:
  ```js
  let c = merge([], { chat: 'claude:a', title: 'login fix', ideas: [{ id: 'b1', done: 'x', next: 'y' }], decisions: ['used email links'] }, T1)
  c = merge(c, { chat: 'claude:a', title: 'login fix', finished: true, ideas: [{ id: 'b1', done: 'z', next: '' }, { id: 'b2', done: 'w', next: '' }], decisions: ['used email links'] }, T2)
  assert.equal(c.length, 1)
  assert.deepEqual(c[0].ideas.map(i => [i.id, i.done]), [['b1', 'z'], ['b2', 'w']])
  assert.deepEqual(c[0].decisions, ['used email links'])
  assert.equal(c[0].firstAt, T1); assert.equal(c[0].finished, true); assert.equal(c[0].ackedAt, null)
  ```
  plus: a later report on an acked chat sets `ackedAt` back to `null`; an idea id not on the map returns 400 and saves nothing.
- [ ] Run; expect FAIL. Implement with `writeAtomic`; cap text at 200 characters and 20 decisions per chat.
- [ ] Run; expect PASS. Commit.

### Task 5: `hos wrap`
**Files:** Modify `tools/hos.js`, `tools/protocol.md`, `web/src/map/prompts.ts` (footer). Test `scripts/test_wrap.js`.

**Consumes:** `ChatReport`, `POST /api/chats`, `roadmap.py done`.
**Produces:** `hos wrap <file.json | ->`. The file is a `ChatReport` with idea names or ids; `chat` may be omitted under Claude Code. Without it elsewhere: `Add "chat": a short id you reuse for this conversation.`

- [ ] Write failing tests:
  ```js
  let r = wrap({ title: 't', chat: 'x:1', ideas: [{ id: 'sign-in', done: 'd', next: 'n' }], tasksDone: ['magic-link'] })
  assert.equal(r.code, 0); assert.equal(taskStatus('magic-link'), 'done')
  r = wrap({ title: 't', chat: 'x:1', ideas: [{ id: 'sing-in', done: 'd', next: 'n' }], tasksDone: ['other'] })
  assert.notEqual(r.code, 0); assert.match(r.out, /sign-in/); assert.equal(taskStatus('other'), 'todo')
  stopServer(); r = wrap(sample); assert.match(r.out, /queued/)
  startServer(); hos('status'); assert.equal(chats().length, 1); assert.equal(doneLogCount('magic-link'), 1)
  ```
- [ ] Run; expect FAIL. Implement: validate every idea and task first, then run `python scripts/roadmap.py done <id>` for tasks not already done, then send or queue the report in the existing outbox.
- [ ] In `protocol.md`, add to rule 2 (every rule must still name a `hos` command and keep its number): `In project mode, when you finish or are asked to update ProjectOS: hos wrap <report.json> with title, ideas (done, next), tasksDone, unasked decisions, finished.` Mirror it in `REPORT_PROTOCOL_FOOTER`.
- [ ] Run `node scripts/test_wrap.js`, `node scripts/test_prompts.mjs`, `node scripts/test_rules.js`; expect PASS. Commit.

## Phase 3: The map

### Task 6: Chips and version buttons
**Files:** Create `project/useProject.ts`, `project/projectView.ts`, `project/Chips.tsx`, `project/Versions.tsx` under `web/src/map`. Modify `api.ts`, `Map.tsx`. Test `scripts/test_project_view.mjs`.

**Produces:**
```ts
useProject(api: MapApi): { roadmap: RoadmapView | null; chats: Chat[]; ack(chat: string): void }
chipsFor(ideaId: string, r: RoadmapView): { now?: Task; next?: Task }
everywhere(r: RoadmapView): Task[]                  // open tasks with more than 3 ideas
litBy(version: string, r: RoadmapView): Set<string> // idea ids
```

- [ ] Write failing tests: `now` is the first `doing` task; `next` is the first `next`, else first `todo` of the active version; `done` and `dropped` never chip; a 4-idea task is in `everywhere` and in no chip; `litBy('0.5.0')` returns exactly the ideas of that version's tasks.
- [ ] Run; expect FAIL. Implement the pure functions; run; expect PASS.
- [ ] Draw: chips under each box title, version buttons top centre (pressing again clears), unlit boxes at 40% opacity, the everywhere list under the buttons. Use tokens from `web/src/theme/tokens.css`; no new colours.
- [ ] Check in the browser at 1280 and 390 wide. Commit.

### Task 7: Stickers and bench
**Files:** Create `project/Stickers.tsx`, `project/Bench.tsx`. Modify `projectView.ts`, `Map.tsx`, `tools/hos.js` (`cmdWatch` runs in project mode). Test `scripts/test_project_view.mjs`.

**Produces:**
```ts
stickerState(c: Chat, now: number): 'working' | 'quiet' | 'fresh' | 'tucked'
lostChats(sessions: AgentSession[], chats: Chat[], now: number): AgentSession[]
```

- [ ] Write failing tests:
  ```js
  assert.equal(stickerState(chat({ lastAt: ago(5) }), now), 'working')
  assert.equal(stickerState(chat({ lastAt: ago(21) }), now), 'quiet')
  assert.equal(stickerState(chat({ finished: true, lastAt: ago(999) }), now), 'fresh')
  assert.equal(stickerState(chat({ finished: true, ackedAt: ago(1) }), now), 'tucked')
  assert.deepEqual(lostChats([claude('a'), claude('b'), opencode('c')], [chat({ chat: 'claude:a' })], now).map(s => s.id), ['claude:b'])
  ```
  `ago` is in minutes; `lostChats` also drops sessions silent for more than 7 days.
- [ ] Run; expect FAIL. Implement; run; expect PASS.
- [ ] Draw: a sticker per chat on each of its boxes (quiet at 50% opacity, fresh full colour); a popover with title, done, next, decisions, chat id and "Got it"; the box detail panel lists tucked chats; the bench is a small "Lost chats (n)" list, bottom left, with no actions.
- [ ] Check in the browser with seeded data, keyboard reachable, reduced motion respected. Commit.

### Task 8: Flowcharts
**Files:** Create `web/src/map/flow/Flowchart.tsx`, `flow/extract.ts`. Modify `Map.tsx` (detail panel), `web/package.json`. Test `scripts/test_flow.mjs`.

**Produces:** `extractFlow(markdown: string): string | null` (first ` ```mermaid ` block); `<Flowchart source childTitles onOpenChild />`.

- [ ] Write failing tests: returns the block body; `null` with no block or an unclosed fence; CRLF input works.
- [ ] Run; expect FAIL. Implement; run; expect PASS.
- [ ] `npm install mermaid` in `web/`; lazy `import('mermaid')`; initialise with `securityLevel: 'strict'`, `htmlLabels: false`. On a render error show the source as preformatted text.
- [ ] A node whose label equals a child box title (case-insensitive) is focusable and dives into that child.
- [ ] In the browser check a valid chart, a broken one, and one containing `<img src=x onerror=alert(1)>` (no alert). Confirm `npm run build` keeps mermaid in its own chunk. Commit.

## Phase 4: Product

### Task 9: Onboarding
**Files:** Create `tools/skills/onboard/SKILL.md`. Modify `tools/rules.js`, `install.js`. Test `scripts/test_install.js`.

- [ ] Add assertions that install and `hos rules` place `onboard/SKILL.md` wherever `kickoff/SKILL.md` goes; run; expect FAIL.
- [ ] Write the skill:
  > Read the roadmap, README and code. Then interview the human for about 10 minutes, one question at a time, until you know what the app is to them. Ideas are concepts they would name, not folders: aim for 5 to 7. `hos mode project`, `hos idea`, `hos add`, one behavior with a flowchart per idea (a draft until they approve), then `python scripts/roadmap.py link` open tasks to ideas. Change no app code.
- [ ] Run; expect PASS. Try it on one real project and time it. Commit.

### Task 10: Rename
**Files:** Modify `README.md`, `PRODUCT.md`, visible strings in `web/src`, `server.js` start message, `tools/protocol.md` heading, `tools/rules.js`, skills, `web/index.html`. Test `scripts/test_rules.js`.

- [ ] Add a failing test: an `AGENTS.md` holding an old HackathonOS generated block ends with exactly one generated block, headed ProjectOS, and text outside it untouched.
- [ ] Run; expect FAIL. Make the block markers accept both names and write the new one.
- [ ] Rename visible strings. "Hackathon mode" keeps the word hackathon. Leave shipped roadmap history and old docs as written.
- [ ] Update assertions that quote the old name; run every `scripts/test_*`; expect PASS except `test_levels.js`, which failed before this plan. Commit.

### Task 11: Reskin roadmap-gen
**Files:** Modify `docs/roadmap/theme.css`, `index.html`, `tasks.html` here and in `c:\projects\tools\roadmap-gen\{docs,template\docs}\roadmap`. Create `docs/roadmap/fonts/` with the JetBrains Mono and Inter Tight files and licences from `web/public/fonts`.

- [ ] Screenshot both pages before.
- [ ] Add a `projectos` palette and make it the default: `--paper:#f7fbfd; --surface:#ffffff; --ink:#12263a; --muted:#5d7487; --line:#d3e2ea; --sign:#2e7bff;`, status colours from `--spec-*` in `web/src/theme/tokens.css`, the same two fonts by relative `url()`. Keep the other palettes selectable.
- [ ] Open both pages from disk at 1280 and 390 wide; check text contrast is at least 4.5:1 and no request leaves the machine for fonts.
- [ ] Run `python scripts/check_roadmap.py`; expect `roadmap ok`. Commit both repos. Do not copy into other projects without the owner's yes.

---

## Still open
- Update the five other projects' roadmap copies (completionist, completionist-resume, browser, Room-breach, N)?
- A multi-project home screen, after one project works well.
