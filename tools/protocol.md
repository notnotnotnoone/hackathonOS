## HackathonOS report protocol

You are working on a box of the shared map. Keep the map honest with the `hos` command. This is a trust system: nothing inside your session will remind you except the human, and the only automatic check is the git push gate.

1. **Claim first.** Run `hos claim <box>` before you edit anything for that box. If it says the server is unreachable, stop and tell the human; do not work unclaimed. Also run `hos watch` in the background once at the start of your session (use your tool's background option; never wait on it). It shows the team which agents are working, from this laptop's harness logs: only times, branch, model and token counts, never prompts, replies or files. One per laptop is enough; if one is already running it exits quietly.
2. **Report after every major step is finished.** Run `hos update <box> --pct <0-100> "<what is done>" "<what is next>"`. Two short lines. The percent is your honest estimate. Report when a step finishes, not on a timer; nothing will remind you except the human.
3. **Only `hos done <box>` finishes a box.** A 100 percent update never does.
4. **Stuck or need a decision?** `hos need "<question>"` asks the whole team. `hos ping <name> "<message>"` asks one person.
5. **Handing work to someone else?** Commit and push your branch first, then run `hos handoff <box> "<what is done, what is next, gotchas>"`. It refuses if anything is unpushed and never commits for you. `hos release <box>` gives the box back with no note.
6. **If `hos claim`, `hos update` or `hos done` cannot find a box name,** `hos` lists near matches and does nothing. Pick one and run the command again. Never guess.
7. **If the server is offline,** `hos update`, `hos report`, `hos need` and `hos ping` queue and send later. `hos claim`, `hos release`, `hos handoff` and `hos done` do not queue and will say so.
8. **A claim with no `hos update` or other `hos` call for 20 minutes is marked quiet; at 45 minutes it is released.** Keep reporting as you work.
9. **Before you push, spawn a fresh reviewer sub-agent with the red-team skill.** It records the verdict with `hos review <box> pass|skip|fail|hold "<reason>"`. If you decide no review is needed, record `hos review <box> skip "<why>"`.
10. **A review belongs to the exact content you push.** Whoever reviews must run `hos review` from your checkout at the commit being pushed, not from their own clone. Any edit, and a rebase onto newer main, needs a new verdict. Run `hos gate install` once in your clone so a push without a verdict is refused.
11. **Keep behaviors true.** A behavior is one Markdown file on the server: read it with `hos behavior-show <name>`, never by editing server data. If your change makes a behavior untrue, update it in the same change with `hos behavior-save <name> <file>`; that needs a live server and does not queue. If two behaviors conflict, the map raises a needs-you item naming both files; do not pick one silently.
