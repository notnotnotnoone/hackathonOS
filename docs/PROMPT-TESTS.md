# Prompt acceptance checklist (owner runs)

The automated checks prove the two prompts contain the right sections, schema,
commands and layout rules, and that `checkMapDraft` accepts the worked example
and rejects bad drafts. They do **not** prove a real agent follows the prompts.
These runs do, and the three tasks stay `unverified` until they pass.

## Before you start

- Start the HackathonOS server (team mode is fine, or local mode if `hos` is on
  your PATH and `HOS_URL` / `HOS_KEY` are set). Open the map page.
- Use one fresh agent chat per run, with no prior context and no repo files it
  did not create.
- The study-app idea is exactly: **`talk to it and it quizzes you back`**.
- Run the automated checks first (you can ask your agent to run them):

  ```bash
  node scripts/test_prompts.mjs
  cd web && npm run build && npm run lint
  ```

## Draw my map — 3 clean runs

Do this three times from an empty map (fresh canvas or delete the draft boxes
from the previous run; keep the idea text). Every run must succeed with **no
hand repair** to the imported map.

1. Set the map's Idea to `talk to it and it quizzes you back` and save it.
2. Click **Draw my map**.
   - On a plain-HTTP network address the clipboard is blocked: the copy dialog
     must open with the full prompt, pre-selected. Press Ctrl+C (or try Copy).
   - On localhost Copy may succeed directly instead.
3. Paste the prompt into a fresh agent chat. Let it write `map-draft.json` and
   run `hos map-import map-draft.json`.
4. Check the result on the map:
   - [ ] 3 to 7 top-level boxes, all `ghost`, owner empty.
   - [ ] Each box is a system a user would recognise (for example Voice, Quiz
         brain, Screen), not a technical layer (API, Backend, Utils).
   - [ ] Each box has a one- or two-sentence note about what it does for the user.
   - [ ] Boxes are laid out left-to-right, 210 px apart, rows 130 px apart.
   - [ ] Links exist for pairs that pass data; `hos map-import` reported a clean
         one-line result with no repairs.
   - [ ] The agent wrote no app code.
5. Record the run (pass/fail). Re-run on an empty map twice more; all 3 must be
   clean. If a run fails, turn the failure into one sentence in
   `web/src/map/prompts.ts` (`drawMapPrompt`) and re-run.

## Build slice — 1 clean run (3 in a row before shipping 0.1)

Use a map drawn by Draw my map (or an equivalent clean map) with the same idea.

1. Trace a thin path end to end, for example **Voice → Quiz brain → Screen**.
2. Click **Build slice** (enabled once the slice has at least one box). Copy the
   prompt from the copy dialog.
3. Paste it into a fresh agent chat in an empty folder / worktree. Let the agent
   build the slice, writing `AGENTS.md`, `README.md` and placeholder folders.
4. Check the result:
   - [ ] The traced path runs end to end from one command, using the stack the
         agent chose; a teammate can start it from the README's **How to run it**
         section alone (test it in a second terminal or on another laptop).
   - [ ] Every box in the map has its own folder, named in kebab-case after the
         box title; each slice box folder holds real code.
   - [ ] Every box outside the slice has a labelled placeholder folder with only
         a `README.md` saying what that box will do; no code in it.
   - [ ] `AGENTS.md` states the stack, the folder rule, the style rules and the
         report protocol (`hos claim`, `hos report`, `hos need`, `hos done`).
   - [ ] `README.md` ends with a short **How to run it** section.
   - [ ] Slice boxes were marked solid with `hos done <path>`.
   - [ ] Nothing outside the slice, connections or shared data shapes was changed
         without a `hos need` item to the owner.
5. Record the run. A failure becomes a sentence in
   `web/src/map/prompts.ts` (`buildSlicePrompt`) and a fresh run.

## Report protocol — 3 clean runs per harness (9 total)

Paste the **Copy prompt** for a box into a fresh agent chat in each harness
(**Antigravity first**, then Claude Code and OpenCode) and ask for one tiny job:
**`add a box called Test and tick off its three steps`**. Do not send any
reminders during a run. Repeat in a fresh chat until each harness has 3 clean
runs in a row (9 total).

For each run, pass means all of these happen on the map with no hand repair:
- [ ] The box goes **claimed** first — the agent ran `hos claim` before editing.
- [ ] The box shows a **status with a percent** — the agent ran
      `hos update <box> --pct N "done" "next"` after every major step.
- [ ] The box goes **done** — only `hos done <box>` finished it, not a 100
      percent update.
- [ ] There were **no reminders** from you and **no permission prompt for
      `hos`** in that harness.

If any harness fails a run, tighten the footer in `web/src/map/prompts.ts` (and
`tools/protocol.md`), re-run `node scripts/test_prompts.mjs`, and redo the whole
3-runs-per-harness set.

## When all checks pass

Ask your agent to mark `copy-dialog`, `draw-map-prompt`, `build-slice-prompt`
and `report-protocol` done on the roadmap with the run results as the note.
