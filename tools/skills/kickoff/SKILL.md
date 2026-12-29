---
name: kickoff
description: Owner-run setup at the start of a hackathon. An hour of brainstorming with the owner, with the features on the HackathonOS map and teammates started by minute 30. Use when the human says kickoff, set us up, or is starting a new project.
---

# Kickoff

A brainstorm of about an hour, following `brainstorming/BRAINSTORMING.md` in this folder (its paths are relative to that folder). The human already asked for it, so don't offer to skip it. Build nothing during kickoff.

The server: `hos status`; if unreachable, `node .canvas/server.js --share`, then `hos init <team link> --who <name>`. Anything already on the map is something the human told you.

## By minute 30: the map is up

1. `hos idea "<one or two sentences>"`
2. Per feature: `hos add "<feature>" --importance hero|core|sidequest --note "<one line>"`. A flat list anyone may take, no fixed areas per person. Unsettled points go in the note as "Still open: ...".
3. Judging criteria or prizes: `hos rubric-set <file>`, `hos bounties-set <file>`, each feature's `--category`, `hos bounty-tag`.
4. `hos open`, then `hos rules`, then tell them teammates can start.

## Minutes 30 to 60

Keep going, feature by feature, saving with `hos set` or `hos add`. If a change affects claimed work, say so and `hos ping <name>`.

## Finish

The design doc takes the place of `superpowers:writing-plans`. Once approved, add one short page to the project's `AGENTS.md` above the HackathonOS section: what we are building, what good feels like, what we are not doing.
