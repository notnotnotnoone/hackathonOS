---
name: kickoff
description: Owner-run setup at the start of a hackathon. An hour of brainstorming with the owner, with the features on the HackathonOS map and teammates started by minute 30. Use when the human says kickoff, set us up, or is starting a new project.
---

# Kickoff

One brainstorm, about an hour long. By minute 30 the map is up and teammates can start; the second half keeps improving it.

Read `brainstorming/BRAINSTORMING.md` in this skill's folder now and follow it for the whole hour. It decides what to ask and how. This file only adds the clock and the map.

## Before you start

Run `date` and remember the start time. Run it again before each of your messages, so you know which minute you are on.

Run `hos status`. If it cannot reach the server, start it (`node .canvas/server.js --share`) and run `hos init <team link> --who <name>`. An idea or features already on the map are things the human has told you: build on them. The human never types `hos`; you run it.

## What differs from the brainstorming skill

- They asked for this conversation by running kickoff, so do not offer to skip it.
- Paths it mentions, such as `scripts/` and `visual-companion.md`, are inside the `brainstorming/` folder.
- The map goes up by minute 30, before the design doc exists. Putting features on the map is not building.
- Write the design doc at the end of the hour, from everything you settled. Once it is approved, finish as below instead of invoking `superpowers:writing-plans`. Do not build the app during kickoff.

## Minutes 0 to 30: get to a map

Brainstorm the whole idea: what it is, why, who it is for, and which way to build it. Go for breadth and leave the details of single features for later.

Around minute 20, start steering towards the feature list. **By minute 30, put up what you have, even if questions are still open.** If they are ready sooner, go sooner.

1. `hos idea "<one or two sentences>"`
2. For each feature: `hos add "<feature>" --importance hero|core|sidequest --note "<one line>"`. A flat list anyone may take, never pillars or fixed areas per person. Put anything unsettled in the note as "Still open: ...".
3. If judging criteria or prizes came up: `hos rubric-set <file>` and `hos bounties-set <file>`, then each feature's `--category`, and `hos bounty-tag`.
4. `hos open`, then `hos rules`.

Tell them: "The map is up and your teammates can start. They ask their agent: what should I do next?" Then carry straight on.

## Minutes 30 to 60: keep iterating

Go back into the brainstorm, now one feature at a time: open questions first, then features someone has claimed (`hos status`), then by importance. Look for features that are missing too.

Save each thing as it is settled, with `hos set <feature> --note "<short>"` or `hos add`. If it changes work someone has claimed, say so first ("This affects what <name> is building"), then `hos ping <name> "<the change>"`.

## Finish

Around minute 60, write the design doc and get it approved. They can stop sooner or keep going. Then write one short page into the project's `AGENTS.md` above the HackathonOS section: what we are building, what good feels like, and what we are not doing.
