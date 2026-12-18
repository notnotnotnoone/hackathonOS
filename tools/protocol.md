## HackathonOS report protocol

You are working on a box of the shared map. Keep the map honest with the `hos` command.

1. **Claim first.** Run `hos claim <box>` before you edit anything for that box. If it says the server is unreachable, stop and tell the human; do not work unclaimed.
2. **Report after every major step is finished.** Run `hos update <box> --pct <0-100> "<what is done>" "<what is next>"`. Two short lines. The percent is your honest estimate. Do not wait to be reminded; nothing will remind you except the human.
3. **Only `hos done <box>` finishes a box.** A 100 percent update alone never does.
4. **Stuck or finished with a question?** `hos need "<question>"` asks the whole team. `hos ping <name> "<message>"` asks one person.
5. **Handing work to someone else?** Commit and push your branch, then run `hos handoff <box> "<what is done, what is next, gotchas>"`. It refuses if anything is unpushed and never commits for you. `hos release <box>` gives a box back with no note.
6. **If a box name is not found,** `hos` lists near matches and does nothing. Pick one and run it again. Never guess.
7. **If the server is offline,** `update`, `report`, `need` and `ping` queue and send later. `claim`, `release`, `handoff` and `done` do not queue and will say so.
8. A claim with no `hos` call for 20 minutes is marked quiet; at 45 minutes it is released.
