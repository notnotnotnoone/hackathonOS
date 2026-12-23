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
    version: '0.7.0',
    title: 'Spin',
    goal: 'Anyone with a free agent gets the most useful next task in one press.',
    setup: [
      {
        do: 'Ask Claude: "Restart the HackathonOS server with the newest build and refresh hos on this project." Then reload the map.',
        see: 'A Roll button and a Catch me up button are at the top of the map.',
      },
    ],
    features: [
      {
        id: 'levels-roulette',
        title: 'One press gives you the next task',
        why: 'Nobody waits for someone to hand out work.',
        playground: 'levels-roulette',
        steps: [
          { do: 'Press Roll at the top of the map.', see: 'One card shows a part, why it was picked, every number behind its score and a Copy prompt button.' },
          { do: 'Press Roll again, then Show on map.', see: 'You get the next best part, and the map flies to it.' },
          { do: 'Press Escape.', see: 'The card closes.' },
        ],
      },
      {
        id: 'priority-score',
        title: 'The score favors what matters',
        why: 'Important, neglected, prize-winning parts come first.',
        playground: 'priority-score',
        steps: [
          { do: 'Open a part, set Importance to Hero and pick a Category, then Roll.', see: 'That part moves up, and the card shows the numbers that made it.' },
        ],
      },
      {
        id: 'roll-eligibility',
        title: 'Finished and taken parts are never offered',
        why: 'Agents do not poke at work that is done or in use.',
        playground: 'roll-eligibility',
        steps: [
          { do: 'Set a part to Backend and press Seal. Turn on Taste lock for a Frontend part. Then Roll ten times.', see: 'Neither part comes up.' },
        ],
      },
      {
        id: 'roll-prompts',
        title: 'The prompt is ready to paste',
        why: 'An agent can start without you editing anything.',
        playground: 'roll-prompts',
        needsGear: 'A real agent chat.',
        steps: [
          { do: 'Open the map to the team, Roll, press Copy prompt and paste it into a new agent chat.', see: 'The agent claims the part, reports as it works, gets a review and tells the map when it is merged.' },
        ],
      },
      {
        id: 'level-counting',
        title: 'Parts level up when work lands',
        why: 'You can see where effort went.',
        playground: 'level-counting',
        needsGear: 'A real agent chat and a project saved with git.',
        steps: [
          { do: 'Let the agent from the step above finish and merge a visible change.', see: 'The part shows Lv. 1, is free again, and scores lower on the next roll.' },
        ],
      },
      {
        id: 'level-text',
        title: 'Level and Sealed on the map',
        why: 'Progress reads as plain words, not game badges.',
        playground: 'level-text',
        steps: [
          { do: 'Zoom into a part that has a level and one that is sealed.', see: 'You see Lv. 1 on one and Sealed on the other.' },
        ],
      },
      {
        id: 'catch-me-up',
        title: 'Catch me up',
        why: 'You find out what happened while you were away.',
        playground: 'catch-me-up',
        needsGear: 'A real agent chat.',
        steps: [
          { do: 'Step away for 20 minutes of real work, then press Catch me up and paste into an agent chat.', see: 'Four short bullets that match what really happened.' },
        ],
      },
    ],
  },
  {
    version: '0.6.0',
    title: 'North Star',
    goal: 'Goals sit beside the map and show exactly which parts they would touch.',
    setup: [
      {
        do: 'Ask Claude: "Restart the HackathonOS server with the newest build and refresh hos on this project." Then reload the map.',
        see: 'A Goals panel is on the left side of the map.',
      },
    ],
    features: [
      {
        id: 'goals-rail-threads',
        title: 'Goals beside the map',
        why: 'You see how far a goal reaches before anyone starts building it.',
        playground: 'goals-rail-threads',
        steps: [
          { do: 'Type a goal into the Goals panel and add it.', see: 'A card appears saying it has no parts yet.' },
          { do: 'After the blast radius step below, hover the card.', see: 'Parts that would change get a blue CHANGES tag, parts that could break get an orange AT RISK tag, and everything else fades.' },
          { do: 'Click the card, then click one part in the list.', see: 'Each part has a reason, and the map flies to the one you clicked. Escape closes it.' },
          { do: 'Make the window phone-narrow and tap a part in the list.', see: 'The Goals panel folds away so you can see the part.' },
        ],
      },
      {
        id: 'blast-radius-prompt',
        title: 'Blast radius',
        why: 'An agent finds the parts a goal touches, including the ones that would break quietly.',
        playground: 'blast-radius-prompt',
        needsGear: 'A real agent chat.',
        steps: [
          { do: 'Write down which parts you think your goal touches.', see: 'You have something to compare against.' },
          { do: 'Press Compute on the goal and paste the prompt into a new agent chat.', see: 'The agent reads the map and code, saves a list, and your card updates by itself.' },
          { do: 'Compare the list with what you wrote down.', see: 'It should mostly match, with at least one knock-on effect you missed.' },
        ],
      },
      {
        id: 'goals-store',
        title: 'Goals are saved for the whole team',
        why: 'Everyone sees the same goals.',
        playground: 'goals-store',
        needsGear: 'A second laptop on the team link.',
        steps: [
          { do: 'Add a goal on one laptop, then add a smaller goal under it.', see: 'Both show on the other laptop within a few seconds.' },
          { do: 'Add main goals until there are five.', see: 'The add box goes away and a line says five is the limit.' },
        ],
      },
      {
        id: 'rubric-import',
        title: 'Paste the rubric and prizes',
        why: 'The judging rules get into the app without any forms.',
        playground: 'rubric-import',
        needsGear: 'A real agent chat and a real prize list.',
        steps: [
          { do: 'Press Add judging rubric, paste the prompt into a chat, then paste the rubric under it.', see: 'The agent saves it. If the weights do not add to 100 it asks you instead of guessing.' },
          { do: 'Press Add prizes and do the same with a past prize list.', see: 'The agent reports each prize saved, with the wording unchanged.' },
        ],
      },
      {
        id: 'rubric-bounty-stores',
        title: 'Rubric and prizes stay put',
        why: 'A second paste or a typo does not wipe what you already had.',
        playground: 'rubric-bounty-stores',
        steps: [
          { do: 'Ask Claude: "Run hos goals and show me the rubric and prizes."', see: 'The weights add to 100 and every prize you saved is listed.' },
        ],
      },
      {
        id: 'bounty-tagging',
        title: 'Which parts could win a prize',
        why: 'You see which prizes are nearly free to enter.',
        playground: 'bounty-tagging',
        needsGear: 'A real agent chat.',
        steps: [
          { do: 'Press Tag bounties and paste the prompt into a new chat.', see: 'The agent marks parts that qualify or nearly qualify, and lists prizes that would need a whole new system.' },
        ],
      },
      {
        id: 'bounty-badges',
        title: 'Prize badges on the map',
        why: 'The prizes are visible where the work is.',
        playground: 'bounty-badges',
        steps: [
          { do: 'After tagging, look at the map and point at a $ badge.', see: 'It names the prize and says whether the part qualifies or what is still missing.' },
        ],
      },
    ],
  },
  {
    version: '0.5.0',
    title: 'Command Center',
    goal: 'One overview shows every agent session, live and past, read from the harness logs.',
    setup: [
      {
        do: 'Ask Claude: "Start the HackathonOS server, rebuild the agent rules with hos rules, and start the hos watcher."',
        see: 'It says the watcher is running in the background. Asking again does nothing new.',
      },
    ],
    features: [
      {
        id: 'read-claude-code-and-opencode-logs-per-laptop-into-the-command-center-overview-with-antigravity-as-a-timeboxed-attempt',
        title: 'Agents show up without reporting',
        why: 'The map learns who is working from each laptop’s own agent logs, and your messages never leave the laptop.',
        playground: 'read-claude-code-and-opencode-logs-per-laptop-into-the-command-center-overview-with-antigravity-as-a-timeboxed-attempt',
        needsGear: 'A second laptop on the team link and a real agent chat.',
        steps: [
          { do: 'Open the playground and move its clock forward.', see: 'Sessions from two fake laptops go from live to idle to quiet.' },
          { do: 'With the watcher running on two laptops, start an agent chat on each and press Agents in the top bar.', see: 'Both sessions appear within ten seconds.' },
          { do: 'Let an agent claim a box and keep working without reporting for more than 20 minutes.', see: 'The box does not turn quiet, because the logs show it is still working.' },
        ],
      },
      {
        id: 'hygiene-list',
        title: 'Hygiene: leftovers per person',
        why: 'Old branches and folders are visible before they cause trouble.',
        playground: 'hygiene-list',
        steps: [
          { do: 'Ask Claude: "Send a hos update for my box." Then look under Needs attention with no box selected.', see: 'A Hygiene card shows your counts. A dash means unknown.' },
          { do: 'Press Sweep on your own row and paste the prompt into a new agent chat.', see: 'The agent lists what it would remove and waits for your yes before removing anything.' },
          { do: 'Press Triage and paste it into a new chat.', see: 'The agent only investigates, and asks before deleting.' },
        ],
      },
      {
        id: 'show-every-agent-session-live-and-past-with-fuel-readings-from-the-logs',
        title: 'Agents overview: who is working on what',
        why: 'One look answers who is on which box and who has gone silent.',
        playground: 'show-every-agent-session-live-and-past-with-fuel-readings-from-the-logs',
        steps: [
          { do: 'Press Agents in the top bar.', see: 'Sessions grouped by person and box, each live, idle or quiet, with tokens used (not tokens left).' },
          { do: 'Click a box name in the list.', see: 'The list closes and the map flies to that box.' },
          { do: 'In the playground, press "25 min later" then "Next day".', see: 'Rows go quiet, then move under Past sessions.' },
        ],
      },
    ],
  },
  {
    version: '0.4.0',
    title: 'Laws',
    goal: "The app's rules become readable text where every part named is a live link.",
    setup: [
      {
        do: 'Nothing needs installing for the Live Hackathon: it runs in this browser on fake data. For the rest of 0.4 as it arrives, Ask Claude: "Start the HackathonOS server and share the team link."',
        see: 'You should see the live demo open with its own dark LIVE HACKATHON strip and fake-data badge without touching the real map.',
      },
    ],
    features: [
      {
        id: 'live-hackathon',
        title: 'Live Hackathon: the whole night plays out on the real map',
        why: 'You can watch every HackathonOS feature work together through one four-minute hackathon night, then press the real controls yourself without touching the team’s map.',
        playground: 'live-hackathon',
        steps: [
          {
            do: 'Press "Play the live hackathon" (top of the Demo guide, or open #/live). Type a name and press Join.',
            see: 'A dark strip says "Live Hackathon" and "Fake data · nothing saved"; the map shows the "Our app" idea and four grey sections (Fridge, Recipes, Shopping, House); your coloured chip joins Priya and Lee in Who’s here.',
          },
          {
            do: 'Let it play, or use Pause, Next, Prev, the speed button (1×) and Chapters to jump around.',
            see: 'The camera flies between boxes; agent cursors glide in; red tape turns amber then clears; status lines and estimate bars fill in; Needs attention opens for quiet claims, pings and review holds; the narration under the map explains each beat.',
          },
          {
            do: 'Press Event feed in the narration bar.',
            see: 'Every hos command from the night, newest first; clicking a line flies the map to its box; the Close button hides it again.',
          },
          {
            do: 'Poke the map while it plays: open Needs attention and press Mark built on a check-it card, press Still working on the quiet Cook now card, press Undo last change after an edit, open Share, or double-click a box to dive in and press Escape to climb out.',
            see: 'The real controls respond on the fake map (the quiet claim stays claimed, cards clear, Undo shows its toast with Redo) and nothing is saved or sent to the real map.',
          },
        ],
      },
      {
        id: 'behaviors-pills',
        title: 'Behaviors: plain notes with clickable @ pills',
        why: 'Rules read like a note instead of code, and every part they name is a live pill you can peek, fly to or create, with a prompt that carries the files behind those parts.',
        playground: 'behaviors-pills',
        steps: [
          {
            do: 'Open the "Behaviors with @ pills" playground from the Playgrounds page (or open #/playgrounds/behaviors-pills).',
            see: 'Two short rules (Voice submit and Skip question) read like notes, not a code editor; every part they name is an inline @ pill, and the fake map on the right lists Voice, Waveform, Quiz and Screen.',
          },
          {
            do: 'Hover a pill such as @Voice.release, then click it.',
            see: 'A small card peeks that box: title, path, state and note. Clicking flies the fake map to Voice, marks that box Focused and says where the camera went.',
          },
          {
            do: 'Click the dashed @Network pill.',
            see: 'A ghost box named Network appears on the fake map and the pill stops being dashed because the part now exists.',
          },
          {
            do: 'Drag to highlight a few lines of a rule, then press the floating Copy prompt button.',
            see: 'A "Prompt for the agent" card shows the highlighted lines plus a PARTS list with the files behind each part they mention; Copy copies it, or tells you to select the text if the browser blocks the clipboard.',
          },
          {
            do: 'Ask Claude: "Start the HackathonOS server and add a sample behavior file in .canvas/data/behaviors/ so I can see Behaviors on the map." Open the map and press Behaviors next to the Help (?) button.',
            see: 'The Behaviors panel lists the rule as a note with the same pills: hover peeks the box, click flies the map to it and opens its details, a dashed pill creates a missing box as a ghost, and each box details panel lists the Behaviors that mention it. Refresh reloads files you edited in a text editor.',
          },
        ],
      },
      {
        id: 'peak-demo',
        title: 'Peak hour demo moment: the whole map busy and frozen',
        why: 'You can see almost every feature in use at once on the real map, frozen in the busiest hour of a hackathon, and try the controls without touching your own team data.',
        steps: [
          {
            do: 'Open the main HackathonOS map page and press "Demo moment" next to Help and Behaviors.',
            see: 'A dark strip at the top says "Demo moment", "22:14", "Hour 3 - peak hour" and "Fake data - nothing saved". The map switches to the Fridge Raid project frozen at Hour 3: the traced demo path, green built parts, red and amber hazard tape, agent cursors with two-line status and percent, dimmed children under a claimed parent, a "behind main" tag, and a dark Needs attention count.',
          },
          {
            do: 'Open Needs attention.',
            see: 'A quiet claim with Still working, a ping addressed to you with Copy reply and Dismiss, a check-it card with Mark built, a review hold with Copy review prompt, and a plain question. Press Still working or Mark built and watch the card clear and the box change.',
          },
          {
            do: 'Click boxes and press Behaviors. Hover a pill, click a resolved pill, click a dashed ghost pill, or select lines and press Copy prompt.',
            see: 'A box shows its live two-line status and estimate (and its handoff note or review verdict where set); Behaviors lists rules for the Fridge Raid boxes with pills that peek and fly, a dashed pill that creates a ghost box, and highlight-to-copy makes the prompt with files behind every part. Undo last change and Redo work, and edits stay in the fake demo.',
          },
          {
            do: 'Press "Exit demo" in the strip or top bar.',
            see: 'The strip and fake map disappear and your real map comes back as it was; nothing from the demo was saved or sent to your server.',
          },
        ],
      },
      {
        id: 'at-parser',
        title: 'Clearer @ references: ambiguous picks and removed boxes',
        why: 'When a rule says @Voice and two boxes are called Voice, you can see a guess was made, and a rule that names a deleted box never goes stale silently.',
        playground: 'at-parser',
        steps: [
          {
            do: 'Open the "@ reference parser" playground. Look at the Pill states strip.',
            see: 'A normal pill, a dashed pill for a box that is not on the map yet, an orange dashed pill for a removed box, and an ambiguous pill with a dotted underline and a tiny 2 next to it.',
          },
          {
            do: 'Hover the ambiguous pill in "Voice submit", then the same name in "Studio clip".',
            see: 'The peek says which box was picked and how many matched. Each note picks the box nearest its own home, so the two notes can pick different boxes.',
          },
          {
            do: 'Select a line that crosses the ambiguous pill and press Copy prompt.',
            see: 'The copied text names the box normally; the small 2 is not part of it.',
          },
          {
            do: 'On the real map, delete a box that a behavior mentions, then open Needs attention.',
            see: 'One card reads "Behavior mentions removed box <Name>" with Open behavior. It is one card per removed box however many notes mention it, and it clears when you remove the mention or bring the box back.',
          },
        ],
      },
      {
        id: 'behavior-store',
        title: 'Behaviors saved on the server, with a conflict warning',
        why: 'Agents and the map read the same rule files, and two rules that contradict each other get flagged instead of one quietly winning.',
        steps: [
          {
            do: 'Ask Claude: "Start the server on a spare port, save two behaviors that disagree about @Voice.mute (one says it must happen, one says it must not), and show me Needs attention."',
            see: 'Exactly one card names both behavior files as in conflict.',
          },
          {
            do: 'Ask Claude: "Save a corrected version of one of them with hos behavior-save and refresh the map."',
            see: 'The conflict card disappears and other cards stay.',
          },
          {
            do: 'Ask Claude: "Save a behavior with home: Voice, then show me the behaviors index."',
            see: 'The index lists that behavior under Voice, and under every box it mentions.',
          },
          {
            do: 'Ask Claude: "Run hos behavior-show with a typo of a behavior name."',
            see: 'It refuses to guess and suggests the closest name.',
          },
        ],
      },
      {
        id: 'behaviors-stay-true',
        title: 'Agents keep Behaviors true, and the red team checks',
        why: 'An agent that changes how a part works must update the rule that describes it, and the review catches a change that did not.',
        needsGear: 'A real agent chat for the full test; the checks below use a scratch map.',
        steps: [
          {
            do: 'Ask Claude: "Compile the rules for a scratch map that has behaviors, then show me AGENTS.md and a box folder AGENTS.md."',
            see: 'The generated block tells agents to update a behavior in the same change if their change makes it untrue, using hos behavior-save, and the box file lists the behaviors that name that box.',
          },
          {
            do: 'Ask Claude: "Run the stay-true check on a change that only edits code in a box that has behaviors."',
            see: 'It fails and names the behavior files that were not updated.',
          },
          {
            do: 'Ask Claude: "Now add a behavior edit to the same change and run it again."',
            see: 'It passes, with a short note for you to glance at: a behavior was edited next to a code edit.',
          },
          {
            do: 'Ask Claude: "Put the number volume 0.7 in a behavior ON line and run the check."',
            see: 'A quiet one-line hint suggests turning the number into a named knob.',
          },
        ],
      },
      {
        id: 'kill-feed',
        title: 'Activity: a live list of what agents just did',
        why: 'You can see claims, updates, reviews and finished work as they happen, and jump to the box each one is about.',
        playground: 'kill-feed',
        steps: [
          {
            do: 'Open the Activity playground. Press Review failed, Needed help, Claimed and Burst of 8.',
            see: 'Each new line appears at the top with a tiny time. Review failed and needs are tinted slightly. The list stays at 100 lines.',
          },
          {
            do: 'Click an underlined box name, then collapse and expand Activity.',
            see: 'The fake map flies to that box. Collapsing frees the space.',
          },
          {
            do: 'On the real map, look at the right-hand column, then Ask Claude: "Run a hos claim and a hos update on a box."',
            see: 'Both lines show in Activity within a second, newest on top. Clicking one flies the map to its box.',
          },
          {
            do: 'Press Demo moment, then Exit demo.',
            see: 'Activity shows 18 fake events under the dark banner. After Exit demo the real feed comes back.',
          },
        ],
      },
      {
        id: 'box-behaviors',
        title: 'Rules live inside their boxes',
        why: 'Each box owns its rules, so you can open a box, read what it must do and add a rule without touching any files.',
        playground: 'box-behaviors',
        steps: [
          {
            do: 'Open the Box behaviors playground. Click the small rule count on different boxes.',
            see: 'The box panel switches to that box. Rules it owns are listed first, then Mentioned in. Boxes with no rules show no count.',
          },
          {
            do: 'Press New behavior, type a first line and a rule using @Box.member, then press Save (or Ctrl or Cmd plus Enter).',
            see: 'A suggested name appears from your first line, the pills preview as you type, Saved shows, and the count on the box goes up. Escape closes the editor.',
          },
          {
            do: 'Open #/live and join. Click a rule count on a box such as Add item.',
            see: 'The box panel shows its Behaviors section. New and Edit are hidden there because the live demo saves nothing.',
          },
          {
            do: 'On the real map, click a box and press New behavior. Write "# Voice warmup" then "ON @Voice.reset():" and Save. Open the map in a second tab.',
            see: 'The count goes up on that box, and the second tab updates without a refresh. Open panel shows the Behaviors panel filtered to this box.',
          },
          {
            do: 'Rename that box, then delete a different box that owns a rule. Open Needs attention.',
            see: 'The renamed box keeps its rules. The deleted box raises one card: "Behavior mentions removed box <Name>".',
          },
        ],
      },
    ],
  },
  {
    version: '0.3.0',
    title: 'War Room',
    goal: "See where every agent is, avoid each other's work, and review every change before it lands.",
    setup: [
      {
        do: 'Ask Claude: "Start the HackathonOS server in share mode and give me the team link." Open the link and join with a name. The map must be open for claiming.',
        see: 'The map opens. Any box an agent has claimed will soon carry a small name tag and hazard-tape edges.',
      },
    ],
    features: [
      {
        id: 'agent-cursors-locks',
        title: 'Agent cursors and hazard-tape lock boxes',
        why: 'You can tell from across the table which agent is on which box and whether its work is still being edited or waiting for review.',
        playground: 'agent-cursors-locks',
        steps: [
          { do: 'Open the playground. Pick a fake agent and press Move to send it to another box.', see: 'A small labelled cursor glides to the new box and shows its latest status. Nothing moves when no agent changes box.' },
          { do: 'Look at the boxes with tape.', see: 'Red tape means an agent is editing. Amber tape means the work waits for review or merge. A small "behind main" tag shows when your laptop has not pulled.' },
          { do: 'Copy the prompt from a taped box.', see: 'A short warning appears with a "Copy anyway" button. It never blocks you.' },
          { do: 'Look at a big box that an agent claimed as a whole.', see: 'Its children dim instead of each getting tape.' },
        ],
      },
      {
        id: 'lock-expiry',
        title: 'Locks that follow real state',
        why: 'A crashed agent cannot hold a box forever, and nobody has to remember to unlock anything.',
        playground: 'lock-expiry',
        steps: [
          { do: 'In the playground press "Agent reports", then move the clock forward 20 minutes.', see: 'The claim goes quiet. At 45 minutes it is released and the lock clears.' },
          { do: 'Press "Review passes".', see: 'The lock turns from red to amber.' },
          { do: 'Press "Branch merged".', see: 'The lock clears.' },
        ],
      },
      {
        id: 'never-lock-list',
        title: 'Shared files and protected files',
        why: 'Shared plumbing stays open to everyone, while files that define shared data shapes get a second look.',
        playground: 'never-lock-list',
        steps: [
          { do: 'In the playground type a file path such as package.json, then src/types/map.ts.', see: 'It tells you whether the file is never-lock, protected or ordinary.' },
          { do: 'Edit one of the two fake lists.', see: 'The answer for the same path changes.' },
        ],
      },
      {
        id: 'git-scanner',
        title: 'Git snapshot with every report',
        why: 'The map knows who is behind main and what is merged without anyone running a background watcher.',
        playground: 'git-scanner',
        needsGear: 'A second laptop is needed to see two real rows; the playground shows fake ones.',
        steps: [
          { do: 'In the playground change a fake laptop to 3 commits behind.', see: 'A "behind main" tag appears, and Copy prompt starts with a git pull line.' },
          { do: 'Move the fake clock forward 20 minutes.', see: "That laptop's row fades instead of showing old numbers as current." },
        ],
      },
      {
        id: 'prepush-review-check',
        title: 'The push gate',
        why: 'Nothing reaches the shared repo unless someone recorded a review or said why none was needed.',
        playground: 'prepush-review-check',
        steps: [
          { do: 'In the playground try to push a fake branch with no verdict.', see: 'The gate refuses with a plain message.' },
          { do: 'Record a pass or a skip with a reason, then push again.', see: 'The push is allowed. A skip shows on the map so teammates can question it.' },
          { do: 'Switch the fake server off and push.', see: 'The push is blocked, and the message says the team server cannot be reached.' },
        ],
      },
      {
        id: 'box-file-ownership',
        title: 'Which box owns which file',
        why: 'A change that strays outside its box, or two agents working in the same paths, becomes visible.',
        playground: 'box-file-ownership',
        steps: [
          { do: 'In the playground type a file path.', see: 'It names the box that owns it: the box folder by default, or a declared exception.' },
          { do: 'Type a path nobody owns.', see: 'It says nobody owns it.' },
        ],
      },
      {
        id: 'red-team-reviewer',
        title: 'The red-team reviewer',
        why: 'A fresh pair of eyes checks every change before it is pushed, and says nothing when all is well.',
        playground: 'red-team-reviewer',
        needsGear: 'A real review needs an agent chat; the playground shows the prompt and fake verdicts.',
        steps: [
          { do: 'In the playground press "Copy review prompt".', see: 'A prompt is copied that you can paste into a brand-new chat to run the review by hand.' },
          { do: 'Look at the fake pass, fail and hold cards.', see: 'A pass is silent, a fail names the smallest fix, a hold asks a teammate to approve.' },
          { do: 'Open a held box on the real map when one exists.', see: 'A needs-you card offers "Copy review prompt" beside Show.' },
        ],
      },
    ],
  },
  {
    version: '0.2.0',
    title: 'Dive',
    goal: 'Fly from the whole app to any detail, and every agent reports what it is doing.',
    setup: [
      {
        do: 'Ask Claude: "Start the HackathonOS server in share mode and give me the team link." Open the link and join with a name.',
        see: 'The map opens with your coloured chip in the top bar. Boxes that an agent is working on show a small dot.',
      },
    ],
    features: [
      {
        id: 'zoom-camera',
        title: 'Dive into a box and climb back out',
        why: 'You can move from the whole app to one detail and back in a moment without losing your place.',
        playground: 'zoom-camera',
        steps: [
          { do: 'Double-click a box that has children.', see: 'The camera flies in so that box and its children fill the screen, and the side panel closes. The top bar breadcrumbs show where you are.' },
          { do: 'Press Escape with no panel open.', see: 'The camera climbs one level to the parent box.' },
          { do: 'Double-click a box with no children.', see: 'The camera frames that single box close up, and stays there.' },
          { do: 'Single-click any box.', see: 'It behaves as before: the box is selected, the camera nudges to it and the side panel opens.' },
          { do: 'Double-click a top-level box, then press Escape, counting the seconds.', see: 'There and back takes under two seconds. A box nested deeper needs one Escape per level, each under a second.' },
        ],
      },
      {
        id: 'hos-command',
        title: 'Agents send a status, a percent and pings',
        why: 'The map shows how far each agent is without anyone asking.',
        playground: 'hos-command',
        needsGear: 'A real agent chat in Claude Code, OpenCode or Antigravity.',
        steps: [
          { do: 'Ask Claude: "Claim the first box with hos, then send an update at 40 percent with a two-line status."', see: 'The box shows the agent as its owner, a thin progress bar at about 40 percent labelled as the agent\'s estimate, and the two status lines.' },
          { do: 'Ask Claude: "Ping Jeremy with hos and say I need his call on the login flow."', see: 'A card for Jeremy appears in the needs-you list, and his browser tab title shows a count.' },
          { do: 'Ask Claude: "Run hos update on a box called volce-wave."', see: 'The command refuses and says did you mean the real box name. Nothing is claimed.' },
          { do: 'Stop the server, then ask Claude to claim a box with hos.', see: 'The claim fails loudly and says it was not made. A report or ping sent now is queued and arrives after the server is back.' },
        ],
      },
      {
        id: 'stale-claims',
        title: 'Quiet claims are flagged, then released',
        why: 'A stuck agent can not hold a box forever, and you stay in control first.',
        playground: 'stale-claims',
        steps: [
          { do: 'Open the stale claims playground and move its clock forward 20 minutes.', see: 'The box shows a quiet marker with Copy nudge and Still working buttons. In the playground the buttons are only a picture.' },
          { do: 'In the real app, with an agent claim that has been quiet, open the needs-you list and press Copy nudge.', see: 'A prompt telling the agent to run hos update is on your clipboard.' },
          { do: 'Press Still working on the same card.', see: 'The quiet marker clears and the clock restarts.' },
          { do: 'Move the clock to 40 minutes without pressing it.', see: 'A countdown says the claim will be released in 5 minutes, and at 45 the box becomes free.' },
        ],
      },
      {
        id: 'fuel-handoff-store',
        title: 'Leave a handoff note on a box',
        why: 'Work can move to another laptop without anyone re-explaining it.',
        playground: 'fuel-handoff-store',
        needsGear: 'A second laptop on the team link and a real agent chat.',
        steps: [
          { do: 'Ask Claude: "Hand off my box with hos, with a note on what is done and what is next."', see: 'If anything is not committed and pushed, it stops and tells you to commit and push first. Once pushed, the box is released with a note and the branch name.' },
          { do: 'Open that box in the detail panel.', see: 'The note shows what is done, what is next, gotchas, the branch and the last commit.' },
        ],
      },
      {
        id: 'rules-compiler',
        title: 'Rules for agents are written from the map',
        why: 'Every agent reads the same instructions without you copy-pasting them.',
        playground: 'rules-compiler',
        steps: [
          { do: 'Ask Claude: "Compile the map rules into AGENTS.md." (Claude runs hos rules.)', see: 'AGENTS.md gains a block between marker comments with the report protocol and an outline of the boxes. Your own rules are untouched.' },
          { do: 'Ask Claude to compile again without changing the map.', see: 'Nothing changes.' },
          { do: 'Give one box a folder that already exists in the project and compile again.', see: 'Only that folder gets a small rules file. A folder that does not exist yet is skipped and listed, never created.' },
        ],
      },
      {
        id: 'report-protocol',
        title: 'Agents report after every major step',
        why: 'The map stays honest because agents are told once, in the prompt they already get.',
        playground: 'report-protocol',
        needsGear: 'A fresh chat in each harness.',
        steps: [
          { do: 'Press Copy prompt on a box and look at the end of it.', see: 'It ends with the short report protocol: claim first, hos update after every major step, only hos done finishes a box, and handoff only after commit and push. The box path is filled in.' },
          { do: 'Ask Claude: "Compile the map rules into AGENTS.md." Then open AGENTS.md.', see: 'The same protocol is in the generated block.' },
        ],
      },
      {
        id: 'handoff-prompts',
        title: 'Prompts to leave and to continue',
        why: 'Handing work off is one paste each way.',
        playground: 'handoff-prompts',
        steps: [
          { do: 'On a claimed box press Copy handoff prompt.', see: 'A prompt asks the agent to commit, push and run hos handoff with a note.' },
          { do: 'On a box that has a note press Copy continue prompt.', see: 'A prompt starts from that branch and includes the note.' },
        ],
      },
      {
        id: 'needs-reports-fuel',
        title: 'Live status on the map by zoom',
        why: 'You see who is stuck from far away and the details up close.',
        playground: 'needs-reports-fuel',
        steps: [
          { do: 'Zoom the map far out.', see: 'Claimed boxes show only a small dot: grey while active, amber when quiet.' },
          { do: 'Zoom to a middle level.', see: 'A thin progress bar sits under the title, labelled as the agent\'s estimate.' },
          { do: 'Dive into one box.', see: 'The two-line status and how long ago it was written appear under the title.' },
          { do: 'Check that a box is green only after hos done.', see: 'A 100 percent estimate alone never turns a box green.' },
        ],
      },
      {
        id: 'run-the-3-by-3-report-protocol-test-one-tiny-job-per-harness-three-runs-each-judged-on-the-map',
        title: 'The 3 by 3 report test',
        why: 'It proves every harness follows the protocol without reminders.',
        needsGear: 'Fresh chats in Claude Code, OpenCode and Antigravity.',
        steps: [
          { do: 'Paste the Copy prompt into a fresh chat. Ask for a tiny job: "add a box called Test and tick off its three steps". Start with Antigravity.', see: 'On the map the box goes claimed, then shows a status with a percent, then done, with no reminder from you and no permission prompt for hos.' },
          { do: 'Repeat three times in each harness.', see: 'All nine runs pass. If one fails, fix the wording and redo the whole set.' },
        ],
      },
    ],
  },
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
