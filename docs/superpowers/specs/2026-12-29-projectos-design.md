# ProjectOS design

Decisions from the 2026-12-29 interview. HackathonOS becomes ProjectOS: a window onto your agents, organised by ideas.

## Problem
After time away you do not know which chat did what, or where you were.

## Decisions
1. **Solo first.** Team features live in a switchable hackathon mode.
2. **The map of ideas is the home screen.** Ideas are concepts, not files or folders.
3. **Visualizer only.** ProjectOS never runs, nags or wakes an agent. No log or file scraping to decide what an agent worked on. No T3 Code integration.
4. **Chats report through `hos`.** "Update ProjectOS" sends: ideas touched, what changed, what is next, finished tasks, and choices made that you did not ask for, with a flowchart change if one is affected.
5. **A sticker is a chat.** It shows on every idea it touched. A quiet chat is faded. A finished chat stays bright until "Got it", then tucks into its ideas, still reopenable.
6. **Unreported chats** sit on a "Lost chats" bench. Nothing else happens to them.
7. **The roadmap (roadmap-gen) is the only task list.** A task can belong to several ideas; more than three means it shows once at the top. In project mode tasks replace claims.
8. **On the map:** each idea shows its "now" and "next" task; version buttons light the ideas a version touches.
9. **Flowcharts** show the journey and the choices you would argue about, no code. Changes are approved in chat.
10. **Onboarding an existing project:** an agent reads it, then interviews you for about 10 minutes and draws.
11. **Roadmap pages are reskinned** to match ProjectOS.
12. **Prompts do not hand-hold:** commands, decisions and hard limits only.

## Not now
T3 Code, auto-nagging, a multi-project home screen, cloud hosting, chart approval on the map.

## Success test
After New Hacks, two weeks on one real project: can you restart from the map alone after days away?
