/**
 * The demo guide: one section per release, newest first.
 *
 * RULE (also in CLAUDE.md): when a new 0.x release starts, add its section at the TOP of
 * DEMO_GUIDES and add a feature here for every task that release delivers. Older releases stay
 * in the list; the page collapses everything except the first (newest) entry.
 *
 * Steps are written for a person who does NOT use the terminal. Anything that needs a command is
 * phrased as "Ask Claude: ..." so the owner just types it into the chat.
 */

export type DemoStep = {
  /** What to do, in plain words. Start with a verb. */
  do: string
  /** What you should see. If you do not see this, the step failed. */
  see: string
}

export type DemoFeature = {
  /** Matches the roadmap task id when there is one. */
  id: string
  title: string
  /** One sentence: why this feature matters. */
  why: string
  steps: DemoStep[]
  /** Optional shortcut to a sandboxed preview on fake data. */
  playground?: string
  /** True when it needs more than one laptop, a phone hotspot or a real agent chat. */
  needsGear?: string
}

export type DemoRelease = {
  version: string
  title: string
  goal: string
  /** One-time setup to do before any feature in this release. */
  setup: DemoStep[]
  features: DemoFeature[]
}

export const DEMO_GUIDES: DemoRelease[] = [
  {
    version: '0.1.0',
    title: 'Face',
    goal: 'Three laptops share one map, and an idea becomes boxes, a traced slice and one build prompt.',
    setup: [
      {
        do: 'Ask Claude: "Start the HackathonOS server and give me the Owner link." Open that link in your browser.',
        see: 'The map page opens with boxes on it and your name, Owner, in the top-right bar.',
      },
      {
        do: 'For the team steps, also ask Claude: "Start the server in share mode and give me the Jeremy link." Open it in a second browser window.',
        see: 'The same map appears, signed in as Jeremy.',
      },
    ],
    features: [
      {
        id: 'wire-react-map-to-server',
        title: 'The map is real and shared',
        why: 'What you see is the team’s actual map, not a mock-up, so every change is saved.',
        playground: 'wire-react-map-to-server',
        steps: [
          { do: 'On the Owner link, click “Add box” in the top-right bar.', see: 'A new box appears on the map.' },
          { do: 'Click the new box, give it a title in the details panel and press Save.', see: 'The box shows your title.' },
          { do: 'Reload the page.', see: 'The box is still there with your title. Nothing was lost.' },
        ],
      },
      {
        id: 'playgrounds-page',
        title: 'Playgrounds: safe previews on fake data',
        why: 'You can try every finished feature without touching the real map.',
        playground: 'playgrounds-page',
        steps: [
          { do: 'Open the Playgrounds page (button below) and click any card.', see: 'A sandbox opens with a “Fake data” badge at the top.' },
          { do: 'Poke at it, then press Reset.', see: 'It goes back to how it started. Nothing was saved.' },
        ],
      },
      {
        id: 'canvas-data-store',
        title: 'The map survives mistakes',
        why: 'A crash or a bad edit can no longer cost the team its map.',
        playground: 'canvas-data-store',
        steps: [
          { do: 'Make three or four small edits on the map (add boxes, rename one).', see: 'Each edit shows up straight away.' },
          { do: 'Ask Claude: "Show me the map history and restore the version from before my last edit."', see: 'The map goes back to that version and the page stays up.' },
        ],
      },
      {
        id: 'bad-file-safety',
        title: 'A broken map file does not break the page',
        why: 'If the data file is ever damaged, the page keeps working from the last good copy.',
        playground: 'bad-file-safety',
        steps: [
          { do: 'Ask Claude: "Damage .canvas/data/map.json on purpose, then tell me when it is done."', see: 'Claude confirms the file is now broken.' },
          { do: 'Reload the map page and add a box.', see: 'The page still loads with the last good map, and the new box saves.' },
          { do: 'Ask Claude to repair the file.', see: 'Everything is back to normal.' },
        ],
      },
      {
        id: 'lan-team-mode',
        title: 'Team links and the owner’s line',
        why: 'Each person has their own link, and only the Owner can change the top level of the plan.',
        playground: 'lan-team-mode',
        needsGear: 'A second browser window (a second laptop for the full test).',
        steps: [
          { do: 'In the Jeremy window, look at the top-right bar.', see: 'It says “You are Jeremy” and the owner buttons (Add box, Trace, Open…) are replaced by a lock saying “Owner controls hidden”.' },
          { do: 'In the Jeremy window, click a top-level box, press Flag, type “please rename this” and Send.', see: 'The Owner window’s “Needs you” count goes up by one.' },
          { do: 'In the Owner window, open “Needs you”.', see: 'It lists Jeremy’s request.' },
          { do: 'Change one character of the key at the end of the Jeremy link and press Enter.', see: 'A “Wrong key” panel appears instead of the map.' },
        ],
      },
      {
        id: 'live-push',
        title: 'Changes appear on every laptop within a second',
        why: 'The whole point of a shared map: nobody has to refresh to see what teammates did.',
        playground: 'live-push',
        needsGear: 'Two windows side by side. For the real test, three laptops on one phone hotspot.',
        steps: [
          { do: 'Put the Owner window and the Jeremy window side by side.', see: 'Both show the same map.' },
          { do: 'In the Owner window, add a box.', see: 'The box shows up in the Jeremy window within about a second, with no refresh.' },
          { do: 'Ask Claude: "Stop the server for ten seconds, then start it again."', see: 'Both windows show “Server unreachable. Reconnecting…” and then recover on their own.' },
        ],
      },
      {
        id: 'copy-dialog',
        title: 'Copy dialog for plain network addresses',
        why: 'Browsers block copying on plain network addresses, and without this the prompts could not be copied on the team’s laptops.',
        playground: 'copy-dialog',
        steps: [
          { do: 'Open the map through a network address (the share-mode link, not localhost) and click “Draw my map” in the Owner window.', see: 'A dialog opens with the full prompt already selected.' },
          { do: 'Press Ctrl+C, then close the dialog.', see: 'The prompt is on your clipboard. Paste it anywhere to check.' },
        ],
      },
      {
        id: 'draw-map-prompt',
        title: 'Draw my map: idea in, boxes out',
        why: 'This turns a one-line idea into a first map in under a minute.',
        playground: 'draw-map-prompt',
        needsGear: 'A fresh AI chat. Use the checklist in docs/PROMPT-TESTS.md for the three clean runs.',
        steps: [
          { do: 'Click “Idea”, type “talk to it and it quizzes you back”, and press Save idea.', see: 'The idea is saved at the top of the map.' },
          { do: 'Click “Draw my map”, copy the prompt, and paste it into a fresh AI chat.', see: 'The agent writes a map draft and imports it. It writes no app code.' },
          { do: 'Look at the map.', see: '3 to 7 top-level boxes that sound like things a user would recognise (Voice, Quiz brain, Screen), each with a short note and links between boxes that pass data.' },
          { do: 'Delete those boxes and repeat twice more.', see: 'All three runs come out clean with no hand fixes.' },
        ],
      },
      {
        id: 'build-slice-prompt',
        title: 'Build slice: one path, one prompt',
        why: 'It turns the boxes on your demo path into a single prompt that builds a working first version.',
        playground: 'build-slice-prompt',
        needsGear: 'A fresh AI chat.',
        steps: [
          { do: 'Click “Trace”, then click three or four boxes in the order a user would meet them. Click “Trace” again to finish.', see: 'The boxes join up in a path, and “Build slice” turns from grey to active.' },
          { do: 'Click “Build slice”, copy the prompt, and paste it into a fresh AI chat.', see: 'The agent builds the path, leaves placeholders for the rest, and writes an AGENTS.md.' },
        ],
      },
      {
        id: 'hos-minimal',
        title: 'The hos command: agents talk to the map',
        why: 'Every AI agent on the team can claim a box, report progress and ask for you, all on the same map.',
        playground: 'hos-minimal',
        needsGear: 'A real agent chat in each tool (Claude Code, OpenCode, Antigravity).',
        steps: [
          { do: 'Ask Claude: "Run hos need \"test\" and tell me whether you had to ask me for permission."', see: 'It runs without a permission prompt.' },
          { do: 'Look at “Needs you” in the Owner window.', see: 'A new entry that says “test” appears.' },
          { do: 'Repeat the same ask in OpenCode and in Antigravity (Gretzky does this one).', see: 'Same result, no permission prompt.' },
        ],
      },
      {
        id: 'harness-allowlist',
        title: 'No permission pop-ups for hos',
        why: 'Agents do not stall waiting for a click every time they report.',
        playground: 'hos-minimal',
        steps: [
          { do: 'Do the hos step above in Claude Code.', see: 'It never asks “Allow this command?”.' },
          { do: 'Do it in Antigravity after following docs/HARNESS-ALLOWLIST.md.', see: 'Same: no prompt. If it asks, tell Claude which wording it used.' },
        ],
      },
      {
        id: 'install-bootstrap',
        title: 'One-step install into any project',
        why: 'Any project can get HackathonOS without copying files by hand, and updating never touches the team’s map.',
        playground: 'install-bootstrap',
        steps: [
          { do: 'Ask Claude: "Install HackathonOS into a fresh empty folder, then show me what was created."', see: 'A .canvas folder appears with the server, the page and the hos command.' },
          { do: 'Ask Claude: "Run the install again on the same folder."', see: 'It finishes without touching the map data inside .canvas/data.' },
        ],
      },
      {
        id: 'share-qr-codes',
        title: 'QR codes for every team link',
        why: 'Teammates can scan their own code instead of typing a long secret link, and the Owner can show all three codes right on the map.',
        needsGear: 'A phone with a camera to scan a code (a second laptop or window to open the copied link also works).',
        steps: [
          { do: 'Ask Claude: "Start the server in share mode and show me the terminal output."', see: 'Each person gets a printed link, followed by a scannable QR code for their network link.' },
          { do: 'In the Owner window, click "Share" in the top-right bar.', see: 'A Share the map dialog opens with a QR code, link and Copy link button for Owner, Jeremy and Gretzky.' },
          { do: 'Point a phone camera at Jeremy’s code and open the link.', see: 'The map opens on the phone signed in as Jeremy, with the Owner controls hidden.' },
          { do: 'Click "Copy link" under Gretzky’s code and paste it into a new browser tab.', see: 'The button says "Copied" and the pasted link opens the map as Gretzky.' },
        ],
      },
      {
        id: 'map-look',
        title: 'The map itself: look and feel',
        why: 'The map has to feel calm and quick, because it is what the whole team stares at.',
        steps: [
          { do: 'Drag the map around, scroll the wheel to zoom, and press F.', see: 'It pans with a bit of momentum, zooms at the pointer, and F fits everything.' },
          { do: 'Click a box with parts inside it, then click its ▾ button.', see: 'The parts fold away and unfold again.' },
          { do: 'Press ? and then D.', see: '? shows the shortcut list, D opens the Dev panel with colour sliders.' },
          { do: 'Make the browser window narrow, like a phone.', see: 'The bar shortens (“Needs (n)”) and every button is still reachable.' },
        ],
      },
    ],
  },
]
