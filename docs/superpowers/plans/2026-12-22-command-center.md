# 0.5.0 Command Center Implementation Plan

**Spec:** the three 0.5.0 tasks in `docs/roadmap/roadmap.js` (notes copied below) and the hygiene section of `docs/PLAN.md`.

**Goal:** one overview shows every agent session, live and past, read from the harness logs.

**Release is ready when:** Claude Code and OpenCode sessions on two laptops appear in the overview within ten seconds, and a silent agent is detected from its logs without any report.

## Global Constraints

- Plain Node (22+), **no new npm dependencies** for `server.js` and `tools/`. `node:sqlite` is allowed for OpenCode.
- Log reading is **read-only and local**. Only compact summaries leave a laptop. **Never** send or store prompt text, replies, tool input or output, file contents, environment values or keys.
- Only sessions whose working folder is this repo or one of its git worktrees are reported.
- Reading tolerates a file or database that is still being written (skip a partial last line, never crash).
- `hos update` stays the only signal for box percent. Log activity only counts as a sign of life.
- A quiet session is shown as silent; stale numbers are never shown as current (fade them).
- UI uses the project's existing tokens and fonts. Two columns at most: hygiene lives in the existing right-hand column. Glanceable, not a log viewer.
- Tests are plain-node scripts `scripts/test_*.js` like `scripts/test_kill_feed.js`; test on temp folders and fake logs, never on the real `.canvas/data` or real home logs.
- Each task adds a playground `web/src/playgrounds/<task-id>.tsx` (copy `_template.tsx`, fake data only).
- Never edit `docs/roadmap/` or `web/src/demo/guides.ts`; never push; never merge to main.

## Sessions contract (shared by Tasks 1 and 3)

```json
{ "id": "claude:<sessionId>", "harness": "claude|opencode|antigravity",
  "person": "Name", "laptop": "hostname", "box": "box-id or null",
  "branch": "branch or null", "startedAt": "ISO", "lastActivityAt": "ISO",
  "model": "string or null", "tokens": { "input": 0, "output": 0 } }
```

`GET /api/sessions` returns `{ "now": "ISO", "sessions": [...] }`; the existing `/api/stream` emits an event when the list changes. The client derives state from `now - lastActivityAt`: **live** under 2 minutes, **idle** under 20 minutes, **quiet** under 24 hours, **past** otherwise.

## Task 1: Log readers, watcher and server store

Task id `read-claude-code-and-opencode-logs-per-laptop-into-the-command-center-overview-with-antigravity-as-a-timeboxed-attempt` (stories 2). Model: Sonnet.

- Readers for Claude Code (`~/.claude/projects/*/*.jsonl`) and OpenCode (`~/.local/share/opencode/opencode.db`), producing the sessions contract.
- Antigravity: strict timebox. Look for a readable local log once; if the format is not obvious in a few minutes, ship without it and say so in the report.
- `hos watch`: a small long-running loop (every few seconds) that reads the logs and sends summaries to the shared map using the existing server URL and key; survives the server being down. `hos watch --once` for tests.
- The agent protocol text (`tools/protocol.md` / rules compiler) tells an agent to start `hos watch` in the background once per laptop, because the owner never uses the terminal. A second `hos watch` on the same laptop exits quietly.
- Server: store summaries (size-bounded), `GET /api/sessions`, stream event.
- Silent-agent detection: for a claimed box whose person has a session tied to it, log activity counts as a signal for the existing 20-minute quiet and 45-minute release clocks; with no log data the clocks behave exactly as today.
- Playground replays two laptops' sessions on fake data with a clock that moves forward.

## Task 2: Hygiene counts with Sweep and Triage

Task id `hygiene-list` (stories 2, 3). Model: DeepSeek V4.1 Flash.

- One plain text row per person in the right-hand column below the needs-you list: counts of zombie worktrees, stale branches, floor trash (untracked leftovers) and drift (behind main), taken from the git snapshot every `hos` command already attaches (`tools/snapshot.js`); extend the snapshot only as far as these counts need.
- Counts must match `git worktree list` and `git branch --merged` on a fixture repo.
- **Sweep** copies a prompt that cleans only the safe items (merged branches, clean merged worktrees). **Triage** copies a prompt that investigates mystery leftovers and deletes nothing without asking.
- Visual only, never blocks. A laptop that has not reported recently has a faded row. No animated flies.

## Task 3: Command overview

Task id `show-every-agent-session-live-and-past-with-fuel-readings-from-the-logs` (stories 2). Model: Sonnet. Depends on Task 1.

- A view in the existing app listing every session, live and past, grouped by person then box, answering "who is working on what" within a second.
- Each row: harness, box (click flies the map to it), state, how long since activity, and a fuel reading from the token totals. Do not present token totals as a remaining quota; show what was used.
- Quiet sessions are shown honestly as silence. Past sessions are collapsed by default.
- Opens from a top-bar control and keeps the map usable; works at 1440x900, 1024x768 and 390x844 with no overflow or console errors.
- Use the `ui-research` skill and the 21st.dev `find` tool if available, then design with this project's tokens.
