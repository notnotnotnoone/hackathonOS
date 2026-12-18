# War Room (0.3.0) Build Contract

Seven agents build War Room in parallel, each in its own worktree. This file is the shared contract: names, data shapes and file ownership. Follow it exactly so the pieces merge. If you think the contract is wrong, finish your task anyway and say so in your final report.

## Rules for every agent

- Work only on your task. Do not edit `docs/roadmap/`, `web/src/demo/guides.ts` or this file. The orchestrator records tasks and writes demo entries.
- Add new code in NEW files where you can. Where you must touch a shared file (`server.js`, `tools/hos.js`, `tools/hos`, `web/src/map/Map.tsx`, `web/src/map/api.ts`), make small, local additions: new `case` blocks at the END of a switch, new functions at the END of a file. Do not reformat or reorder existing code, so merges stay clean.
- `tools/hos` is an identical copy of `tools/hos.js`. Whenever you change `tools/hos.js`, copy it over `tools/hos` byte for byte.
- Write a plain-node test `scripts/test_<your-task-id>.js` (style: `scripts/test_handoff.js`). Run it, run every other `scripts/test_*` script, run `npm run build` and `npx tsc --noEmit` inside `web/` if you touched the web app. Use `npm install` inside `web/`, not `npm --prefix web install`. Never claim a check passed unless you ran it.
- Every finished task adds `web/src/playgrounds/<task-id>.tsx` (copy `_template.tsx`): fake data only, no network, no disk, no real map writes. Backend tasks get a small replay page on fake data.
- **Windows shell warning:** backslashes inside heredocs get eaten. Create and edit files with your file tools, never with shell heredocs, and never put a lone backslash in a regex built by shell.
- Commit your work on your own branch with a clear message. Do not push. Do not merge.
- Final report (short, plain English): what you built, what could go wrong, which files matter, the playground link `http://localhost:5173/#/playgrounds/<task-id>`, and anything in the contract you disagree with.

## Data contract (all of it lives in the shared map JSON)

- `box.branch` (string): git branch recorded at claim time. The `claim` op accepts `op.branch`.
- `box.lock`: `'red'`, `'amber'` or absent. Computed by the server, never set by clients.
  - `red`: the box has an owner and no review verdict recorded after the claim.
  - `amber`: a verdict of `pass`, `skip` or `hold` exists after the claim and the box's branch is not yet merged (the owner may already have released).
  - absent: nothing claimed, or the branch appears in a laptop's `merged` list.
- `map.laptops[person]` = `{ branch, behind, worktrees, merged, stray, at }`: `branch` string, `behind` number of commits behind `origin/main`, `worktrees` number, `merged` array of local branch names already merged into `origin/main`, `stray` number of uncommitted files, `at` ISO time. Written by op `snapshot` `{ op: 'snapshot', snap: {...} }` (person comes from the request actor). A row older than 15 minutes is "quiet" (UI fades it; the server keeps it).
- `map.reviews[]` (newest last, capped at 200) = `{ id, box, verdict, reason, who, by, tree, at }`. `verdict` is `pass`, `skip`, `fail` or `hold`. `tree` is the git tree hash of the pushed content (`git rev-parse HEAD^{tree}`). `box.review` mirrors the latest record for that box. `box.failRounds` counts consecutive `fail` verdicts and resets on `pass` or `skip`; the second consecutive `fail` creates a needs-you item naming both reasons.
- `hold` means the change touches a protected file and a teammate must approve. Op `approve` `{ id: <box id> }` turns the latest `hold` into a `pass` with reason `approved by <person>`.
- `map.neverLock` and `map.protected`: arrays of glob patterns (matcher: `tools/globs.js`, already written and tested). If missing, the server treats `neverLock` as `['index.html','package.json','package-lock.json','*.css','*.lock']` and `protected` as `[]`. Op `lists` `{ neverLock?, protected? }` replaces whichever arrays are given.
- `box.files` (array of glob patterns): extra paths a box owns beyond its folder. Op `files` `{ id, files }` replaces the array.
- HTTP: `GET /api/review-status?tree=<hash>` returns `{ ok: true, verdict, reason, box, at }` when a `pass` or `skip` record exists for that tree, otherwise `{ ok: false }`.

## `hos` commands and who owns them

| Task id | Owns |
|---|---|
| `git-scanner` | `tools/snapshot.js` (exports `collect(cwd)`), op `snapshot`, `map.laptops`; `hos claim`/`update`/`done` send `branch` (claim) and a best-effort snapshot (never blocks or fails the command); Copy prompt gains `git pull` at the top when the viewing person's laptop has `behind > 0` (`web/src/map/prompts.ts`) |
| `lock-expiry` | `box.lock` computation in `server.js` (recomputed after every op and in the sweeper), clearing on merged branches from `map.laptops[*].merged`, tests with an injectable clock; `hos release` already exists, keep it working |
| `never-lock-list` | `map.neverLock`, `map.protected`, op `lists`, `hos lists`, `hos never-lock add\|rm <pattern>`, `hos protect add\|rm <pattern>`, `hos protected-check [files...]` (default: files changed against `origin/main`) |
| `prepush-review-check` | op `review`, op `approve`, `map.reviews`, `box.review`, `box.failRounds`, `GET /api/review-status`, `hos review <box> pass\|skip\|fail\|hold "<reason>"`, `hos review-status`, `hos approve <box>`, `hos gate install` (writes the git pre-push script), `tools/pre-push.js`. The gate blocks when the server is unreachable and says why in plain words. Emergency skip is `git push --no-verify`, a team agreement. |
| `box-file-ownership` | `box.files`, op `files`, `hos files <box> <globs...>`, `hos where <file>`. A box owns everything under its own folder by default (use the folder path `hos` already resolves for a box), plus its `files` globs. `hos where` answers with the box path or says nobody owns it. |
| `red-team-reviewer` | the reviewer skill (`tools/skills/red-team/`), wrappers for Claude Code, OpenCode and Antigravity, a new numbered rule in `tools/protocol.md` ("before you push, spawn a fresh reviewer and record a verdict"), `tools/rules.js` and `install.js` changes to carry the skill, and `web/src/map/reviewPrompt.ts` plus a "Copy review prompt" button in the box detail panel |
| `agent-cursors-locks` | all UI for cursors, lock tape and copy warnings; reads `box.lock`, `box.owner`, `box.live`, `map.laptops`; builds the playground on fake data and reads real fields once merged |

Tests must not depend on another agent's code being merged. Fake the other side of the contract inside your own test.
