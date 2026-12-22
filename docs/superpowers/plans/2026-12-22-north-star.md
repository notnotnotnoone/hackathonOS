# North Star (0.6.0) Implementation Plan

> **For agentic workers:** Required skill: superpowers:subagent-driven-development.

**Goal:** Team goals sit beside the map and show exactly which parts each would touch.

**Architecture:** A small store module (`tools/goals.js`) keeps `goals.json`, `rubric.json` and `bounties.json` next to `map.json`, served by `server.js` and written by the page and by `hos`. The page shows a goals rail on the left with blast threads. Agents do the thinking through copied prompts.

**Tech Stack:** Node (no dependencies), React + TypeScript + Tailwind + motion in `web/`.

**Spec:** `docs/PLAN.md` phase "North star" (section text around lines 600-675, there labelled 0.5) and the six-plus-one tasks with `targetRelease: 0.6.0` in the roadmap.

## Global Constraints

- The server and `tools/` have no npm dependencies. No new dependencies in `web/`.
- At most 5 top-level goals and one level of sub-goals. Titles at most 200 characters.
- Rubric weights must sum to 100 when the list is not empty; a bad sum is rejected with a message that states the actual sum. Stores start empty.
- Any team member may edit goals in the page (the project has equal rights, no owner role). `hos` has no command that creates, renames or deletes goals.
- `hos` writes to these stores fail loudly offline; they never queue.
- Unknown box references are rejected with near-match suggestions; nothing is half-saved. Boxes deleted later are ignored at display time.
- Prompts may not tell an agent to read `.canvas/data/` files (other laptops do not have them); they use `hos` commands.
- Quiet visuals: no curvy glowing threads, no particles, no dashboard cards. Threads stay readable on a dense map; the needs-you column on the right stays as it is.
- Respect reduced motion. Light theme and existing tokens only; no new colors.
- Do not edit `docs/roadmap/` or `web/src/demo/guides.ts`. Put a playground for each of your tasks at `web/src/playgrounds/<task-id>.tsx` (fake data only, see its README).
- Plain-English UI copy. The owner never uses a terminal.

## Data contract (fixed; all tasks build against this)

```ts
// web/src/map/goalTypes.ts
export type Touch = { direct: string[]; ripple: string[]; why: Record<string, string>; at: string }
export type Goal = { id: string; title: string; children: Goal[]; touch: Touch | null }
export type RubricCategory = { name: string; weight: number }
export type BountyTag = { box: string; fit: 'ready' | 'near'; work: string }
export type Bounty = { id: string; sponsor: string; prize: string; requirement: string; boxes: BountyTag[] }
export type GoalsData = { goals: Goal[]; rubric: RubricCategory[]; bounties: Bounty[]; problems: string[] }
```

- `GET /api/goals` returns `GoalsData`. `problems` holds one plain sentence per store file that could not be read (that store is then empty).
- The `/api/stream` event `goals` carries `GoalsData`, sent on connect and after every change.
- `POST /api/goals` (name required, same key rules as `/api/op`) takes one op and returns `GoalsData`; a bad op returns 400 `{ error }`:
  - `{op:'goal-add', title, parent?}` (parent = top-level goal id)
  - `{op:'goal-edit', id, title}`
  - `{op:'goal-delete', id}`
  - `{op:'goal-touch', id, direct: string[], ripple: string[], why: {[boxId]: string}}` (server sets `at`; a box in both lists counts as direct)
  - `{op:'rubric-set', categories: RubricCategory[]}`
  - `{op:'bounties-set', bounties: {id?, sponsor, prize, requirement}[]}` (keeps the tags of a bounty whose id is unchanged)
  - `{op:'bounty-tag', id, boxes: BountyTag[]}` (replaces that bounty's tags)
- Goal ids are `g1`, `g2`, ... ; bounty ids `b1`, `b2`, ... ; ids are never reused.
- Box ids are the map's box ids.

## Review Criteria

- **Verdict bar:** approve when the task's tests pass and no Critical or Important issue remains.
- A broken or hand-edited store file must never take the server or page down.

### Task 1: Goals, rubric and bounty stores, API and hos commands (roadmap: goals-store, rubric-bounty-stores)

**Files:** create `tools/goals.js`, `scripts/test_goals.js`, playgrounds `goals-store.tsx`, `rubric-bounty-stores.tsx`; modify `server.js`, `tools/hos.js`, `tools/hos` (same content as the existing copy convention), `install.js` (copy `goals.js` wherever `sessions.js` is copied or listed), `docs/INSTALL.md` if it lists installed files.

- Store files live in the directory of `map.json`. Follow how `server.js` loads `tools/sessions.js` and writes `sessions.json` (queued, atomic). Server env overrides are not needed.
- Implement the whole data contract above.
- `hos goals` prints each goal with id, title, sub-goals indented, and its touch list with box titles, reasons and age; then the rubric and bounties with their tags.
- `hos boxes` prints every box: id, title, parent id, owned file patterns (skip if an existing command already prints exactly this; then say which in the report).
- `hos goal-touch <goalId> --direct a,b --ripple c --why "c: reason"` (`--why` repeatable; box refs resolve like other hos commands).
- `hos rubric-set <file>` and `hos bounties-set <file>` read a JSON array (`-` reads stdin).
- `hos bounty-tag <bountyId> --ready a,b --near c --work "c: smallest extra work"` (`--work` repeatable).
- Add the new commands to `hos` usage text.
- Tests (spawn a real server on a temp directory as other tests do): limits, weight sum, unknown box, broken JSON file, stream event, each hos command.

### Task 2: Goals rail, blast threads and touch list (roadmap: goals-rail-threads)

**Files:** create `web/src/map/goals/` (`GoalsRail.tsx`, `BlastThreads.tsx`, `TouchList.tsx`, `goalsView.ts`, `useGoals.ts`), `scripts/test_goals_view.mjs` (pattern: `scripts/test_session_view.mjs`), playground `goals-rail-threads.tsx`; modify `web/src/map/Map.tsx`, `web/src/map/api.ts`, `web/src/live/` only if the demo map needs sample goals. Do not edit `goalTypes.ts` or `goalPrompts.ts` (import them).

- A shallow rail on the left, below the header, not overlapping the legend; it collapses to a small button, and camera framing reserves room for it the way it does for the right panel.
- Add a goal by typing into the rail (same input style as the box note editor), add one level of sub-goals, rename, delete with confirmation or undo.
- Hover or keyboard focus on a goal draws straight or gently-elbowed threads from the card to its direct boxes and a dashed amber ring on its ripple boxes. A collapsed or hidden box marks its nearest visible parent. Threads follow pan and zoom.
- Click locks the view and opens the touch list: each box with title, direct or ripple, status, who holds it if anyone, the reason, and one Copy button for a prompt fenced to exactly those boxes (`fencedGoalPrompt`). Clicking a row flies to the box. Escape closes.
- "Compute" / "Recompute" copies `blastRadiusPrompt`; show "computed 40 min ago" and a line saying to run it in whichever agent has the most fuel left.
- A goal that touches nothing shows dim with "no parts yet". A goal whose touch covers more than half of all boxes (minimum 4) warns "This lights up most of the map. Try splitting it."
- A small footer offers "Add judging rubric" and "Add prizes" (copy `rubricImportPrompt('rubric'|'prizes')`) and, when bounties exist, "Tag bounties" (copy `bountyTagPrompt`), and shows any `problems`.
- Use the existing copy dialog fallback for plain-HTTP laptops. A hung or failed fetch must not show stale data as current.

### Task 3: Agent prompts (roadmap: blast-radius-prompt, bounty-tagging, rubric-import)

**Files:** replace the bodies in `web/src/map/goalPrompts.ts` (keep the exported signatures), create `scripts/test_goal_prompts.mjs` (pattern: `scripts/test_handoff_prompts.mjs`), playgrounds `blast-radius-prompt.tsx`, `bounty-tagging.tsx`, `rubric-import.tsx`.

- Each prompt starts with a `[hos:goals/<id>]`, `[hos:bounties]`, `[hos:rubric]` or `[hos:prizes]` marker line and is followed by the report-protocol footer only if it changes code (only the fenced prompt does; reuse the footer the existing prompts in `prompts.ts` use).
- Blast radius: start from the draft in `docs/PLAN.md` around line 646; read the map with `hos boxes` and `hos goals`, behaviors with `hos behavior-show`, then the code; save with `hos goal-touch`. Say what direct and ripple mean, one line of reason per box, fewer and surer entries.
- Bounty tagging: name boxes that already qualify (`--ready`) or nearly (`--near` with `--work`); prizes needing a new top-level system are listed for the owner, not tagged; save with `hos bounty-tag`.
- Rubric and prize import: the owner pastes the text under the prompt; keep weights summing to 100 and ask rather than guess when they don't; keep sponsor requirement text word for word; write a JSON file outside the repo and save with `hos rubric-set` / `hos bounties-set`. Existing bounties keep their id.
- Fenced goal prompt: the goal, the listed boxes with reasons, "change only these boxes; if another box must change, stop and `hos need`", claim each box before editing.

### Task 4: Bounty badges (roadmap: bounty-badges) — after Tasks 1 and 2 merge

**Files:** create `web/src/map/goals/BountyBadge.tsx`, playground `bounty-badges.tsx`; modify `web/src/map/Map.tsx` and `goalsView.ts` (and its test).

- A small quiet `$` on boxes with at least one tag, in the existing box style; hover or focus shows each prize, sponsor, "qualifies" or "nearly: <work>". No badge on untagged boxes.
