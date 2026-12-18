/**
 * The demo guide: one section per release, newest first.
 *
 * RULE (also in CLAUDE.md): when a new 0.x release starts, add its section at the TOP of
 * DEMO_GUIDES and add a feature here for every task that release delivers. Older releases stay
 * in the list; the page collapses everything except the first (newest) entry.
 *
 * Steps are written for a person who does NOT use the terminal. Anything that needs a command is
 * phrased as "Ask Claude: ..." so the user just types it into the chat.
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
        do: 'Ask Claude: "Start the HackathonOS server in share mode and give me the team link." Open that link in your browser.',
        see: 'The map opens and a small card asks for your name. Type Sam and press Enter; your coloured S chip appears in the top bar.',
      },
      {
        do: 'Open the same team link in a second browser window and join as Priya.',
        see: 'Both windows show the same map, the same buttons and a live Who’s here strip.',
      },
    ],
    features: [
      {
        id: 'join-screen-pick-a-name-on-first-open-colour-picked-from-the-name-no-hard-coded-people',
        title: 'Join by name, colour from your name',
        why: 'Everyone starts with the same rights, and no one is locked to a hard-coded person or role.',
        playground: 'join-screen-pick-a-name-on-first-open-colour-picked-from-the-name-no-hard-coded-people',
        steps: [
          { do: 'Open the team link in a fresh browser window.', see: 'A small card in the middle asks for your name.' },
          { do: 'Type Sam and press Enter.', see: 'The card closes and a coloured S chip appears in the top bar. The colour comes from the name.' },
          { do: 'Reload the page.', see: 'The join card stays away — your name was remembered.' },
          { do: 'Ask Claude: "Start the server locally without share mode and open the map."', see: 'Local mode skips the join card and shows You in the top bar.' },
        ],
      },
      {
        id: 'live-who-s-here-strip-with-n-overflow-and-a-full-team-list',
        title: 'Who’s here: live chips and the full team list',
        why: 'You can see who is online, how many devices they have and what they claimed, and rename yourself without hunting through settings.',
        playground: 'live-who-s-here-strip-with-n-overflow-and-a-full-team-list',
        needsGear: 'Two browser windows to watch the strip update live; six or more names to see the +N overflow.',
        steps: [
          { do: 'Join the same team link in a third window with a third name.', see: 'A new coloured chip appears in the Who’s here strip in every window.' },
          { do: 'Click the Who’s here strip.', see: 'The team list opens with each name, Online or “last seen …”, devices and boxes claimed.' },
          { do: 'Click Rename on your own row, type a new name and press Save.', see: 'Your chip, initials and colour update everywhere, and the dialog keeps the new name.' },
          { do: 'Make the window narrow and look at the strip.', see: 'It shows at most 3 chips plus +N; at normal width it shows 5 plus +N.' },
        ],
      },
      {
        id: 'one-code-share-dialog-shared-needs-attention-list-and-undo-last-change-button',
        title: 'One link, shared Needs attention and Undo last change',
        why: 'One code gets anyone onto the map, the whole team can clear Needs attention, and a mistaken change can be undone and redone.',
        playground: 'one-code-share-dialog-shared-needs-attention-list-and-undo-last-change-button',
        needsGear: 'Two browser windows on the same team link.',
        steps: [
          { do: 'Click “Share” in the top-right bar.', see: 'One dialog opens with one QR code, one team link starting with this page’s address and ending in #key, and a Copy link button.' },
          { do: 'Click “Copy link” and paste it into a new browser window.', see: 'The map opens and asks for a name; after joining it is the same shared map.' },
          { do: 'In one window click a box, press Flag, type “check this” and Send. In the other window open Needs attention and press Dismiss or Mark built.', see: 'Both windows see the same item and either one can resolve it.' },
          { do: 'Add a box, then click “Undo last change” in the top bar.', see: 'The box disappears and a toast says what was undone; click Redo in the toast to bring it back.' },
        ],
      },
      {
        id: 'wire-react-map-to-server',
        title: 'The map is real and shared',
        why: 'What you see is the team’s actual map, not a mock-up, so every change is saved.',
        playground: 'wire-react-map-to-server',
        steps: [
          { do: 'In the map window, click “Add box” in the top-right bar.', see: 'A new box appears on the map.' },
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
        title: 'Everyone has the same rights',
        why: 'There is no special role or lock: anyone can add, rename, link, trace, open the map and resolve Needs attention.',
        playground: 'lan-team-mode',
        needsGear: 'A second browser window (a second laptop for the full test).',
        steps: [
          { do: 'Open the team link in two windows and join as two different names.', see: 'Both windows show the same buttons in the top bar and a Who’s here strip; there is no lock.' },
          { do: 'In either window, click a top-level box and use Add inside, Edit, Delete, Link and Trace.', see: 'Every action works for everyone; the other window updates.' },
          { do: 'Click Flag on a box, type “please rename this” and Send.', see: 'A shared Needs attention item appears in both windows.' },
          { do: 'Open Needs attention in the other window and press Dismiss or Mark built.', see: 'The item disappears in both windows.' },
          { do: 'Change one character of the key at the end of the link and press Enter.', see: 'A plain “Wrong key” panel appears instead of the map.' },
        ],
      },
      {
        id: 'live-push',
        title: 'Changes appear on every laptop within a second',
        why: 'The whole point of a shared map: nobody has to refresh to see what teammates did.',
        playground: 'live-push',
        needsGear: 'Two windows side by side. For the real test, three laptops on one phone hotspot.',
        steps: [
          { do: 'Put the Sam window and the Priya window side by side.', see: 'Both show the same map.' },
          { do: 'In the Sam window, add a box.', see: 'The box shows up in the Priya window within about a second, with no refresh.' },
          { do: 'Ask Claude: "Stop the server for ten seconds, then start it again."', see: 'Both windows show “Server unreachable. Reconnecting…” and then recover on their own.' },
        ],
      },
      {
        id: 'copy-dialog',
        title: 'Copy dialog for plain network addresses',
        why: 'Browsers block copying on plain network addresses, and without this the prompts could not be copied on the team’s laptops.',
        playground: 'copy-dialog',
        steps: [
          { do: 'Open the map through a network address (the share-mode link, not localhost) and click “Draw my map” in the map window.', see: 'A dialog opens with the full prompt already selected.' },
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
          { do: 'Ask Claude: "Run hos need "test" and tell me whether you had to ask me for permission."', see: 'It runs without a permission prompt.' },
          { do: 'Look at “Needs attention” in any map window.', see: 'A new entry that says “test” appears.' },
          { do: 'Repeat the same ask in OpenCode and in Antigravity (Priya does this one).', see: 'Same result, no permission prompt.' },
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
        title: 'One QR code for the team link',
        why: 'Anyone can scan the single team link instead of typing it; there are no per-person links any more.',
        needsGear: 'A phone with a camera to scan a code (a second laptop or window to open the copied link also works).',
        steps: [
          { do: 'Ask Claude: "Start the server in share mode and show me the terminal output."', see: 'One shared team link is printed, followed by a scannable QR code for the network link.' },
          { do: 'Click "Share" in the top-right bar.', see: 'A Share the map dialog opens with one QR code, the single team link and a Copy link button.' },
          { do: 'Point a phone camera at the code and open the link.', see: 'The map opens on the phone and asks for a name; after joining it shows the same shared map.' },
          { do: 'Click "Copy link" and paste it into a new browser tab.', see: 'The button says "Copied" (or opens the copy dialog on a plain network address) and the pasted link opens the same shared map.' },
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
          { do: 'Make the browser window narrow, like a phone.', see: 'The top bar wraps and “Needs attention (n)” stays reachable with no sideways scrolling.' },
        ],
      },
    ],
  },
]
