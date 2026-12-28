# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## How it works now

Everyone talks to their own agent; the agents keep the map. The map is a picture of the work, not a control panel: one menu button and no toolbar. The agent asks "How can we make this better?" and builds from the human's answer, and never hands them a prompt to paste. `/kickoff` sets a project up. Features are a flat list anyone can take, ranked by how neglected they are.

## Users

Three people on one team at a 36-hour hackathon (New Hacks 2027), each driving several AI coding agents at once:

- **The owner.** Sets direction, owns the top-level boxes, connections and shared data shapes, and has the final say on taste. Uses Claude Code and OpenCode.
- **Jeremy.** Builds most of the backend; largest agent budget. Uses Claude Code.
- **Gretzky.** Builds inside claimed boxes. Uses Antigravity directly.

Their job in the tool: see what the app is made of, who (and which agent) is working where, what needs the owner, and copy the right prompt for the next piece of work.

A secondary audience is portfolio viewers after the event, who see screenshots or a walkthrough of the tool.

## Product Purpose

HackathonOS exists so the owner can trust teammates with the build. The owner settles the stack, draws the app as a map of boxes and connections, builds one thin working slice, then opens the rest of the map so teammates claim boxes and build inside them. The map is the line between the owner's decisions and theirs; anything that crosses it lands in the owner's "needs you" list.

Success: at the event, nobody waits on the owner to start, nobody juggles dozens of untracked chats, and the owner's structural decisions survive 36 hours of parallel agent work.

## Positioning

It is a "meat proxy": HackathonOS never runs an agent. It writes prompts that people paste into whatever agent they already use, and agents report back through a one-line `hos` shell command. That is why it works across Claude Code, OpenCode and Antigravity at once, with no integration with any of them.

## Operating Context

- A browser tab on each person's laptop that they alt-tab to between agent chats. It is glanced at in short bursts, not stared at.
- All three at one table on a phone hotspot; served from one laptop over the local network. No cloud.
- Long, tired sessions, including overnight.
- Agents act on short shell output; humans act on the map and the copied prompts.

## Capabilities and Constraints

- Stack (decided 2026-12-16): React + TypeScript with Vite, Tailwind CSS and shadcn/ui, in `web/`. `server.js` stays the dependency-free Node API and serves the built `web/dist`. Parts may be pulled from 21st.dev and restyled.
- The original v0: `server.js` and `index.html` (single page), kept until the React page replaces it. Map of draggable boxes with links, crumbs, a who-select, a needs-you panel, a detail panel and Copy-prompt buttons.
- Plain HTTP on a local network address, so the async clipboard API may be blocked; copying needs a selectable-text fallback.
- Ten planned phases (0.1–1.0) in `docs/PLAN.md` and `docs/roadmap/`. At most one major UI piece ("Taste Boss") per phase.
- Terms: box, map, slice, claim, needs you, owner's line, behavior, red team, sprout, level, `hos`.
- The Plaintext Test: if one sentence to an agent does it, it doesn't get a button.

## Brand Commitments

- Name: HackathonOS.
- Voice: plain and terse. Short literal labels ("Claim", "Needs you (3)", "Copied"). No game-flavored copy in actions, toasts or errors, even though the plan uses words like Taste Boss internally.

## Evidence on Hand

- `docs/PLAN.md` (full plan), `docs/PLAN-SHORT.md`, `docs/sources/` (brainstorm transcript and session decisions).
- No real usage data, screenshots or testimonials yet. Do not fabricate them.

## Product Principles

1. **The map is the product.** Everything else is a panel beside it.
2. **Glanceable over complete.** A teammate alt-tabbing in for three seconds must see who is where and what needs attention.
3. **Never block work.** The tool reports and suggests; it doesn't gate anyone except at the owner's line.
4. **Prompts, not integrations.** Anything agent-facing works by paste and shell command.
5. **One taste decision per phase.** UI effort is the scarce resource.
