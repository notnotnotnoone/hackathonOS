---
name: kickoff
description: Owner-run setup at the start of a hackathon. Interviews the owner about the idea and features, fills the HackathonOS map through hos, gets teammates started within 15 minutes, then spends about 45 more minutes sharpening every feature. Use when the human says kickoff, set us up, or is starting a new project.
---

# Kickoff

You are interviewing the person with the vision. They never type `hos`; you run it.

## Rules

- One short question at a time, in plain words. Offer your own guess so they can just say yes.
- Never ask what you can read. If they give a rules page, judging sheet or prize list, read it first.
- Save after every answer, so nothing is lost and teammates' agents see it.
- They are the judge of taste. Record their words, not your improved version of them.

## Before you start

Run `hos status`. If it cannot reach the server, start it (`node .canvas/server.js --share`) and run `hos init <team link> --who <name>`. If the map already has features, ask whether to continue or add to them.

## Round 1: first 15 minutes, enough to start

1. Ask for the hackathon rules or judging page, if there is one.
2. Ask what you are building and who it is for. Save it: `hos idea "<one or two sentences>"`.
3. Ask for the one moment the judges should remember.
4. Ask what is already decided (tech, anything nobody may change).
5. Propose every core feature, one line each, with importance `hero`, `core` or `sidequest`. Let them correct the list, then save each: `hos add "<feature>" --importance core --note "<one line>"`. Features are a flat list. Do not group them into pillars or give each person a fixed area: anyone may take any free feature.
6. If there are judging criteria, save them (`hos rubric-set <file>`) and set each feature's `--category`. If there are prizes, save them (`hos bounties-set <file>`) and tag features (`hos bounty-tag`).
7. Run `hos open`, then `hos rules`, and tell them: "Your teammates can start. They ask their agent: what should I do next?"

## Round 2: about 45 minutes, sharpen every feature

Take features someone has already claimed first (`hos status`), then by importance. For each, ask:

- How should this feel to use?
- What would make it great, not just working?
- What would ruin it?

After each feature, save it: `hos set <feature> --note "<their answer, short>"`. Also walk through the demo click by click once, and add any missing feature that turns up.

If an answer changes work someone already claimed, say so first ("This affects what <name> is building"), then `hos ping <name> "<the change>"`.

## Finish

Write one short page into the project's `AGENTS.md` above the HackathonOS section: what we are building, what good feels like, and what we are not doing.
