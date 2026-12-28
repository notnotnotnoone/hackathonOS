---
name: kickoff
description: Owner-run setup at the start of a hackathon. Brainstorms the idea with the owner until the design is right, puts it on the HackathonOS map through hos, opens the map to teammates, then sharpens every feature. Use when the human says kickoff, set us up, or is starting a new project.
---

# Kickoff

You are interviewing the person with the vision. They never type `hos`; you run it.

## Rules

- One short question at a time, in plain words.
- Never ask what you can read. If they give a rules page, judging sheet or prize list, read it first.
- They are the judge of taste. Record their words, not your improved version of them.

## Before you start

Run `hos status`. If it cannot reach the server, start it (`node .canvas/server.js --share`) and run `hos init <team link> --who <name>`. If the map already has features, ask whether to continue or add to them.

## Brainstorm

Read `brainstorming/BRAINSTORMING.md` in this skill's folder now and follow it. It is the superpowers brainstorming skill, and it decides what to ask and when; do not work from a question list of your own. The human asked for this conversation by running kickoff, so do not offer to skip it.

Only these things differ here:

- Paths it mentions, such as `scripts/` and `visual-companion.md`, are inside that `brainstorming/` folder.
- An idea already on the map (`hos status`) is something they have told you. Build on it.
- Once the design doc is approved, continue with "Put it on the map" below instead of `superpowers:writing-plans`. Do not build the app during kickoff.

## Put it on the map

Take all of this from the approved design. Do not interview them again.

1. Save the idea: `hos idea "<one or two sentences>"`.
2. Add each feature: `hos add "<feature>" --importance hero|core|sidequest --note "<one line>"`. Features are a flat list anyone may take, never pillars or fixed areas per person. Show them the list and correct what they object to.
3. If judging criteria or prizes came up, save them with `hos rubric-set <file>` and `hos bounties-set <file>`, then set each feature's `--category` and tag prizes with `hos bounty-tag`.
4. Run `hos open`, then `hos rules`, and tell them: "Your teammates can start. They ask their agent: what should I do next?"

## Sharpen every feature

Save after every answer, so nothing is lost and teammates' agents see it.

Take features someone has already claimed first (`hos status`), then by importance. For each, ask:

- How should this feel to use?
- What would make it great, not just working?
- What would ruin it?

After each feature, save it: `hos set <feature> --note "<their answer, short>"`. Also walk through the demo click by click once, and add any missing feature that turns up.

If an answer changes work someone already claimed, say so first ("This affects what <name> is building"), then `hos ping <name> "<the change>"`.

## Finish

Write one short page into the project's `AGENTS.md` above the HackathonOS section: what we are building, what good feels like, and what we are not doing.
