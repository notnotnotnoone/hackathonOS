window.ROADMAP_DATA = {
  "schema": 4,
  "project": "HackathonOS",
  "now": "Planning ten phases from the working v0 to a full hackathon command center",
  "prd": "../PLAN.md",
  "repo": "https://github.com",
  "updated": "2026-12-29",
  "activeRelease": "0.4.0",
  "highways": [
    {
      "id": "taste",
      "title": "Taste Boss",
      "areas": [
        "taste"
      ]
    },
    {
      "id": "mine",
      "title": "Backend",
      "areas": [
        "mine"
      ]
    },
    {
      "id": "brain",
      "title": "Agent Prompts",
      "areas": [
        "brain"
      ]
    },
    {
      "id": "plain",
      "title": "Plain UI",
      "areas": [
        "plain"
      ]
    }
  ],
  "releases": [
    {
      "version": "0.0.1",
      "status": "released",
      "title": "Working v0",
      "text": "First working map with idea dump, slice tracing, build prompt, opening to the team, claiming and a needs-you list.",
      "date": "2026-12-16",
      "validation": "Flow tested in the browser with no console errors; dragging and real agents untested.",
      "highways": [
        "taste",
        "mine",
        "brain",
        "plain"
      ]
    },
    {
      "version": "0.1.0",
      "status": "released",
      "title": "Face",
      "text": "Version 0.1.0, Face, turns the first working map into something a whole team can share. The map is now a React page served by one small server, with a safe data store that keeps history and survives a broken file. Everyone joins from one shared team link by typing a name, has the same rights as everyone else, sees who is here live, and can undo a mistake in one click. Changes appear on every laptop through a live stream. The Draw my map and Build slice prompts turn an idea into boxes and then into one build prompt, and the hos command lets any AI agent claim boxes, report progress and ask for help. A playgrounds page and a demo guide let anyone try each feature on fake data. Real three-laptop and fresh-chat runs are still to be done by hand.",
      "date": "2026-12-18",
      "validation": "All seven automated test scripts pass; owner accepted the release without running the demo guide, so the three-laptop test and fresh AI chat runs were not done by hand.",
      "highways": [
        "taste",
        "mine",
        "brain",
        "plain"
      ],
      "essay": [
        "Face is the release that turned the working v0 into something three people could actually share, and it shipped on 18 December 2026 with the rest of the plan still ahead. The original destination was simple: three laptops at one table open the same map, the owner turns a messy idea into boxes, traces a slice and hands an agent one prompt that builds it. What shipped goes further on one axis and simplifies another. The map is now a React page served by one dependency-free Node server, and anyone with the team link joins by typing a name, with equal rights for everyone and one-click undo instead of an owner role. The look is the first Taste Boss: a light top-down tree map with white cells, section colour wash, folded parts and calm status colours that stay readable from a metre away.",
        "The visual identity stylesheet sets the tokens every later phase copies: white cells, a colour wash per section, wider spacing, four clear box states and focus rings. It was judged against one question: can someone read the state of the whole project at a glance, from a metre away, at 3 AM? The React map then grew from that base into a tree of boxes with zoom-revealed depth, a spring camera with momentum pan, a glance view, and a critique pass that fixed contrast, focus, reduced-motion effects, responsive chrome, dev mode and empty or disconnected states. The equal-rights team layer sits on top: join by name with a colour chosen from the name, a live who's-here strip with a full team list, one Share dialog with a single QR code, a shared Needs attention list, and an Undo last change button.",
        "Underneath, the plumbing became trustworthy enough for an event. The server laptop's `.canvas/data/` is the only state, every change goes through the server as an operation, revisions stop concurrent drags from erasing each other, the last 50 versions live in history, and a hand-broken map file leaves the page up on the last good version. A server-sent event stream pushes changes to every open page in under a second. `node install.js <project>` copies the server, UI and `hos` into `.canvas/` and keeps data across reinstalls. Minimal `hos` handles claim, report, need, done and map-import, and the prompt builder gained hardened Draw my map and Build slice prompts plus a selectable copy dialog that works on plain HTTP. A `/playgrounds` page and a `/demo` guide let anyone try each feature on fake data.",
        "Face closed with all seven automated test scripts passing and the owner accepting every task as good, but the release note is honest about the gap: the demo guide was not run by hand, so the real three-laptop check on a phone hotspot and the fresh-chat prompt runs remain unverified. Those gaps carry straight into Dive. The owner-enforced line and per-person keys from the original plan were built and then deliberately superseded by the equal-rights model: one shared link, names instead of accounts, and history instead of a gatekeeper. What survives is the skeleton the rest of the roadmap builds on: one shared live map, a safe store, one command agents can shell out to, and two prompts that produce boxes and a running slice."
      ]
    },
    {
      "version": "0.2.0",
      "status": "released",
      "title": "Dive",
      "text": "Version 0.2.0, Dive, gives the map its core gesture and gives agents a proper way to report. Double-clicking a box flies the camera in to frame it and its children, Escape climbs back out one level, and a leaf frames itself close, each move taking under a second. Agents now run hos update with a two-line status and a percent, ping one person, leave a handoff note that points to a pushed branch, and get did-you-mean help when a box name is wrong. Claims go quiet after twenty minutes and are released at forty-five, with Copy nudge and Still working buttons for the host. A rules compiler writes the protocol and box outline into AGENTS.md, and boxes show live status that grows more detailed as you zoom. Fuel is only a placeholder, and the report protocol is untested in real harness chats.",
      "essay": [
        "Dive delivers the core gesture of the product, the zoom camera, and the reporting loop that keeps the map honest. After this phase you can fly from the whole app into a box and climb back out in a moment, and every agent working anywhere on the map says what it is doing without being asked twice. The camera is the Taste Boss because it is the one piece that has to feel right before the rest of the map can carry real work; the grilling before the phase sharpened it to camera-only movement rather than a full semantic-zoom project. Underneath sits the full `hos` command, the claim clocks that stop a dead agent from holding a box, and the rules compiler and status views that make reporting visible.",
        "The zoom camera is deliberately smaller than the first plan and better for it. Double-clicking a box with children flies in so that box and its children fill the screen and closes the side panel; double-clicking a leaf frames that single box close; Escape climbs one level; single-click behaves exactly as before by selecting a box and opening its panel; breadcrumbs already exist and always show where you are. There are no hidden children and semantic zoom where boxes open inside a parent outline is cut from this phase, because the camera alone already delivers the gesture. There and back must take under two seconds with no visual jumps, and the camera reuses the existing fly-to so later needs items, pills and goals can jump to boxes too. The motion should be quick and never make you wait.",
        "The rest of the phase turns agent reporting from a demo into a trust-based habit. `hos` grows from four commands into the full set: `update` replaces `report` with two short lines and an honest percent estimate, `handoff` leaves a note and branch with `baton` as an alias, `ping` messages one named person while `need` addresses the team, `release` gives a box back, and path aliases plus \"did you mean\" suggestions handle typos without guessing. Claims, releases, handoffs and `done` fail loudly offline; updates, reports, needs and pings queue and send later. A claim with no `hos` call for 20 minutes is marked quiet and released at 45, with no hooks or background clock: the host sees Copy nudge and Still working buttons, and the server sweeps and records the last signal. Handoff refuses when anything is unpushed and never commits for the agent. The rules compiler writes a marked generated block into `AGENTS.md` and per-folder files only for boxes that name a folder, changing nothing when the map has not changed, and the report protocol appears in the generated block and the Copy prompt footer. Live status appears by zoom: an activity dot when far out, an estimate bar in the middle, and the two-line status up close, with only `hos done` turning a box green. Fuel stays a placeholder field until Command Center proves log readings.",
        "Dive is ready when agents in Claude Code, OpenCode and Antigravity follow the report protocol three runs out of three each on one tiny job judged on the map, zooming to a detail and back takes under two seconds, and a task finishes on another laptop from its handoff note. The 3 by 3 report test is its own stage, starting with Antigravity and redoing the whole set if one run fails, because an untested harness can quietly stay invisible. The phase still faces the Antigravity risk: if Gretzky's harness ignores `AGENTS.md` or asks permission before every `hos` command, the prompt footer and allowlist have to carry the protocol for him. If agents do not report reliably by the end of Dive, the review gates in War Room and everything visual after it show a false picture, so fix reporting before moving on."
      ],
      "date": "2026-12-18",
      "validation": "All twelve test scripts pass on the merged branch and the web build passes; the dive and climb were timed in a real browser at about 0.8 seconds each. The owner accepted the work without running the demo guide, and the 3 by 3 harness test was not run.",
      "highways": [
        "taste",
        "mine",
        "brain",
        "plain"
      ]
    },
    {
      "version": "0.3.0",
      "status": "released",
      "title": "War Room",
      "text": "War Room lets the team see and trust each other's agents. Every agent now shows as a labelled cursor on the map, and boxes turn red, amber or behind-main from claim timers, review verdicts and merges, with a manual hos release for stuck locks. A box owns its folder by default, with hos files and hos where for the exceptions, and a never-lock and protected-file list keeps shared files calm. Every hos command sends a read-only git snapshot, so no background watcher is needed. A fresh red-team reviewer skill ships for all three harnesses, and a pre-push gate refuses any push whose exact git tree has no pass or skip verdict, with git push --no-verify as the emergency escape.",
      "essay": [
        "War Room makes agent activity visible and safe. After this phase everyone at the table can see which agents are where, nobody walks into someone else's work by accident, and nothing reaches the main branch without an independent review. The phase sits directly on the reporting loop from Dive: claims and reports now drive pictures on the map and a gate at push time. Its Taste Boss is deliberately quiet, because six agents working at once should look calm when nothing is happening and obvious when something needs attention. Everything else under it is the plumbing that makes cursors and lock boxes truthful rather than decorative.",
        "The Taste Boss gives each active agent a small labelled cursor that glides to the box it claimed, with a status pill from its latest report, while claimed boxes get hazard-tape edging: red while an agent is changing the code, amber while the work waits for review or merge, and a behind-main tag when the viewer's laptop has not pulled the latest work. Human cursors are left out because people can see each other's screens, and copying a prompt from a locked box warns and offers a copy-anyway override instead of a hard block. A large refactor can claim a parent box so its children dim instead of each getting tape. Good looks mean a quiet map stays quiet, cursors move only when an agent changes box, and several cursors on one box stack neatly. If the motion runs long, keep the lock boxes and show agents as a static label on the box.",
        "Underneath, locks follow real state: claim timers quiet a silent agent at 20 minutes and free its box at 45, any teammate can free a box sooner with `hos release`, `hos review` moves a lock to amber, and the git snapshot clears it after a merge. A never-lock list covers shared plumbing such as `index.html`, `package.json`, global styles and root layouts, while a protected list marks files that define shared data shapes for the red team to guard, and any of the three teammates can approve a change to one. A box owns its folder by default and declares only exceptions through `hos files`. There is no background watcher: each `hos` command an agent already runs attaches a read-only git snapshot. The writing agent finishes by spawning a fresh red-team reviewer, with a copy-prompt button as the fallback, and records `pass` or `skip` with a reason; a pre-push script refuses a push with no verdict and blocks when the team server cannot be reached, while the map shows a connection warning. The reviewer is silent on a pass and capped at two fix rounds before the team sees both reasons.",
        "War Room is ready when two agents on neighboring boxes show up as cursors on all three screens within a second, a killed agent's box goes quiet at 20 minutes and frees its lock at 45 or on a teammate's release, an unreviewed push is refused, and the red team catches a planted shape change and passes a clean change silently three times out of three. The risk is that a strict red team slows everything down, so keep the two-round cap and tune the checklist after the trial run. If the cursors run long, static labels are the named fallback. The hygiene list has moved to the Command Center, where log readers make its numbers trustworthy."
      ],
      "date": "2026-12-18",
      "validation": "All 22 test scripts pass, the web build is clean, and two rounds of independent review findings were fixed.",
      "highways": [
        "taste",
        "mine",
        "brain"
      ]
    },
    {
      "version": "0.4.0",
      "status": "next",
      "title": "Laws",
      "text": "Laws gives the app a readable rulebook. Its taste work is the Behaviors view in the V1 format the owner chose: short ON and IF blocks where every reference to a part of the app is a pill that peeks on hover, flies the camera there on click, and shows as a dashed ghost when that part doesn't exist yet. Highlighting a few lines copies them as a prompt with the files behind every part they mention. Agents build the parser and the store of one Markdown file per behavior, and the red team gains a check that code and behavior agree, because agents keep behaviors current. A small kill feed shows live events. A trial run follows this phase.",
      "essay": [
        "Laws gives the app a readable rulebook where every part it mentions is a live link. After this phase the team's behaviors live as short plain-text rules beside the map, and agents help keep that text true instead of letting it rot. It is the last phase of the hackathon kit, and it ends with a real trial run rather than a feature check. The Taste Boss is the Behaviors view because rules are only useful if people and agents can move between a rule and the boxes it names without hunting through files. Everything before this phase makes the map trustworthy; Laws makes what the app is supposed to do trustworthy too.",
        "The Taste Boss renders Behaviors in the V1 format the owner chose: short `ON` and `IF` blocks that refer to parts of the app as `@Box.member`, plain text rather than a programming language and detailed enough to keep the branches. Every `@` reference becomes a pill that peeks at that box on hover, flies the camera there on click, and shows as a dashed ghost pill when the part does not exist yet; clicking a ghost can create the box as a ghost. Highlighting a few lines and pressing Copy produces a prompt containing those lines plus the files behind every part they mention, without starting an agent on its own. Good looks mean it reads like a note, pills sit inline without breaking the rhythm, and select-and-copy feels like one gesture. If the editor runs long, ship read-only rendered text with pills and copy and edit in a normal text editor.",
        "Behind it, a small `@` parser resolves box titles and paths case-insensitively, picks the nearest match in the tree when a name is ambiguous, and turns unknown names into ghost references. Behaviors live one Markdown file each under `.canvas/data/behaviors/` on the server, with `hos behavior-show` and `hos behavior-save` and an index of which behaviors mention which box. `AGENTS.md` tells agents to update any behavior their change makes untrue, and the red team gains one check that fails when code and behavior disagree, plus a flag whenever a code change edits a behavior too. A live kill feed below needs-you lists `hos` events and links each to its box. The phase ends with the trial run: three to four hours on a toy idea using only 0.1 to 0.4, writing down every confused, waiting or silly manual moment; those notes reorder 0.5 to 1.0.",
        "Laws is ready when a five-line highlighted behavior gets built without clarifying questions two times out of three, the red team catches a planted behavior drift, and every `hos` event reaches the kill feed within a second. The main risk is agents \"fixing\" behaviors to match buggy code, which is why behavior edits in the same change as code edits are surfaced to the owner. The trial run is not optional cleanup; 0.4 is not done and 0.5 does not start until its notes exist. Finish 0.1 to 0.4 with a few days to spare before New Hacks, because the event itself runs on this kit: map, slice, live status, red team, Behaviors and a team that has already used them together once."
      ]
    },
    {
      "version": "0.5.0",
      "status": "planned",
      "title": "Command Center",
      "text": "Command Center reads what agents are actually doing instead of waiting for them to say. Its taste work is the overview of every agent session, running now and in the past, with live activity per person and per box. Agents build log readers for Claude Code and OpenCode first and Antigravity as a timeboxed attempt, a small watcher on each laptop that sends summaries to the shared map, and fuel readings from the same logs. The quiet and stale clocks switch from reports to real activity, while hos update stays the explicit signal of which box and how far along. This reverses the earlier decision to rely on self-reports alone, because the owner wants the command center built on logs.",
      "essay": [
        "Command Center is the phase that reads what agents are actually doing instead of waiting for them to say. It was inserted after 0.4 Laws and before North Star once the owner asked for a command center built on harness logs, and it reverses the earlier `S8` decision to rely on self-reports alone. After this phase one overview shows every agent session, live and in the past, with what each person and each box is doing now and how much fuel is left. It exists because reports are only as reliable as the agent remembering to send them; logs are noisy and need interpretation, but they show activity even when nobody ran `hos`.",
        "The Taste Boss is the command center overview itself: every agent session running now and every past session, grouped by person and by box, so the owner can glance at the table and see where work is happening without opening a single chat. The overview reads from summaries on the shared map rather than raw log files directly, so one laptop's tail of a session is visible to the other two over the network. It shows live activity per person and per box alongside fuel readings taken from the same logs, giving a rough honest gauge where the 0.2 placeholder only had a stub. The view has to stay glanceable beside the map rather than turning into a log viewer: quiet logs stay quiet, a session that is active reads clearly as active, and the glance view answers \"who is working on what right now\" within a second.",
        "Underneath, a small watcher on each laptop reads Claude Code and OpenCode session logs and sends compact summaries to the shared map; Antigravity is a timeboxed attempt because its log format may not be tractable and Gretzky's budget is tiny. The reader must handle logs that are incomplete while a session is running, tolerate noise, and never copy full prompts or secrets into shared state. Once real activity is flowing, the quiet and release clocks switch from waiting for reports to reading actual activity, so a box can be marked quiet because its agent truly went silent, not merely because it forgot to type. `hos update` stays the explicit signal of which box an agent is on and how far along it estimates itself to be; logs cannot reliably say which box a free-form chat is editing, so the two signals complement each other instead of replacing one another.",
        "Command Center is ready when Claude Code and OpenCode sessions on two laptops appear in the overview within ten seconds, and a silent agent is detected from its logs without any report. The main risks are fragmented or changing log formats, privacy and noise from dumping raw conversation text into the map, and Antigravity turning into a time sink; keep the Antigravity attempt strictly timeboxed and keep raw logs local, sending only summaries. The earlier plan cut harness log readers because wrappers added quota overhead and agents could self-report cheaply, so this phase must earn its reversal by staying read-only and local. It also prepares the ground for North Star and Spin: once the map knows who is really active, goals, blast radius and the task roulette can route work to whoever is actually free."
      ]
    },
    {
      "version": "0.6.0",
      "status": "planned",
      "title": "North Star",
      "text": "North Star puts the team's goals next to the map. Its taste work is the goals rail with blast threads: hovering a goal card draws threads into the boxes it changes directly and dashed amber rings around the boxes it would knock into, and clicking it opens a touch list with a prompt fenced to exactly those boxes. When a simple goal lights up most of the map, that is the warning to split it. Agents build stores for goals, the judging rubric and sponsor bounties, and an agent prompt computes each goal's blast radius from the repo, the map and the behaviors rather than from imports alone. Bounty badges mark boxes that could win a sponsor prize.",
      "essay": [
        "North Star puts the team's goals next to the map and shows exactly which parts of the app each goal would touch. After this phase the team can see the reach of a goal before committing to it, including the boxes that would break quietly rather than the ones edited directly. The phase sits in the post-event half of the roadmap, after the event kit is proven in the trial run and after Command Center starts reading real agent activity from logs. Its Taste Boss is the goals rail with blast threads, while the backend stores goals, the judging rubric and sponsor bounties, and agent prompts compute the blast radius from the repo, map and behaviors.",
        "The goals rail sits on the left side, opposite the needs-you list, and stays shallow on purpose: at most five top-level goals, one level of sub-goals and owner-only editing. Hovering a goal card draws threads into the boxes it changes directly and dashed amber rings around boxes it would knock into; clicking locks the view and opens a touch list with each box, its status, whether someone has it locked and a Copy button for a prompt fenced to exactly those boxes. If a simple goal lights up most of the map, the card warns to split it. Good looks mean threads stay readable over a busy map and hover feels instant; if threads become unreadable, the fallback highlights the boxes without drawing wires. A goal that touches nothing shows dim as useful information rather than an error.",
        "Underneath, `goals.json` stores owner-only goals with each goal's computed direct and ripple lists, a one-line reason per box and the time computed; the rail reuses the box note editor instead of inventing a new form. `rubric.json` holds the event's judging categories with weights that must sum to 100, and `bounties.json` holds sponsor, prize, requirement text and tagged boxes, both validated loudly and empty in a fresh repo. The blast-radius prompt reads the map, behaviors and code and saves through `hos goal-touch` instead of hand-editing JSON, because an agent catches ripples like a polling change stuttering a ticker and wrecking a demo beat; recomputes route to whoever has the most fuel. Bounty tagging and rubric or prize import are also prompts with no import UI, following the Plaintext Test, and small quiet `$` badges mark boxes that already qualify or nearly qualify.",
        "North Star is ready when blast radius for three study-app goals matches the owner's written guesses and finds at least one non-obvious ripple, and a real past prize list produces sensible badges. The main risk is that blast data goes stale as code changes, so every touch list shows its age and offers a recompute routed to the most fuel. Goals stay the target and ideas stay the ammunition: a goal never becomes a box, while a winning idea later becomes one through ghosts. If the threads run long, highlight boxes and keep the touch list; the value is knowing the reach, not the decoration."
      ]
    },
    {
      "version": "0.7.0",
      "status": "planned",
      "title": "Spin",
      "text": "Spin removes the owner as the person who hands out work. Its taste work is the task roulette: one button with Quick Hit and Open-ended appetites that returns a single card with the chosen box, its score breakdown and a ready prompt. Levels stay plain text on boxes, with no ceiling for frontend boxes, while backend boxes seal once their behaviors pass. Agents build the priority score from importance, rubric weight, hunger and bounties, the rules that keep sealed, locked and taste-locked boxes out, and level counting that tags the merge commit each time a reviewed visible change lands. A catch-me-up button summarises what happened while someone was away.",
      "essay": [
        "Spin removes the owner as the person who hands out work. After this phase anyone with a free agent presses one button and gets the most useful next task already written as a ready prompt, so nobody sits idle waiting for an assignment. It builds on the goal and rubric data from North Star and the review and level history from War Room. Its Taste Boss is the task roulette, together with plain level text on boxes, while agents build the scoring function, eligibility rules, level counting and prompt templates. The phase is also where the product's sharpest opinion shows up: frontend polish can always go higher, but a working backend needs a ceiling.",
        "The Taste Boss is one button with two appetites: Quick Hit for small scoped passes and Open-ended for bigger thinking tasks. The result is one card with the chosen box, why it was picked, a score breakdown and a Copy button, and rolling should feel quick and decisive rather than like a slot machine. Frontend boxes show `Lv. 4` as plain text in the existing box style with no ceiling, while backend boxes show `Sealed` once their behaviors pass and the owner confirms, and sealed boxes leave the roulette so random agents cannot refactor for fun. Health bars and a heat map coloring the top-level map are stretch goals; good looks mean levels read as numbers, not trophies, and sealed boxes look finished rather than disabled. If the card runs long, ship the top three picks with their scores as a plain list.",
        "Behind the button, priority is a small pure function with tests: importance (Hero, Core or Sidequest) times rubric weight times hunger (1 divided by level plus one) plus any bounty bonus, with every term shown on the card so bad weights are easy to spot. Eligibility never offers a sealed box, a locked box or a taste-locked box for visual work; anyone can roll Quick Hits anywhere and Open-ended backend work, while Open-ended frontend work goes to the owner or into a sandbox once Knobs (0.8) exists. Level counting tags the merge commit `level/<path>/<n>` and records it in `levels.json`, which survives squash and rebase merges and powers Time Machine in 0.10; for frontend boxes only visible reviewed changes count, so typo fixes do not farm levels. Quick-hit and open-ended prompt templates carry the box, its behaviors, goals and the instruction to find the single biggest weakness. Catch-me-up gathers recent events and git history into a prompt for four bullets rather than building a summarizer.",
        "Spin is ready when ten rolls never pick a sealed or locked box and favor hungry Hero boxes, every card shows its score breakdown, and catch-me-up is accurate after 20 minutes away in the owner's judgment. The risk is that badly tuned weights send agents to the wrong places; showing the breakdown on every card makes that easy to spot and adjust, and hunger falls as a box levels so one box cannot win forever without being visible. If the box climbs many levels without getting better, the level text and roll history make it obvious to the owner. Every frontend level still has to pass the red team, and backend boxes stay sealed until someone changes their behaviors."
      ]
    },
    {
      "version": "0.8.0",
      "status": "planned",
      "title": "Knobs",
      "text": "Knobs lets the owner tune instead of describe. Its taste work is the sandbox with Vibe Knobs: at the deepest zoom a component runs alone, served by the project's dev server with real fonts, next to dials, switches and swatches for its tunable values and a before and after view. Apply copies a prompt with the exact new values instead of editing code directly. Agents build the convention that every UI box exports a config and a preview, a check for boxes missing one, sandbox serving across laptops on the local network, and a backend test runner that fires saved inputs and records output, latency and cost. Backend boxes reuse the same knob component as a test bench.",
      "essay": [
        "Knobs lets the owner tune instead of describe. After this phase, zooming all the way into a component shows it running on its own with tactile controls for its real values, and when it looks right one click copies a prompt with the exact numbers. It depends on the zoom camera from Dive and the box model from Face, and it becomes the shared preview machinery that Ghosts, Time Machine and Showtime all reuse. Its Taste Boss is the sandbox with Vibe Knobs, and the same knob component doubles as the backend test bench rather than needing a second boss. The phase follows the Plaintext Test in a specific way: knobs are worth building for speed of judgment, not because prompts are expensive.",
        "At the deepest zoom a UI box shows its component running alone in a frame served by the project's own dev server, so it has the real fonts, styles and assets instead of a lookalike mock. Dials, switches, colour swatches and text fields are generated from the component's tunable config, and changes apply live with a before-and-after view for comparison. Apply never edits code itself; it copies a prompt with the exact old and new values, and an agent makes the change properly in context where the red team can review it. Controls should feel physical and dragging should feel instant, with the difference between versions obvious. For backend boxes the same layout takes a saved input, knobs such as temperature or timeout, a Fire button and a record of output, latency and cost. If the boss runs long, ship sandboxes and Apply without the before-and-after split.",
        "Underneath, every UI box follows a convention: export a `defaultConfig` object with each tunable value and a short comment giving its safe range, and a standalone `Preview` that renders the component alone with realistic sample data and listens for knob messages. The project template's `AGENTS.md` requires both and a small check script lists UI boxes missing either. A sandbox registry in `.canvas/data/sandboxes.json` records which laptop and port serves each box, so the map can frame another laptop's dev server over the local network and send knob values with in-page messages; dev-server settings must listen on the network and accept team hostnames because Vite and webpack refuse both by default. Backend inputs live under `.canvas/data/bench/`. Saved preview sample data later becomes the start of demo presets. Two prompts close the loop: Apply these values, and add a sandbox to a box that lacks one.",
        "Knobs is ready when three study-app components have working knobs, the Apply prompt changes code to the exact values three times out of three, and the test bench fires a real model call with latency shown. Test firewall and cross-origin framing across laptops on day one, because that is the most likely surprise; when a serving laptop sleeps, the frame names whose laptop is offline instead of going blank. Fault knobs such as simulated outages or delays are a stretch because the box code has to cooperate, and they belong only in the test endpoint, never in production paths. The phase keeps the repo clean of brittle direct edits while giving the owner the tactile feedback that makes taste decisions fast."
      ]
    },
    {
      "version": "0.9.0",
      "status": "planned",
      "title": "Ghosts",
      "text": "Ghosts brings ideas onto the one map. Its taste work is ghost sprouts: translucent dashed boxes budding off the box an idea would change, graduating into solid children when chosen and shrinking into tombstones when composted, with one key to hide them all. Agents build isolation so each competing prototype gets its own worktree, branch and preview port, with a cap of three per box and cleanup on compost, plus a graveyard of dead ideas with reasons. Seed cards carry a leash setting from tight to feral, and graveyard reasons are compiled into AGENTS.md so dead ideas stay dead. Prototypes are compared side by side in the existing sandbox frames.",
      "essay": [
        "Ghosts brings ideas onto the one map instead of scattering them into separate brainstorming documents or maps. After this phase wild ideas sprout straight off the boxes they would change, several competing versions can run side by side, and choosing a winner is one click. It builds on the sandbox frames from Knobs and the goal structure from North Star: goals are few, slow and owner-owned, while ideas are many, fast and disposable until one graduates. Its Taste Boss is ghost sprouts with the seed card and leash, while agents build prototype isolation, graveyard storage and the prompts that set how far a seed may stray. The phase is what lets anyone on the team generate options without endangering the real structure.",
        "An idea is a translucent dashed sprout budding off the box it would change, or floating in the margin if it has no home yet, with its own look so it is never confused with a planned `ghost` box that is a real part of the app not built yet. The seed card carries a three-way leash: tight refines safely, loose may restructure inside the box while keeping its connections and behaviors, and feral builds three different takes in isolation. Graduate turns a winner into a solid child box, Compost shrinks losers into small tombstone dots pointing to the graveyard, and one key hides every sprout while planned ghosts stay visible. A busy brainstorm should never make the real app hard to read; ghosts must look secondary to solid boxes. Mutating a winner into a new generation is a stretch, and if the sprout visuals run long the fallback shows ghosts as a list attached to the box.",
        "Underneath, each competing prototype gets its own worktree, branch, env copy and local preview port on one laptop, capped at three live prototypes per box, with `hos sprout`, `hos compost` and `hos graduate` managing the lifecycle. Composting removes the worktree and moves the branch under `graveyard/` so it can be restored until the event ends, while graduating merges the winner through normal review and composts its siblings; the hygiene list from War Room shows leftovers. The graveyard store keeps every composted idea and dropped feature with a one-line reason, and the rules compiler adds a `Don't revive` section to `AGENTS.md` so future agents read why those ideas are dead. Tight, loose and feral prompts carry generation numbers, and side-by-side compare reuses the Knobs sandbox frames for two or three variants. Anyone may drop seeds, but only the owner graduates on top-level or taste-locked boxes, and the box owner graduates elsewhere.",
        "Ghosts is ready when a feral seed on the study app produces three running prototypes on one laptop all viewable from the owner's screen over the network, composting removes the worktrees and keeps the branches under `graveyard/`, and graduating merges the winner and turns the box solid. The main risk is that worktrees pile up fast, so keep the cap and let the hygiene list nag. Ghosts that fall far behind main first rebase before graduating; if that fails, needs-you says so and the ghost stays a ghost. The phase's deeper win is cultural: brainstorming gets loud without drowning out the real map, and every discarded idea leaves a reason that protects the team from re-evolving the same bad idea at 3 AM."
      ]
    },
    {
      "version": "0.10.0",
      "status": "planned",
      "title": "Time Machine",
      "text": "Time Machine lets the team see a component's whole history live. Its taste work is level scrubbing: a hidden drawer in the app and the sandbox where dragging a slider renders each past level. Instead of keeping versioned files in the repo, every level is the commit recorded when it passed review, and agents build a cached local builder that checks out that commit in a temporary worktree and serves its sandbox, showing levels that no longer build as broken frames. A restore prompt brings back an old look while keeping new logic. A read-only table display shows the map, kill feed and fuel on a spare screen.",
      "essay": [
        "Time Machine lets the team see a component's whole history live. After this phase you can scrub any component back through its past levels, compare them and bring an old look back without losing new logic. It relies on the merge-tagged levels recorded in Spin and the sandbox frames from Knobs, and it turns the clean Git history the team has been building into something visible and useful. Its Taste Boss is live level scrubbing in the app and in the sandbox, while agents build a cached local builder that serves any past level and a restore prompt that separates old looks from new logic. The phase is also a quiet portfolio flex: history is not a list of commits but a timeline you can drag.",
        "Each level is the tagged merge commit recorded when a reviewed change landed, not a versioned component file like `Mic.lv1.tsx`; versioned copies clutter the repo and drift from today's data shapes. Dragging a slider across a component's levels renders each past level in the sandbox frame, and a hidden developer drawer in the running app lists boxes with levels and opens the same scrubber. Scrubbers should feel like a video timeline with production always clearly marked, and old levels that no longer build must show as honest broken frames rather than disappearing. Mixing levels of different components in one live app is a stretch because each mix needs its own build. If scrubbing runs long, ship a static filmstrip of screenshots per level.",
        "Behind the scrubber, `hos level-build <path> <level>` looks up the commit in `levels.json`, checks out that commit in a temporary worktree, installs from a shared cache, builds only what the sandbox route needs and serves it on a free port, cached by commit hash so each level builds once. A person can warm every level in advance with `--all`; the server never tells a laptop to build, it only asks. Old worktrees are cleaned when the cache passes a size limit. The restore prompt asks an agent to bring back the look of an old level while keeping everything the current level does, comparing with `git diff` and asking with `hos need` when a change cannot be separated cleanly. A read-only table display shows the map at top zoom, the kill feed and the fuel bar for a spare monitor or tablet, with no controls to bump by accident.",
        "Time Machine is ready when five levels of one study-app component scrub smoothly with each load under three seconds once cached, restoring an old look on top of newer logic keeps the logic two times out of three, and the table screen runs an hour without slowing down. The risks are old levels that no longer build against today's shared shapes or dependencies and the build time for a level that was never warmed; show broken levels honestly, and let a person warm levels before the demo. Restoring does not silently change production: the scrubber only changes what one viewer sees until an agent commits or a ghost graduates. The phase's value is that undoing a bad visual direction no longer means reconstructing it from memory."
      ]
    },
    {
      "version": "1.0.0",
      "status": "planned",
      "title": "Showtime",
      "essay": [
        "Showtime is the release where HackathonOS stops being a planning tool and becomes the thing the team stands behind in front of judges. Everything before it was about trust and speed: the owner sets the frame, proves it with a thin slice, and the team fills it in while agents report their own progress, reviews guard the owner's line, and goals and levels say what to do next. Showtime aims all of that at the three minutes that actually decide a hackathon. Its single piece of taste work is the narration line and rehearse mode, because the demo is the one thing every judge sees and the place where a sleep-deprived team most often falls apart in public.",
        "The narration line grows in two stages, as the brainstorm decided. Until roughly half of the app works, narration is only three or four floating beats with no wires, because writing a script for features that may not survive is fan fiction. After that, the owner draws a glowing line across the map from box to box with numbered stops. Each stop carries a script card with the words to say, the thing to click and a timestamp against the time limit. Boxes on the line automatically become top priority in the task roulette, so the team's remaining effort flows to what judges will see, and if a box on the line breaks or gets locked near demo time the line turns red at that stop instead of failing silently on stage.",
        "Underneath, agents build the machinery that makes the demo repeatable. Every sandbox on the line can save a demo preset, a golden state with realistic data, so rehearsing the third stop does not mean logging in and clicking through the first two every time. A seed script puts the real running app into the state of any stop for the live judging run. A Devpost recorder compiles a submission draft from what already happened: the goals become the story, the graveyard becomes the challenges section, and the narration script becomes the walkthrough. Finally, a reusable template starts a fresh hackathon repository with HackathonOS, its rules and an empty map, so the whole system carries over to any event rather than living in one project.",
        "The release is finished only when the team has used all of it together. That means a compressed mock hackathon of about six hours on a fresh idea, with all three people and every phase in play, ending in a rehearsed three-minute path that runs smoothly on presets, a submission draft that needs less than fifteen minutes of editing, and a new repository from the template that works within five minutes. Whatever breaks during that rehearsal is the last and most valuable input before a real event. If any part runs long, the cut is clear: ship the line and script cards and rehearse by clicking stops, because a team that can walk its demo calmly beats a team with a prettier tool."
      ]
    }
  ],
  "releasePlans": {
    "0.1.0": {
      "title": "Face",
      "goal": "Three laptops share one map, and an idea becomes boxes, a traced slice and one build prompt.",
      "done_when": "Draw my map works three times in a row without hand fixes, Build slice produces a running slice, a box added on one laptop appears on the others within a second, and the owner approves the stylesheet.",
      "scope": "medium"
    },
    "0.2.0": {
      "title": "Dive",
      "goal": "Fly from the whole app to any detail, and every agent reports what it is doing.",
      "done_when": "Agents in Claude Code, OpenCode and Antigravity follow the report protocol 3 of 3 times each on one tiny job judged on the map, zoom to a detail and back takes under two seconds, and a task finishes on another laptop from its handoff note.",
      "scope": "medium"
    },
    "0.3.0": {
      "title": "War Room",
      "goal": "See where every agent is, avoid each other's work, and review every change before it lands.",
      "done_when": "Agent cursors appear within a second, a killed agent's lock goes quiet at 20 minutes and clears at 45 or on one teammate's release, an unreviewed push is refused, and the red team catches a planted shape change and passes clean work silently.",
      "scope": "medium"
    },
    "0.4.0": {
      "title": "Laws",
      "goal": "The app's rules become readable text where every part named is a live link.",
      "done_when": "A highlighted five-line behavior gets built without clarifying questions 2 of 3 times, the red team catches behavior drift, and the kill feed shows every event within a second.",
      "scope": "medium"
    },
    "0.6.0": {
      "title": "North Star",
      "goal": "Goals sit beside the map and show exactly which parts they would touch.",
      "done_when": "Blast radius for three study-app goals matches the owner's picks and finds one non-obvious ripple, and a real prize list produces sensible bounty badges.",
      "scope": "medium"
    },
    "0.7.0": {
      "title": "Spin",
      "goal": "Anyone with a free agent gets the most useful next task in one press.",
      "done_when": "Ten rolls never pick a sealed or locked box and favor hungry Hero boxes, every card shows its score, and catch-me-up is accurate after 20 minutes away.",
      "scope": "medium"
    },
    "0.8.0": {
      "title": "Knobs",
      "goal": "Zoom into a component and tune its real values live, then copy the exact numbers.",
      "done_when": "Three study-app components have working knobs, Apply changes the code to the exact values 3 of 3 times, and the test bench fires a real model call with latency shown.",
      "scope": "medium"
    },
    "0.9.0": {
      "title": "Ghosts",
      "goal": "Ideas sprout off the parts they would change, and competing versions run side by side.",
      "done_when": "A feral seed produces three running prototypes viewable from the owner's screen, composting removes their worktrees and branches, and graduating merges the winner.",
      "scope": "medium"
    },
    "0.10.0": {
      "title": "Time Machine",
      "goal": "Scrub any component back through its levels and bring an old look back.",
      "done_when": "Five levels of a component scrub smoothly within three seconds each once cached, restore keeps new logic 2 of 3 times, and the table screen runs an hour without slowing.",
      "scope": "medium"
    },
    "1.0.0": {
      "title": "Showtime",
      "goal": "Rehearse the exact demo, reset to any demo moment, draft the submission and reuse the system for any hackathon.",
      "done_when": "A six-hour mock hackathon is completed end to end, rehearsal runs on presets, the Devpost draft needs under 15 minutes of editing, and the template works in under five minutes.",
      "scope": "large"
    },
    "0.5.0": {
      "title": "Command Center",
      "goal": "One overview shows every agent session, live and past, read from the harness logs.",
      "done_when": "Claude Code and OpenCode sessions on two laptops appear in the overview within ten seconds, and a silent agent is detected from its logs without any report.",
      "scope": "medium"
    }
  },
  "stories": {
    "1": "The owner sets the frame and teammates start within the first hour.",
    "2": "Everyone sees what every agent is doing without asking.",
    "3": "Nothing crosses the owner's line without review.",
    "4": "The team always knows the most useful next thing to build.",
    "5": "The demo is rehearsed and holds up in front of judges."
  },
  "tasks": [
    {
      "id": "v0-map",
      "title": "Build the v0 map with dump, trace, build, open, claim and needs-you",
      "label": "v0 Map",
      "area": "plain",
      "targetRelease": "0.0.1",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "server.js",
        "index.html"
      ],
      "completed": "2026-12-16",
      "shippedIn": "0.0.1"
    },
    {
      "id": "visual-identity",
      "stage": 1,
      "title": "Design the HackathonOS visual identity stylesheet with box states, lines and focus rings",
      "label": "Visual Identity",
      "area": "taste",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/index.css",
        "web/src/map/layout.ts",
        "web/src/map/Map.tsx"
      ],
      "notes": "Model: Opus. The first Taste Boss sets the one stylesheet every later phase copies: type scale, colours, spacing, the four box states (ghost, building, solid, stale), connection lines, the slice path and focus rings, aimed at tactile Teenage Engineering controls and dot-matrix flavour with no purple gradients or generic SaaS look (T216, T964, T1162). Good looks like reading a box's state from a metre away on a busy map, with each state distinct in shape as well as colour. Recorded result: owner approved the visual identity stylesheet with white cells, section colour wash, wider spacing and folded parts.",
      "completed": "2026-12-17",
      "shippedIn": "0.1.0"
    },
    {
      "id": "wire-react-map-to-server",
      "targetRelease": "0.1.0",
      "title": "Wire the React map to the server so boxes, claims and needs load from and save to the shared map",
      "status": "done",
      "area": "plain",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "React Map Wiring",
      "completed": "2026-12-18",
      "refs": [
        "server.js",
        "web/src/map/api.ts",
        "web/src/playgrounds/wire-react-map-to-server.tsx"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "playgrounds-page",
      "targetRelease": "0.1.0",
      "title": "Add a /playgrounds page where each finished feature gets a sandboxed preview with fake data and its own link",
      "status": "done",
      "area": "plain",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Playgrounds Page",
      "completed": "2026-12-18",
      "refs": [
        "web/src/playgrounds/",
        "web/src/App.tsx"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "lan-team-mode",
      "stage": 2,
      "title": "Make LAN sharing the normal team mode with per-person keys and server-enforced owner line",
      "label": "LAN Team Mode",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "dropped",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "server.js",
        "docs/NETWORK.md",
        "scripts/test_team.js"
      ],
      "notes": "Model: DeepSeek. This stage planned to make `--share` the normal team mode with a per-person key for everyone and a server-enforced owner's line, so the server could turn crossing edits into needs-you requests (S1, section 4). It shipped and passed 150 checks, including owner, Jeremy and wrong-key pages in a headless browser, but still needed the real three-laptop phone-hotspot test in `docs/NETWORK.md`. Dropped: superseded by the equal-rights team model with one shared link, names and no owner role.",
      "completed": "2026-12-18"
    },
    {
      "id": "install-bootstrap",
      "stage": 3,
      "title": "Install into .canvas/, add hos init and a Windows hos.cmd shim",
      "label": "Install & Bootstrap",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "install.js",
        "server.js",
        "docs/INSTALL.md",
        "scripts/test_install.js"
      ],
      "notes": "Model: DeepSeek. Install and bootstrap copy the server, UI and `hos` into a project's `.canvas/` folder, add `hos init <team link>` to save the address, key and name in the person's home folder rather than the repo, and add a Windows `hos.cmd` shim so the same command works in PowerShell and bash. Re-running the installer updates code while leaving `.canvas/data/` alone, and `--dry-run` and `--build` cover previewing and rebuilding the UI. Recorded result: 72 install checks pass and the five other test scripts pass; the installed server serves `./ui` and `./data`, `hos` adds a box, and reinstall keeps data.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "hos-minimal",
      "stage": 4,
      "title": "Ship minimal hos: claim, report, need, done and map-import",
      "label": "Minimal hos",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "tools/hos.js",
        "tools/hos.cmd",
        "server.js",
        "scripts/test_hos.js"
      ],
      "notes": "Model: DeepSeek. Minimal `hos` is the one-line bridge from an agent's shell to the shared map: `claim`, `report`, `need`, `done` and `map-import`. The first four are deliberately in 0.1 because the Draw my map and Build slice prompts already tell agents to use them (T728), while `map-import` validates, repairs what it safely can and reports changes instead of trusting a draft blindly. Recorded result: owner accepted the implementation as good without running the demo guide; the automated `test_hos.js` script passes, and no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "harness-allowlist",
      "stage": 5,
      "title": "Allowlist hos in Claude Code settings and document Antigravity's terminal allow list",
      "label": "Harness Allowlist",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        ".claude/settings.json",
        "docs/HARNESS-ALLOWLIST.md"
      ],
      "notes": "Model: DeepSeek. Agents stop reporting when every `hos` call triggers a permission prompt, so this stage allowlists `hos` and its script paths in the Claude Code project settings and documents the equivalent rules for T3 Code, OpenCode and Antigravity, plus a five-step check for each harness (T728, S6). Only `hos` rules are added; nothing else is allowed or blocked. Recorded result: owner accepted the settings and `docs/HARNESS-ALLOWLIST.md` as good without running the demo guide, and the docs are honest that no real permission prompt was exercised in any harness.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "copy-dialog",
      "stage": 6,
      "title": "Replace the prompt-box copy fallback with a selectable text dialog",
      "label": "Copy Dialog",
      "area": "plain",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/map/copy.ts",
        "web/src/map/CopyDialog.tsx",
        "web/src/map/prompts.ts",
        "docs/PROMPT-TESTS.md"
      ],
      "notes": "Model: DeepSeek. Browsers block the async clipboard on plain HTTP network addresses, and the v0 fallback could truncate long prompts, so the Copy button now opens a dialog with a selectable text area and a working copy button when direct copying is unavailable. This keeps long Draw my map and Build slice prompts intact on the table's hotspot instead of silently losing text. Recorded result: owner accepted it as good without running the demo guide; automated prompt tests pass, but a person has not yet confirmed the copy flow by hand in the browser.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "canvas-data-store",
      "stage": 7,
      "title": "Make the server laptop's .canvas/data the only state, changed only through the server, with history",
      "label": "Canvas Data Store",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "server.js",
        "scripts/test_store.js"
      ],
      "notes": "Model: DeepSeek. The server laptop's `.canvas/data/` becomes the single copy of project state, and every change reaches it through the server as an operation rather than a direct file edit, so two people or agents saving at once cannot erase each other (section 4.5). Revisions reject stale saves, the last 50 versions live in history, and a deleted map file recovers from the latest snapshot. Recorded result: `node scripts/test_store.js` passes with 20 concurrent writes, revisions, history capped at 50, restore, and recovery from a deleted file.",
      "completed": "2026-12-17",
      "shippedIn": "0.1.0"
    },
    {
      "id": "bad-file-safety",
      "stage": 8,
      "title": "Reject or repair bad map drafts and survive a broken map file",
      "label": "Bad-Input Safety",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "server.js",
        "scripts/test_store.js"
      ],
      "notes": "Model: DeepSeek. Bad input should never take the map down: malformed map drafts or boxes that do not fit are rejected or repaired where it is safe, and the problem lands in the needs-you list; a hand-edited broken `map.json` leaves the server serving the last good version. The same repair path backs `hos map-import` when an agent writes a draft with a missing id or missing parent. Recorded result: owner accepted it as good without running the demo guide; automated store checks cover the broken-file case, with no hands-on check.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "live-push",
      "stage": 9,
      "title": "Replace polling with a server-sent event stream keyed in its URL",
      "label": "Live Push",
      "area": "mine",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "server.js",
        "web/src/map/api.ts",
        "scripts/test_live.js"
      ],
      "notes": "Model: DeepSeek. Live push replaces the v0's 1.5-second polling with a server-sent event stream so changes appear on every screen as soon as the server saves them, with a slow poll kept as a fallback for flaky networks. Because browser event streams cannot send custom headers, the stream carries the key in its URL, and the test covers reconnects and updates across clients. Recorded result: owner accepted it as good without running the demo guide; the automated live test passes, and the three-laptop timing check remains to be done by hand.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "draw-map-prompt",
      "stage": 10,
      "title": "Harden the Draw my map prompt with an exact schema and spacing rules",
      "label": "Draw Map Prompt",
      "area": "brain",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/map/copy.ts",
        "web/src/map/CopyDialog.tsx",
        "web/src/map/prompts.ts",
        "docs/PROMPT-TESTS.md"
      ],
      "notes": "Model: DeepSeek. Draw my map turns the idea into 3 to 7 top-level ghost boxes with short notes and connections, using an exact JSON schema and spacing rules so the result can be imported with no hand repair (T7, section 0.1). It deliberately forbids app code and asks for user-facing systems, not technical layers, because layers cut across every feature and make the map useless for dividing work. Recorded result: owner accepted the prompt hardening without running the demo guide; `test_prompts.mjs` checks sections, schema and draft validation, but the three fresh-chat runs in `docs/PROMPT-TESTS.md` have not been done by hand.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "build-slice-prompt",
      "stage": 11,
      "title": "Harden the Build slice prompt so it builds the path, leaves placeholders and writes AGENTS.md",
      "label": "Build Slice Prompt",
      "area": "brain",
      "targetRelease": "0.1.0",
      "status": "done",
      "stories": [
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/map/copy.ts",
        "web/src/map/CopyDialog.tsx",
        "web/src/map/prompts.ts",
        "docs/PROMPT-TESTS.md"
      ],
      "notes": "Model: Opus. Build slice is the prompt everyone copies for structure and look, so it gets the strongest model: it builds the traced path end to end, gives every box its own kebab-case folder, leaves labelled placeholders for boxes outside the slice, writes stack, folder, style and report rules into `AGENTS.md`, and ends `README.md` with a runnable \"How to run it\" section (S1, S3). Recorded result: owner accepted the prompt without running the demo guide; automated prompt and draft checks pass, but the fresh-chat Build slice run that starts from the README alone is still to be done by hand.",
      "completed": "2026-12-18",
      "shippedIn": "0.1.0"
    },
    {
      "id": "move-the-page-to-react-with-vite-typescript-tailwind-and-shadcn-in-web",
      "targetRelease": "0.1.0",
      "title": "Move the page to React with Vite, TypeScript, Tailwind and shadcn in web/",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner approved the React page; builds and renders the map in web/.",
      "label": "React Stack",
      "completed": "2026-12-17",
      "refs": [
        "web/package.json",
        "web/src/App.tsx",
        "web/src/index.css"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "pull-the-flow-canvas-and-approval-inbox-parts-from-21st-dev-and-restyle-them-to-the-sharper-dark-look",
      "targetRelease": "0.1.0",
      "title": "Pull the Flow canvas and Approval Inbox parts from 21st.dev and restyle them to the sharper dark look",
      "status": "dropped",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Dropped: Owner dropped it: the map look is already done.",
      "label": "21st Parts"
    },
    {
      "id": "prototype-the-light-top-down-tree-map-with-spring-camera-momentum-pan-and-zoom-revealed-depth",
      "targetRelease": "0.1.0",
      "title": "Prototype the light top-down tree map with spring camera, momentum pan and zoom-revealed depth",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Tree Map Prototype",
      "completed": "2026-12-18",
      "refs": [
        "web/src/map/Map.tsx",
        "web/src/map/camera.ts",
        "web/src/map/layout.ts",
        "web/src/map/data.ts"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "react-map-critique-fixes",
      "targetRelease": "0.1.0",
      "title": "Fix the top critique issues on the React map: glance view, outlines, status colours, calm effects, team actions",
      "status": "done",
      "area": "taste",
      "stories": [],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Map Glance Fixes",
      "completed": "2026-12-18",
      "refs": [
        "web/src/map/Map.tsx",
        "web/src/map/team.ts",
        "web/src/map/TeamUI.tsx",
        "docs/CRITIQUE-HANDOFF.md"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "react-map-critique-handoff",
      "targetRelease": "0.1.0",
      "title": "Finish the critique handoff fixes on the React map: accessibility, focus, camera, feed, dev mode, contrast, responsive chrome and states",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Critique Handoff Fixes",
      "completed": "2026-12-18",
      "refs": [
        "web/src/map/Map.tsx",
        "web/src/map/camera.ts",
        "web/src/map/Dev.tsx",
        "web/src/map/TeamUI.tsx",
        "web/src/map/data.ts",
        "web/src/theme/live.ts",
        "web/src/theme/field.ts",
        "web/src/index.css",
        "web/src/App.tsx",
        "docs/CRITIQUE-HANDOFF.md"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "demo-guide-page",
      "targetRelease": "0.1.0",
      "title": "Add a /demo page with a step-by-step guide to try every feature, one collapsible section per release",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Demo Guide",
      "completed": "2026-12-18",
      "refs": [
        "web/src/demo/guides.ts",
        "web/src/demo/Demo.tsx",
        "CLAUDE.md"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "share-qr-codes",
      "targetRelease": "0.1.0",
      "title": "Print scannable QR codes for each person's share-mode link in the terminal and show them in an owner-only Share dialog on the map",
      "status": "dropped",
      "area": "mine",
      "stories": [
        1
      ],
      "notes": "Share mode prints terminal QR codes per person and Owner gets an in-app Share dialog with QR codes and copy links. QR encoding verified against a reference generator and decoded with jsQR; tests pass. Owner to scan with a phone on the LAN to verify.\nDropped: Superseded: one shared QR code replaces the per-person codes (see Share And Undo).",
      "label": "Share QR Codes",
      "completed": "2026-12-18",
      "refs": [
        "qr.js",
        "server.js",
        "web/src/map/ShareDialog.tsx",
        "web/src/map/Map.tsx",
        "web/src/map/api.ts",
        "scripts/test_qr.js",
        "scripts/test_team.js",
        "docs/NETWORK.md"
      ]
    },
    {
      "id": "equal-rights-team-server-one-shared-team-key-name-based-identity-no-owner-rules-port-fallback",
      "targetRelease": "0.1.0",
      "title": "Equal-rights team server: one shared team key, name-based identity, no owner rules, port fallback",
      "status": "done",
      "area": "mine",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Equal Rights Server",
      "completed": "2026-12-18",
      "refs": [
        "server.js",
        "tools/hos.js",
        "docs/NETWORK.md",
        "scripts/test_team.js"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "join-screen-pick-a-name-on-first-open-colour-picked-from-the-name-no-hard-coded-people",
      "targetRelease": "0.1.0",
      "title": "Join screen: pick a name on first open, colour picked from the name, no hard-coded people",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Join By Name",
      "completed": "2026-12-18",
      "refs": [
        "web/src/map/TeamUI.tsx",
        "web/src/map/team.ts"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "live-who-s-here-strip-with-n-overflow-and-a-full-team-list",
      "targetRelease": "0.1.0",
      "title": "Live who's-here strip with +N overflow and a full team list",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Who's Here",
      "completed": "2026-12-18",
      "refs": [
        "web/src/map/PeopleUI.tsx"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "one-code-share-dialog-shared-needs-attention-list-and-undo-last-change-button",
      "targetRelease": "0.1.0",
      "title": "One-code Share dialog, shared Needs attention list and Undo last change button",
      "status": "done",
      "area": "taste",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Share And Undo",
      "completed": "2026-12-18",
      "refs": [
        "web/src/map/ShareDialog.tsx",
        "web/src/map/undo.ts"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "rewrite-team-tests-demo-steps-and-the-team-playground-for-the-equal-rights-model",
      "targetRelease": "0.1.0",
      "title": "Rewrite team tests, demo steps and the team playground for the equal-rights model",
      "status": "done",
      "area": "plain",
      "stories": [
        1
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed earlier; no hands-on check was done.",
      "label": "Equal Rights Tests",
      "completed": "2026-12-18",
      "refs": [
        "scripts/test_team.js",
        "web/src/demo/guides.ts",
        "web/src/playgrounds/lan-team-mode.tsx"
      ],
      "shippedIn": "0.1.0"
    },
    {
      "id": "zoom-camera",
      "stage": 1,
      "title": "Build the zoom camera: double-click dives to frame a box and its children, Escape climbs, a leaf frames itself close",
      "label": "Zoom Camera",
      "area": "taste",
      "targetRelease": "0.2.0",
      "status": "done",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/map/dive.ts",
        "web/src/map/Map.tsx",
        "web/src/playgrounds/zoom-camera.tsx"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed on the merged branch; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.2.0"
    },
    {
      "id": "hos-command",
      "stage": 2,
      "title": "Complete hos with update (two lines and a percent), handoff, ping, release, aliases and suggestions, plus the offline rules",
      "label": "Full hos Command",
      "area": "mine",
      "targetRelease": "0.2.0",
      "status": "done",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md",
        "tools/hos.js",
        "server.js",
        "scripts/test_hos_update.js"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed on the merged branch; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.2.0"
    },
    {
      "id": "stale-claims",
      "stage": 3,
      "title": "Mark claims quiet after 20 minutes without a signal and release them at 45, with a Still working reset",
      "label": "Claim Timers",
      "area": "mine",
      "targetRelease": "0.2.0",
      "status": "done",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md",
        "server.js",
        "scripts/test_claims.js"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed on the merged branch; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.2.0"
    },
    {
      "id": "fuel-handoff-store",
      "stage": 4,
      "title": "Store per-box handoff notes pointing to a pushed branch; fuel is a placeholder that may move to the command center",
      "label": "Fuel & Handoff Store",
      "area": "mine",
      "targetRelease": "0.2.0",
      "status": "done",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md",
        "server.js",
        "scripts/test_handoff.js"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed on the merged branch; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.2.0"
    },
    {
      "id": "rules-compiler",
      "stage": 5,
      "title": "Script that writes a marked generated block into AGENTS.md and per-folder rule files",
      "label": "Rules Compiler",
      "area": "mine",
      "targetRelease": "0.2.0",
      "status": "done",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md",
        "tools/rules.js",
        "scripts/test_rules.js",
        "install.js"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed on the merged branch; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.2.0"
    },
    {
      "id": "report-protocol",
      "stage": 6,
      "title": "Write the report protocol into AGENTS.md and the Copy prompt footer: report with hos update after every major step",
      "label": "Report Protocol",
      "area": "brain",
      "targetRelease": "0.2.0",
      "status": "done",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/map/prompts.ts",
        "tools/protocol.md",
        "scripts/test_prompts.mjs"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed on the merged branch; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.2.0"
    },
    {
      "id": "handoff-prompts",
      "stage": 7,
      "title": "Write prompts to leave and continue from a handoff note",
      "label": "Handoff Prompts",
      "area": "brain",
      "targetRelease": "0.2.0",
      "status": "done",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/map/handoffPrompts.ts",
        "scripts/test_handoff_prompts.mjs"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed on the merged branch; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.2.0"
    },
    {
      "id": "needs-reports-fuel",
      "stage": 8,
      "title": "Show live box status by zoom, quiet claims with Copy nudge and Still working, pings, and a placeholder fuel bar",
      "label": "Needs, Reports, Fuel",
      "area": "plain",
      "targetRelease": "0.2.0",
      "status": "done",
      "stories": [
        "2"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/map/BoxStatus.tsx",
        "web/src/map/QuietCard.tsx",
        "web/src/map/PingCards.tsx",
        "web/src/map/HandoffSection.tsx"
      ],
      "notes": "Owner accepted this as good without running the demo guide (2026-12-18). Tests passed on the merged branch; no hands-on check was done.",
      "completed": "2026-12-18",
      "shippedIn": "0.2.0"
    },
    {
      "id": "run-the-3-by-3-report-protocol-test-one-tiny-job-per-harness-three-runs-each-judged-on-the-map",
      "targetRelease": "0.2.0",
      "title": "Run the 3 by 3 report protocol test: one tiny job per harness, three runs each, judged on the map",
      "status": "done",
      "area": "brain",
      "stories": [
        2
      ],
      "notes": "Owner chose to mark this done without running it (2026-12-18). The 3 by 3 harness test was never run; the report protocol is untested in real Claude Code, OpenCode and Antigravity chats.",
      "label": "Protocol Test",
      "completed": "2026-12-18",
      "shippedIn": "0.2.0"
    },
    {
      "id": "agent-cursors-locks",
      "stage": 1,
      "title": "Draw agent cursors and red, amber and behind-main lock boxes",
      "label": "Cursors & Locks",
      "area": "taste",
      "targetRelease": "0.3.0",
      "status": "done",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/map/WarRoomUI.tsx",
        "web/src/map/warRoom.ts",
        "scripts/test_agent-cursors-locks.js"
      ],
      "notes": "Owner accepted on passing tests and two review rounds; verified in the 0.3.0 demo sign-off.",
      "completed": "2026-12-18",
      "shippedIn": "0.3.0"
    },
    {
      "id": "lock-expiry",
      "stage": 2,
      "title": "Drive lock colors from claim timers, review verdicts, merges and a manual release",
      "label": "Lock States",
      "area": "mine",
      "targetRelease": "0.3.0",
      "status": "done",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md",
        "server.js",
        "scripts/test_lock_expiry.js"
      ],
      "notes": "Owner accepted on passing tests and two review rounds; verified in the 0.3.0 demo sign-off.",
      "completed": "2026-12-18",
      "shippedIn": "0.3.0"
    },
    {
      "id": "never-lock-list",
      "stage": 3,
      "title": "Add neverLock and protected file-pattern lists to the map",
      "label": "Never-Lock & Protected",
      "area": "mine",
      "targetRelease": "0.3.0",
      "status": "done",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md",
        "tools/lists.js",
        "tools/globs.js",
        "scripts/test_never_lock_list.js"
      ],
      "notes": "Owner accepted on passing tests and two review rounds; verified in the 0.3.0 demo sign-off.",
      "completed": "2026-12-18",
      "shippedIn": "0.3.0"
    },
    {
      "id": "hos-watch",
      "stage": 4,
      "title": "Add hos watch, a person-started background git scan",
      "label": "hos watch",
      "area": "mine",
      "targetRelease": "0.3.0",
      "status": "dropped",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. Each person starts `hos watch` once on their own laptop, and the server never sends commands to laptops; the watch scans git on a timer and reports branch, commits behind `origin/main`, worktrees, merged-but-not-deleted branches and stray uncommitted files (T777–T782). It changes nothing on its own, and when your laptop is behind, Copy prompt gains `git pull` at the top (T756). A laptop whose scanner has gone quiet fades its hygiene row rather than showing old numbers as current.\nDropped: Grilled 2026-12-18: no background watcher; every hos command attaches a git snapshot instead (see git-scanner)."
    },
    {
      "id": "prepush-review-check",
      "stage": 5,
      "title": "Refuse pushes with no recorded review verdict via a git pre-push script",
      "label": "Pre-Push Review Check",
      "area": "mine",
      "targetRelease": "0.3.0",
      "status": "done",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md",
        "tools/pre-push.js",
        "server.js",
        "scripts/test_prepush_review_check.js"
      ],
      "notes": "Owner accepted on passing tests and two review rounds; verified in the 0.3.0 demo sign-off.",
      "completed": "2026-12-18",
      "shippedIn": "0.3.0"
    },
    {
      "id": "box-file-ownership",
      "stage": 6,
      "title": "Let a box own its folder by default, with hos files for extra paths and hos where to look up an owner",
      "label": "Box File Ownership",
      "area": "mine",
      "targetRelease": "0.3.0",
      "status": "done",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md",
        "tools/ownership.js",
        "scripts/test_box_file_ownership.js"
      ],
      "notes": "Owner accepted on passing tests and two review rounds; verified in the 0.3.0 demo sign-off.",
      "completed": "2026-12-18",
      "shippedIn": "0.3.0"
    },
    {
      "id": "git-scanner",
      "stage": 7,
      "title": "Attach a git snapshot to every hos command instead of running a background watcher",
      "label": "Git Snapshot",
      "area": "mine",
      "targetRelease": "0.3.0",
      "status": "done",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md",
        "tools/snapshot.js",
        "scripts/test_git_scanner.js"
      ],
      "notes": "Owner accepted on passing tests and two review rounds; verified in the 0.3.0 demo sign-off.",
      "completed": "2026-12-18",
      "shippedIn": "0.3.0"
    },
    {
      "id": "red-team-reviewer",
      "stage": 8,
      "title": "Adapt an existing review skill into the red-team reviewer for all three harnesses",
      "label": "Red-Team Reviewer",
      "area": "brain",
      "targetRelease": "0.3.0",
      "status": "done",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md",
        "tools/skills/red-team/SKILL.md",
        "web/src/map/reviewPrompt.ts",
        "scripts/test_red_team_reviewer.js"
      ],
      "notes": "Owner accepted on passing tests and two review rounds; verified in the 0.3.0 demo sign-off.",
      "completed": "2026-12-18",
      "shippedIn": "0.3.0"
    },
    {
      "id": "hygiene-list",
      "title": "Show per-person hygiene counts with Sweep and Triage prompts in the right column",
      "label": "Hygiene Counts",
      "area": "plain",
      "targetRelease": "0.5.0",
      "status": "done",
      "stories": [
        "2",
        "3"
      ],
      "refs": [
        "docs/PLAN.md",
        "tools/snapshot.js",
        "web/src/map/hygiene.ts",
        "web/src/map/HygieneCard.tsx",
        "scripts/test_hygiene.js"
      ],
      "notes": "Marked done by the owner's direction on 2026-12-22 when merging; not separately verified in real use.",
      "completed": "2026-12-22"
    },
    {
      "id": "behaviors-pills",
      "stage": 1,
      "title": "Render Behaviors with hover, fly-to and ghost @ pills plus highlight-to-copy",
      "label": "Behavior Pills",
      "area": "taste",
      "targetRelease": "0.4.0",
      "status": "done",
      "stories": [
        "3",
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/behaviors/types.ts",
        "web/src/behaviors/parse.ts",
        "web/src/behaviors/prompt.ts",
        "web/src/behaviors/samples.ts",
        "web/src/behaviors/BehaviorView.tsx",
        "web/src/behaviors/BehaviorsPanel.tsx",
        "web/src/map/Map.tsx",
        "web/src/map/api.ts",
        "web/src/index.css",
        "web/src/playgrounds/behaviors-pills.tsx",
        "scripts/test_behaviors_pills.js",
        "server.js",
        "web/src/demo/guides.ts"
      ],
      "notes": "Marked done by the owner's direction on 2026-12-22 when merging; not separately verified in real use.",
      "completed": "2026-12-22"
    },
    {
      "id": "at-parser",
      "stage": 2,
      "title": "Parse @Box.member references and resolve them to boxes or ghosts",
      "label": "@ Parser",
      "area": "mine",
      "targetRelease": "0.4.0",
      "status": "done",
      "stories": [
        "3",
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "web/src/behaviors/parse.ts",
        "web/src/playgrounds/at-parser.tsx",
        "scripts/test_at_parser.js"
      ],
      "notes": "Owner checked and accepted (2026-12-20).",
      "completed": "2026-12-20"
    },
    {
      "id": "box-behaviors",
      "targetRelease": "0.4.0",
      "title": "Connect behaviors to boxes so each box owns its rules, shows them on the map and creates them from its panel",
      "status": "done",
      "area": "taste",
      "stories": [],
      "notes": "Owner checked and accepted (2026-12-20).",
      "label": "Box Behaviors",
      "completed": "2026-12-20",
      "refs": [
        "web/src/behaviors/BoxBehaviors.tsx",
        "web/src/behaviors/BehaviorEditor.tsx",
        "web/src/playgrounds/box-behaviors.tsx",
        "scripts/test_box_behaviors.js"
      ]
    },
    {
      "id": "behavior-store",
      "stage": 3,
      "title": "Store behaviors on the server with hos behavior-show/save and a mentions index",
      "label": "Behavior Store",
      "area": "mine",
      "targetRelease": "0.4.0",
      "status": "done",
      "stories": [
        "3",
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "tools/behaviors.js",
        "scripts/test_behavior_store.js",
        "tools/hos.js"
      ],
      "notes": "Owner checked and accepted (2026-12-20).",
      "completed": "2026-12-20"
    },
    {
      "id": "behaviors-stay-true",
      "stage": 4,
      "title": "Make agents update behaviors they make untrue and add the red-team check",
      "label": "Behaviors Stay True",
      "area": "brain",
      "targetRelease": "0.4.0",
      "status": "done",
      "stories": [
        "3",
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "tools/behaviors-stay-true.js",
        "tools/rules.js",
        "tools/skills/red-team/SKILL.md",
        "scripts/test_behaviors_stay_true.js"
      ],
      "notes": "Owner checked and accepted (2026-12-20). Full agent-chat run not done.",
      "completed": "2026-12-20"
    },
    {
      "id": "kill-feed",
      "stage": 5,
      "title": "Show a live kill feed of hos events linked to boxes",
      "label": "Kill Feed",
      "area": "plain",
      "targetRelease": "0.4.0",
      "status": "done",
      "stories": [
        "3",
        "1"
      ],
      "refs": [
        "docs/PLAN.md",
        "tools/feed.js",
        "web/src/map/ActivityFeed.tsx",
        "web/src/playgrounds/kill-feed.tsx",
        "scripts/test_kill_feed.js"
      ],
      "notes": "Owner checked and accepted (2026-12-20).",
      "completed": "2026-12-20"
    },
    {
      "id": "trial-run",
      "stage": 6,
      "title": "Run a three-to-four-hour mini hackathon with 0.1 to 0.4",
      "label": "Trial Run",
      "area": "brain",
      "targetRelease": "0.4.0",
      "status": "next",
      "stories": [
        "3",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: none (team event). The last stage of 0.4 is a three-to-four-hour mini hackathon on a toy idea using only 0.1 to 0.4: the map, slice, live status, red team, Behaviors and the trial flow in section 9 of the plan. All three people take part, and every moment someone is confused, waiting, or copying something silly by hand gets written down. Those notes reorder and reshape 0.5 to 1.0 more reliably than any plan; 0.4 is the hackathon kit, and 0.5 does not start until the trial notes exist."
    },
    {
      "id": "live-hackathon",
      "targetRelease": "0.4.0",
      "title": "Add a Live Hackathon demo mode that plays every feature on fake data",
      "status": "done",
      "area": "taste",
      "stories": [],
      "notes": "Owner checked the Live Hackathon demo at #/live and accepted it: all ten acts play on the real map with fake data, Mark built and Still working work, Undo/Redo and Event feed work, and narration is not clipped on desktop, tablet or phone.",
      "label": "Live Hackathon",
      "completed": "2026-12-19",
      "refs": [
        "web/src/live/Live.tsx",
        "web/src/live/engine.ts",
        "web/src/live/model.ts",
        "web/src/live/script.ts",
        "web/src/live/world.ts",
        "web/src/live/types.ts",
        "web/src/map/Map.tsx",
        "web/src/map/camera.ts",
        "web/src/map/TeamUI.tsx",
        "web/src/map/icons.ts",
        "web/src/index.css",
        "web/src/App.tsx",
        "web/src/demo/Demo.tsx",
        "web/src/demo/guides.ts",
        "web/src/playgrounds/index.tsx",
        "web/src/playgrounds/live-hackathon.tsx",
        "scripts/test_live_hackathon.js"
      ]
    },
    {
      "id": "peak-demo",
      "targetRelease": "0.4.0",
      "title": "Add a frozen peak-hour demo moment on the real map where almost every feature is in use",
      "status": "done",
      "area": "taste",
      "stories": [],
      "notes": "Marked done by the owner's direction on 2026-12-22 when merging; not separately verified in real use.",
      "label": "Peak Demo",
      "completed": "2026-12-22",
      "refs": [
        "web/src/peak/api.ts",
        "web/src/map/Map.tsx",
        "web/src/index.css",
        "scripts/test_peak_demo.js",
        "web/src/demo/guides.ts"
      ]
    },
    {
      "id": "flowchart-rule",
      "targetRelease": "0.4.0",
      "title": "Tell every agent to keep a decision-level flowchart in each idea's behavior file",
      "status": "done",
      "area": "brain",
      "stories": [],
      "notes": "Rule 12 added to tools/protocol.md. Not yet tried with a real agent chat.",
      "label": "Flowchart Rule",
      "completed": "2026-12-29",
      "refs": [
        "tools/protocol.md",
        "web/src/demo/guides.ts"
      ]
    },
    {
      "id": "goals-rail-threads",
      "stage": 1,
      "title": "Build the goals rail with hover part tags and click-to-lock touch lists",
      "label": "Goals Rail",
      "area": "taste",
      "targetRelease": "0.6.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and reviewed; automated tests and a headless end-to-end run pass. Waiting for the owner to try the #/demo steps.",
      "completed": "2026-12-22"
    },
    {
      "id": "goals-store",
      "stage": 2,
      "title": "Store owner-only goals at most two levels deep with touch lists",
      "label": "Goals Store",
      "area": "mine",
      "targetRelease": "0.6.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and reviewed; automated tests and a headless end-to-end run pass. Waiting for the owner to try the #/demo steps.",
      "completed": "2026-12-22"
    },
    {
      "id": "rubric-bounty-stores",
      "stage": 3,
      "title": "Store judging rubric weights and sponsor bounties",
      "label": "Rubric & Bounties",
      "area": "mine",
      "targetRelease": "0.6.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and reviewed; automated tests and a headless end-to-end run pass. Waiting for the owner to try the #/demo steps.",
      "completed": "2026-12-22"
    },
    {
      "id": "blast-radius-prompt",
      "stage": 4,
      "title": "Compute each goal's direct and ripple boxes with reasons by agent",
      "label": "Blast Radius",
      "area": "brain",
      "targetRelease": "0.6.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and reviewed; automated tests and a headless end-to-end run pass. Waiting for the owner to try the #/demo steps.",
      "completed": "2026-12-22"
    },
    {
      "id": "bounty-tagging",
      "stage": 5,
      "title": "Tag boxes that could qualify for each bounty from a pasted prize list",
      "label": "Bounty Tagging",
      "area": "brain",
      "targetRelease": "0.6.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and reviewed; automated tests and a headless end-to-end run pass. Waiting for the owner to try the #/demo steps.",
      "completed": "2026-12-22"
    },
    {
      "id": "rubric-import",
      "stage": 6,
      "title": "Prompt that turns a pasted rubric or prize list into store entries through hos",
      "label": "Rubric Import",
      "area": "brain",
      "targetRelease": "0.6.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and reviewed; automated tests and a headless end-to-end run pass. Waiting for the owner to try the #/demo steps.",
      "completed": "2026-12-22"
    },
    {
      "id": "bounty-badges",
      "stage": 7,
      "title": "Show bounty badges on qualifying boxes",
      "label": "Bounty Badges",
      "area": "plain",
      "targetRelease": "0.6.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and reviewed; automated tests and a headless end-to-end run pass. Waiting for the owner to try the #/demo steps.",
      "completed": "2026-12-22"
    },
    {
      "id": "levels-roulette",
      "stage": 1,
      "title": "Design the roulette button and roll card with score breakdown",
      "label": "Roulette Card",
      "area": "taste",
      "targetRelease": "0.7.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and merged on phase-0.7; owner check pending (see the 0.7.0 demo steps).",
      "completed": "2026-12-22"
    },
    {
      "id": "priority-score",
      "stage": 2,
      "title": "Score boxes by importance, rubric weight, hunger and bounty",
      "label": "Priority Score",
      "area": "mine",
      "targetRelease": "0.7.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and merged on phase-0.7; owner check pending (see the 0.7.0 demo steps).",
      "completed": "2026-12-22"
    },
    {
      "id": "roll-eligibility",
      "stage": 3,
      "title": "Exclude sealed, locked and taste-locked boxes from rolls",
      "label": "Roll Eligibility",
      "area": "mine",
      "targetRelease": "0.7.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and merged on phase-0.7; owner check pending (see the 0.7.0 demo steps).",
      "completed": "2026-12-22"
    },
    {
      "id": "level-counting",
      "stage": 4,
      "title": "Count a level on merge of a reviewed visible change and tag the merge commit",
      "label": "Level Counting",
      "area": "mine",
      "targetRelease": "0.7.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and merged on phase-0.7; owner check pending (see the 0.7.0 demo steps).",
      "completed": "2026-12-22"
    },
    {
      "id": "roll-prompts",
      "stage": 5,
      "title": "Write quick-hit and open-ended task prompt templates",
      "label": "Roll Prompts",
      "area": "brain",
      "targetRelease": "0.7.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and merged on phase-0.7; owner check pending (see the 0.7.0 demo steps).",
      "completed": "2026-12-22"
    },
    {
      "id": "level-text",
      "stage": 6,
      "title": "Show plain level and sealed text on boxes",
      "label": "Level Text",
      "area": "plain",
      "targetRelease": "0.7.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and merged on phase-0.7; owner check pending (see the 0.7.0 demo steps).",
      "completed": "2026-12-22"
    },
    {
      "id": "catch-me-up",
      "stage": 7,
      "title": "Add a catch-me-up summary of recent events and commits",
      "label": "Catch Me Up",
      "area": "plain",
      "targetRelease": "0.7.0",
      "status": "done",
      "stories": [
        "4"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Built and merged on phase-0.7; owner check pending (see the 0.7.0 demo steps).",
      "completed": "2026-12-22"
    },
    {
      "id": "agent-driven-map",
      "targetRelease": "0.7.0",
      "title": "Run the map from agent chats with kickoff and team skills, new hos commands, repeatable improvements and a map-only screen",
      "status": "done",
      "area": "brain",
      "stories": [],
      "notes": "Tests and screenshots pass; owner has not tried kickoff with a real agent chat.",
      "label": "Agent-Driven Map",
      "completed": "2026-12-23",
      "refs": [
        "tools/hos.js",
        "tools/skills/kickoff/SKILL.md",
        "tools/skills/team/SKILL.md",
        "web/src/map/Map.tsx",
        "scripts/test_agentic.js"
      ]
    },
    {
      "id": "kickoff-brainstorming",
      "targetRelease": "0.7.0",
      "title": "Replace kickoff's first question round with the superpowers brainstorming skill",
      "status": "done",
      "area": "brain",
      "stories": [],
      "notes": "Now one hour of brainstorming with the map up by minute 30. Install tests pass; owner has not run it yet.",
      "label": "Kickoff Brainstorm",
      "refs": [
        "tools/skills/kickoff/SKILL.md",
        "install.js"
      ],
      "completed": "2026-12-28"
    },
    {
      "id": "close-details-climbs",
      "targetRelease": "0.7.0",
      "title": "Closing a box's details climbs back out like Esc instead of leaving the camera zoomed in",
      "status": "done",
      "area": "plain",
      "stories": [
        1
      ],
      "notes": "X on the detail panel, clicking empty map, and Esc on an open box panel now close it and climb one level (parent box, or whole map for a top-level box). Checked with screenshots; owner to tick the demo steps.",
      "label": "Close Climbs Out",
      "completed": "2026-12-28",
      "refs": [
        "web/src/map/Map.tsx",
        "web/src/demo/guides.ts"
      ]
    },
    {
      "id": "sandbox-knobs",
      "stage": 1,
      "title": "Build component sandboxes with live knobs, before/after and Apply, reused as the backend test bench",
      "label": "Sandbox Knobs",
      "area": "taste",
      "targetRelease": "0.8.0",
      "status": "todo",
      "stories": [
        "4",
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Opus. The Taste Boss is component sandboxes with Vibe Knobs: at the deepest zoom a UI box runs alone in a frame served by the project's own dev server with real fonts and styles, beside dials, switches, colour swatches and text fields generated from its config, live-applied and shown before and after (T183–T308). Apply copies a prompt with the exact values instead of editing code; the same knob component also serves as the backend test bench with a saved input and text output instead of a picture (T380–T399, T397–T399). Dragging must feel instant and physical; if the boss runs long, ship sandboxes and Apply without the before-and-after split."
    },
    {
      "id": "sandbox-convention",
      "stage": 2,
      "title": "Require a default config and preview per UI box and check for it",
      "label": "Sandbox Convention",
      "area": "mine",
      "targetRelease": "0.8.0",
      "status": "todo",
      "stories": [
        "4",
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. Every UI box exports a `defaultConfig` object with each tunable value and a short comment giving its safe range, plus a standalone `Preview` that renders the component alone with realistic sample data and listens for knob messages (T300–T304). The project template's `AGENTS.md` requires both, and a small check script reports UI boxes missing either, catching the 5% of cases where the rule is skipped. Realistic sample data in a preview also becomes the start of its demo preset in 1.0."
    },
    {
      "id": "sandbox-serving",
      "stage": 3,
      "title": "Frame sandboxes across laptops with a sandbox registry and dev-server network settings",
      "label": "Sandbox Serving",
      "area": "mine",
      "targetRelease": "0.8.0",
      "status": "todo",
      "stories": [
        "4",
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. The map frames a sandbox from whichever laptop is serving it on the local network, sends knob values with in-page messages, and keeps a registry in `.canvas/data/sandboxes.json` recording laptop and port per box (T1509). The project template's dev-server settings must listen on the network and accept the team's hostnames because Vite and webpack refuse both by default. Test the firewall and cross-origin framing on day one; if a serving laptop sleeps, the frame says which laptop is offline instead of showing a blank box."
    },
    {
      "id": "test-runner",
      "stage": 4,
      "title": "Run saved backend inputs and record output, latency and cost",
      "label": "Test Runner",
      "area": "mine",
      "targetRelease": "0.8.0",
      "status": "todo",
      "stories": [
        "4",
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. Backend boxes get a saved test input, knobs such as temperature or timeout, a Fire button, and a record of output, latency and cost, stored under `.canvas/data/bench/<path>.json` (T380–T399). Fire calls a small test endpoint the box already exposes, which is the app calling its own model, not HackathonOS running an agent, so the meat-proxy rule holds. Fault knobs like simulating an outage or adding a delay are a stretch because the box code has to cooperate, and they belong only in the test endpoint."
    },
    {
      "id": "apply-values-prompt",
      "stage": 5,
      "title": "Write the Apply these values prompt and the add-a-sandbox prompt",
      "label": "Apply Prompt",
      "area": "brain",
      "targetRelease": "0.8.0",
      "status": "todo",
      "stories": [
        "4",
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. Two prompts close the loop: `Apply these values` names the component's config fields and exact old-to-new values, tells the agent to change nothing else, verify the sandbox still renders and report (T292); add-a-sandbox asks for `defaultConfig` with safe-range comments and a standalone `Preview` with realistic sample data without changing app behavior. Knobs never edit code themselves because fragile line tracking breaks when the next agent restructures the file, and an agent applying values in context can be reviewed by the red team."
    },
    {
      "id": "flowchart-view",
      "targetRelease": "0.8.0",
      "title": "Draw each idea's flowchart in the app, with steps that open child ideas",
      "status": "todo",
      "area": "taste",
      "stories": [],
      "notes": "Charts are mermaid blocks in behavior files. Part of the ProjectOS direction; build after New Hacks.",
      "label": "Flowchart View"
    },
    {
      "id": "roadmap-on-map",
      "targetRelease": "0.8.0",
      "title": "Show now and next roadmap tasks as chips on each idea, with a version button that lights the ideas it touches",
      "status": "todo",
      "area": "taste",
      "stories": [],
      "notes": "Owner picked option A. Each task points to an idea; roadmap.js stays the only task list. Build after New Hacks.",
      "label": "Roadmap Chips"
    },
    {
      "id": "roadmap-reskin",
      "targetRelease": "0.8.0",
      "title": "Reskin the roadmap-gen pages to match the ProjectOS look",
      "status": "todo",
      "area": "taste",
      "stories": [],
      "notes": "",
      "label": "Roadmap Reskin"
    },
    {
      "id": "projectos-mode",
      "targetRelease": "0.8.0",
      "title": "Rename to ProjectOS and make hackathon mode a switch over the solo core",
      "status": "todo",
      "area": "mine",
      "stories": [],
      "notes": "Solo: tasks replace claims; team and judging features are hidden.",
      "label": "ProjectOS Mode"
    },
    {
      "id": "ghost-sprouts",
      "stage": 1,
      "title": "Draw sprouts with the seed card, leash dial, graduate, compost and hide-all",
      "label": "Sprouts & Seeds",
      "area": "taste",
      "targetRelease": "0.9.0",
      "status": "todo",
      "stories": [
        "4",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Opus. The Taste Boss draws ideas on the one map as ghost sprouts: translucent dashed boxes budding off the box an idea would change or floating in the margin if it has no home, visibly different from planned `ghost` boxes (T1182–T1203). It includes the seed card and its tight/loose/feral leash dial because starting a sprout is one interaction; Graduate turns a winner solid as a real child, Compost shrinks losers into tombstone dots pointing to the graveyard, and one key hides all sprouts (T1201–T1202). Mutating a winner into a new generation is a stretch. Ghosts must stay clearly secondary to reality; if visuals run long, fall back to a list attached to the box."
    },
    {
      "id": "prototype-isolation",
      "stage": 2,
      "title": "Give each prototype its own worktree, branch, env copy and port on one laptop",
      "label": "Prototype Isolation",
      "area": "mine",
      "targetRelease": "0.9.0",
      "status": "todo",
      "stories": [
        "4",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. Each competing prototype gets its own worktree, branch, `.env` copy and local preview port so three variants run at once on one laptop, with at most three live prototypes per box (T1200). `hos sprout <path> <n>` creates them from current main and registers their sandboxes; Compost removes the worktree and moves the branch under `graveyard/` so it can be restored until the event ends; Graduate merges the winner through normal review and composts its siblings. The 0.3 hygiene list shows any leftovers, and ports are picked free per laptop."
    },
    {
      "id": "graveyard-store",
      "stage": 3,
      "title": "Store composted ideas and dropped features with reasons",
      "label": "Graveyard Store",
      "area": "mine",
      "targetRelease": "0.9.0",
      "status": "todo",
      "stories": [
        "4",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. Every composted idea and dropped feature is recorded with a one-line reason in `.canvas/data/graveyard.md`, a plain list like `- 3D spinner (composted Gen 1A, Hour 6): ran at 6 fps on the demo laptop` (T965, T1072). The store is what prevents a helpful agent from resurrecting a dead idea at 3 AM, and it later feeds the Devpost challenges section in 1.0."
    },
    {
      "id": "leash-seeds",
      "stage": 4,
      "title": "Write tight, loose and feral seed prompts with generations",
      "label": "Leash Seeds",
      "area": "brain",
      "targetRelease": "0.9.0",
      "status": "todo",
      "stories": [
        "4",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. Seed cards carry a leash that sets the prompt: tight refines the idea safely in one branch, loose may restructure inside a box while keeping its connections and behaviors in one branch, and feral builds three different takes in isolation on three branches (T1060–T1068). Each pass increases the generation number, so a feral seed starts Gen 1 with A, B and C and mutating B starts Gen 2 from B (T1061, T1071). Anyone may drop seeds; only the owner graduates sprouts on top-level or taste-locked boxes, and the box owner graduates on other boxes."
    },
    {
      "id": "graveyard-rules",
      "stage": 5,
      "title": "Compile graveyard reasons into AGENTS.md",
      "label": "Graveyard Rules",
      "area": "brain",
      "targetRelease": "0.9.0",
      "status": "todo",
      "stories": [
        "4",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. The rules compiler gains a `Don't revive` section listing graveyard entries with their reasons, so every agent that reads `AGENTS.md` knows which ideas are dead and why (T965). This is the payoff of composting: the graveyard stops being a private note and becomes a rule future agents actually follow. The check is that after composting two variants, `AGENTS.md` lists both under that section."
    },
    {
      "id": "side-by-side",
      "stage": 6,
      "title": "Compare prototypes side by side in sandbox frames",
      "label": "Side-by-Side",
      "area": "plain",
      "targetRelease": "0.9.0",
      "status": "todo",
      "stories": [
        "4",
        "1"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Sonnet. Two or three prototype sandboxes sit next to each other using the 0.8 sandbox frame unchanged, so the owner can compare running variants from their own screen over the network without touching Git (T1069–T1072). It needs no new visual language beyond the existing frames and is the plain-UI support that makes a feral seed's three results judgeable at a glance. If a laptop serving a variant is offline, its frame says so rather than going blank."
    },
    {
      "id": "level-scrubber",
      "stage": 1,
      "title": "Build the level scrubbing drawer in the app and sandbox",
      "label": "Level Scrubber",
      "area": "taste",
      "targetRelease": "0.10.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Opus. The Taste Boss is live level scrubbing: a horizontal track of level marks under the sandbox and a hidden developer drawer in the running app (T1384–T1395), where dragging a slider swaps the frame through each past level rendered from its commit. Each level is the tagged merge commit from Spin in 0.7, not versioned files like `Mic.lv1.tsx` (S12, S9), and production is always clearly marked; mixing levels of different components in one live app is a stretch because each mix needs its own build. Scrubbing should feel like a video timeline and broken levels must appear honestly; if it runs long, ship a static filmstrip of screenshots per level (T1353)."
    },
    {
      "id": "level-builder",
      "stage": 2,
      "title": "Build, cache and serve a sandbox for any recorded level commit",
      "label": "Level Builder",
      "area": "mine",
      "targetRelease": "0.10.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. A cached local builder makes old levels real: `hos level-build <path> <level>` looks up the commit in `levels.json`, creates a temporary worktree, installs from a shared cache, builds only the sandbox route and serves it on a free port, caching by commit and cleaning old worktrees at a size limit (S9, S12). A person can run `--all` on their own laptop to warm every level so scrubbing is instant; the server never tells a laptop to build, it only asks. Levels that no longer build show as a broken frame with the build error's first line rather than disappearing."
    },
    {
      "id": "restore-level",
      "stage": 3,
      "title": "Write the restore-a-level prompt",
      "label": "Restore Level",
      "area": "brain",
      "targetRelease": "0.10.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. A restore prompt asks an agent to bring back the look of an old level (commit hash) while keeping the logic and fixes of the current level, comparing with `git diff` and asking with `hos need` when something cannot be separated cleanly (T1354). The prompt must not guess at tangled changes. The check is that restoring level 2's look on top of level 5 keeps the newer logic two times out of three."
    },
    {
      "id": "table-display",
      "stage": 4,
      "title": "Add a read-only table display of map, kill feed and fuel",
      "label": "Table Display",
      "area": "plain",
      "targetRelease": "0.10.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Sonnet. A read-only page for a spare monitor or tablet in the middle of the table shows the map at top zoom, the kill feed and the fuel bar, sized for ambient viewing with no controls to bump by accident (T1510). It reuses existing views rather than inventing a dashboard, and the check is that it runs for an hour beside real work without slowing down or leaking memory in the browser."
    },
    {
      "id": "narration-rehearse",
      "stage": 1,
      "title": "Build the narration line with loose pins, numbered stops and script cards",
      "label": "Narration Line",
      "area": "taste",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Opus. The Taste Boss builds the narration line in its two-stage form: three or four loose floating beats before half the app works, then a glowing line through the map with numbered stops, each carrying a script card with what to say, what to click and a timestamp against the three-minute limit (T882–T925). Boxes on the line become Hero priority in the roulette, a broken or locked stop turns the line red near demo time, and the line follows box ids across renames (T899–T900). Good looks read clearly over the whole map; if rehearse mode runs long, ship the line and script cards and rehearse by clicking stops."
    },
    {
      "id": "demo-presets",
      "stage": 2,
      "title": "Save golden demo states per sandbox",
      "label": "Demo Presets",
      "area": "mine",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. Each sandbox on the line can save a golden demo state: the sandbox's sample data plus knob values plus, for backend boxes, a recorded response, stored under `.canvas/data/presets/` with `hos preset save <path> <name>` (T917–T923). That lets someone drill the third stop without logging in and clicking through the first two every time. The final rehearsal test checks that the three-minute path runs smoothly on presets."
    },
    {
      "id": "seed-demo-state",
      "stage": 3,
      "title": "Seed the real app into any demo stop",
      "label": "Seed Demo State",
      "area": "mine",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. A seed script puts the real running app into the state of any narration stop for the live judging run, reading the stops and calling a small seeding endpoint in the app (T925, T933). It is the ejector seat that avoids typing test data in front of judges and can jump straight to stop one, two or three. The venue fallback that replays a recorded backend response is a stretch and should be admitted if a judge asks."
    },
    {
      "id": "reusable-template",
      "stage": 4,
      "title": "Start a new hackathon repo from a HackathonOS template",
      "label": "Reusable Template",
      "area": "mine",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. `hos new <folder>` starts a fresh hackathon repo with the server, UI, empty `.canvas/data/`, the rules compiler's `AGENTS.md` skeleton, the red-team file and roadmap-free defaults (T7). Rubric and bounties start empty because they belong to each event. The check is that a new repo from the template reaches a drawn map in under five minutes on another laptop."
    },
    {
      "id": "devpost-recorder",
      "stage": 5,
      "title": "Compile a Devpost draft from goals, graveyard, narration and events",
      "label": "Devpost Recorder",
      "area": "brain",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: DeepSeek. A copy-prompt gathers goals, the graveyard, the narration script and the event log and asks for a Devpost draft in `.canvas/submission/` with what it does, how it was built, challenges, accomplishments and what's next (T1313–T1314, kept at T1334). Challenges come from graveyard reasons and red-team failures that took more than one round, because those are the honest stories. The release check is that the draft needs under 15 minutes of editing."
    },
    {
      "id": "mock-hackathon",
      "stage": 6,
      "title": "Run a six-hour mock hackathon with every phase",
      "label": "Mock Hackathon",
      "area": "brain",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: none (team event). A compressed six-hour dress rehearsal on a fresh idea none of the three has seen, with all three people and every phase in use: Hour 0 flow, red team, Behaviors, goals, roulette, knobs, ghosts, levels and narration. Afterwards the team writes down every moment of waiting, confusion or silly manual copying. The list becomes the last input before the real event and is worth more than any feature on the cut list; the release is not ready until this finishes."
    },
    {
      "id": "script-cards",
      "stage": 7,
      "title": "Rehearse by stepping stops with arrow keys, a text stopwatch and red stops",
      "label": "Rehearse Stepping",
      "area": "plain",
      "targetRelease": "1.0.0",
      "status": "todo",
      "stories": [
        "5"
      ],
      "refs": [
        "docs/PLAN.md"
      ],
      "notes": "Model: Sonnet. Rehearse mode becomes usable: arrow keys step the camera from stop to stop using the existing fly-to, the live sandbox loads the stop's preset, the script card shows exactly one thing to say and do with a target time, a plain-text stopwatch runs and going over a stop's time turns its card amber, and red stops reuse the existing stale style (T901). The venue fallback key is a stretch. The test is three full run-throughs of the demo with the timer, fixing only what breaks in rehearsal."
    },
    {
      "id": "read-claude-code-and-opencode-logs-per-laptop-into-the-command-center-overview-with-antigravity-as-a-timeboxed-attempt",
      "targetRelease": "0.5.0",
      "title": "Read Claude Code and OpenCode logs per laptop into the command center overview, with Antigravity as a timeboxed attempt",
      "status": "done",
      "area": "mine",
      "stories": [
        2
      ],
      "notes": "Marked done by the owner's direction on 2026-12-22 when merging; not separately verified in real use.",
      "label": "Log Readers",
      "completed": "2026-12-22",
      "refs": [
        "tools/sessions.js",
        "tools/hos.js",
        "server.js",
        "scripts/test_sessions.js"
      ]
    },
    {
      "id": "show-every-agent-session-live-and-past-with-fuel-readings-from-the-logs",
      "targetRelease": "0.5.0",
      "title": "Show every agent session, live and past, with fuel readings from the logs",
      "status": "done",
      "area": "plain",
      "stories": [
        2
      ],
      "notes": "Marked done by the owner's direction on 2026-12-22 when merging; not separately verified in real use.",
      "label": "Command Overview",
      "completed": "2026-12-22",
      "refs": [
        "web/src/map/SessionsPanel.tsx",
        "web/src/map/sessionsView.ts",
        "scripts/test_session_view.mjs"
      ]
    }
  ],
  "decisions": [
    {
      "date": "2026-12-16",
      "text": "Sized phases by UI taste work: one Taste Boss per phase, backend piled underneath (S7)."
    },
    {
      "date": "2026-12-16",
      "text": "Pure meat proxy, agents self-report, local network only (S8, S9)."
    },
    {
      "date": "2026-12-16",
      "text": "Levels are review-passed commits, not versioned component files (S12)."
    }
  ],
  "risks": [
    {
      "status": "open",
      "text": "Antigravity may not read AGENTS.md or may prompt before every hos command."
    },
    {
      "status": "open",
      "text": "Venue Wi-Fi may block laptop-to-laptop traffic; plan on a phone hotspot."
    },
    {
      "status": "open",
      "text": "Red-team reviews may drain Gretzky's small budget."
    },
    {
      "status": "open",
      "text": "New Hacks may ban code written before the event, including starter templates."
    }
  ],
  "log": [
    {
      "date": "2026-12-29",
      "text": "Closing a box's details now climbs back out one level, like Escape."
    },
    {
      "date": "2026-12-29",
      "text": "Added the flowchart rule demo entry."
    },
    {
      "date": "2026-12-29",
      "text": "Committing the ProjectOS decisions, the unverified-status removal and the trimmed prompts; starting the ProjectOS build on its own branch."
    },
    {
      "date": "2026-12-29",
      "text": "ProjectOS plan: recorded subagent-driven execution and the model for each task."
    },
    {
      "date": "2026-12-29",
      "text": "Wrote the ProjectOS design record and implementation plan (docs/superpowers)."
    },
    {
      "date": "2026-12-29",
      "text": "Stripped hand-holding from the report protocol, agent skills, reviewer wrappers and copied prompts; updated prompt tests to match."
    },
    {
      "date": "2026-12-29",
      "text": "Agent protocol: added what a report covers and shortened the flowchart rule."
    },
    {
      "date": "2026-12-29",
      "text": "Rewrote docs/projectos.html as a CEO pitch for the ProjectOS transition and roadmap-gen integration."
    },
    {
      "date": "2026-12-29",
      "text": "Added task projectos-mode toward 0.8.0: Rename to ProjectOS and make hackathon mode a switch over the solo core"
    },
    {
      "date": "2026-12-29",
      "text": "Added task roadmap-reskin toward 0.8.0: Reskin the roadmap-gen pages to match the ProjectOS look"
    },
    {
      "date": "2026-12-29",
      "text": "Added task roadmap-on-map toward 0.8.0: Show now and next roadmap tasks as chips on each idea, with a version button that lights the ideas it touches"
    },
    {
      "date": "2026-12-29",
      "text": "Added docs/projectos.html: one-page pitch and diagrams for the ProjectOS direction."
    },
    {
      "date": "2026-12-29",
      "text": "Added task flowchart-view toward 0.8.0: Draw each idea's flowchart in the app, with steps that open child ideas"
    },
    {
      "date": "2026-12-29",
      "text": "Completed flowchart-rule toward 0.4.0; no release was created."
    },
    {
      "date": "2026-12-29",
      "text": "Added task flowchart-rule toward 0.4.0: Tell every agent to keep a decision-level flowchart in each idea's behavior file"
    },
    {
      "date": "2026-12-29",
      "text": "Removed the unverified status; 17 waiting tasks are now done by the owner's direction, without separate verification."
    },
    {
      "date": "2026-12-28",
      "text": "Closing a box's details climbs back out like Esc: the panel X, an empty-map click and Esc all close it and frame the parent box or whole map."
    },
    {
      "date": "2026-12-28",
      "text": "Marked close-details-climbs implementation complete; verification is pending."
    },
    {
      "date": "2026-12-28",
      "text": "Started close-details-climbs toward 0.7.0."
    },
    {
      "date": "2026-12-28",
      "text": "Added task close-details-climbs toward 0.7.0: Closing a box's details climbs back out like Esc instead of leaving the camera zoomed in"
    },
    {
      "date": "2026-12-28",
      "text": "Kickoff is now one hour-long brainstorm with the map up by minute 30; its own interview rules and fixed questions are gone."
    },
    {
      "date": "2026-12-28",
      "text": "Marked kickoff-brainstorming implementation complete; verification is pending."
    },
    {
      "date": "2026-12-28",
      "text": "Started kickoff-brainstorming toward 0.7.0."
    },
    {
      "date": "2026-12-28",
      "text": "Kickoff now uses a bundled copy of the superpowers brainstorming skill instead of its own first question round."
    },
    {
      "date": "2026-12-28",
      "text": "Marked kickoff-brainstorming implementation complete; verification is pending."
    },
    {
      "date": "2026-12-28",
      "text": "Started kickoff-brainstorming toward 0.7.0."
    },
    {
      "date": "2026-12-28",
      "text": "Added task kickoff-brainstorming toward 0.7.0: Replace kickoff's first question round with the superpowers brainstorming skill"
    },
    {
      "date": "2026-12-28",
      "text": "Committed the agent-driven map work: kickoff and team skills, new hos commands and the map-only screen, still awaiting the owner's check."
    },
    {
      "date": "2026-12-23",
      "text": "Merged Spin and made the map agent-driven: kickoff and team skills, new hos commands, done frees a box, top bar removed."
    },
    {
      "date": "2026-12-23",
      "text": "Marked agent-driven-map implementation complete; verification is pending."
    },
    {
      "date": "2026-12-23",
      "text": "Started agent-driven-map toward 0.7.0."
    },
    {
      "date": "2026-12-23",
      "text": "Added task agent-driven-map toward 0.7.0: Run the map from agent chats with kickoff and team skills, new hos commands, repeatable improvements and a map-only screen"
    },
    {
      "date": "2026-12-22",
      "text": "0.7 Spin: demo steps added; all seven tasks marked unverified."
    },
    {
      "date": "2026-12-22",
      "text": "Marked catch-me-up implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked levels-roulette implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked level-text implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked roll-prompts implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked level-counting implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked roll-eligibility implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked priority-score implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "0.7 Spin built: roll card, scoring, levels, box traits, catch me up. Final review fixes applied; waiting for owner check."
    },
    {
      "date": "2026-12-22",
      "text": "0.7: roll scoring, roll prompts and catch-me-up merged; page controls and roll card started."
    },
    {
      "date": "2026-12-22",
      "text": "Started levels-roulette toward 0.7.0."
    },
    {
      "date": "2026-12-22",
      "text": "Started level-text toward 0.7.0."
    },
    {
      "date": "2026-12-22",
      "text": "0.7 Spin: plan written (docs/superpowers/plans/2026-12-22-spin.md) and first builds started."
    },
    {
      "date": "2026-12-22",
      "text": "Started level-counting toward 0.7.0."
    },
    {
      "date": "2026-12-22",
      "text": "Started catch-me-up toward 0.7.0."
    },
    {
      "date": "2026-12-22",
      "text": "Started roll-prompts toward 0.7.0."
    },
    {
      "date": "2026-12-22",
      "text": "Started roll-eligibility toward 0.7.0."
    },
    {
      "date": "2026-12-22",
      "text": "Started priority-score toward 0.7.0."
    },
    {
      "date": "2026-12-22",
      "text": "Goal lines removed: hovering a goal now tags the parts it changes or puts at risk and fades the rest (owner's pick)."
    },
    {
      "date": "2026-12-22",
      "text": "Goal lines redrawn as curves that drop onto each box and pass behind other boxes."
    },
    {
      "date": "2026-12-22",
      "text": "North Star (0.6.0) built on branch phase-0.6 and reviewed; awaiting owner check and go-ahead to merge."
    },
    {
      "date": "2026-12-22",
      "text": "Marked bounty-badges implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked rubric-import implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked bounty-tagging implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked blast-radius-prompt implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked rubric-bounty-stores implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked goals-store implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked goals-rail-threads implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "North Star (0.6.0): plan and shared contract written; build started by owner request, before trial-run notes."
    },
    {
      "date": "2026-12-22",
      "text": "Started bounty-badges toward 0.6.0."
    },
    {
      "date": "2026-12-22",
      "text": "Started rubric-import toward 0.6.0."
    },
    {
      "date": "2026-12-22",
      "text": "Started bounty-tagging toward 0.6.0."
    },
    {
      "date": "2026-12-22",
      "text": "Started blast-radius-prompt toward 0.6.0."
    },
    {
      "date": "2026-12-22",
      "text": "Started goals-rail-threads toward 0.6.0."
    },
    {
      "date": "2026-12-22",
      "text": "Started rubric-bounty-stores toward 0.6.0."
    },
    {
      "date": "2026-12-22",
      "text": "Started goals-store toward 0.6.0."
    },
    {
      "date": "2026-12-22",
      "text": "Merged phase-0.5 into main and marked the built 0.4.0 and 0.5.0 tasks done at the owner's direction. Trial run and unbuilt work stay open."
    },
    {
      "date": "2026-12-22",
      "text": "Completed show-every-agent-session-live-and-past-with-fuel-readings-from-the-logs toward 0.5.0; no release was created."
    },
    {
      "date": "2026-12-22",
      "text": "Completed hygiene-list toward 0.5.0; no release was created."
    },
    {
      "date": "2026-12-22",
      "text": "Completed read-claude-code-and-opencode-logs-per-laptop-into-the-command-center-overview-with-antigravity-as-a-timeboxed-attempt toward 0.5.0; no release was created."
    },
    {
      "date": "2026-12-22",
      "text": "Completed peak-demo toward 0.4.0; no release was created."
    },
    {
      "date": "2026-12-22",
      "text": "Completed behaviors-pills toward 0.4.0; no release was created."
    },
    {
      "date": "2026-12-22",
      "text": "Built 0.5.0 Command Center (log readers and hos watch, hygiene counts, agents overview) on branch phase-0.5, ahead of the trial run at the owner's request. Demo steps added; owner checks pending; not merged."
    },
    {
      "date": "2026-12-22",
      "text": "Marked show-every-agent-session-live-and-past-with-fuel-readings-from-the-logs implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked hygiene-list implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Marked read-claude-code-and-opencode-logs-per-laptop-into-the-command-center-overview-with-antigravity-as-a-timeboxed-attempt implementation complete; verification is pending."
    },
    {
      "date": "2026-12-22",
      "text": "Added the 0.5.0 Command Center implementation plan on branch phase-0.5."
    },
    {
      "date": "2026-12-20",
      "text": "Owner accepted box-behaviors, at-parser, behavior-store, behaviors-stay-true and kill-feed; marked done. behaviors-pills and peak-demo still await owner checks; trial-run remains."
    },
    {
      "date": "2026-12-20",
      "text": "Completed kill-feed toward 0.4.0; no release was created."
    },
    {
      "date": "2026-12-20",
      "text": "Completed behaviors-stay-true toward 0.4.0; no release was created."
    },
    {
      "date": "2026-12-20",
      "text": "Completed behavior-store toward 0.4.0; no release was created."
    },
    {
      "date": "2026-12-20",
      "text": "Completed at-parser toward 0.4.0; no release was created."
    },
    {
      "date": "2026-12-20",
      "text": "Completed box-behaviors toward 0.4.0; no release was created."
    },
    {
      "date": "2026-12-20",
      "text": "Merged box-behaviors, added its demo steps and marked it unverified; five 0.4.0 tasks await owner checks, trial-run remains."
    },
    {
      "date": "2026-12-20",
      "text": "Marked box-behaviors implementation complete; verification is pending."
    },
    {
      "date": "2026-12-20",
      "text": "Merged at-parser, behavior-store, behaviors-stay-true and kill-feed into main, added demo guide entries, marked all four unverified; box-behaviors still building."
    },
    {
      "date": "2026-12-20",
      "text": "Marked kill-feed implementation complete; verification is pending."
    },
    {
      "date": "2026-12-20",
      "text": "Marked behaviors-stay-true implementation complete; verification is pending."
    },
    {
      "date": "2026-12-20",
      "text": "Marked behavior-store implementation complete; verification is pending."
    },
    {
      "date": "2026-12-20",
      "text": "Marked at-parser implementation complete; verification is pending."
    },
    {
      "date": "2026-12-20",
      "text": "Added box-behaviors task and started the 0.4.0 build swarm (at-parser, behavior-store, behaviors-stay-true, kill-feed)."
    },
    {
      "date": "2026-12-20",
      "text": "Started box-behaviors toward 0.4.0."
    },
    {
      "date": "2026-12-20",
      "text": "Started kill-feed toward 0.4.0."
    },
    {
      "date": "2026-12-20",
      "text": "Started behaviors-stay-true toward 0.4.0."
    },
    {
      "date": "2026-12-20",
      "text": "Started behavior-store toward 0.4.0."
    },
    {
      "date": "2026-12-20",
      "text": "Started at-parser toward 0.4.0."
    },
    {
      "date": "2026-12-20",
      "text": "Added task box-behaviors toward 0.4.0: Connect behaviors to boxes so each box owns its rules, shows them on the map and creates them from its panel"
    },
    {
      "date": "2026-12-20",
      "text": "Added a simple README covering what HackathonOS is, how to run and install it, and where the docs live."
    },
    {
      "date": "2026-12-19",
      "text": "Built peak-demo with three parallel DeepSeek 4.1 Flash (high) agents (frozen Hour 3 fixture and fake MapApi, real-map Demo moment toggle/banner/state reset, and 234-check test script), merged all three branches, added the 0.4.0 demo guide entry, and verified the real map round trip in headless Chrome at desktop, tablet and phone sizes."
    },
    {
      "date": "2026-12-19",
      "text": "Marked peak-demo implementation complete; verification is pending."
    },
    {
      "date": "2026-12-19",
      "text": "Started peak-demo: scaffolded the frozen peak-hour demo API contract and added the task to 0.4.0."
    },
    {
      "date": "2026-12-19",
      "text": "Started peak-demo toward 0.4.0."
    },
    {
      "date": "2026-12-19",
      "text": "Added task peak-demo toward 0.4.0: Add a frozen peak-hour demo moment on the real map where almost every feature is in use"
    },
    {
      "date": "2026-12-19",
      "text": "Built behaviors-pills with five parallel DeepSeek 4.1 Flash (high) agents (parser/prompt, read-only behaviors endpoint, note-style pills UI with peek/fly/ghost create and highlight-to-copy, fake-data playground, and 258-check test script), merged all five branches, added the 0.4.0 demo guide entry, seeded sample behavior files, and verified the merged app in headless Chrome at desktop, tablet and phone sizes."
    },
    {
      "date": "2026-12-19",
      "text": "Marked behaviors-pills implementation complete; verification is pending."
    },
    {
      "date": "2026-12-19",
      "text": "Started behaviors-pills: scaffolded the Behaviors parser, prompt, panel, view and API contracts plus fake sample data."
    },
    {
      "date": "2026-12-19",
      "text": "Started behaviors-pills toward 0.4.0."
    },
    {
      "date": "2026-12-19",
      "text": "Marked live-hackathon done after owner verification of the #/live demo."
    },
    {
      "date": "2026-12-19",
      "text": "Completed live-hackathon toward 0.4.0; no release was created."
    },
    {
      "date": "2026-12-19",
      "text": "Built the Live Hackathon demo mode with seven parallel DeepSeek 4.1 Flash (high) agents (model, engine, script, director UI, map cues, discovery and tests), merged their branches, moved the director into a fixed-height deck with camera margins and phone/tablet layout checks, and added the 0.4.0 demo entry, playground card and hub links."
    },
    {
      "date": "2026-12-19",
      "text": "Marked live-hackathon implementation complete; verification is pending."
    },
    {
      "date": "2026-12-19",
      "text": "Started live-hackathon: scaffolded the Live Hackathon contracts (shared types, the Fridge Raid world, and stub contracts for model, engine and script) so parallel agents build against one interface."
    },
    {
      "date": "2026-12-19",
      "text": "Started live-hackathon toward 0.4.0."
    },
    {
      "date": "2026-12-19",
      "text": "Added task live-hackathon toward 0.4.0: Add a Live Hackathon demo mode that plays every feature on fake data"
    },
    {
      "date": "2026-12-19",
      "text": "Kept the living field and folder breathing running while the camera pans or zooms, so the grid and water no longer freeze during camera moves."
    },
    {
      "date": "2026-12-18",
      "text": "Shipped 0.3.0 War Room: seven tasks marked done and the release recorded."
    },
    {
      "date": "2026-12-18",
      "text": "Released 0.3.0 after validation: All 22 test scripts pass, the web build is clean, and two rounds of independent review findings were fixed."
    },
    {
      "date": "2026-12-18",
      "text": "Completed red-team-reviewer toward 0.3.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed git-scanner toward 0.3.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed box-file-ownership toward 0.3.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed prepush-review-check toward 0.3.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed never-lock-list toward 0.3.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed lock-expiry toward 0.3.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed agent-cursors-locks toward 0.3.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Fixed two broken apostrophes in the 0.3.0 demo section of guides.ts that stopped the dev server's dependency scan; the app type check (tsconfig.app.json) is clean."
    },
    {
      "date": "2026-12-18",
      "text": "Built 0.3.0 War Room with seven parallel agents, merged on integrate/0.3.0-war-room, ran two DeepSeek review rounds plus a final review, added the 0.3.0 demo section; all seven tasks unverified pending the owner."
    },
    {
      "date": "2026-12-18",
      "text": "Marked red-team-reviewer implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked git-scanner implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked box-file-ownership implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked prepush-review-check implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked never-lock-list implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked lock-expiry implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked agent-cursors-locks implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Started red-team-reviewer toward 0.3.0."
    },
    {
      "date": "2026-12-18",
      "text": "Started box-file-ownership toward 0.3.0."
    },
    {
      "date": "2026-12-18",
      "text": "Started prepush-review-check toward 0.3.0."
    },
    {
      "date": "2026-12-18",
      "text": "Started git-scanner toward 0.3.0."
    },
    {
      "date": "2026-12-18",
      "text": "Started never-lock-list toward 0.3.0."
    },
    {
      "date": "2026-12-18",
      "text": "Started lock-expiry toward 0.3.0."
    },
    {
      "date": "2026-12-18",
      "text": "Started agent-cursors-locks toward 0.3.0."
    },
    {
      "date": "2026-12-18",
      "text": "Added tools/globs.js, the shared glob matcher for War Room lists and box ownership, with scripts/test_globs.js."
    },
    {
      "date": "2026-12-18",
      "text": "Grilled 0.3.0 War Room: red-team reviewer spawned by the writing agent, pass-or-skip verdicts with a blocking push gate, no background watcher (git snapshot on every hos command), box owns its folder, equal-rights approvals, hygiene list moved to 0.5.0, dead-agent promise matched to 20/45 minute timers."
    },
    {
      "date": "2026-12-18",
      "text": "Retargeted hygiene-list from 0.3.0 to 0.5.0."
    },
    {
      "date": "2026-12-18",
      "text": "Dropped hos-watch: Grilled 2026-12-18: no background watcher; every hos command attaches a git snapshot instead (see git-scanner)."
    },
    {
      "date": "2026-12-18",
      "text": "Released 0.2.0 after validation: All twelve test scripts pass on the merged branch and the web build passes; the dive and climb were timed in a real browser at about 0.8 seconds each. The owner accepted the work without running the demo guide, and the 3 by 3 harness test was not run."
    },
    {
      "date": "2026-12-18",
      "text": "Owner marked the 3 by 3 report protocol test done without running it."
    },
    {
      "date": "2026-12-18",
      "text": "Completed run-the-3-by-3-report-protocol-test-one-tiny-job-per-harness-three-runs-each-judged-on-the-map toward 0.2.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Merged the eight 0.2.0 Dive tasks to main; owner accepted them without hands-on demos. 0.2.0 stays unshipped until the 3 by 3 protocol test runs."
    },
    {
      "date": "2026-12-18",
      "text": "Completed needs-reports-fuel toward 0.2.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed handoff-prompts toward 0.2.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed report-protocol toward 0.2.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed rules-compiler toward 0.2.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed fuel-handoff-store toward 0.2.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed stale-claims toward 0.2.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed hos-command toward 0.2.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed zoom-camera toward 0.2.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Built all eight 0.2.0 Dive tasks with DeepSeek V4.1 Flash agents and merged them on integrate/0.2.0-dive; awaiting owner review."
    },
    {
      "date": "2026-12-18",
      "text": "Marked needs-reports-fuel implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked handoff-prompts implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked report-protocol implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked rules-compiler implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked fuel-handoff-store implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked stale-claims implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked hos-command implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked zoom-camera implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Rewrote the roadmap writing: every phase from 0.1 Face to 1.0 Showtime (including the new 0.5 Command Center) has a full essay, and every numbered stage has a one-paragraph explanation."
    },
    {
      "date": "2026-12-18",
      "text": "Started needs-reports-fuel toward 0.2.0."
    },
    {
      "date": "2026-12-18",
      "text": "Started handoff-prompts toward 0.2.0."
    },
    {
      "date": "2026-12-18",
      "text": "Started report-protocol toward 0.2.0."
    },
    {
      "date": "2026-12-18",
      "text": "Started rules-compiler toward 0.2.0."
    },
    {
      "date": "2026-12-18",
      "text": "Started fuel-handoff-store toward 0.2.0."
    },
    {
      "date": "2026-12-18",
      "text": "Started stale-claims toward 0.2.0."
    },
    {
      "date": "2026-12-18",
      "text": "Started hos-command toward 0.2.0."
    },
    {
      "date": "2026-12-18",
      "text": "Started zoom-camera toward 0.2.0."
    },
    {
      "date": "2026-12-18",
      "text": "Added task show-every-agent-session-live-and-past-with-fuel-readings-from-the-logs toward 0.5.0: Show every agent session, live and past, with fuel readings from the logs"
    },
    {
      "date": "2026-12-18",
      "text": "Added task read-claude-code-and-opencode-logs-per-laptop-into-the-command-center-overview-with-antigravity-as-a-timeboxed-attempt toward 0.5.0: Read Claude Code and OpenCode logs per laptop into the command center overview, with Antigravity as a timeboxed attempt"
    },
    {
      "date": "2026-12-18",
      "text": "Added task run-the-3-by-3-report-protocol-test-one-tiny-job-per-harness-three-runs-each-judged-on-the-map toward 0.2.0: Run the 3 by 3 report protocol test: one tiny job per harness, three runs each, judged on the map"
    },
    {
      "date": "2026-12-18",
      "text": "Grilled 0.2.0 Dive with the owner: camera-only dive, hos update with a percent, trust-based reporting with no hooks, quiet at 20 and release at 45 minutes, handoff to a pushed branch, ping to a person, fuel parked as a placeholder. Added planned release 0.5.0 Command Center for log readers; the old 0.5.0 to 0.9.0 destinations moved up one minor."
    },
    {
      "date": "2026-12-18",
      "text": "Shipped 0.1.0 Face."
    },
    {
      "date": "2026-12-18",
      "text": "Released 0.1.0 after validation: All seven automated test scripts pass; owner accepted the release without running the demo guide, so the three-laptop test and fresh AI chat runs were not done by hand."
    },
    {
      "date": "2026-12-18",
      "text": "Owner accepted every unverified 0.1.0 task as good, without running the demo guide."
    },
    {
      "date": "2026-12-18",
      "text": "Completed rewrite-team-tests-demo-steps-and-the-team-playground-for-the-equal-rights-model toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed one-code-share-dialog-shared-needs-attention-list-and-undo-last-change-button toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed live-who-s-here-strip-with-n-overflow-and-a-full-team-list toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed join-screen-pick-a-name-on-first-open-colour-picked-from-the-name-no-hard-coded-people toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed equal-rights-team-server-one-shared-team-key-name-based-identity-no-owner-rules-port-fallback toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed demo-guide-page toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed react-map-critique-handoff toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed react-map-critique-fixes toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed prototype-the-light-top-down-tree-map-with-spring-camera-momentum-pan-and-zoom-revealed-depth toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed build-slice-prompt toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed draw-map-prompt toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed live-push toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed bad-file-safety toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed copy-dialog toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed harness-allowlist toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed hos-minimal toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed playgrounds-page toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Completed wire-react-map-to-server toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Dropped the stale Flow canvas and Approval Inbox task."
    },
    {
      "date": "2026-12-18",
      "text": "Dropped pull-the-flow-canvas-and-approval-inbox-parts-from-21st-dev-and-restyle-them-to-the-sharper-dark-look: Owner dropped it: the map look is already done."
    },
    {
      "date": "2026-12-18",
      "text": "Merged the equal-rights UI: join by name, who's here, one-code share, needs attention, undo. Real-server check passed."
    },
    {
      "date": "2026-12-18",
      "text": "Marked rewrite-team-tests-demo-steps-and-the-team-playground-for-the-equal-rights-model implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Started rewrite-team-tests-demo-steps-and-the-team-playground-for-the-equal-rights-model toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Marked one-code-share-dialog-shared-needs-attention-list-and-undo-last-change-button implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Started one-code-share-dialog-shared-needs-attention-list-and-undo-last-change-button toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Marked live-who-s-here-strip-with-n-overflow-and-a-full-team-list implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Started live-who-s-here-strip-with-n-overflow-and-a-full-team-list toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Marked join-screen-pick-a-name-on-first-open-colour-picked-from-the-name-no-hard-coded-people implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Started join-screen-pick-a-name-on-first-open-colour-picked-from-the-name-no-hard-coded-people toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Merged the equal-rights team server; the map page still needs its update."
    },
    {
      "date": "2026-12-18",
      "text": "Marked equal-rights-team-server-one-shared-team-key-name-based-identity-no-owner-rules-port-fallback implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Started equal-rights-team-server-one-shared-team-key-name-based-identity-no-owner-rules-port-fallback toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Planned the equal-rights team model: 5 new 0.1.0 tasks, dropped lan-team-mode and share-qr-codes as superseded."
    },
    {
      "date": "2026-12-18",
      "text": "Dropped share-qr-codes: Superseded: one shared QR code replaces the per-person codes (see Share And Undo)."
    },
    {
      "date": "2026-12-18",
      "text": "Dropped lan-team-mode: Superseded by the equal-rights team model: one shared link, names, no owner."
    },
    {
      "date": "2026-12-18",
      "text": "Added task rewrite-team-tests-demo-steps-and-the-team-playground-for-the-equal-rights-model toward 0.1.0: Rewrite team tests, demo steps and the team playground for the equal-rights model"
    },
    {
      "date": "2026-12-18",
      "text": "Added task one-code-share-dialog-shared-needs-attention-list-and-undo-last-change-button toward 0.1.0: One-code Share dialog, shared Needs attention list and Undo last change button"
    },
    {
      "date": "2026-12-18",
      "text": "Added task live-who-s-here-strip-with-n-overflow-and-a-full-team-list toward 0.1.0: Live who's-here strip with +N overflow and a full team list"
    },
    {
      "date": "2026-12-18",
      "text": "Added task join-screen-pick-a-name-on-first-open-colour-picked-from-the-name-no-hard-coded-people toward 0.1.0: Join screen: pick a name on first open, colour picked from the name, no hard-coded people"
    },
    {
      "date": "2026-12-18",
      "text": "Added task equal-rights-team-server-one-shared-team-key-name-based-identity-no-owner-rules-port-fallback toward 0.1.0: Equal-rights team server: one shared team key, name-based identity, no owner rules, port fallback"
    },
    {
      "date": "2026-12-18",
      "text": "Marked share-qr-codes implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Started share-qr-codes toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Added task share-qr-codes toward 0.1.0: Print scannable QR codes for each person's share-mode link in the terminal and show them in an owner-only Share dialog on the map"
    },
    {
      "date": "2026-12-18",
      "text": "Added the /demo guide page and the rule that every release adds a demo section while older ones collapse."
    },
    {
      "date": "2026-12-18",
      "text": "Marked demo-guide-page implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Added task demo-guide-page toward 0.1.0: Add a /demo page with a step-by-step guide to try every feature, one collapsible section per release"
    },
    {
      "date": "2026-12-18",
      "text": "Merged the installer: node install.js copies server, UI and hos into a project's .canvas folder; old v0 page removed."
    },
    {
      "date": "2026-12-18",
      "text": "Completed install-bootstrap toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-18",
      "text": "Merged LAN team mode with per-person keys and the owner line, and live push over a server-sent event stream."
    },
    {
      "date": "2026-12-18",
      "text": "Started install-bootstrap toward 0.1.0."
    },
    {
      "date": "2026-12-18",
      "text": "Marked live-push implementation complete; verification is pending."
    },
    {
      "date": "2026-12-18",
      "text": "Marked lan-team-mode implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Started team keys and live push: one agent does LAN keys with the owner line, then the live stream."
    },
    {
      "date": "2026-12-17",
      "text": "Started live-push toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started lan-team-mode toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Merged the minimal hos command and fixed the importer so links written by title are kept and re-importing the same draft adds nothing twice."
    },
    {
      "date": "2026-12-17",
      "text": "Marked hos-minimal implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Merged the copy dialog, Draw my map and Build slice prompts, and the draft checker; prompt acceptance runs wait for the owner."
    },
    {
      "date": "2026-12-17",
      "text": "Marked build-slice-prompt implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Marked draw-map-prompt implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Marked copy-dialog implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Merged the sturdy store: map lives in .canvas/data with revisions, 50-version history, restore, and survives a broken map file."
    },
    {
      "date": "2026-12-17",
      "text": "Marked bad-file-safety implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Completed canvas-data-store toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-17",
      "text": "Merged the harness allowlist: hos rules for Claude Code and a guide for T3 Code, OpenCode and Antigravity."
    },
    {
      "date": "2026-12-17",
      "text": "Marked harness-allowlist implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Started the plumbing batch: store, bad-file safety, hos, copy dialog, both map prompts and the harness allowlist, each with an agent in its own worktree."
    },
    {
      "date": "2026-12-17",
      "text": "Started harness-allowlist toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started build-slice-prompt toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started draw-map-prompt toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started copy-dialog toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started hos-minimal toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started bad-file-safety toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started canvas-data-store toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Merged the React map wiring: the page now loads and saves the shared map through server.js, which serves the web build."
    },
    {
      "date": "2026-12-17",
      "text": "Marked wire-react-map-to-server implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Merged the playgrounds page: hash routes, sandbox frame with fake-data badge, reset, error boundary, template and two seed playgrounds."
    },
    {
      "date": "2026-12-17",
      "text": "Marked playgrounds-page implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Ignored the .inspiration/ folder where agents keep downloaded reference images."
    },
    {
      "date": "2026-12-17",
      "text": "Started playgrounds-page toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Started wire-react-map-to-server toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Added wire-react-map-to-server and playgrounds-page as the first 0.1 tasks so the React look and the shared map meet, and every finished feature gets a fake-data preview."
    },
    {
      "date": "2026-12-17",
      "text": "Added task playgrounds-page toward 0.1.0: Add a /playgrounds page where each finished feature gets a sandboxed preview with fake data and its own link"
    },
    {
      "date": "2026-12-17",
      "text": "Added task wire-react-map-to-server toward 0.1.0: Wire the React map to the server so boxes, claims and needs load from and save to the shared map"
    },
    {
      "date": "2026-12-17",
      "text": "Completed visual-identity toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-17",
      "text": "Completed move-the-page-to-react-with-vite-typescript-tailwind-and-shadcn-in-web toward 0.1.0; no release was created."
    },
    {
      "date": "2026-12-17",
      "text": "Give every 0.x phase its own destination sign on the roadmap map and widen unshipped regions so task grids use up to four columns."
    },
    {
      "date": "2026-12-17",
      "text": "Finished the critique handoff fixes on the React map: accessible boxes and panel focus, Escape order, resize refit, panel-aware framing, live activity log, quieter field, dev-mode chrome, responsive controls, contrast, undo, states, legend and help."
    },
    {
      "date": "2026-12-17",
      "text": "Marked react-map-critique-handoff implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Started react-map-critique-handoff toward 0.1.0."
    },
    {
      "date": "2026-12-17",
      "text": "Added task react-map-critique-handoff toward 0.1.0: Finish the critique handoff fixes on the React map: accessibility, focus, camera, feed, dev mode, contrast, responsive chrome and states"
    },
    {
      "date": "2026-12-17",
      "text": "Fixed the top critique issues on the React map and wrote docs/CRITIQUE-HANDOFF.md for the rest."
    },
    {
      "date": "2026-12-17",
      "text": "Marked react-map-critique-fixes implementation complete; verification is pending."
    },
    {
      "date": "2026-12-17",
      "text": "Added task react-map-critique-fixes toward 0.1.0: Fix the top critique issues on the React map: glance view, outlines, status colours, calm effects, team actions"
    },
    {
      "date": "2026-12-16",
      "text": "Fixed scroll lag: grid shares the boxes' layer, nothing repaints or breathes while the camera moves, and zoom no longer re-renders the whole map."
    },
    {
      "date": "2026-12-16",
      "text": "Fixed the box title scramble replaying while zooming."
    },
    {
      "date": "2026-12-16",
      "text": "Removed the named cursors. Background now draws in the same frame as the boxes so it no longer trails them."
    },
    {
      "date": "2026-12-16",
      "text": "Background grid no longer rebuilds on zoom: zoom only magnifies it. Added a pin-to-screen switch."
    },
    {
      "date": "2026-12-16",
      "text": "Live STUDIO/0 grid now pans and zooms with the map; added its water, sparks, glitch, shake and sound effects, named cursors, and a dev tuning panel (D)."
    },
    {
      "date": "2026-12-16",
      "text": "Full STUDIO/0 overhaul: static dot-matrix background ported from STUDIO/0, its tokens and fonts, folder boxes, hardware keys. Replaces the moving colour wash."
    },
    {
      "date": "2026-12-16",
      "text": "Restyled the map: calm STUDIO/0-inspired colour wash, square cells, larger two-to-a-row boxes."
    },
    {
      "date": "2026-12-16",
      "text": "Marked visual-identity implementation complete; verification is pending."
    },
    {
      "date": "2026-12-16",
      "text": "Started visual-identity toward 0.1.0."
    },
    {
      "date": "2026-12-16",
      "text": "Started the git repo with an initial commit of the v0 app, plan and roadmap."
    },
    {
      "date": "2026-12-16",
      "text": "Living map: Simulate replays a scripted hour (claims tick, stale claims breathe and release at 30 min, parts get built); each built part sends a pulse up the lines that rings every card it reaches; activity feed; card faces now switch by timed fade with hysteresis."
    },
    {
      "date": "2026-12-16",
      "text": "Tree map input: trackpad two-finger scroll pans, pinch and mouse wheel zoom at the cursor (eased), Shift+wheel pans; gestures classified once per stream so Windows touchpads stop zooming; shorter throw; cards no longer shrink or lift while dragging."
    },
    {
      "date": "2026-12-16",
      "text": "Tree map: drag now starts anywhere (cards included); level of detail cross-fades with skeleton labels; section colours, icons, avatars, per-part progress strips, flowing demo path, fuller notes and a grow-out intro."
    },
    {
      "date": "2026-12-16",
      "text": "Built the light top-down tree map prototype in web/ following the apple-design skill."
    },
    {
      "date": "2026-12-16",
      "text": "Marked prototype-the-light-top-down-tree-map-with-spring-camera-momentum-pan-and-zoom-revealed-depth implementation complete; verification is pending."
    },
    {
      "date": "2026-12-16",
      "text": "Added task prototype-the-light-top-down-tree-map-with-spring-camera-momentum-pan-and-zoom-revealed-depth toward 0.1.0: Prototype the light top-down tree map with spring camera, momentum pan and zoom-revealed depth"
    },
    {
      "date": "2026-12-16",
      "text": "Scaffolded web/ in React; pulled 21st.dev Flow (panelui) as the map canvas. Approval Inbox blocked by 21st free daily limit until 2026-12-18."
    },
    {
      "date": "2026-12-16",
      "text": "Started pull-the-flow-canvas-and-approval-inbox-parts-from-21st-dev-and-restyle-them-to-the-sharper-dark-look toward 0.1.0."
    },
    {
      "date": "2026-12-16",
      "text": "Marked move-the-page-to-react-with-vite-typescript-tailwind-and-shadcn-in-web implementation complete; verification is pending."
    },
    {
      "date": "2026-12-16",
      "text": "Chose the sharper dark canvas look, switched the page to React, picked two 21st.dev parts."
    },
    {
      "date": "2026-12-16",
      "text": "Added task pull-the-flow-canvas-and-approval-inbox-parts-from-21st-dev-and-restyle-them-to-the-sharper-dark-look toward 0.1.0: Pull the Flow canvas and Approval Inbox parts from 21st.dev and restyle them to the sharper dark look"
    },
    {
      "date": "2026-12-16",
      "text": "Added task move-the-page-to-react-with-vite-typescript-tailwind-and-shadcn-in-web toward 0.1.0: Move the page to React with Vite, TypeScript, Tailwind and shadcn in web/"
    },
    {
      "date": "2026-12-16",
      "text": "Assigned a model to every task (DeepSeek, Sonnet or Opus) and added PLAN-SHORT.md."
    },
    {
      "date": "2026-12-16",
      "text": "Planned ten phases from PLAN.md and recorded the v0 as 0.0.1."
    }
  ]
};
