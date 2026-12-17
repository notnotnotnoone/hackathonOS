# UI fixes handoff (from the 2026-12-17 critique)

For the agent working in a separate worktree. Full report: `.impeccable/critique/2026-12-17T14-30-38Z__web-src-app-tsx.md` (score 19/40).

## Before you start

- **Start your worktree from the commit that contains the top-5 fixes.** Until that commit exists, `HEAD` does not have `web/src/theme/`, `Dev.tsx` or the current map code.
- Line numbers below are from before those fixes. Find the code by name, not by number.
- Read `PRODUCT.md` and `CLAUDE.md`. Every commit updates the roadmap (`python scripts/roadmap.py ...`, then `python scripts/check_roadmap.py`).
- Run the app with the `web` entry in `.claude/launch.json`.

## Not yours (the main session is fixing these)

- F1: who is working where is unreadable when zoomed out.
- F2: focus and selection outlines never render.
- F6: section colours collide with status colours.
- F8, F9: effects too loud and ignore reduced motion. Now a quiet ring, sound off by default, and a calm beacon on worked boxes that rolls up to the top-level section.
- F3, F4, F5, F7: needs-you list, copy prompt, who-select and claim, connections between boxes.
- F23: events matched to boxes by title text (done: events now carry a box id).

## Yours

### P1
- [x] **F10** `Map.tsx` box element: `aria-label` is only the title, so claim and state are hidden from screen readers; Space does not activate; focusing an off-screen box does not move the camera. Compose a full label, handle Space, pan on focus.

### P2
- [x] **F11** Escape does not close the Tune panel. Escape should close the topmost panel.
- [x] **F12** The map is not re-fitted on window resize. Re-fit if the user has not moved the camera.
- [x] **F13** The detail panel covers the map and the camera ignores it. Pass the panel's width into `frame()` in `camera.ts`.
- [x] **F14** The activity feed keeps 4 items with no time, no click-to-box and no `aria-live`. Make it a timestamped, clickable, polite live log.
- [x] **F15** The feed overlaps boxes. Reserve its space or collapse it to one line.
- [x] **F16** The background colour field competes with status. Lower its intensity, especially when zoomed in.
- [x] **F17** Expanding a box gives an unreadably small result. Frame the subtree after expanding.
- [x] **F18** `F`, `+`, `-` fire with Ctrl or Cmd held. Ignore modified keys.
- [x] **F19** The mouse wheel cannot scroll the Tune panel: the camera's native wheel listener runs first. Skip `[data-no-pan]` targets there.
- [x] **F20** `Dev.tsx` sliders have no accessible name, and clicking a row resets the value. Use `label htmlFor` and a separate reset button.
- [x] **F21** Tune and Simulate are primary chrome. Move them behind a dev or demo mode (`D`).
- [x] **F22** Simulation Reset and Tune Reset have no undo.
- [x] **F26** Low contrast: white initials on `#18c9a8` (2.1:1) and `#2e7bff` (3.9:1), white 11px on red, the green "built" dot on white.
- [x] **F29** At 375px wide the zoom, Tune and Fit buttons are off-screen and Fit cannot fit. Laptop is the main target.
- [x] **F30** Collapsing an ancestor of the selected box leaves a stale panel. Move the selection to that ancestor.
- [x] **F34** Opening the detail panel does not move focus into it, and the `aside` has no label.

### P3
- [x] **F24** "Locked", "editing" and "claimed" mean the same thing. Say "Claimed".
- [x] **F25** The legend does not explain the built dots, part-strip shades or section colours.
- [x] **F27** No error, empty or disconnected states.
- [x] **F28** No help for shortcuts and gestures. Add a small `?` sheet.
- [x] **F31** Expand buttons have no `aria-expanded`; the page has no headings.
- [x] **F32** Controls are 28 to 32px. Give them bigger hit areas.
- [x] **F33** The title scramble in the detail panel delays reading. Remove it.
