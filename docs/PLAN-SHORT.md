# HackathonOS in short

The readable version of [PLAN.md](PLAN.md), at about a tenth of its length. When the two disagree, PLAN.md is the detailed source.

## The idea

Last hackathon, you built nearly the whole app before letting Gretzky and Jeremy touch the repo, because you didn't trust them with the big decisions. They waited, and Jeremy ended up juggling about 80 chats.

HackathonOS changes the order:

1. **Stack decided before the event.**
2. **You draw the app as boxes and connections.** Those are your decisions.
3. **You build one thin path that works end to end.** It shows how everything should look and connect.
4. **You press Open.** They claim the other boxes and build inside them.

The map is **the line between your decisions and theirs**. You own the top boxes, the connections and the shared data shapes. They own what's inside a box. Anything that tries to cross the line lands in your "needs you" list.

## Rules that never change

- **One big UI piece per phase.** UI needs your eye; backend is cheap agent work.
- **HackathonOS never runs an agent.** It writes prompts, and people paste them.
- **Agents report themselves** with a small `hos` command: claim, report, need, done.
- **Local network only.** Same table, phone hotspot, no cloud.
- **The Plaintext Test.** If one sentence to an agent does it, it doesn't get a button.
- **Every phase ends usable.**

## Models

| Model | Use it for |
|---|---|
| **DeepSeek** | All backend work, prompt writing, scripts, and light UI that reuses existing styles |
| **Claude Sonnet** | Medium UI: new panels or views built from the existing style |
| **Claude Opus** | The highest UI: each phase's Taste Boss, and anything that sets the look others copy |

People's events, such as the trial run, need no model.

## The ten phases

Each phase lists its one big UI piece (the Taste Boss) and every task with its model.

### 0.1 Face: three laptops, one map, one slice

Done when a box added on one laptop shows on the others within a second, and Draw my map and Build slice work three times in a row.

| Task | Model |
|---|---|
| **Taste Boss: visual identity** (one stylesheet everything copies) | Opus |
| LAN team mode with a key per person; server enforces your line | DeepSeek |
| Install into `.canvas/`, `hos init`, Windows shim | DeepSeek |
| Minimal `hos`: claim, report, need, done, map-import | DeepSeek |
| Allow `hos` in Claude Code and Antigravity without prompts | DeepSeek |
| One copy of the data on the server laptop, with history | DeepSeek |
| Reject or repair bad map drafts | DeepSeek |
| Live updates instead of polling | DeepSeek |
| Copy dialog that works on plain HTTP | DeepSeek |
| Draw my map prompt | DeepSeek |
| Build slice prompt | DeepSeek |

### 0.2 Dive: fly anywhere, every agent reports

Done when agents in all three harnesses report without reminders, and zooming to a detail and back takes under two seconds.

| Task | Model |
|---|---|
| **Taste Boss: zoom camera** with fly-to and breadcrumbs | Opus |
| Full `hos`: release, handoff notes, ping, offline outbox | DeepSeek |
| Claim timers: stale at 10 minutes, released at 30 | DeepSeek |
| Fuel levels and handoff notes store | DeepSeek |
| Rules compiler script for `AGENTS.md` | DeepSeek |
| Report rules in `AGENTS.md` and the prompt footer | DeepSeek |
| Handoff prompts | DeepSeek |
| Needs-you list, reports on boxes, fuel bar | Sonnet |

Test Antigravity first: everything depends on it running `hos`.

### 0.3 War room: see every agent, review every change

Done when cursors show within a second, a dead agent's lock clears, and the red team catches planted bugs.

| Task | Model |
|---|---|
| **Taste Boss: agent cursors and lock boxes** | Opus |
| Lock colors from timers, reviews and merges | DeepSeek |
| Never-lock and protected file lists | DeepSeek |
| Which files each box owns | DeepSeek |
| Git scanner and `hos watch` | DeepSeek |
| Pre-push hook that needs a review pass | DeepSeek |
| Red-team reviewer, based on an existing review skill | DeepSeek |
| Hygiene counts with Sweep and Triage | DeepSeek |

### 0.4 Laws: rules as text with live links

Done when a highlighted behavior gets built without questions, and the red team catches code and behavior disagreeing. Then you run the trial.

| Task | Model |
|---|---|
| **Taste Boss: behaviors with clickable `@` pills** | Opus |
| `@` parser | DeepSeek |
| Behavior store on the server | DeepSeek |
| Agents keep behaviors true, red-team check | DeepSeek |
| Kill feed | DeepSeek |
| Trial run: three to four hours, toy idea | You three |

**0.1 to 0.4 is the kit for New Hacks.** Finish it with a few days to spare.

### 0.5 North star: goals beside the map

Done when blast radius for three goals matches your picks and finds one surprise.

| Task | Model |
|---|---|
| **Taste Boss: goals rail with blast threads** | Opus |
| Goals store | DeepSeek |
| Rubric and bounty stores | DeepSeek |
| Blast-radius prompt | DeepSeek |
| Bounty tagging prompt | DeepSeek |
| Rubric and prize import prompt | DeepSeek |
| Bounty badges | DeepSeek |

### 0.6 Spin: one button, best next task

Done when ten rolls never pick sealed or locked boxes and favor hungry demo boxes.

| Task | Model |
|---|---|
| **Taste Boss: roulette button and roll card** | Opus |
| Priority score | DeepSeek |
| Who can roll what | DeepSeek |
| Level counting with tagged merges | DeepSeek |
| Quick-hit and open-ended prompts | DeepSeek |
| Plain level and sealed text on boxes | DeepSeek |
| Catch me up | DeepSeek |

### 0.7 Knobs: tune real values live

Done when knobs work on three components and Apply sets the exact values.

| Task | Model |
|---|---|
| **Taste Boss: sandboxes with knobs**, also used as the backend test bench | Opus |
| Sandbox convention and check | DeepSeek |
| Sandbox serving across laptops | DeepSeek |
| Backend test runner | DeepSeek |
| Apply-values and add-sandbox prompts | DeepSeek |

### 0.8 Ghosts: ideas sprout off the map

Done when a feral seed makes three running prototypes and picking one is one click.

| Task | Model |
|---|---|
| **Taste Boss: sprouts with seed card and leash** | Opus |
| One worktree, branch and port per prototype | DeepSeek |
| Graveyard store | DeepSeek |
| Tight, loose and feral prompts | DeepSeek |
| Graveyard in `AGENTS.md` | DeepSeek |
| Side-by-side compare | Sonnet |

### 0.9 Time machine: scrub a component's history

Done when five levels scrub in under three seconds each.

| Task | Model |
|---|---|
| **Taste Boss: level scrubber** | Opus |
| Level builder from tagged commits | DeepSeek |
| Restore-a-level prompt | DeepSeek |
| Table display screen | Sonnet |

### 1.0 Showtime: rehearse the demo

Done when the mock hackathon is finished and the demo rehearses smoothly.

| Task | Model |
|---|---|
| **Taste Boss: narration line, stops and script cards** | Opus |
| Demo presets | DeepSeek |
| Seed the app to any demo stop | DeepSeek |
| Reusable template for any hackathon | DeepSeek |
| Devpost draft prompt | DeepSeek |
| Rehearse stepping and stopwatch | Sonnet |
| Mock hackathon: about six hours | You three |

## Chats during New Hacks

| Chat | Model | Why |
|---|---|---|
| Draw my map | DeepSeek | It only writes boxes; you fix them by hand |
| Build slice | **Opus** | Everyone copies its look and structure |
| Backend boxes | DeepSeek | Cheap and plentiful |
| Light UI boxes (lists, forms, settings) | DeepSeek | Reuses the slice's style |
| Main screens and anything on the demo path | Sonnet, or Opus for the first impression | Judges see these |
| Red-team reviews | DeepSeek | Runs on every change, so it must be cheap |
| Handoff and catch-me-up | DeepSeek | Summaries |

If DeepSeek's red team misses real bugs during the trial, move reviews up to Sonnet; that's the one place I'd expect the cheap model to fall short.

## Schedule

Assuming New Hacks is around 15 January (check the date):

- **17–21 Dec:** 0.1
- **22–28 Dec:** 0.2
- **29 Dec – 4 Jan:** 0.3
- **5–9 Jan:** 0.4
- **10 Jan:** trial run
- **11–13 Jan:** fixes only
- **14 Jan:** freeze
- **The event**
- **After the event:** 0.5 to 1.0, one a week

Inside each phase, do the backend first; the Taste Boss can slip past the event.

## New Hacks, hour by hour

1. **0:00–0:30.** Talk it out. You draw the map, write two or three behaviors and trace the slice. Gretzky tests the riskiest API, and Jeremy sets up keys and the database.
2. **0:30–1:00.** The slice builds while you sharpen the notes on the other boxes.
3. **~1:00.** Open to the team.
4. **1:00–24:00.**
   - They claim boxes, with three agents each at most.
   - You answer needs-you items and polish what judges will see.
   - Every two hours, everyone clicks through the demo.
   - Sleep in shifts, and cut dead boxes around Hour 18.
5. **24:00–36:00.** Fix the demo path, polish only that, rehearse three times, write the Devpost and freeze.

## Budget

| Person | Before the event | Keep for the event |
|---|---|---|
| Jeremy | Most of the build work | At least half |
| You | Taste work | At least half |
| Gretzky | Antigravity tests only | Almost all |

Check when each plan resets.

## Cut, so don't build

- Scope guillotine
- Projector simulator
- File-size alarms
- Code transplant from old repos
- Inspiration drops
- Fake-data button
- Q&A deck
- Schema-drift wires
- Separate idea and goal maps
- Hard blocks for messy repos
- T3 Code integration
- Log readers
- Cloud and Vercel
- Versioned component files

## Open questions

- Does Antigravity run `hos` without asking each time?
- Does New Hacks allow code written before the event?
- What's the real date?
- What does one red-team review cost?
