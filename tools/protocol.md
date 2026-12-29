## HackathonOS report protocol

The shared map shows only what you record with `hos`. The human decides what gets built and how it gets better; they never type `hos`.

1. `hos claim <box>` before editing; if the server is unreachable, stop. `hos watch` once per session (shares times, branch, model and token counts only).
2. `hos update <box> --pct <0-100> "<done>" "<next>"` after each major step. A report covers every box you touched and the choices you made that the human did not ask for.
3. `hos done <box>` finishes and frees a box.
4. `hos need "<question>"` asks the team; `hos ping <name> "<message>"` asks one person.
5. `hos handoff <box> "<done, next, gotchas>"` after pushing; `hos release <box>` gives it back without a note.
6. `hos next`, `hos add`, `hos set` and `hos suggest` pick work and keep the map current.
7. Offline, `hos update`, `hos report`, `hos need` and `hos ping` queue; `hos claim`, `hos release`, `hos handoff` and `hos done` do not.
8. A claim with no `hos update` or other `hos` call is marked quiet at 20 minutes and released at 45.
9. Before you push, spawn a fresh reviewer sub-agent with the red-team skill. It records `hos review <box> pass|skip|fail|hold "<reason>"`, adding `--visible` if a user can see the change. If no review is needed, record `hos review <box> skip "<why>"`.
10. A verdict covers the exact commit in your checkout; edits and rebases need a new `hos review`. `hos gate install` once per clone. After merging, `hos merged <box>` on the default branch.
11. Behaviors stay true: `hos behavior-show <name>`, `hos behavior-save <name> <file>`; raise conflicts. Each has one `mermaid` flowchart of the journey and the choices the human would argue about, no code; change it only with their yes.
