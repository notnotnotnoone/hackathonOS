// The scripted hackathon night for Live mode (#/live): one evening, 19:00 to 23:30,
// building "Fridge Raid" from a grey idea to four green boxes on fake data only.
// Every chapter belongs to a feature the app already ships (0.1 Face to 0.3 War Room).
// The toy project's boxes, notes, links and slice live in world.ts.
//
// Runtime relative imports MUST keep the `.ts` extension (e.g. `./model.ts`, `./world.ts`)
// so scripts/test_live_hackathon.js can import this file directly with Node 22 type stripping.

import {
  agentYou,
  approve,
  autoRelease,
  boxOf,
  buildSlice,
  claim,
  done,
  ensureClaimed,
  handoff,
  markBuilt,
  merge,
  openMap,
  ping,
  quiet,
  release,
  review,
  setLaptop,
  setStatus,
  setStatuses,
  traceSlice,
  update,
} from './model.ts'
import { SLICE_IDS } from './world.ts'
import type { Chapter } from './types.ts'

export const CHAPTERS: Chapter[] = [
  {
    id: 'doors-open',
    title: 'Doors open',
    feature: 'Join by name',
    release: '0.1 Face',
    beats: [
      {
        gap: 0,
        clock: '19:00',
        cue: { kind: 'fit' },
        text: (_s, c) =>
          `Welcome, ${c.viewer}. Your coloured chip is you — right there. Priya and Lee are online, and every laptop on the team link shows this same map live.`,
        note: 'Click Who’s here for the team list (online, devices, boxes claimed) and to rename yourself.',
      },
      {
        gap: 4.0,
        clock: '19:02',
        feature: 'Share & shared controls',
        text: 'Share shows one QR code and one link for the whole table; Needs attention and Undo last change are shared by everyone too — no owner role to fight over.',
        note: 'Try clicking Share, Who’s here, or Undo last change after any edit.',
      },
      {
        gap: 4.0,
        clock: '19:06',
        feature: 'Draw my map',
        cue: { kind: 'fit' },
        say: (_s, c) => [
          {
            who: agentYou(c),
            whoName: c.viewer,
            cmd: 'hos map-import draft.json',
            text: 'Imported 4 sections, 8 parts and 27 leaves (39 boxes) with notes and 6 links. Nothing built yet.',
            tone: 'map',
          },
        ],
        text: 'A minute ago the idea was one sentence. You pasted the Draw my map prompt into a fresh chat and got 4 sections, 8 parts and 27 leaves with notes and 6 links — everything grey until built.',
        note: 'Copy prompt on any box gives an agent its exact job; Draw my map and Build slice sit in the top bar.',
      },
    ],
  },
  {
    id: 'draw-the-line',
    title: 'Draw the line',
    feature: 'Trace & Build slice',
    release: '0.1 Face',
    beats: [
      {
        gap: 3.6,
        clock: '19:10',
        feature: 'Trace',
        cue: { kind: 'fit' },
        apply: (s, c) => traceSlice(s, c, SLICE_IDS),
        text: 'Trace draws the thin path that has to work first: Fridge → Add item and its four leaves → Use-by timers → Recipes → Cook now. Bold moving lines are the demo path.',
        note: 'Click Trace then any box to reshape the slice yourself.',
      },
      {
        gap: 3.5,
        clock: '19:12',
        feature: 'Build slice',
        apply: (s, c) => buildSlice(s, c),
        say: (_s, c) => [
          {
            who: agentYou(c),
            whoName: c.viewer,
            cmd: 'hos rules',
            text: 'Compiled AGENTS.md from the map: report protocol plus 39 box paths. Your own rules were left untouched.',
            tone: 'map',
          },
        ],
        text: 'Build slice turns that path into one prompt; your agent builds the traced boxes end to end first, so every other box has a real example to copy. hos rules writes the same protocol into AGENTS.md.',
        note: 'Agent prompts are plain text — nothing runs until a person pastes one into their own chat.',
      },
      {
        gap: 3.4,
        clock: '19:14',
        feature: 'Open to team',
        apply: (s, c) => openMap(s, c),
        text: 'You press Open to team; now teammates and their agents can claim boxes — and not a second before. The map is live.',
      },
    ],
  },
  {
    id: 'first-claim',
    title: 'Your agent takes the first box',
    feature: 'Agent cursors & lock tape',
    release: '0.3 War Room',
    beats: [
      {
        gap: 3.8,
        clock: '19:18',
        feature: 'Agent cursors & lock tape',
        cue: { kind: 'dive', box: 'fridge' },
        apply: (s, c) => {
          claim(s, c, 'add-item', { agent: agentYou(c), by: c.viewer, branch: 'you/add-item' })
          setLaptop(s, c, c.viewer, { branch: 'you/add-item', behind: 3, worktrees: 1, stray: 0 })
        },
        text: 'Your agent runs hos claim fridge/add-item; the box wraps in red hazard tape, a cursor glides in with its status, and your laptop’s behind-main tag warns you have three commits to pull.',
        note: 'Red tape = an agent editing; amber = waiting for review or merge; a cursor only glides when its agent changes box.',
      },
      {
        gap: 3.6,
        clock: '19:19',
        feature: 'hos update by zoom',
        cue: { kind: 'dive', box: 'fridge' },
        apply: (s, c) =>
          update(s, c, 'add-item', {
            agent: agentYou(c),
            by: c.viewer,
            pct: 20,
            lines: ['Building the one-tap add form', 'Wiring photo scan next'],
          }),
        text: 'hos update sends two short lines and an honest percent; far out you see only a dot, mid-zoom an estimate bar, up close the lines and how long ago they were written.',
        note: 'Zoom camera — the director dove into Fridge for you; double-click any box to dive in, Esc climbs back out.',
      },
      {
        gap: 3.4,
        clock: '19:21',
        feature: 'Live status',
        cue: { kind: 'dive', box: 'fridge' },
        apply: (s, c) => {
          update(s, c, 'add-item', {
            agent: agentYou(c),
            by: c.viewer,
            pct: 45,
            lines: ['Add form works; photo scan half done', 'Testing date guesses on blurry receipts'],
          })
          setStatus(s, 'add-input', 'solid')
        },
        text: 'No reminder, no asking — the cursor pill and the box update on every laptop the moment the agent reports; dive in and out and the status changes how much it tells you.',
      },
      {
        gap: 3.4,
        clock: '19:25',
        cue: { kind: 'dive', box: 'fridge' },
        apply: (s, c) => {
          update(s, c, 'add-item', {
            agent: agentYou(c),
            by: c.viewer,
            pct: 80,
            lines: ['Date guess lands the right day', 'Finishing quick picks and error states'],
          })
          setStatuses(s, ['add-photo', 'add-date'], 'solid')
          setStatus(s, 'add-picks', 'building')
        },
        text: 'Eighty percent, two lines, and the leaves behind the box turning solid as they land; expand Add item or dive in — the parts strip shows the real state of every piece.',
      },
    ],
  },
  {
    id: 'teammates-pile-in',
    title: 'Teammates pile in',
    feature: 'Agent cursors across laptops',
    release: '0.2 Dive',
    beats: [
      {
        gap: 3.6,
        clock: '19:30',
        feature: 'Agent cursors',
        cue: { kind: 'fit' },
        apply: (s, c) => {
          claim(s, c, 'use-by-timers', { agent: 'Priya-Claude', by: 'Priya', branch: 'priya/use-by-timers' })
          setLaptop(s, c, 'Priya', { branch: 'priya/use-by-timers', behind: 0, worktrees: 1, stray: 0 })
        },
        text: 'Priya’s agent claims Use-by timers; a second cursor glides onto the map; three laptops, one shared picture, nobody has to ask who is doing what.',
      },
      {
        gap: 3.2,
        clock: '19:31',
        feature: 'Live push',
        cue: { kind: 'fit' },
        apply: (s, c) => {
          update(s, c, 'use-by-timers', {
            agent: 'Priya-Claude',
            by: 'Priya',
            pct: 35,
            lines: ['Expiry chips sort by date', 'Next: amber warning at 48 hours'],
          })
          setStatus(s, 'timers-chips', 'solid')
          setStatus(s, 'timers-amber', 'building')
        },
        text: 'The moment she reports, every screen updates within a second; open on another laptop and it is the same cursor, same box, same two lines.',
      },
      {
        gap: 3.4,
        clock: '19:34',
        feature: 'Agent cursors',
        cue: { kind: 'fit' },
        apply: (s, c) => {
          claim(s, c, 'cook-now', { agent: 'Lee-OpenCode', by: 'Lee', branch: 'lee/cook-now' })
          setLaptop(s, c, 'Lee', { branch: 'lee/cook-now', behind: 0, worktrees: 1, stray: 0 })
        },
        text: 'Lee’s agent claims Cook now; three cursors now sit on the map, each one a live claim, each one gliding only when its agent actually moves.',
      },
      {
        gap: 3.4,
        clock: '19:36',
        feature: 'Needs attention stays calm',
        cue: { kind: 'fit' },
        apply: (s, c) =>
          update(s, c, 'cook-now', {
            agent: 'Lee-OpenCode',
            by: 'Lee',
            pct: 40,
            lines: ['Matching recipes to expiring items', 'Next: time badges on each idea'],
          }),
        text: 'Priya reports 35 percent, Lee 40; the boxes fill with an estimate bar and two short lines, and Needs attention stays quiet while everything is on track.',
      },
    ],
  },
  {
    id: 'red-team',
    title: 'The red team earns its keep',
    feature: 'Red-team reviewer & push gate',
    release: '0.3 War Room',
    beats: [
      {
        gap: 3.8,
        clock: '19:52',
        feature: 'Push gate',
        cue: { kind: 'dive', box: 'fridge' },
        apply: (s, c) => {
          update(s, c, 'use-by-timers', {
            agent: 'Priya-Claude',
            by: 'Priya',
            pct: 55,
            lines: ['Expiry chips and warning bar in', 'Next: red alert state'],
          })
          setStatus(s, 'timers-amber', 'solid')
          setStatus(s, 'timers-red', 'building')
        },
        say: [
          {
            who: 'Priya-Claude',
            whoName: 'Priya',
            cmd: 'git push',
            text: 'Refused by the pre-push gate: no review verdict recorded for this tree. Spawning a fresh red-team reviewer in a new chat…',
            tone: 'gate',
            boxId: 'use-by-timers',
          },
        ],
        text: 'Priya’s agent tries to push; the hook refuses because this tree has no review verdict yet, so it spawns a fresh red-team reviewer in a new chat.',
        note: 'The gate blocks a missing verdict — and refuses too when the team server cannot be reached.',
      },
      {
        gap: 3.6,
        clock: '19:55',
        feature: 'Red-team reviewer',
        cue: { kind: 'dive', box: 'fridge' },
        apply: (s, c) =>
          review(s, c, 'use-by-timers', {
            verdict: 'fail',
            reason: 'Expiry sort compares formatted dates, so 04/12 lands after 05/01. Sort by ISO date before merging.',
            by: 'Priya',
            tree: '4f2a9c1',
          }),
        text: 'The red team catches a real bug: dates sorted as text put 04/12 after 05/01; a fail names the smallest fix and the box stays red; a pass stays silent when there is nothing to say.',
        note: 'One fail is a nudge back to the agent; a second fail on the same box lands in Needs attention.',
      },
      {
        gap: 3.6,
        clock: '20:02',
        cue: { kind: 'dive', box: 'fridge' },
        apply: (s, c) => {
          update(s, c, 'use-by-timers', {
            agent: 'Priya-Claude',
            by: 'Priya',
            pct: 75,
            lines: ['Sorting real dates; both timezone cases pass', 'Re-running the red team next'],
          })
          setStatus(s, 'timers-red', 'solid')
          setStatus(s, 'timers-snooze', 'building')
        },
        text: 'The agent fixes the date sort and reports again; same box, same cursor, new two-line status.',
      },
      {
        gap: 3.4,
        clock: '20:05',
        feature: 'Locks follow review',
        cue: { kind: 'dive', box: 'fridge' },
        apply: (s, c) =>
          review(s, c, 'use-by-timers', {
            verdict: 'pass',
            reason: 'Dates sort as ISO dates; both timezone cases pass.',
            by: 'Priya',
            tree: 'b81e3d0',
          }),
        text: 'Second look passes; the tape turns from red to amber — work is done, waiting on a merge; a clean pass adds nothing to Needs attention.',
      },
      {
        gap: 3.6,
        clock: '20:10',
        feature: 'Git snapshot clears locks',
        cue: { kind: 'dive', box: 'fridge' },
        apply: (s, c) => merge(s, c, 'use-by-timers', { person: 'Priya', branch: 'priya/use-by-timers' }),
        text: 'Merged; the very next hos call from Priya’s laptop attaches a git snapshot, the server sees the branch on main and clears the tape; nobody unlocked anything by hand.',
        note: 'The snapshot rides on commands agents already run — no background watcher.',
      },
      {
        gap: 3.6,
        clock: '20:12',
        feature: 'Done means checked',
        cue: { kind: 'dive', box: 'fridge' },
        apply: (s, c) => {
          done(s, c, 'use-by-timers', { agent: 'Priya-Claude', by: 'Priya' })
          setStatuses(s, ['timers-chips', 'timers-amber', 'timers-red', 'timers-snooze'], 'solid')
          markBuilt(s, c, 'use-by-timers', { by: c.viewer, who: c.viewer })
        },
        text: 'The agent runs hos done, the check-it card appears, and you press Mark built: one green box, properly finished. A 100 percent estimate alone would never have turned it green.',
      },
    ],
  },
  {
    id: 'done-green',
    title: 'Done, checked, green',
    feature: 'hos done & Mark built',
    release: '0.2 Dive',
    beats: [
      {
        gap: 3.8,
        clock: '20:16',
        feature: '100% is only an estimate',
        cue: { kind: 'dive', box: 'add-item' },
        apply: (s, c) => {
          update(s, c, 'add-item', {
            agent: agentYou(c),
            by: c.viewer,
            pct: 100,
            lines: ['All four parts done; tests pass', 'Asking for a review before done'],
          })
          setStatuses(s, ['add-input', 'add-photo', 'add-date', 'add-picks'], 'solid')
        },
        text: 'Your agent reports 100 percent and all four parts are built — yet Add item is not green; a percent is only the agent’s own estimate, and only hos done finishes a box.',
        note: '100 percent never turns a box green. Done means done.',
      },
      {
        gap: 3.2,
        clock: '20:20',
        cue: { kind: 'dive', box: 'add-item' },
        apply: (s, c) =>
          review(s, c, 'add-item', {
            verdict: 'pass',
            reason: 'Add item slice builds and all four parts pass the checks.',
            by: c.viewer,
            tree: 'c0ffee1',
          }),
        text: 'The red team checks your slice and passes it silently; the tape turns amber, ready to merge.',
      },
      {
        gap: 3.2,
        clock: '20:22',
        cue: { kind: 'dive', box: 'add-item' },
        apply: (s, c) => merge(s, c, 'add-item', { person: 'Priya', branch: 'you/add-item' }),
        text: 'Your branch lands on main; the next snapshot from a teammate’s laptop reports it, and the amber tape on Add item clears.',
      },
      {
        gap: 3.6,
        clock: '20:26',
        feature: 'hos done',
        cue: { kind: 'needs' },
        apply: (s, c) => done(s, c, 'add-item', { agent: agentYou(c), by: c.viewer }),
        text: 'hos done does not paint the box green either; it drops a check-it card into Needs attention so a person can look before it counts.',
        note: 'Press Mark built yourself — the show does it in a moment if you don’t.',
      },
      {
        gap: 4.6,
        clock: '20:27',
        feature: 'Mark built & celebration',
        cue: { kind: 'fit' },
        apply: (s, c) => markBuilt(s, c, 'add-item', { by: c.viewer, who: c.viewer }),
        text: 'You press Mark built; Add item turns solid green, the card leaves Needs attention, and the first slice of the demo path really is done — sparks fly. Only a human check turns a box green.',
        note: 'Try the real controls while it plays; nothing here touches your real map.',
      },
    ],
  },
  {
    id: 'quiet-then-free',
    title: 'Quiet, then free',
    feature: 'Stale claims & pings',
    release: '0.2 Dive',
    beats: [
      {
        gap: 4.0,
        clock: '21:05',
        feature: 'Quiet claims',
        cue: { kind: 'needs' },
        apply: (s, c) => quiet(s, c, 'cook-now'),
        text: 'Lee’s agent went silent; twenty minutes with no hos call and the sweep marks the claim quiet — box, cursor and Needs attention all turn amber. Copy nudge asks it to report, and Still working resets the clock. Try it.',
        note: 'Try Still working on the Cook now card; the box stays claimed instead of releasing.',
      },
      {
        gap: 4.0,
        clock: '21:07',
        feature: 'Pings',
        cue: { kind: 'needs' },
        apply: (s, c) =>
          ping(s, c, {
            to: c.viewer,
            from: 'Priya',
            text: "Is Lee's agent alive? Cook now has been quiet for 20 minutes.",
            boxId: 'cook-now',
            by: 'Priya',
          }),
        text: 'Priya pings you from her laptop: the card lands at the top of Needs attention and the browser tab title counts what is waiting; Copy reply prompt hands the question to your agent, Dismiss clears it.',
        note: 'Click Needs attention if it is not open — the ping card says Priya pinged you.',
      },
      {
        gap: 4.4,
        clock: '21:30',
        feature: 'Locks follow real state',
        cue: { kind: 'dive', box: 'recipes' },
        apply: (s, c) => {
          autoRelease(s, c, 'cook-now')
        },
        text: (s) =>
          !boxOf(s, 'cook-now')?.owner
            ? 'Nobody pressed Still working, so at 45 minutes the server releases the claim on its own. Cook now goes grey and the lock clears — locks follow real state, not memory.'
            : 'You pressed Still working, so the clock reset and Cook now stayed claimed. Without that, a claim silent for 45 minutes releases itself; no crashed agent can hold a box all night.',
      },
    ],
  },
  {
    id: 'baton',
    title: 'Pass the baton',
    feature: 'Handoff notes & prompts',
    release: '0.2 Dive',
    beats: [
      {
        gap: 3.8,
        clock: '21:40',
        feature: 'Agent cursor',
        cue: { kind: 'dive', box: 'house' },
        apply: (s, c) => {
          claim(s, c, 'fridge-points', { agent: 'Priya-Claude', by: 'Priya', branch: 'priya/fridge-points' })
          update(s, c, 'fridge-points', {
            agent: 'Priya-Claude',
            by: 'Priya',
            pct: 45,
            lines: ['Streak count and weekly board in', 'Next: badges and the leftover nudge'],
          })
          setStatuses(s, ['points-streak', 'points-board'], 'solid')
          setStatus(s, 'points-badges', 'building')
        },
        text: 'Priya’s agent moves on to Fridge points and gets the streak count and weekly board working — then real life calls: her ride is here, and her committed work is pushed on its branch.',
      },
      {
        gap: 3.8,
        clock: '21:44',
        feature: 'Handoff',
        cue: { kind: 'focus', box: 'fridge-points' },
        apply: (s, c) =>
          handoff(s, c, 'fridge-points', {
            who: 'Priya',
            by: 'Priya',
            branch: 'priya/fridge-points',
            commit: 'a1f3c9d',
            done: 'Streak count and weekly board read from local meals and pass their checks.',
            next: 'Badges and the leftover nudge still need building.',
            gotchas: 'Streak resets at local midnight, not UTC — keep that in the test.',
          }),
        text: 'hos handoff refuses on uncommitted or unpushed work, then leaves the box free with a note: what is done, what is next and the gotchas; the panel opens it, and Copy continue prompt starts a fresh agent from that branch.',
        note: 'Copy handoff prompt appears on any claimed box; the grey Fuel bar up top is a placeholder until the Command Center reads real usage.',
      },
      {
        gap: 4.2,
        clock: '21:52',
        feature: 'Handoff picked up',
        cue: { kind: 'focus', box: 'fridge-points' },
        apply: (s, c) => {
          claim(s, c, 'fridge-points', { agent: 'Lee-Codex', by: 'Lee', branch: 'priya/fridge-points' })
          update(s, c, 'fridge-points', {
            agent: 'Lee-Codex',
            by: 'Lee',
            pct: 60,
            lines: ["Picking up Priya's streak code", 'Badges next; keeping the local-midnight test'],
          })
        },
        text: 'Lee’s agent claims the box, immediately sees Priya’s note and picks up the same branch; the note stays on the box and now says who took it over. Copy continue prompt is there whenever a fresh chat needs it.',
      },
    ],
  },
  {
    id: 'big-refactor',
    title: 'A big refactor, held and approved',
    feature: 'Parent claim, hold & approve',
    release: '0.3 War Room',
    beats: [
      {
        gap: 4.0,
        clock: '22:00',
        feature: 'Parent claim dims children',
        cue: { kind: 'dive', box: 'shopping' },
        apply: (s, c) =>
          claim(s, c, 'shopping', { agent: 'Priya-Claude', by: 'Priya', branch: 'priya/shopping-refactor' }),
        text: 'Big refactors happen too: Priya’s agent claims the whole Shopping section; its children dim instead of each getting tape — one lock for the whole group.',
        note: 'Your laptop still thinks it is three commits behind main, so the behind-main tag sits under every locked box.',
      },
      {
        gap: 3.8,
        clock: '22:04',
        feature: 'Behind main & copy warning',
        cue: { kind: 'dive', box: 'shopping' },
        apply: (s, c) =>
          update(s, c, 'shopping', {
            agent: 'Priya-Claude',
            by: 'Priya',
            pct: 40,
            lines: ['Moving the shared item shape into one store', 'Updating both Shopping boxes next'],
          }),
        text: 'While your laptop is behind, the tag sits under every locked box; Copy prompt on a locked box opens a warning with a Copy anyway button, and its prompt starts with a git pull line.',
        note: 'Try clicking a taped box, then Copy prompt, to see the warning.',
      },
      {
        gap: 3.4,
        clock: '22:06',
        feature: 'Git snapshot',
        cue: { kind: 'dive', box: 'shopping' },
        apply: (s, c) => setLaptop(s, c, c.viewer, { behind: 0 }),
        say: (_s, c) => [
          {
            who: c.viewer,
            whoName: c.viewer,
            cmd: 'git pull  ·  hos snapshot',
            text: 'Fast-forwarded 3 commits. Your laptop is up to date — the behind-main tag clears.',
            tone: 'snap',
          },
        ],
        text: 'You pull; the very next snapshot from your laptop says zero behind and the behind-main tag disappears — no background watcher, every hos command just attaches a read-only git snapshot.',
      },
      {
        gap: 3.8,
        clock: '22:14',
        feature: 'Review hold',
        cue: { kind: 'needs' },
        apply: (s, c) =>
          review(s, c, 'shopping', {
            verdict: 'hold',
            reason: 'Touches the shared fridge item shape. A teammate should approve before this merges.',
            by: 'Priya',
            tree: '5c0de12',
          }),
        text: 'The refactor changes a protected file, so the red team neither passes nor fails it: it holds; Needs attention gets a card any teammate can approve, with Copy review prompt right beside it.',
        note: 'A hold is a question for a teammate, not a failure.',
      },
      {
        gap: 3.8,
        clock: '22:20',
        feature: 'Approve a hold',
        cue: { kind: 'needs' },
        apply: (s, c) => approve(s, c, 'shopping', { by: 'Lee', who: 'Lee-OpenCode' }),
        text: 'Lee approves; the hold card leaves Needs attention and the verdict flips to a pass — the lock stays amber, waiting on the merge.',
      },
      {
        gap: 3.6,
        clock: '22:26',
        feature: 'Merged snapshot',
        cue: { kind: 'dive', box: 'shopping' },
        apply: (s, c) => merge(s, c, 'shopping', { person: 'Priya', branch: 'priya/shopping-refactor' }),
        text: 'Merged; the amber tape clears and the Shopping children come back to full colour.',
      },
      {
        gap: 3.8,
        clock: '22:34',
        feature: 'Release',
        cue: { kind: 'dive', box: 'shopping' },
        apply: (s, c) => release(s, c, 'shopping', { by: 'Priya', who: 'Priya-Claude' }),
        text: 'Priya’s agent hands the section back with hos release; one lock covered the whole refactor from start to finish, and the cursor leaves when the claim does.',
      },
    ],
  },
  {
    id: 'last-call',
    title: 'Last call',
    feature: 'Finishing the night',
    release: '0.3 War Room',
    beats: [
      {
        gap: 3.8,
        clock: '22:45',
        feature: 'Back on Cook now',
        cue: { kind: 'dive', box: 'recipes' },
        apply: (s, c) => {
          ensureClaimed(s, c, 'cook-now', { agent: 'Lee-OpenCode', by: 'Lee', branch: 'lee/cook-now' })
          update(s, c, 'cook-now', {
            agent: 'Lee-OpenCode',
            by: 'Lee',
            pct: 70,
            lines: ['Match cards and time badges work', 'Swapping a meal next; then review'],
          })
          setStatuses(s, ['cook-cards', 'cook-time'], 'solid')
          setStatus(s, 'cook-swap', 'building')
        },
        text: 'Lee’s agent is back; Cook now’s match cards and time badges are done at 70 percent, meal swapping is next, then a review.',
      },
      {
        gap: 3.2,
        clock: '22:50',
        cue: { kind: 'dive', box: 'recipes' },
        apply: (s, c) =>
          review(s, c, 'cook-now', {
            verdict: 'pass',
            reason: 'Match cards and time badges pass; swap uses the existing recipe data.',
            by: 'Lee',
            tree: '77aa10e',
          }),
        text: 'The red team looks at Cook now and passes it without a word; the tape turns amber — merged next.',
      },
      {
        gap: 3.4,
        clock: '22:56',
        cue: { kind: 'dive', box: 'recipes' },
        apply: (s, c) => {
          merge(s, c, 'cook-now', { person: 'Lee', branch: 'lee/cook-now' })
          done(s, c, 'cook-now', { agent: 'Lee-OpenCode', by: 'Lee' })
        },
        text: 'Merged and checked: the snapshot clears the lock and hos done drops the check-it card.',
      },
      {
        gap: 3.8,
        clock: '23:00',
        feature: 'Mark built',
        cue: { kind: 'needs' },
        apply: (s, c) => {
          markBuilt(s, c, 'cook-now', { by: c.viewer, who: c.viewer })
          setStatuses(s, ['cook-cards', 'cook-time', 'cook-swap'], 'solid')
        },
        text: 'You press Mark built; Cook now turns green and the check-it card is gone. The traced slice — Fridge to Recipes — now works end to end.',
      },
      {
        gap: 3.4,
        clock: '23:08',
        feature: 'Handoff finished',
        cue: { kind: 'focus', box: 'fridge-points' },
        apply: (s, c) => {
          update(s, c, 'fridge-points', {
            agent: 'Lee-Codex',
            by: 'Lee',
            pct: 85,
            lines: ['Badges and leftover nudge built', 'Running the final review next'],
          })
          setStatus(s, 'points-badges', 'solid')
        },
        text: 'Over in House, Lee’s fresh chat has finished Fridge points: badges and the leftover nudge are in at 85 percent.',
      },
      {
        gap: 3.0,
        clock: '23:12',
        cue: { kind: 'focus', box: 'fridge-points' },
        apply: (s, c) =>
          review(s, c, 'fridge-points', {
            verdict: 'pass',
            reason: 'Badges and the nudge pass; the streak keeps its local-midnight test.',
            by: 'Lee',
            tree: '91be4f2',
          }),
        text: 'The red team passes it silently; the amber tape says it is waiting on a merge.',
      },
      {
        gap: 3.4,
        clock: '23:18',
        feature: 'Mark built',
        cue: { kind: 'focus', box: 'fridge-points' },
        apply: (s, c) => {
          merge(s, c, 'fridge-points', { person: 'Lee', branch: 'priya/fridge-points' })
          done(s, c, 'fridge-points', { agent: 'Lee-Codex', by: 'Lee' })
          markBuilt(s, c, 'fridge-points', { by: c.viewer, who: c.viewer })
        },
        text: 'Merged, hos done and Mark built: Fridge points turns green with the handoff note still on the box, saying who carried it over the line.',
      },
      {
        gap: 4.8,
        clock: '23:30',
        feature: 'That’s a wrap',
        cue: { kind: 'fit' },
        text: '23:30. The traced slice works end to end, every lock cleared itself, the red team caught one bug and one hold, and passed the rest in silence. Green built and checked; grey still to do. Push it to the judges.',
        note: 'Replay any act from Chapters, or open the real map; nothing here was saved.',
      },
    ],
  },
]
