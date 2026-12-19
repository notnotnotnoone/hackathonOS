// Deterministic checks for the Live Hackathon demo (#/live): static wiring,
// the fake Fridge Raid world and model helpers, and full show playback on fake timers.
// Run with: node scripts/test_live_hackathon.js
'use strict'

const fs = require('fs')
const path = require('path')
const { pathToFileURL } = require('url')

const ROOT = path.resolve(__dirname, '..')

let checks = 0
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`)
  checks += 1
  console.log(`  ok - ${msg}`)
}

function readFile(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8')
}

// ---- Fake browser environment: Map-backed localStorage and a manual timer queue ----

const storage = new Map()
globalThis.localStorage = {
  getItem(key) {
    const k = String(key)
    return storage.has(k) ? storage.get(k) : null
  },
  setItem(key, value) {
    storage.set(String(key), String(value))
  },
  removeItem(key) {
    storage.delete(String(key))
  },
  clear() {
    storage.clear()
  },
}

let timers = []
let timerSeq = 0
function pendingTimers() {
  return timers.filter((t) => !t.cleared)
}
function runTimer(timer) {
  if (timer.cleared) throw new Error('timer was already cleared')
  timer.cleared = true
  timer.fn()
}
function resetTimers() {
  timers = []
}

globalThis.window = {
  setTimeout(fn, ms = 0) {
    const id = ++timerSeq
    timers.push({ id, fn, ms: Number(ms) || 0, cleared: false })
    return id
  },
  clearTimeout(id) {
    for (const timer of timers) if (timer.id === id) timer.cleared = true
  },
  setInterval() {
    throw new Error('unexpected window.setInterval in the live show')
  },
  clearInterval() {},
}

function freshEnv(name) {
  storage.clear()
  if (name) storage.set('hos-name', name)
  resetTimers()
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

// =====================================================================================
// A. Static wiring checks
// =====================================================================================

function sectionA() {
  console.log('\nA. Static wiring checks')

  const files = [
    'web/src/live/types.ts',
    'web/src/live/world.ts',
    'web/src/live/model.ts',
    'web/src/live/engine.ts',
    'web/src/live/script.ts',
    'web/src/live/Live.tsx',
    'web/src/playgrounds/live-hackathon.tsx',
  ]
  for (const rel of files) {
    assert(fs.existsSync(path.join(ROOT, rel)), `${rel} exists`)
  }

  const app = readFile('web/src/App.tsx')
  assert(app.includes('#/live'), 'App.tsx routes #/live')
  assert(app.includes('@/live/Live'), 'App.tsx imports from @/live/Live')
  assert(/\bLive\b/.test(app), 'App.tsx uses Live')

  const live = readFile('web/src/live/Live.tsx')
  const liveNeedles = [
    'Live Hackathon',
    'Fake data',
    'Event feed',
    'Next beat',
    'Previous beat',
    'Restart show',
    'data-live-map',
    'id="fx"',
    'useSyncExternalStore',
    'new LiveShow',
    'ArrowRight',
    'ArrowLeft',
  ]
  for (const needle of liveNeedles) {
    assert(live.includes(needle), `Live.tsx contains ${JSON.stringify(needle)}`)
  }
  assert(/snapshot|snap/.test(live), 'Live.tsx reads a snapshot or snap state')
  assert(!live.includes('fetch('), 'Live.tsx makes no fetch call')

  const engine = readFile('web/src/live/engine.ts')
  const model = readFile('web/src/live/model.ts')
  const script = readFile('web/src/live/script.ts')
  assert(!engine.includes('fetch('), 'engine.ts makes no fetch call')
  assert(!model.includes('fetch('), 'model.ts makes no fetch call')
  assert(!script.includes('fetch('), 'script.ts makes no fetch call')
  assert(/from\s+['"]\.\/model\.ts['"]/.test(engine), "engine.ts imports './model.ts'")
  assert(/from\s+['"]\.\/world\.ts['"]/.test(engine), "engine.ts imports './world.ts'")
  assert(/from\s+['"]\.\/script\.ts['"]/.test(engine), "engine.ts imports './script.ts'")
  assert(/from\s+['"]\.\/model\.ts['"]/.test(script), "script.ts imports './model.ts'")

  const map = readFile('web/src/map/Map.tsx')
  assert(map.includes('MapCue'), 'Map.tsx declares MapCue')
  assert(map.includes('cueSeen'), 'Map.tsx tracks seen cues')
  assert(map.includes('cue'), 'Map.tsx handles the cue prop')
  assert(map.includes('map-legend'), 'Map.tsx marks the map legend')
  assert(map.includes('Play the live hackathon'), 'Map.tsx links to Play the live hackathon')
  assert(map.includes('data-map-panel'), 'Map.tsx marks its side panels')

  const teamUi = readFile('web/src/map/TeamUI.tsx')
  assert(teamUi.includes('data-map-panel'), 'TeamUI.tsx marks the Needs attention panel')

  const icons = readFile('web/src/map/icons.ts')
  for (const icon of ['Refrigerator', 'ChefHat', 'ShoppingCart', 'Users', 'Gauge', 'Flame', 'Trophy']) {
    assert(new RegExp(`\\b${icon}\\b`).test(icons), `icons.ts includes ${icon}`)
  }

  const css = readFile('web/src/index.css')
  assert(css.includes('[data-live-map]'), 'index.css styles [data-live-map]')
  assert(css.includes('.map-legend'), 'index.css styles .map-legend')
  assert(css.includes('[data-map-panel]'), 'index.css styles [data-map-panel]')

  const demo = readFile('web/src/demo/Demo.tsx')
  assert(demo.includes('#/live'), 'Demo.tsx links to #/live')
  assert(demo.includes('Play the live hackathon'), 'Demo.tsx offers Play the live hackathon')

  const playgrounds = readFile('web/src/playgrounds/index.tsx')
  assert(playgrounds.includes('#/live'), 'playgrounds/index.tsx links to #/live')

  const pgh = readFile('web/src/playgrounds/live-hackathon.tsx')
  assert(pgh.includes('export const meta'), 'live-hackathon.tsx exports meta')
  assert(pgh.includes('export default function Playground'), 'live-hackathon.tsx exports Playground')
  assert(pgh.includes('#/live'), 'live-hackathon.tsx links to #/live')
  assert(!pgh.includes('fetch('), 'live-hackathon.tsx makes no fetch call')

  const guides = readFile('web/src/demo/guides.ts')
  const i04 = guides.indexOf("version: '0.4.0'")
  const i03 = guides.indexOf("version: '0.3.0'")
  assert(i04 >= 0, "guides.ts has a 0.4.0 section")
  assert(i03 > i04, 'guides.ts lists 0.4.0 before 0.3.0')
  const block04 = guides.slice(i04, i03 > i04 ? i03 : guides.length)
  assert(/id:\s*'live-hackathon'/.test(block04), 'guides.ts 0.4.0 has the live-hackathon feature')
  assert(/playground:\s*'live-hackathon'/.test(block04), 'guides.ts live-hackathon points at its playground')
  const featureStart = block04.search(/id:\s*'live-hackathon'/)
  const featureBlock = featureStart >= 0 ? block04.slice(featureStart) : ''
  const stepCount = (featureBlock.match(/\bdo\s*:/g) || []).length
  assert(stepCount >= 3, `guides.ts live-hackathon has at least 3 steps (found ${stepCount})`)
  assert(i03 >= 0 && guides.slice(i03).includes('War Room'), 'guides.ts keeps the older 0.3.0 War Room section')
}

// =====================================================================================
// B. World + model unit checks
// =====================================================================================

function unitCtx(over = {}) {
  const logs = []
  const clock = over.clock || '19:00'
  const ctx = {
    now: 1_900_000_000_000,
    viewer: 'Sam',
    clock,
    actor: 'Sam',
    log: logs,
    addLog: (entry) => logs.push({ ...entry, id: logs.length + 1, clock }),
    ...over,
  }
  return { ctx, logs }
}

function sectionB(world, model) {
  console.log('\nB. World + model unit checks')

  const claim = model.claim
  const update = model.update
  const review = model.review
  const merge = model.merge
  const done = model.done
  const markBuilt = model.markBuilt
  const approve = model.approve
  const quiet = model.quiet
  const autoRelease = model.autoRelease
  const handoff = model.handoff
  const traceSlice = model.traceSlice
  const buildSlice = model.buildSlice
  const openMap = model.openMap
  const ping = model.ping
  const flag = model.flag
  const setStatuses = model.setStatuses
  const applyUserOp = model.applyUserOp
  const boxOf = (s, id) => s.boxes.find((b) => b.id === id)

  // --- initialMap ---
  console.log('  -- world: initialMap')
  const init = world.initialMap()
  assert(init.boxes.length === 39, 'initialMap has 39 boxes')
  assert(init.boxes.every((b) => b.status === 'ghost'), 'every initial box is ghost')
  assert(init.open === false, 'initial map is closed')
  assert(Array.isArray(init.slice) && init.slice.length === 0, 'initial slice is empty')
  assert(Array.isArray(init.links) && init.links.length === 6, 'initial map has 6 links')
  assert(Array.isArray(init.needs) && init.needs.length === 0, 'initial needs is empty')
  assert(Array.isArray(init.pings) && init.pings.length === 0, 'initial pings is empty')
  assert(Array.isArray(init.reviews) && init.reviews.length === 0, 'initial reviews is empty')
  assert(init.laptops && typeof init.laptops === 'object' && Object.keys(init.laptops).length === 0, 'initial laptops is an empty object')

  // --- claim ---
  console.log('  -- model: claim')
  {
    const u = unitCtx({ now: 1_900_000_100_000 })
    const s = world.initialMap()
    const ok = claim(s, u.ctx, 'add-item', { agent: 'Sam-Claude', by: 'Sam', branch: 'you/add-item' })
    const b = boxOf(s, 'add-item')
    assert(ok === true, 'first claim returns true')
    assert(b.owner === 'Sam-Claude', 'claim sets owner to the agent')
    assert(b.by === 'Sam', 'claim sets by to the person')
    assert(b.status === 'building', 'claim sets status building')
    assert(b.lock === 'red', 'fresh claim carries the red lock')
    assert(typeof b.claimedAt === 'string' && !Number.isNaN(Date.parse(b.claimedAt)), 'claim sets claimedAt ISO text')
    assert(u.ctx.actor === 'Sam', 'claim credits the actor')
    assert(u.logs.length === 1 && u.logs[0].tone === 'claim' && String(u.logs[0].cmd).includes('hos claim '), 'claim logs one hos claim entry')
    const again = claim(s, u.ctx, 'add-item', { agent: 'Lee-Codex', by: 'Lee', branch: 'lee/add-item' })
    assert(again === false, 'second claim on an owned box returns false')
    assert(b.owner === 'Sam-Claude' && u.logs.length === 1, 'second claim changes nothing and logs nothing')
  }

  // --- update ---
  console.log('  -- model: update')
  {
    const u = unitCtx({ now: 1_900_000_200_000 })
    const s = world.initialMap()
    claim(s, u.ctx, 'add-item', { agent: 'Sam-Claude', by: 'Sam', branch: 'you/add-item' })
    const b = boxOf(s, 'add-item')
    const beforeSignal = b.lastSignal
    const before = u.logs.length
    u.ctx.now += 60_000
    update(s, u.ctx, 'add-item', {
      agent: 'Sam-Claude',
      by: 'Sam',
      pct: 40,
      lines: ['Built the one-tap add form', 'Wiring photo scan next'],
    })
    assert(b.live && b.live.pct === 40, 'update sets live.pct')
    assert(Array.isArray(b.live.lines) && b.live.lines.length === 2, 'update stores two live lines')
    assert(b.live.who === 'Sam-Claude', 'update sets live.who to the agent')
    assert(typeof b.live.at === 'string' && !Number.isNaN(Date.parse(b.live.at)), 'update sets live.at ISO text')
    assert(b.report && typeof b.report === 'object', 'update writes box.report')
    assert(typeof b.lastSignal === 'string' && !Number.isNaN(Date.parse(b.lastSignal)) && b.lastSignal !== beforeSignal, 'update refreshes lastSignal')
    const entry = u.logs[u.logs.length - 1]
    assert(u.logs.length === before + 1 && entry.tone === 'update' && String(entry.cmd).includes('hos update '), 'update logs one hos update entry')
    assert(String(entry.text).includes('Built the one-tap add form') && String(entry.text).includes('Wiring photo scan next'), 'update log text names both lines')
  }

  // --- review fail / pass ---
  console.log('  -- model: review fail and pass')
  {
    const u = unitCtx({ now: 1_900_000_300_000 })
    const s = world.initialMap()
    claim(s, u.ctx, 'add-item', { agent: 'Sam-Claude', by: 'Sam', branch: 'you/add-item' })
    const b = boxOf(s, 'add-item')
    u.ctx.now += 60_000
    review(s, u.ctx, 'add-item', { verdict: 'fail', reason: 'Dates sort as text, not ISO dates.', by: 'Sam', tree: 'abc1234' })
    assert(b.lock === 'red', 'failed review keeps the red lock')
    const fails = s.reviews.filter((r) => r.box === 'add-item' && r.verdict === 'fail')
    assert(fails.length === 1, 'failed review is recorded in map.reviews')
    assert(b.review && b.review.verdict === 'fail' && b.review.reason.includes('Dates sort as text'), 'failed review mirrors on box.review')
    let entry = u.logs[u.logs.length - 1]
    assert(entry.tone === 'fail' && String(entry.cmd).includes('hos review '), 'failed review logs a fail entry')
    u.ctx.now += 60_000
    review(s, u.ctx, 'add-item', { verdict: 'pass', reason: 'ISO sort fixed and timezone cases pass.', by: 'Sam', tree: 'def5678' })
    assert(b.lock === 'amber', 'passing review turns the lock amber')
    const passes = s.reviews.filter((r) => r.box === 'add-item' && r.verdict === 'pass')
    assert(passes.length === 1, 'passing review is recorded in map.reviews')
    assert(b.review && b.review.verdict === 'pass', 'passing review mirrors on box.review')
    entry = u.logs[u.logs.length - 1]
    assert(entry.tone === 'pass' && String(entry.cmd).includes('hos review '), 'passing review logs a pass entry')
  }

  // --- merge ---
  console.log('  -- model: merge')
  {
    const u = unitCtx({ now: 1_900_000_400_000 })
    const s = world.initialMap()
    claim(s, u.ctx, 'add-item', { agent: 'Sam-Claude', by: 'Sam', branch: 'you/add-item' })
    const b = boxOf(s, 'add-item')
    u.ctx.now += 60_000
    review(s, u.ctx, 'add-item', { verdict: 'pass', reason: 'Looks good.', by: 'Sam', tree: 'abc1234' })
    assert(b.lock === 'amber', 'reviewed branch waits amber before merge')
    merge(s, u.ctx, 'add-item', { person: 'Priya', branch: 'you/add-item' })
    assert(b.lock === undefined, 'merge clears the lock once a verdict exists')
    assert(s.laptops && s.laptops.Priya && Array.isArray(s.laptops.Priya.merged), 'merge upserts the person laptop row')
    assert(s.laptops.Priya.merged.includes('you/add-item'), 'merged branch is listed on Priya laptop')
    const entry = u.logs[u.logs.length - 1]
    assert(entry.tone === 'merge' && String(entry.cmd).includes('snapshot'), 'merge logs a snapshot entry with tone merge')
  }

  // --- done + markBuilt ---
  console.log('  -- model: done and markBuilt')
  {
    const u = unitCtx({ now: 1_900_000_500_000 })
    const s = world.initialMap()
    claim(s, u.ctx, 'add-item', { agent: 'Sam-Claude', by: 'Sam', branch: 'you/add-item' })
    const b = boxOf(s, 'add-item')
    u.ctx.now += 60_000
    done(s, u.ctx, 'add-item', { agent: 'Sam-Claude', by: 'Sam' })
    assert(s.needs.length === 1, 'done adds one need')
    const need = s.needs[0]
    assert(need.box === 'add-item', 'done need points at the box')
    assert(need.from === 'Sam-Claude', 'done need comes from the box owner')
    assert(need.text === 'finished "Add item". Check it.', 'done need text is the check-it line')
    assert(b.status === 'building', 'done alone does not turn the box solid')
    let entry = u.logs[u.logs.length - 1]
    assert(entry.tone === 'done' && String(entry.cmd).includes('hos done '), 'done logs a hos done entry')
    const before = u.logs.length
    markBuilt(s, u.ctx, 'add-item', { by: 'Sam', who: 'Sam' })
    assert(b.status === 'solid', 'markBuilt turns the box solid')
    assert(!s.needs.some((n) => n.box === 'add-item' && String(n.text).startsWith('finished "')), 'markBuilt removes the finished need')
    entry = u.logs[u.logs.length - 1]
    assert(u.logs.length === before + 1 && entry.tone === 'done', 'markBuilt logs one done entry')
    assert(/mark built|marked .* built/i.test(`${entry.cmd} ${entry.text}`), 'markBuilt log names Mark built')
  }

  // --- hold + approve ---
  console.log('  -- model: hold and approve')
  {
    const u = unitCtx({ now: 1_900_000_600_000 })
    const s = world.initialMap()
    claim(s, u.ctx, 'shopping', { agent: 'Priya-Claude', by: 'Priya', branch: 'priya/shopping-refactor' })
    const b = boxOf(s, 'shopping')
    assert(b.lock === 'red', 'shopping claim starts red')
    u.ctx.now += 60_000
    review(s, u.ctx, 'shopping', {
      verdict: 'hold',
      reason: 'Touches the shared item shape. A teammate should approve.',
      by: 'Priya',
      tree: '5c0de12',
    })
    assert(b.lock === 'amber', 'hold turns the lock amber')
    const hold = s.needs.find((n) => String(n.text).startsWith('Review hold on "Shopping"'))
    assert(!!hold, 'hold adds the Review hold need')
    assert(hold.text.includes('hos approve shopping'), 'hold need includes the approve command')
    u.ctx.now += 60_000
    approve(s, u.ctx, 'shopping', { by: 'Lee', who: 'Lee-OpenCode' })
    const latest = s.reviews.filter((r) => r.box === 'shopping').slice(-1)[0]
    assert(latest.verdict === 'pass' && latest.reason === 'approved by Lee', 'approve flips the hold to a pass by Lee')
    assert(b.review && b.review.verdict === 'pass' && b.review.reason === 'approved by Lee', 'approve mirrors the pass on box.review')
    assert(!s.needs.some((n) => String(n.text).startsWith('Review hold on')), 'approve removes the hold need')
    assert(b.lock === 'amber', 'approved hold waits amber for merge')
    const entry = u.logs[u.logs.length - 1]
    assert(entry.tone === 'pass' && String(entry.cmd).includes('hos approve shopping'), 'approve logs a pass entry')
  }

  // --- second consecutive fail ---
  console.log('  -- model: second consecutive fail')
  {
    const u = unitCtx({ now: 1_900_000_700_000 })
    const s = world.initialMap()
    claim(s, u.ctx, 'shared-list', { agent: 'A', by: 'Priya', branch: 'priya/list' })
    const b = boxOf(s, 'shared-list')
    u.ctx.now += 60_000
    review(s, u.ctx, 'shared-list', { verdict: 'fail', reason: 'first bug', by: 'Priya', tree: 't1' })
    assert(!s.needs.some((n) => String(n.text).startsWith('Review failed twice')), 'first fail adds no failed-twice need')
    u.ctx.now += 60_000
    review(s, u.ctx, 'shared-list', { verdict: 'fail', reason: 'second bug', by: 'Priya', tree: 't2' })
    const twice = s.needs.filter((n) => String(n.text).startsWith('Review failed twice on "Shared list"'))
    assert(twice.length === 1, 'second straight fail adds one failed-twice need')
    assert(twice[0].box === 'shared-list', 'failed-twice need points at the box')
    assert(twice[0].text.includes('first bug') && twice[0].text.includes('second bug'), 'failed-twice need names both reasons')
    assert(b.lock === 'red', 'twice-failed box stays red')
  }

  // --- quiet, keep, autoRelease ---
  console.log('  -- model: quiet claim, keep and autoRelease')
  {
    const u = unitCtx({ now: 1_900_000_800_000 })
    const s = world.initialMap()
    claim(s, u.ctx, 'cook-now', { agent: 'Lee-OpenCode', by: 'Lee', branch: 'lee/cook-now' })
    const b = boxOf(s, 'cook-now')
    const t0 = u.ctx.now
    quiet(s, u.ctx, 'cook-now')
    assert(b.quiet === true, 'quiet sweep marks the claim quiet')
    const silentMin = (t0 - Date.parse(b.lastSignal)) / 60000
    assert(silentMin >= 19 && silentMin <= 21, `quiet sweeps lastSignal to about 20 min ago (${silentMin.toFixed(2)})`)
    const releaseIn = (Date.parse(b.releaseAt) - t0) / 60000
    assert(releaseIn >= 24 && releaseIn <= 26, `quiet sets releaseAt about 25 min ahead (${releaseIn.toFixed(2)})`)
    let entry = u.logs[u.logs.length - 1]
    assert(entry.tone === 'system', 'quiet sweep logs a system entry')
    applyUserOp(s, { op: 'keep', id: 'cook-now' }, u.ctx, 'Sam')
    assert(b.quiet !== true, 'keep clears the quiet marker')
    assert(b.owner === 'Lee-OpenCode', 'keep leaves the claim owned')
    quiet(s, u.ctx, 'cook-now')
    const released = autoRelease(s, u.ctx, 'cook-now')
    assert(released === true, 'autoRelease releases a quiet owned claim')
    assert(b.owner === '', 'autoRelease clears the owner')
    assert(b.status === 'ghost', 'autoRelease sets the box back to ghost')
    assert(b.lock === undefined, 'autoRelease clears the lock')
    assert(b.quiet !== true, 'autoRelease clears quiet')
    entry = u.logs[u.logs.length - 1]
    assert(entry.tone === 'system' && /released/i.test(String(entry.text)), 'autoRelease logs a system release entry')
    assert(autoRelease(s, u.ctx, 'cook-now') === false, 'autoRelease on a free box returns false')
  }

  // --- handoff and re-claim ---
  console.log('  -- model: handoff and re-claim')
  {
    const u = unitCtx({ now: 1_900_000_900_000 })
    const s = world.initialMap()
    claim(s, u.ctx, 'fridge-points', { agent: 'Priya-Claude', by: 'Priya', branch: 'priya/fridge-points' })
    const b = boxOf(s, 'fridge-points')
    u.ctx.now += 60_000
    handoff(s, u.ctx, 'fridge-points', {
      who: 'Priya',
      by: 'Priya',
      branch: 'priya/fridge-points',
      commit: 'a1f3c9d2',
      done: 'Streak count and weekly board work',
      next: 'Build badges and the leftover nudge',
      gotchas: 'Streak resets at local midnight',
    })
    assert(b.handoff && b.handoff.note, 'handoff stores a note')
    assert(
      b.handoff.note.done === 'Streak count and weekly board work' &&
        b.handoff.note.next === 'Build badges and the leftover nudge' &&
        b.handoff.note.gotchas === 'Streak resets at local midnight',
      'handoff note keeps done, next and gotchas',
    )
    assert(b.handoff.branch === 'priya/fridge-points' && b.handoff.commit === 'a1f3c9d2' && b.handoff.who === 'Priya', 'handoff stores branch, commit and who')
    assert(b.owner === '' && b.status === 'ghost' && b.lock === undefined, 'handoff frees the box')
    let entry = u.logs[u.logs.length - 1]
    assert(entry.tone === 'handoff' && String(entry.cmd).includes('hos handoff '), 'handoff logs a handoff entry')
    const before = u.logs.length
    const ok = claim(s, u.ctx, 'fridge-points', { agent: 'Lee-Codex', by: 'Lee', branch: 'priya/fridge-points' })
    assert(ok === true, 're-claiming a handed-off box succeeds')
    assert(b.handoff && b.handoff.takenBy === 'Lee', 're-claim marks the handoff takenBy Lee')
    assert(b.owner === 'Lee-Codex' && b.by === 'Lee' && b.status === 'building', 're-claim sets the new owner and status')
    assert(u.logs.length === before + 2, 're-claim logs claim plus handoff entries')
    assert(u.logs[u.logs.length - 1].tone === 'handoff', 'second re-claim log entry is handoff tone')
  }

  // --- trace, build, open, ping, flag, setStatuses ---
  console.log('  -- model: traceSlice, buildSlice, openMap, ping, flag, setStatuses')
  {
    const u = unitCtx({ now: 1_900_001_000_000 })
    const s = world.initialMap()
    traceSlice(s, u.ctx, world.SLICE_IDS)
    assert(deepEqual(s.slice, world.SLICE_IDS), 'traceSlice sets the slice to SLICE_IDS')
    let entry = u.logs[u.logs.length - 1]
    assert(entry.tone === 'trace', 'traceSlice logs a trace entry')
    const beforeBuild = u.logs.length
    buildSlice(s, u.ctx)
    assert(
      world.SLICE_IDS.every((id) => boxOf(s, id) && boxOf(s, id).status === 'building'),
      'buildSlice starts every traced ghost box building',
    )
    assert(boxOf(s, 'shopping').status === 'ghost', 'buildSlice leaves untraced ghost boxes alone')
    assert(u.logs.length > beforeBuild, 'buildSlice logs a prompt entry')
    openMap(s, u.ctx)
    assert(s.open === true, 'openMap opens the map')
    entry = u.logs[u.logs.length - 1]
    assert(entry.tone === 'open', 'openMap logs an open entry')
    ping(s, u.ctx, { to: 'Sam', from: 'Priya', text: "Is Lee's agent alive?", boxId: 'cook-now' })
    assert(Array.isArray(s.pings) && s.pings.length === 1, 'ping adds one ping record')
    assert(s.pings[0].to === 'Sam' && s.pings[0].from === 'Priya' && s.pings[0].box === 'cook-now', 'ping stores to, from and box')
    entry = u.logs[u.logs.length - 1]
    assert(entry.tone === 'ping' && String(entry.cmd).includes('hos ping '), 'ping logs a ping entry')
    flag(s, u.ctx, { from: 'Priya', text: 'Check the date sort', boxId: 'add-item' })
    const need = s.needs.find((n) => n.text === 'Check the date sort')
    assert(!!need && need.from === 'Priya' && need.box === 'add-item', 'flag adds a need with from and box')
    entry = u.logs[u.logs.length - 1]
    assert(entry.tone === 'need' && String(entry.cmd).includes('hos need '), 'flag logs a need entry')
    const beforeStatuses = u.logs.length
    setStatuses(s, ['fridge', 'recipes'], 'solid')
    assert(boxOf(s, 'fridge').status === 'solid' && boxOf(s, 'recipes').status === 'solid', 'setStatuses sets every named box status')
    assert(u.logs.length === beforeStatuses, 'setStatuses logs nothing')
  }

  // --- applyUserOp basics ---
  console.log('  -- model: applyUserOp basics')
  {
    const u = unitCtx({ now: 1_900_001_100_000 })
    const s = world.initialMap()
    const beforeAdd = s.boxes.length
    const beforeLogs = u.logs.length
    applyUserOp(s, { op: 'add', parent: 'fridge', title: 'Mystery box', x: 12, y: 34 }, u.ctx, 'Sam')
    assert(s.boxes.length === beforeAdd + 1, 'user add creates one box')
    const added = s.boxes.find((b) => b.title === 'Mystery box')
    assert(!!added && !!added.id && added.id !== 'Mystery box', 'user add creates a box with a fresh id')
    assert(added.status === 'ghost' && added.parent === 'fridge' && added.x === 12 && added.y === 34, 'user add uses ghost status, parent and position')
    assert(u.logs.length > beforeLogs, 'user add appends a feed entry')
    const newId = added.id
    const beforeEdit = u.logs.length
    applyUserOp(s, { op: 'edit', id: newId, title: 'Mystery box 2', note: 'Short note' }, u.ctx, 'Sam')
    assert(added.title === 'Mystery box 2' && added.note === 'Short note', 'user edit changes title and note')
    assert(u.logs.length > beforeEdit, 'user edit appends a feed entry')
    applyUserOp(s, { op: 'claim', id: 'match-score', who: 'Sam' }, u.ctx, 'Sam')
    assert(boxOf(s, 'match-score').owner === '', 'user claim before open is a no-op')
    applyUserOp(s, { op: 'open' }, u.ctx, 'Sam')
    assert(s.open === true, 'user open opens the map')
    applyUserOp(s, { op: 'claim', id: 'match-score', who: 'Sam' }, u.ctx, 'Sam')
    const ms = boxOf(s, 'match-score')
    assert(ms.owner === 'Sam' && ms.by === 'Sam' && ms.status === 'building' && ms.lock === 'red', 'user claim after open sets owner, by, building and red lock')
    applyUserOp(s, { op: 'flag', id: 'match-score', who: 'Sam', text: 'check this' }, u.ctx, 'Sam')
    const need = s.needs.find((n) => n.text === 'check this')
    assert(!!need && need.from === 'Sam' && need.box === 'match-score', 'user flag adds a need from who')
    const needId = need.id
    applyUserOp(s, { op: 'resolve', id: needId, solid: false }, u.ctx, 'Sam')
    assert(!s.needs.some((n) => n.id === needId), 'user resolve removes the need')
    applyUserOp(s, { op: 'flag', id: 'add-item', who: 'Sam', text: 'fridge-side note' }, u.ctx, 'Sam')
    applyUserOp(s, { op: 'trace', id: 'add-item' }, u.ctx, 'Sam')
    assert(s.slice.includes('add-item'), 'user trace adds a box to the slice')
    const removed = new Set()
    for (const b of s.boxes) {
      let cur = b
      let underFridge = false
      while (cur) {
        if (cur.id === 'fridge') {
          underFridge = true
          break
        }
        cur = cur.parent ? boxOf(s, cur.parent) : null
      }
      if (underFridge) removed.add(b.id)
    }
    assert(removed.size > 1 && removed.has('add-item') && removed.has('use-by-timers'), 'fridge subtree includes its children')
    applyUserOp(s, { op: 'delete', id: 'fridge' }, u.ctx, 'Sam')
    assert(s.boxes.every((b) => !removed.has(b.id)), 'user delete cascades to child boxes')
    assert(s.links.every(([a, b]) => !removed.has(a) && !removed.has(b)), 'user delete cascades to links')
    assert(s.slice.every((id) => !removed.has(id)), 'user delete cascades to the traced slice')
    assert(!s.needs.some((n) => n.box && removed.has(n.box)), 'user delete cascades to needs on removed boxes')
    const linksBefore = s.links.length
    const hasLink = (a, b) => s.links.some(([x, y]) => (x === a && y === b) || (x === b && y === a))
    applyUserOp(s, { op: 'link', a: 'recipes', b: 'shopping' }, u.ctx, 'Sam')
    assert(s.links.length === linksBefore + 1 && hasLink('recipes', 'shopping'), 'user link adds an undirected link')
    applyUserOp(s, { op: 'link', a: 'recipes', b: 'shopping' }, u.ctx, 'Sam')
    assert(s.links.length === linksBefore && !hasLink('recipes', 'shopping'), 'user link toggles an existing link off')
    applyUserOp(s, { op: 'trace', id: 'cook-now' }, u.ctx, 'Sam')
    assert(s.slice.includes('cook-now'), 'user trace adds cook-now to the slice')
    applyUserOp(s, { op: 'trace', id: 'cook-now' }, u.ctx, 'Sam')
    assert(!s.slice.includes('cook-now'), 'user trace toggles cook-now back off the slice')
    applyUserOp(s, { op: 'idea', text: 'A shared fridge for the house, with leftovers first.' }, u.ctx, 'Sam')
    assert(s.idea === 'A shared fridge for the house, with leftovers first.', 'user idea updates the idea text')
  }
}

// =====================================================================================
// C. Full playback
// =====================================================================================

/** Deterministic map projection: keeps everything the script decides, drops timestamps and random ids. */
function stableProjection(map) {
  if (!map) return null
  const boxes = (map.boxes || []).map((b) => ({
    id: b.id,
    status: b.status,
    owner: b.owner ?? '',
    by: b.by ?? '',
    branch: b.branch ?? '',
    lock: b.lock ?? null,
    quiet: b.quiet === true,
    releaseAt: b.releaseAt ? 1 : 0,
    claimedAt: b.claimedAt ? 1 : 0,
    live: b.live
      ? {
          lines: Array.isArray(b.live.lines) ? [b.live.lines[0] ?? '', b.live.lines[1] ?? ''] : [],
          pct: b.live.pct ?? null,
          who: b.live.who ?? '',
        }
      : null,
    handoff: b.handoff
      ? {
          note: {
            done: (b.handoff.note && b.handoff.note.done) || '',
            next: (b.handoff.note && b.handoff.note.next) || '',
            gotchas: (b.handoff.note && b.handoff.note.gotchas) || '',
          },
          branch: b.handoff.branch ?? '',
          commit: b.handoff.commit ?? '',
          who: b.handoff.who ?? '',
          takenBy: b.handoff.takenBy ?? null,
        }
      : null,
    review: b.review
      ? {
          verdict: b.review.verdict ?? '',
          reason: b.review.reason ?? '',
          who: b.review.who ?? '',
          by: b.review.by ?? '',
          tree: b.review.tree ?? '',
        }
      : null,
    failRounds: b.failRounds ?? 0,
  }))
  const laptops = {}
  for (const person of Object.keys(map.laptops || {}).sort()) {
    const row = map.laptops[person] || {}
    laptops[person] = {
      branch: row.branch ?? '',
      behind: row.behind ?? 0,
      worktrees: row.worktrees ?? 0,
      merged: Array.isArray(row.merged) ? [...row.merged] : [],
      stray: row.stray ?? 0,
    }
  }
  return {
    boxes,
    links: (map.links || []).map(([a, b]) => [a, b]),
    slice: [...(map.slice || [])],
    open: map.open === true,
    idea: map.idea ?? '',
    needs: (map.needs || []).map((n) => ({ from: n.from ?? '', box: n.box ?? null, text: n.text ?? '', by: n.by ?? '' })),
    pings: (map.pings || []).map((p) => ({ to: p.to ?? '', from: p.from ?? '', box: p.box ?? null, text: p.text ?? '' })),
    laptops,
    reviews: (map.reviews || []).map((r) => ({
      box: r.box ?? '',
      verdict: r.verdict ?? '',
      reason: r.reason ?? '',
      who: r.who ?? '',
      by: r.by ?? '',
      tree: r.tree ?? '',
    })),
  }
}

async function sectionC(LiveShow, CHAPTERS, world) {
  console.log('\nC. Full playback')

  const FLAT = []
  for (const ch of CHAPTERS) for (const beat of ch.beats) FLAT.push(beat)
  const starts = []
  let acc = 0
  for (const ch of CHAPTERS) {
    starts.push(acc)
    acc += ch.beats.length
  }
  const sameProjection = (a, b) => deepEqual(stableProjection(a), stableProjection(b))

  // --- initial snapshot, join and full sequential playback ---
  console.log('  -- episode: initial snapshot, join and every beat')
  freshEnv()
  const show = new LiveShow()
  let snap = show.getSnapshot()
  assert(snap.joined === false, 'initial snapshot is not joined')
  assert(snap.viewer === 'You' || snap.viewer === '', 'initial viewer is the unnamed You')
  assert(snap.cursor === 0 && snap.started === false, 'initial snapshot sits at cursor 0')
  assert(snap.total === FLAT.length && snap.total >= 40, `snapshot.total equals the flat beat count (${snap.total} beats)`)
  assert(snap.ended === false && snap.playing === true, 'initial show is playing and not ended')
  assert(snap.chapterIndex === 0 && snap.act === 1, 'initial chapter is 0 and act is 1')
  assert(Array.isArray(snap.chapters) && snap.chapters.length >= 8, `show has at least 8 chapters (${snap.chapters.length})`)
  assert(snap.logCount === 0 && Array.isArray(snap.log) && snap.log.length === 0, 'initial feed is empty')
  assert(snap.cue === null, 'initial cue is null')
  assert(/join|name/i.test(snap.text), 'initial narration mentions joining or a name')

  const firstMe = await show.api.me()
  assert(firstMe.needsName === true && firstMe.person === '', 'first me() asks for a name')
  storage.set('hos-name', 'Sam')
  const joinMe = await show.api.me()
  assert(joinMe.needsName === false && joinMe.person === 'Sam', 'me() after saving the name joins as Sam')
  snap = show.getSnapshot()
  assert(snap.joined === true && snap.viewer === 'Sam', 'join marks the show joined with viewer Sam')
  assert(snap.cursor === 1 && snap.chapterIndex === 0 && snap.started === true, 'join fires beat 0 immediately')
  assert(snap.logCount >= 0, 'feed count is available after join')
  show.pause()
  assert(show.getSnapshot().playing === false, 'pause stops playback for manual stepping')

  const snapshots = {}
  const maps = {}
  maps[1] = await show.api.load()
  snapshots[1] = snap

  const seenCueKinds = new Set()
  let lastCueNonce = 0
  const observeCue = async (s) => {
    if (!s.cue) return
    if (s.cue.nonce === lastCueNonce) return
    lastCueNonce = s.cue.nonce
    seenCueKinds.add(s.cue.kind)
    if (s.cue.box) {
      const cur = await show.api.load()
      assert(cur.boxes.some((b) => b.id === s.cue.box), `cue ${s.cue.kind} names existing box ${s.cue.box}`)
    }
  }
  await observeCue(snapshots[1])

  let guard = 0
  while (!snap.ended && guard < 200) {
    guard += 1
    const before = snap.cursor
    show.next()
    snap = show.getSnapshot()
    assert(snap.cursor === before + 1, `next() advances the cursor from ${before} to ${before + 1}`)
    snapshots[snap.cursor] = snap
    maps[snap.cursor] = await show.api.load()
    assert(typeof snap.text === 'string' && snap.text.trim().length > 0, `beat ${snap.cursor} has narration text`)
    assert(/^\d{2}:\d{2}$/.test(snap.clock), `beat ${snap.cursor} has an HH:MM clock`)
    assert(snap.act >= 1 && snap.act <= snap.chapters.length, `beat ${snap.cursor} act is within the chapters`)
    await observeCue(snap)
  }
  assert(guard < 200 && snap.ended === true, 'stepping reaches the end within 200 beats')
  assert(snap.playing === false, 'playing is false at the end')
  assert(snap.cursor === snap.total && snap.cursor === FLAT.length, 'final cursor equals total')

  for (const kind of ['fit', 'dive', 'focus', 'needs']) {
    assert(seenCueKinds.has(kind), `playback emits a ${kind} cue`)
  }

  // --- final map ---
  console.log('  -- episode: final map state')
  const finalMap = await show.api.load()
  assert(sameProjection(finalMap, maps[FLAT.length]), 'final map matches the last recorded step')
  const solidIds = new Set(finalMap.boxes.filter((b) => b.status === 'solid').map((b) => b.id))
  for (const id of ['add-item', 'use-by-timers', 'cook-now', 'fridge-points']) {
    assert(solidIds.has(id), `final map: ${id} is solid`)
  }
  for (const id of ['add-input', 'add-photo', 'add-date', 'add-picks']) {
    assert(solidIds.has(id), `final map: ${id} leaf is solid`)
  }
  const ghostIds = new Set(finalMap.boxes.filter((b) => b.status === 'ghost').map((b) => b.id))
  for (const id of ['shopping', 'shared-list', 'auto-add', 'match-score', 'whos-cooking', 'score-check']) {
    assert(ghostIds.has(id), `final map: ${id} is still ghost`)
  }
  assert(finalMap.boxes.every((b) => !b.lock), 'final map: no box carries a lock')
  assert(Array.isArray(finalMap.needs) && finalMap.needs.length === 0, 'final map: Needs attention is empty')
  assert(finalMap.boxes.every((b) => b.quiet !== true), 'final map: no box is quiet')
  assert(finalMap.laptops && finalMap.laptops.Sam && finalMap.laptops.Sam.behind === 0, 'final map: Sam laptop is 0 behind main')
  assert(
    Array.isArray(finalMap.pings) && finalMap.pings.some((p) => p.from === 'Priya' && p.to === 'Sam' && p.box === 'cook-now'),
    'final map: Priya pinged Sam about cook-now',
  )
  assert(Array.isArray(finalMap.reviews) && finalMap.reviews.length >= 3, 'final map: at least 3 reviews are recorded')

  // --- final feed ---
  console.log('  -- episode: feed tones and commands')
  const log = snap.log
  assert(snap.logCount === log.length && snap.logCount >= 45, `final feed has at least 45 entries (${snap.logCount})`)
  const tones = new Set(log.map((e) => e.tone))
  for (const tone of ['claim', 'update', 'fail', 'pass', 'hold', 'merge', 'handoff', 'ping', 'done', 'trace', 'open', 'system']) {
    assert(tones.has(tone), `feed includes tone ${tone}`)
  }
  const cmds = log.map((e) => String(e.cmd ?? '')).join('\n')
  for (const prefix of [
    'hos claim ',
    'hos update ',
    'hos review ',
    'hos approve shopping',
    'hos handoff ',
    'hos ping ',
    'hos snapshot',
    'hos done ',
    'hos release shopping',
    'git pull',
  ]) {
    assert(cmds.includes(prefix), `feed commands include ${JSON.stringify(prefix)}`)
  }

  // --- chapters and script coverage ---
  console.log('  -- script: chapters, gaps and keyword coverage')
  assert(snap.chapters.length === CHAPTERS.length, 'snapshot chapters match CHAPTERS')
  let expectedStart = 0
  CHAPTERS.forEach((ch, i) => {
    assert(ch.beats.length >= 3, `chapter ${i} (${ch.id}) has at least 3 beats`)
    assert(
      typeof ch.id === 'string' && ch.id.length > 0 && typeof ch.title === 'string' && ch.title.length > 0 && typeof ch.feature === 'string' && ch.feature.length > 0 && typeof ch.release === 'string' && ch.release.length > 0,
      `chapter ${i} has id, title, feature and release`,
    )
    assert(snap.chapters[i].start === expectedStart, `chapter ${i} starts at beat ${expectedStart}`)
    assert(snap.chapters[i].count === ch.beats.length, `chapter ${i} count matches its beat count`)
    expectedStart += ch.beats.length
  })
  assert(expectedStart === snap.total, 'chapter counts sum to total beats')

  const scriptText = CHAPTERS.map((ch) => {
    const parts = [ch.id, ch.title, ch.feature, ch.release]
    for (const beat of ch.beats) {
      parts.push(String(beat.clock ?? ''), String(beat.feature ?? ''), String(beat.note ?? ''), String(beat.text ?? ''))
    }
    return parts.join(' ')
  }).join(' ')
  const keywords = [
    /join/i,
    /who.?s here/i,
    /share/i,
    /draw my map/i,
    /trace/i,
    /build slice/i,
    /open to team|open/i,
    /zoom|camera|dive/i,
    /cursor/i,
    /tape|amber|red/i,
    /hos update|percent/i,
    /push gate|pre-push/i,
    /red[- ]team/i,
    /snapshot/i,
    /hos done/i,
    /mark built/i,
    /100/,
    /quiet/i,
    /still working/i,
    /ping/i,
    /handoff/i,
    /continue prompt/i,
    /fuel/i,
    /dim/i,
    /behind[- ]main/i,
    /git pull/i,
    /copy anyway|warning/i,
    /hold/i,
    /approve/i,
    /release/i,
    /review prompt/i,
    /wrap|end/i,
  ]
  for (const re of keywords) {
    assert(re.test(scriptText), `script text covers ${re}`)
  }
  const gapSum = FLAT.reduce((sum, beat) => sum + (Number(beat.gap) || 0), 0)
  assert(gapSum >= 150 && gapSum <= 260, `sum of beat gaps is between 150 and 260 seconds (${gapSum})`)

  // --- chapter jumps rebuild the same map as sequential playback ---
  console.log('  -- playback: chapter jumps')
  for (let i = 0; i < CHAPTERS.length; i++) {
    show.jumpToChapter(i)
    const js = show.getSnapshot()
    assert(js.cursor === starts[i] + 1, `jumpToChapter(${i}) fires that chapter's first beat`)
    assert(js.chapterIndex === i, `jumpToChapter(${i}) sets chapterIndex to ${i}`)
    assert(js.act === i + 1, `jumpToChapter(${i}) sets act to ${i + 1}`)
    assert(js.ended === false, `jumpToChapter(${i}) is not ended`)
    show.pause()
    const jm = await show.api.load()
    assert(sameProjection(jm, maps[starts[i] + 1]), `jumpToChapter(${i}) rebuilds the same map as sequential playback`)
  }

  // --- navigation, restart, toggle ---
  console.log('  -- playback: navigation, restart and toggle')
  show.jumpToChapter(0)
  let ns = show.getSnapshot()
  assert(ns.cursor === 1 && ns.chapterIndex === 0, 'jumpToChapter(0) lands on cursor 1')
  show.pause()
  assert(pendingTimers().length === 0, 'pause clears any scheduled timer')
  show.next()
  ns = show.getSnapshot()
  assert(ns.cursor === 2, 'next() steps from cursor 1 to cursor 2')
  assert(pendingTimers().length === 0, 'next() while paused schedules no timer')
  assert(sameProjection(await show.api.load(), maps[2]), 'next() map matches the sequential map at cursor 2')
  show.prev()
  ns = show.getSnapshot()
  assert(ns.cursor === 1, 'prev() steps back to cursor 1')
  assert(sameProjection(await show.api.load(), maps[1]), 'prev() map matches the sequential map at cursor 1')
  show.prev()
  ns = show.getSnapshot()
  assert(ns.cursor === 0 && ns.started === false && ns.chapterIndex === 0, 'prev() from cursor 1 returns to the join state')
  assert(/join|name/i.test(ns.text), 'cursor 0 snapshot shows the join narration')
  assert(ns.ended === false, 'cursor 0 is not ended')
  show.prev()
  assert(show.getSnapshot().cursor === 0, 'prev() at cursor 0 is a no-op')
  show.next()
  ns = show.getSnapshot()
  assert(ns.cursor === 1, 'next() from cursor 0 fires beat 0')
  assert(sameProjection(await show.api.load(), maps[1]), 'next() from cursor 0 matches the sequential map at cursor 1')
  show.restart()
  ns = show.getSnapshot()
  assert(ns.playing === true && ns.cursor === 1, 'restart() plays from beat 0')
  assert(sameProjection(await show.api.load(), maps[1]), 'restart() map matches the sequential map at cursor 1')
  assert(pendingTimers().length === 1, 'restart() schedules exactly one pending beat timer')
  show.pause()
  assert(pendingTimers().length === 0 && show.getSnapshot().playing === false, 'pause() clears the restart timer')
  show.toggle()
  assert(show.getSnapshot().playing === true && pendingTimers().length === 1, 'toggle() from paused starts playing with one timer')
  show.toggle()
  assert(show.getSnapshot().playing === false && pendingTimers().length === 0, 'toggle() from playing pauses and clears the timer')

  // --- speed ---
  console.log('  -- playback: speed')
  show.play()
  assert(show.getSnapshot().playing === true && pendingTimers().length === 1, 'play() resumes and schedules one timer')
  show.setSpeed(2)
  ns = show.getSnapshot()
  assert(ns.speed === 2, 'setSpeed(2) updates snapshot.speed')
  let pend = pendingTimers()
  const expectedDelay2 = Math.max(120, (FLAT[ns.cursor].gap * 1000) / 2)
  assert(pend.length === 1 && Math.abs(pend[0].ms - expectedDelay2) < 1.5, `setSpeed(2) reschedules the next beat at ${expectedDelay2} ms`)
  const delayAt2x = pend[0].ms
  show.setSpeed(0)
  assert(show.getSnapshot().speed === 2, 'setSpeed(0) is ignored')
  pend = pendingTimers()
  assert(pend.length === 1 && pend[0].ms === delayAt2x, 'setSpeed(0) leaves the pending timer alone')
  show.setSpeed(-1)
  assert(show.getSnapshot().speed === 2, 'setSpeed(-1) is ignored')
  show.pause()
  show.dispose()

  // --- timer-driven playback ---
  console.log('  -- playback: beat timers')
  freshEnv()
  const show2 = new LiveShow()
  const f2 = await show2.api.me()
  assert(f2.needsName === true, 'show2 first me() still asks for a name')
  storage.set('hos-name', 'Sam')
  const j2 = await show2.api.me()
  assert(j2.needsName === false && j2.person === 'Sam', 'show2 joins after the name is stored')
  let s2 = show2.getSnapshot()
  assert(s2.joined === true && s2.cursor === 1, 'show2 join fires beat 0')
  let pt = pendingTimers()
  assert(pt.length === 1, 'show2 schedules exactly one timer after join')
  const delay1 = Math.max(120, (FLAT[1].gap * 1000) / 1)
  assert(pt[0].ms === delay1, `first beat timer is ${delay1} ms`)
  runTimer(pt[0])
  s2 = show2.getSnapshot()
  assert(s2.cursor === 2, 'running the beat timer advances cursor to 2')
  pt = pendingTimers()
  assert(pt.length === 1, 'the following beat timer is scheduled')
  const delay2 = Math.max(120, (FLAT[2].gap * 1000) / 1)
  assert(pt[0].ms === delay2, `second beat timer is ${delay2} ms`)
  show2.pause()
  assert(pendingTimers().length === 0 && show2.getSnapshot().playing === false, 'pause() clears the pending beat timer')
  show2.play()
  assert(pendingTimers().length === 1 && show2.getSnapshot().playing === true, 'play() schedules one beat timer again')
  let notifyCount = 0
  show2.subscribe(() => {
    notifyCount += 1
  })
  show2.dispose()
  assert(pendingTimers().length === 0, 'dispose() clears pending timers')
  show2.pause()
  show2.play()
  show2.dispose()
  assert(notifyCount === 0, 'dispose() dropped subscribers so pause/play never notify them')
  assert(pendingTimers().length === 0, 'second dispose() is safe and leaves no timer')

  // --- focusBox ---
  console.log('  -- playback: focusBox')
  freshEnv()
  const showF = new LiveShow()
  const fm = await showF.api.load()
  assert(fm.boxes.some((b) => b.id === 'cook-now'), "fake map starts with box 'cook-now'")
  const fc0 = showF.getSnapshot().cue
  const baseNonce = fc0 ? fc0.nonce : 0
  const revBefore = fm.revision
  showF.focusBox('cook-now')
  const fs = showF.getSnapshot()
  assert(!!fs.cue && fs.cue.kind === 'focus' && fs.cue.box === 'cook-now', "focusBox emits a focus cue for 'cook-now'")
  assert(typeof fs.cue.nonce === 'number' && fs.cue.nonce > baseNonce, 'focusBox uses a fresh nonce')
  const cueAfter = JSON.stringify(fs.cue)
  showF.focusBox('nope')
  assert(JSON.stringify(showF.getSnapshot().cue) === cueAfter, 'focusBox on a missing box leaves the cue unchanged')
  assert((await showF.api.load()).revision === revBefore, 'focusBox does not change the map revision')
  showF.dispose()

  // --- watch ---
  console.log('  -- playback: api.watch')
  freshEnv()
  const show3 = new LiveShow()
  const watchMaps = []
  const watchStatuses = []
  const watchPeople = []
  const stopWatch = show3.api.watch({
    onMap: (m) => watchMaps.push(m),
    onStatus: (st) => watchStatuses.push(st),
    onPeople: (info) => watchPeople.push(info),
  })
  for (const t of pendingTimers().filter((x) => x.ms === 0)) runTimer(t)
  assert(watchMaps.length >= 1, 'watch emits at least one initial map')
  assert(watchStatuses.includes('live'), "watch emits status 'live'")
  assert(watchPeople.length >= 1, 'watch emits people info')
  const watchedNames = watchPeople.flatMap((info) => (info.people || []).map((p) => p.name))
  assert(watchedNames.includes('Priya') && watchedNames.includes('Lee'), 'watched people list includes Priya and Lee')
  stopWatch()
  const mapCountAfterStop = watchMaps.length
  const statusCountAfterStop = watchStatuses.length
  const peopleCountAfterStop = watchPeople.length
  show3.next()
  assert(
    watchMaps.length === mapCountAfterStop && watchStatuses.length === statusCountAfterStop && watchPeople.length === peopleCountAfterStop,
    'stop() prevents further watch callbacks',
  )
  show3.dispose()

  // --- undo/redo and viewer ops ---
  console.log('  -- playback: viewer ops, history and restore')
  freshEnv()
  const show4 = new LiveShow()
  const f4 = await show4.api.me()
  assert(f4.needsName === true && f4.person === '', 'show4 first me() asks for a name')
  storage.set('hos-name', 'Sam')
  const j4 = await show4.api.me()
  assert(j4.needsName === false && j4.person === 'Sam', 'show4 joins as Sam')
  show4.pause()
  const startLogCount = show4.getSnapshot().logCount
  const rev0 = (await show4.api.load()).revision
  const opened4 = await show4.api.send({ op: 'open' })
  assert(opened4.open === true && opened4.revision > rev0, 'open op opens the map and records a revision')
  const entries4 = await show4.api.history()
  assert(Array.isArray(entries4) && entries4.length >= 2, 'history lists the open revision and earlier entries')
  assert(entries4[0].revision === opened4.revision, 'history is newest first')
  assert(entries4.every((e, i) => i === 0 || entries4[i - 1].revision > e.revision), 'history revisions strictly descend')
  const added4 = await show4.api.send({ op: 'add', parent: 'fridge', title: 'Mystery box', x: 0, y: 0 })
  const boxAdd = added4.boxes.find((b) => b.title === 'Mystery box')
  assert(!!boxAdd && boxAdd.status === 'ghost', 'add op creates a ghost Mystery box')
  const newBoxId = boxAdd.id
  const revAdd = added4.revision
  const oldRestore = await show4.api.send({ op: 'restore', revision: entries4[1].revision })
  assert(!oldRestore.boxes.some((b) => b.id === newBoxId || b.title === 'Mystery box'), 'restore to the previous entry removes the added box')
  assert(oldRestore.revision > revAdd, 'restore records a newer revision')
  assert(oldRestore.open === false, 'restore brings back the earlier closed map')
  const newRestore = await show4.api.send({ op: 'restore', revision: revAdd })
  const boxBack = newRestore.boxes.find((b) => b.id === newBoxId)
  assert(!!boxBack && boxBack.title === 'Mystery box', 'restore to revAdd brings the added box back')
  const claimed4 = await show4.api.send({ op: 'claim', id: newBoxId, who: 'Sam' })
  const cbox = claimed4.boxes.find((b) => b.id === newBoxId)
  assert(cbox.owner === 'Sam' && cbox.by === 'Sam' && cbox.status === 'building' && cbox.lock === 'red', 'viewer claim sets owner, by, building and red lock')
  const edited4 = await show4.api.send({ op: 'edit', id: newBoxId, title: 'Mystery box 2' })
  const ebox = edited4.boxes.find((b) => b.id === newBoxId)
  assert(ebox.title === 'Mystery box 2', 'viewer edit changes the title')
  const flagged4 = await show4.api.send({ op: 'flag', id: newBoxId, who: 'Sam', text: 'check this' })
  const need4 = flagged4.needs.find((n) => n.text === 'check this')
  assert(!!need4 && need4.box === newBoxId && need4.from === 'Sam', 'viewer flag adds a need from who')
  const needId = need4.id
  const resolved4 = await show4.api.send({ op: 'resolve', id: needId, solid: false })
  assert(!resolved4.needs.some((n) => n.id === needId), 'viewer resolve removes the need')
  assert(resolved4.boxes.find((b) => b.id === newBoxId).status === 'building', 'resolve with solid false keeps the box building')
  const deleted4 = await show4.api.send({ op: 'delete', id: newBoxId })
  assert(!deleted4.boxes.some((b) => b.id === newBoxId), 'viewer delete removes the box')
  const beforeUnknown = await show4.api.load()
  let unknownMap = null
  let unknownRejected = false
  try {
    unknownMap = await show4.api.send({ op: 'not-a-real-op' })
  } catch {
    unknownRejected = true
  }
  assert(!unknownRejected && !!unknownMap, 'unknown op resolves without rejecting')
  assert(deepEqual(unknownMap.boxes.map((b) => b.id), beforeUnknown.boxes.map((b) => b.id)), 'unknown op leaves the map boxes unchanged')
  assert(show4.getSnapshot().logCount > startLogCount, 'viewer ops add entries to the feed')
  show4.dispose()

  // --- rename migration ---
  console.log('  -- playback: rename migration')
  freshEnv()
  const show5 = new LiveShow()
  await show5.api.me()
  storage.set('hos-name', 'Sam')
  const j5 = await show5.api.me()
  assert(j5.needsName === false && j5.person === 'Sam', 'show5 joins as Sam')
  show5.pause()
  let steps5 = 0
  while (!show5.getSnapshot().ended && steps5 < 200) {
    show5.next()
    steps5 += 1
  }
  assert(show5.getSnapshot().ended === true, 'show5 steps through to the end')
  const mapEnd = await show5.api.load()
  assert(Array.isArray(mapEnd.pings) && mapEnd.pings.length >= 1 && mapEnd.pings[0].to === 'Sam', 'scripted ping is addressed to Sam')
  assert(!!mapEnd.laptops && !!mapEnd.laptops.Sam, 'scripted laptop row exists for Sam')
  assert(mapEnd.boxes.find((b) => b.id === 'add-item').by === 'Sam', 'add-item is credited to Sam')
  storage.set('hos-name', 'Sammy')
  const me2 = await show5.api.me()
  assert(me2.person === 'Sammy' && me2.needsName === false, 'me() adopts the renamed person Sammy')
  assert(Array.isArray(me2.people) && me2.people.includes('Sammy') && !me2.people.includes('Sam'), 'people list shows Sammy and not Sam')
  const map2 = await show5.api.load()
  assert(!!map2.laptops && !!map2.laptops.Sammy && map2.laptops.Sam === undefined, 'laptop row migrates from Sam to Sammy')
  assert(Array.isArray(map2.pings) && map2.pings.length >= 1 && map2.pings.every((p) => p.to === 'Sammy'), 'pings migrate to Sammy')
  assert(map2.boxes.find((b) => b.id === 'add-item').by === 'Sammy', 'add-item by migrates to Sammy')
  assert(show5.getSnapshot().viewer === 'Sammy', 'snapshot viewer follows the rename')
  show5.dispose()

  // --- join guard / StrictMode ---
  console.log('  -- playback: join guard and StrictMode')
  freshEnv()
  const showA = new LiveShow()
  const [a1, a2] = await Promise.all([showA.api.me(), showA.api.me()])
  assert(a1.needsName === true && a2.needsName === true, 'two immediate me() calls before a name both ask to join')
  storage.set('hos-name', 'Sam')
  const a3 = await showA.api.me()
  assert(a3.needsName === false && a3.person === 'Sam', 'storing a name then calling me() joins as Sam')
  assert(showA.getSnapshot().joined === true && showA.getSnapshot().cursor === 1, 'showA joined on the stored-name call')
  showA.dispose()

  freshEnv('Alex')
  const showB = new LiveShow()
  const [b1, b2] = await Promise.all([showB.api.me(), showB.api.me()])
  assert(b1.needsName === true && b1.person === '', 'fresh show with a stored name still asks first')
  assert(b2.needsName === true && b2.person === '', 'immediate second me() stays unjoined (StrictMode guard)')
  await new Promise((resolve) => setTimeout(resolve, 350))
  const b3 = await showB.api.me()
  assert(b3.needsName === false && b3.person === 'Alex', 'after the guard window me() joins with the stored name Alex')
  assert(showB.getSnapshot().joined === true && showB.getSnapshot().viewer === 'Alex', 'showB joined with viewer Alex')
  showB.pause()
  showB.dispose()
}

// =====================================================================================
// D. Run
// =====================================================================================

async function main() {
  sectionA()

  const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href)
  const world = await load('web/src/live/world.ts')
  const model = await load('web/src/live/model.ts')
  sectionB(world, model)

  const engine = await load('web/src/live/engine.ts')
  const script = await load('web/src/live/script.ts')
  await sectionC(engine.LiveShow, script.CHAPTERS, world)

  console.log(`\n${checks} checks passed`)
}

main()
  .then(() => {
    process.exit(0)
  })
  .catch((err) => {
    console.error(err && err.stack ? err.stack : err)
    process.exit(1)
  })
