# Session decisions (2026-12-16)

Decisions made while working on HackathonOS with Claude Code after the Gemini brainstorm. The plan cites these as `S1` to `S17`. Where they conflict with the brainstorm transcript, these win, because they came later.

| ID | Decision |
|---|---|
| S1 | **The core purpose is trust.** Before, the owner built the whole app before letting teammates into the repo. Now: settle the stack well ahead, lay out the abstract (the pieces and how they connect), build a semi-detailed thin slice, then teammates start. The map is the line between the owner's decisions (top boxes, connections, shared data shapes) and theirs (what's inside a box). |
| S2 | **Map first.** The command center is the owner's own page. The map fills the screen and a thin "needs you" list runs down one side. |
| S3 | **The Hour-0 flow happens inside the app:** dump the idea, an agent draws ghost boxes, trace the slice, build it, open the rest to the team. |
| S4 | **The red team is an autonomous reviewer** that runs on anyone's machine before each PR. A pass is silent. |
| S5 | **Agents keep Behaviors up to date**, not humans. |
| S6 | **Tools:** the owner uses Claude Code and OpenCode, Jeremy uses Claude Code, Gretzky uses Antigravity. The owner believes they saw T3 Code burn Antigravity quota faster than running it directly. |
| S7 | **Phase sizing rule:** backend work is cheap agent labor ("free coal"); UI craft is the bottleneck. At most one major UI "Taste Boss" per phase. |
| S8 | **Pure meat proxy:** no replies through T3 Code and no log readers. Agents report their own status. |
| S9 | **Local network only:** no cloud hosting and no Vercel. All three sit at the same table. |
| S10 | **Plan shape:** ten phases, each one a version, tracked with roadmap-gen, about 30% of the brainstorm's length, with work mixed so no phase is all one kind. |
| S11 | **No design-doc ceremony:** "build it intuitively." A working v0 (`server.js`, `index.html`) already exists. |
| S12 | **No versioned component copies.** Keeping `Mic.lv1.tsx` through `Mic.lv7.tsx` clutters the repo, so levels must be stored another way. |
| S13 | **T3 Code was briefly considered as the command center**, with the owner and Jeremy in T3 Code and Gretzky native in Antigravity. Superseded by S8. |
| S14 | **Vercel previews and a hosted dashboard were briefly considered** for levels and team access. Superseded by S9. |
| S15 | **The plan was then expanded to about three times that length** at the owner's request, and reviewed by an adversarial reviewer. |
| S16 | **The look is the usual dark canvas tool, sharpened**, chosen over lockout tags, site plan, heavy type, airport signs and a tabbed manual. Locked boxes get a solid red strip with the name, stale ones an amber striped strip. |
| S17 | **Switch the page to React** (Vite, TypeScript, Tailwind, shadcn) so parts from 21st.dev and React Flow can be used. The owner accepted the costs: a build step and more ways for cheap models to make mistakes. |
