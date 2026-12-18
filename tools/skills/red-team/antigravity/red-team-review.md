---
description: Fresh-eyes reviewer for a HackathonOS box before pushing
---

# Red-team review

Run a fresh-eyes review of one HackathonOS box before its branch is pushed, then
record the verdict with `hos review`.

## Steps

1. Read the red-team skill at `.canvas/skills/red-team/SKILL.md` and `AGENTS.md`.
2. Ask the user for the box path if they did not give one. Never guess box names.
3. Follow the skill checks: build and tests pass; files stayed inside the claimed box
   (`hos where <file>` and `hos files <box>`); no protected file changed
   (`hos protected-check`); box behaviours and notes match the code; `AGENTS.md` style
   rules hold.
4. Do not edit code, do not commit and do not push.
5. Record the verdict with `hos review <box> pass|skip|fail|hold "<reason>"`.
6. Reply with one line on pass, the smallest fix instruction on fail (tell the writing
   agent to stop after the second consecutive fail and wait), or the protected file
   names on hold.
