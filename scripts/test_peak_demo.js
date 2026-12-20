// Plain-node checks for the Peak hour demo moment (task peak-demo):
// static wiring, the frozen Fridge Raid API snapshot, war-room logic on the
// fake map, behaviors with resolved and ghost pills, live watch updates and
// every send operation (including Undo/Redo restore). No dependencies.
// Run with: node scripts/test_peak_demo.js
'use strict'

const fs = require('fs')
const path = require('path')
const { pathToFileURL } = require('url')

const ROOT = path.resolve(__dirname, '..')
// Frozen wall clock handed to createPeakApi: 22:14 on the demo evening.
const T = Date.parse('2026-12-19T22:14:00.000Z')

let checks = 0
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`)
  checks += 1
  console.log(`  ok - ${msg}`)
}

function readFile(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8')
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function waitFor(predicate, timeoutMs = 350) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return true
    await sleep(8)
  }
  return predicate()
}

/** Same slug rule tools/ownership.js uses for box folder names. */
function slugify(v) {
  return String(v ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'box'
}

/** Local mirror of tools/ownership.js pathsFor: nested box folder paths. */
function boxRefsOf(map) {
  const boxes = Array.isArray(map.boxes) ? map.boxes : []
  const byId = new Map(boxes.map((b) => [b.id, b]))
  const memo = new Map()
  const pathOf = (b, seen = new Set()) => {
    if (!b) return ''
    if (memo.has(b.id)) return memo.get(b.id)
    if (seen.has(b.id)) return slugify(b.title)
    seen.add(b.id)
    const parent = b.parent && b.parent !== b.id ? byId.get(b.parent) : null
    const p = parent ? `${pathOf(parent, seen)}/${slugify(b.title)}` : slugify(b.title)
    memo.set(b.id, p)
    return p
  }
  return boxes.map((b) => ({
    id: b.id,
    parent: b.parent ?? null,
    title: b.title,
    path: pathOf(b),
    note: b.note ?? '',
    status: b.status,
    owner: b.owner ?? '',
    ...(Array.isArray(b.files) && b.files.length ? { files: [...b.files] } : {}),
  }))
}

/** Two non-empty update lines, a numeric percent, who and at. */
function liveShapeOk(live) {
  return (
    !!live &&
    typeof live === 'object' &&
    Array.isArray(live.lines) &&
    live.lines.length >= 2 &&
    typeof live.lines[0] === 'string' &&
    live.lines[0].trim().length > 0 &&
    typeof live.lines[1] === 'string' &&
    live.lines[1].trim().length > 0 &&
    typeof live.pct === 'number' &&
    Number.isFinite(live.pct) &&
    typeof live.who === 'string' &&
    live.who.trim().length > 0 &&
    typeof live.at === 'string' &&
    live.at.trim().length > 0
  )
}

const boxOf = (map, id) => (map.boxes || []).find((b) => b.id === id)

// =====================================================================================
// A. Static wiring checks
// =====================================================================================

function sectionStatic() {
  console.log('\nA. Static wiring checks')

  for (const rel of [
    'web/src/peak/api.ts',
    'web/src/map/warRoom.ts',
    'web/src/behaviors/parse.ts',
    'web/src/map/Map.tsx',
    'web/src/index.css',
  ]) {
    assert(fs.existsSync(path.join(ROOT, rel)), `${rel} exists`)
  }

  const peakSrc = readFile('web/src/peak/api.ts')
  for (const needle of ['createPeakApi', 'PEAK_META', 'Fridge']) {
    assert(peakSrc.includes(needle), `web/src/peak/api.ts contains ${JSON.stringify(needle)}`)
  }
  for (const banned of ['fetch(', 'XMLHttpRequest', 'EventSource =', 'localStorage', 'WebSocket']) {
    assert(!peakSrc.includes(banned), `web/src/peak/api.ts never touches ${JSON.stringify(banned)}`)
  }

  const mapSrc = readFile('web/src/map/Map.tsx')
  const mapNeedles = [
    'createPeakApi',
    'PEAK_META',
    'data-testid="demo-toggle"',
    'data-testid="demo-banner"',
    'data-testid="demo-exit"',
    'Exit demo',
    'Demo moment',
    'data-demo-moment',
    'apiProp',
  ]
  for (const needle of mapNeedles) {
    assert(mapSrc.includes(needle), `web/src/map/Map.tsx contains ${JSON.stringify(needle)}`)
  }
  assert(/demoOn|demoMoment|peakApi/.test(mapSrc), 'Map.tsx tracks the demo state (demoOn, demoMoment or peakApi)')
  assert((mapSrc.match(/Demo moment/g) || []).length >= 1, 'Map.tsx offers the Demo moment control or help text')

  const css = readFile('web/src/index.css')
  assert(/demo-moment|demo-banner|demo-toggle/.test(css), 'web/src/index.css styles the demo strip or toggle')
}

// =====================================================================================
// B. Module loading and PEAK_META
// =====================================================================================

function sectionMeta(peak, war) {
  console.log('\nB. Peak module, metadata and war-room helpers')

  assert(typeof peak.createPeakApi === 'function', 'peak/api.ts exports createPeakApi')
  const meta = peak.PEAK_META
  assert(!!meta && typeof meta === 'object', 'PEAK_META is exported as an object')
  assert(typeof meta.clock === 'string' && meta.clock.trim().length > 0, 'PEAK_META.clock is a truthy clock string')
  assert(typeof meta.scene === 'string' && /hour|peak/i.test(meta.scene), 'PEAK_META.scene names the hour or peak')
  assert(
    typeof meta.notice === 'string' && /fake data/i.test(meta.notice) && /nothing (is )?saved|not saved|never saved/i.test(meta.notice),
    'PEAK_META.notice says fake data and nothing saved',
  )
  assert(meta.viewer === 'Sam', "PEAK_META.viewer defaults to 'Sam'")

  for (const fn of ['claimDisplay', 'agentSeeds', 'viewerLaptop', 'behindCount', 'lockOf']) {
    assert(typeof war[fn] === 'function', `warRoom.ts exports ${fn}`)
  }
  assert(war.lockOf('red') === 'red' && war.lockOf('amber') === 'amber', 'lockOf keeps red and amber')
  assert(war.lockOf('green') === undefined && war.lockOf(undefined) === undefined, 'lockOf ignores unknown lock values')
}

// =====================================================================================
// C. Loaded snapshot: idea, open, slice, boxes, locks, claims, history, laptops
// =====================================================================================

async function sectionLoad(peak, war) {
  console.log('\nC. Loaded peak snapshot')

  const api = peak.createPeakApi({ now: T, viewer: 'Sam' })
  for (const fn of ['load', 'send', 'watch', 'people', 'history', 'behaviors', 'me']) {
    assert(typeof api[fn] === 'function', `peak api implements ${fn}()`)
  }

  const map = await api.load()
  assert(!!map && typeof map === 'object', 'load() resolves a map object')
  assert(typeof map.idea === 'string' && /\bfridge\b/i.test(map.idea), 'Fridge Raid idea is shown')
  assert(/leftover/i.test(map.idea) || /shared\s+fridge/i.test(map.idea), 'idea mentions a shared fridge or leftovers')
  assert(map.open === true, 'map is open to the team')

  assert(Array.isArray(map.slice) && map.slice.length >= 6, `slice is traced with at least 6 ids (${map.slice?.length})`)
  assert(Array.isArray(map.boxes) && map.boxes.length > 0, 'map carries boxes')
  for (const id of ['cook-now', 'use-by-timers', 'add-item']) {
    assert(map.slice.includes(id), `slice includes ${id}`)
    assert(!!boxOf(map, id), `slice box ${id} exists in boxes`)
  }

  const ids = map.boxes.map((b) => b.id)
  assert(ids.every((id) => typeof id === 'string' && id.length > 0), 'every box has an id')
  assert(new Set(ids).size === ids.length, 'box ids are unique')
  assert(
    map.boxes.every(
      (b) =>
        (b.parent === null || typeof b.parent === 'string') &&
        typeof b.title === 'string' &&
        b.title.trim().length > 0 &&
        ['ghost', 'building', 'solid'].includes(b.status),
    ),
    'every box has parent, title and a valid status',
  )

  const byStatus = (s) => map.boxes.filter((b) => b.status === s).length
  assert(byStatus('solid') >= 3, `at least 3 boxes are solid (${byStatus('solid')})`)
  assert(byStatus('building') >= 6, `at least 6 boxes are building (${byStatus('building')})`)
  assert(byStatus('ghost') >= 3, `several boxes are ghost (${byStatus('ghost')})`)

  const reds = map.boxes.filter((b) => war.lockOf(b.lock) === 'red').length
  const ambers = map.boxes.filter((b) => war.lockOf(b.lock) === 'amber').length
  assert(reds >= 2, `at least 2 boxes carry a red lock (${reds})`)
  assert(ambers >= 1, `at least 1 box carries an amber lock (${ambers})`)

  const agentClaims = map.boxes.filter(
    (b) =>
      typeof b.owner === 'string' &&
      b.owner.trim().length > 0 &&
      b.owner.trim().toLowerCase() !== String(b.by ?? '').trim().toLowerCase(),
  )
  const liveAgents = agentClaims.filter((b) => liveShapeOk(b.live))
  assert(agentClaims.length >= 4, `at least 4 boxes are claimed by an agent label (${agentClaims.length})`)
  assert(liveAgents.length >= 3, `at least 3 agent boxes carry a two-line live status (${liveAgents.length})`)
  assert(
    liveAgents.every((b) => b.live.who.trim().length > 0),
    'live status boxes name the agent in live.who',
  )

  const allIds = map.boxes.map((b) => b.id)
  const seeds = war.agentSeeds(map.boxes, allIds)
  assert(Array.isArray(seeds) && seeds.length >= 3, `agentSeeds finds at least 3 agent cursors (${seeds.length})`)
  assert(
    seeds.filter((s) => typeof s.status === 'string' && s.status.trim().length > 0).length >= 3,
    'at least 3 agent cursors carry a status pill',
  )
  assert(new Set(seeds.map((s) => s.key)).size === seeds.length, 'agent cursors keep one identity per agent')

  const hist = await api.history()
  assert(Array.isArray(hist) && hist.length >= 6, `history has at least 6 seeded entries (${hist?.length})`)
  assert(hist.every((e) => Number.isFinite(e.revision)), 'every history entry has a numeric revision')
  assert(
    hist.every((e, i) => i === 0 || hist[i - 1].revision > e.revision),
    'history is newest first with strictly decreasing revisions',
  )
  assert(typeof map.revision === 'number' && Number.isFinite(map.revision), 'map has a numeric revision')
  assert(hist[0].revision === map.revision, 'newest history revision matches map.revision')
  assert(map.revision >= hist.length, 'map.revision is at least the number of seeded history entries')

  assert(!!map.laptops && typeof map.laptops === 'object', 'map has laptop snapshots')
  const laptop = map.laptops.Sam
  assert(!!laptop, "laptops has a row for viewer 'Sam'")
  assert(typeof laptop.behind === 'number' && laptop.behind >= 2, `Sam's laptop is at least 2 behind main (${laptop?.behind})`)
  const vl = war.viewerLaptop(map.laptops, 'Sam')
  assert(!!vl && war.behindCount(vl) >= 2, 'viewerLaptop + behindCount report at least 2 behind for Sam')
  const vlLower = war.viewerLaptop(map.laptops, 'sam')
  assert(!!vlLower && war.behindCount(vlLower) === war.behindCount(vl), 'viewerLaptop matches the viewer name calmly')
  assert(typeof laptop.at === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(laptop.at), "Sam's laptop has an ISO timestamp")
  const laptopAt = Date.parse(laptop.at)
  assert(
    Number.isFinite(laptopAt) && Math.abs(laptopAt - T) <= 15 * 60_000,
    "Sam's laptop timestamp is frozen around the provided now",
  )
}

// =====================================================================================
// D. Specific scene invariants
// =====================================================================================

async function sectionScene(peak, war) {
  console.log('\nD. Scene invariants')

  const api = peak.createPeakApi({ now: T, viewer: 'Sam' })
  const map = await api.load()
  const display = war.claimDisplay(map.boxes)

  // --- add-date: failed review, red lock, live Sam-Claude claim ---
  const addDate = boxOf(map, 'add-date')
  assert(!!addDate, 'add-date box exists')
  assert(
    typeof addDate.owner === 'string' &&
      addDate.owner.toLowerCase().includes('sam') &&
      addDate.owner.toLowerCase().includes('-claude'),
    `add-date owner is a Sam-Claude agent (${addDate.owner})`,
  )
  assert(String(addDate.by ?? '').toLowerCase() === 'sam', "add-date by is the person 'Sam'")
  assert(war.lockOf(addDate.lock) === 'red', 'add-date carries a red lock')
  assert(liveShapeOk(addDate.live), 'add-date has two live lines and a numeric pct')
  assert(!!addDate.review && addDate.review.verdict === 'fail', 'add-date mirrors a failed review')
  assert(
    Array.isArray(map.reviews) && map.reviews.some((r) => r.box === 'add-date' && r.verdict === 'fail'),
    'map.reviews records the fail for add-date',
  )

  // --- use-by-timers: amber review hold ---
  const ubt = boxOf(map, 'use-by-timers')
  assert(!!ubt, 'use-by-timers box exists')
  assert(
    ubt.owner === 'Priya-Claude-2' || (typeof ubt.owner === 'string' && /priya/i.test(ubt.owner)),
    `use-by-timers is owned by Priya's agent (${ubt.owner})`,
  )
  assert(war.lockOf(ubt.lock) === 'amber', 'use-by-timers carries an amber lock')
  assert(liveShapeOk(ubt.live), 'use-by-timers has a live status')
  assert(!!ubt.review && ubt.review.verdict === 'hold', 'use-by-timers mirrors a hold review')
  assert(
    Array.isArray(map.reviews) && map.reviews.some((r) => r.box === 'use-by-timers' && r.verdict === 'hold'),
    'map.reviews records the hold for use-by-timers',
  )
  assert(
    Array.isArray(map.reviews) &&
      map.reviews.some((r) => r.verdict === 'fail') &&
      map.reviews.some((r) => r.verdict === 'hold'),
    'reviews include at least one fail and one hold verdict',
  )
  const holdNeed = map.needs.find(
    (n) =>
      String(n.text ?? '').startsWith('Review hold on') &&
      /use[- ]by[- ]timers/i.test(String(n.text ?? '')) &&
      n.box === 'use-by-timers',
  )
  assert(!!holdNeed, "needs has a 'Review hold on' item for Use-by timers pointing at use-by-timers")

  // --- recipes: claimed parent dims its children ---
  const recipes = boxOf(map, 'recipes')
  assert(!!recipes, 'recipes box exists')
  assert(typeof recipes.owner === 'string' && /lee/i.test(recipes.owner), `recipes is owned by Lee's agent (${recipes.owner})`)
  assert(war.lockOf(recipes.lock) === 'red', 'recipes carries a red lock')
  const recipeChildren = map.boxes.filter((b) => b.parent === 'recipes').map((b) => b.id)
  assert(
    recipeChildren.includes('cook-now') && recipeChildren.includes('match-score'),
    'recipes has cook-now and match-score children',
  )
  const dRecipes = display.get('recipes')
  assert(!!dRecipes && dRecipes.dimmed === false && dRecipes.tape === 'red', 'recipes itself wears red tape and is not dimmed')
  for (const id of ['cook-now', 'match-score']) {
    const d = display.get(id)
    assert(!!d && d.dimmed === true && d.tape === undefined, `${id} dims with no tape under its claimed parent`)
  }

  // --- whos-cooking: quiet claim with a future release and dimmed children ---
  const wc = boxOf(map, 'whos-cooking')
  assert(!!wc, 'whos-cooking box exists')
  assert(wc.quiet === true, 'whos-cooking is marked quiet')
  assert(typeof wc.owner === 'string' && wc.owner.trim().length > 0, 'whos-cooking has an owner')
  assert(
    wc.owner.trim().toLowerCase() !== String(wc.by ?? '').trim().toLowerCase(),
    'quiet whos-cooking counts as an agent claim (owner differs from by)',
  )
  const releaseAt = typeof wc.releaseAt === 'string' ? Date.parse(wc.releaseAt) : NaN
  assert(
    typeof wc.releaseAt === 'string' && Number.isFinite(releaseAt) && releaseAt > T,
    'whos-cooking releaseAt is a valid future ISO relative to now',
  )
  assert(war.lockOf(wc.lock) === 'red', 'quiet whos-cooking still carries a red lock')
  const wcKids = map.boxes.filter((b) => b.parent === 'whos-cooking')
  assert(wcKids.length >= 1, 'whos-cooking has child boxes')
  assert(
    wcKids.every((b) => {
      const d = display.get(b.id)
      return !!d && d.dimmed === true && d.tape === undefined
    }),
    'child leaves of the quiet claimed whos-cooking dim',
  )

  // --- shared-list: handoff note and freed owner ---
  const sharedList = boxOf(map, 'shared-list')
  assert(!!sharedList, 'shared-list box exists')
  const handoff = sharedList.handoff
  assert(!!handoff && !!handoff.note && typeof handoff.note === 'object', 'shared-list has a handoff note')
  for (const field of ['done', 'next', 'gotchas']) {
    assert(
      typeof handoff.note[field] === 'string' && handoff.note[field].trim().length > 0,
      `shared-list handoff note.${field} is filled in`,
    )
  }
  for (const field of ['branch', 'commit', 'who']) {
    assert(typeof handoff[field] === 'string' && handoff[field].trim().length > 0, `shared-list handoff ${field} is filled in`)
  }
  assert(!sharedList.owner || sharedList.owner === '', 'handed-off shared-list has no owner')

  // --- needs: check-it, review hold and a plain item ---
  assert(Array.isArray(map.needs), 'map.needs is an array')
  assert(map.needs.length >= 3, `needs has at least 3 entries (${map.needs.length})`)
  assert(
    map.needs.every((n) => typeof n.id === 'string' && n.id.length > 0 && typeof n.text === 'string' && n.text.trim().length > 0),
    'every need has an id and text',
  )
  const finishedNeeds = map.needs.filter((n) => /^finished\s+"/.test(String(n.text ?? '')))
  assert(finishedNeeds.length >= 1, "needs includes a 'finished \"...\"' check-it item")
  assert(
    finishedNeeds.some((n) => typeof n.box === 'string' && n.box.length > 0 && !!boxOf(map, n.box)),
    'the check-it need points at a real box',
  )
  assert(!!holdNeed, 'the review hold need is present in needs')
  const plainNeeds = map.needs.filter((n) => {
    const text = String(n.text ?? '').trim()
    return (
      text.length > 0 &&
      !/^finished\s+"/.test(text) &&
      !text.startsWith('Review hold on') &&
      !text.startsWith('Review failed twice')
    )
  })
  assert(plainNeeds.length >= 1, 'needs includes a plain question or other non-hold, non-finished item')

  // --- pings ---
  assert(Array.isArray(map.pings) && map.pings.length >= 1, 'map.pings has at least one ping')
  assert(
    map.pings.every((p) => typeof p.id === 'string' && p.id.length > 0),
    'every ping has an id',
  )
  const viewerPing = map.pings.find(
    (p) => String(p.to ?? '').toLowerCase() === 'sam' && String(p.from ?? '').toLowerCase() === 'priya',
  )
  assert(!!viewerPing, 'a ping is addressed to Sam from Priya')
  assert(typeof viewerPing.text === 'string' && viewerPing.text.trim().length > 0, 'the ping to Sam has text')
  assert(
    typeof viewerPing.box === 'string' && viewerPing.box.length > 0 && !!boxOf(map, viewerPing.box),
    'the ping to Sam points at a real box',
  )
}

// =====================================================================================
// E. me() and people()
// =====================================================================================

async function sectionPeople(peak) {
  console.log('\nE. me() and people()')

  const api = peak.createPeakApi({ now: T, viewer: 'Sam' })
  const me = await api.me()
  assert(me.person === 'Sam', "me() reports person 'Sam'")
  assert(Array.isArray(me.people), 'me() lists people')
  for (const name of ['Sam', 'Priya', 'Lee']) {
    assert(me.people.includes(name), `me().people includes ${name}`)
  }
  assert(!me.needsName, 'me().needsName is falsy for the demo')
  assert(!me.local, 'me().local is falsy for the demo')

  const meQ = await peak.createPeakApi({ now: T, viewer: 'Q' }).me()
  assert(meQ.person === 'Q', "createPeakApi({ viewer: 'Q' }).me() reports person Q")
  const meDefault = await peak.createPeakApi({ now: T }).me()
  assert(meDefault.person === 'Sam', "default viewer is 'Sam'")

  const info = await api.people()
  assert(!!info && Array.isArray(info.people), 'people() resolves a people list')
  const names = info.people.map((p) => p.name)
  for (const name of ['Sam', 'Priya', 'Lee']) {
    assert(names.includes(name), `people() includes ${name}`)
  }
  assert(String(names[0] ?? '').toLowerCase() === 'sam', 'viewer Sam is listed first in people()')
  for (const name of ['Sam', 'Priya', 'Lee']) {
    const p = info.people.find((x) => x.name === name)
    assert(!!p && p.online === true, `${name} is online in people()`)
    assert(typeof p.devices === 'number' && p.devices >= 1, `${name} has at least one device`)
    assert(
      p.lastSeen !== null && p.lastSeen !== undefined && (typeof p.lastSeen === 'number' || String(p.lastSeen).trim().length > 0),
      `${name} has a lastSeen value`,
    )
    assert(typeof p.claimed === 'number' && Number.isFinite(p.claimed) && p.claimed >= 0, `${name}'s claimed count is a number`)
  }
  assert(info.people.every((p) => typeof p.name === 'string' && p.name.trim().length > 0), 'every person has a name')
  assert(info.people.some((p) => p.claimed >= 1), 'some claimed counts are present and positive')
}

// =====================================================================================
// F. Behaviors and deep clones
// =====================================================================================

async function sectionBehaviors(peak, parse) {
  console.log('\nF. Behaviors and deep clones')

  assert(typeof parse.renderBehavior === 'function', 'behaviors/parse.ts exports renderBehavior')
  const api = peak.createPeakApi({ now: T, viewer: 'Sam' })
  const map = await api.load()
  const behaviors = await api.behaviors()
  assert(Array.isArray(behaviors) && behaviors.length >= 3, `behaviors() returns at least 3 records (${behaviors?.length})`)
  for (const r of behaviors) {
    assert(
      !!r &&
        typeof r.name === 'string' &&
        r.name.trim().length > 0 &&
        typeof r.title === 'string' &&
        r.title.trim().length > 0 &&
        typeof r.text === 'string' &&
        r.text.trim().length > 0,
      `behavior ${JSON.stringify(r && r.name)} has name, title and text`,
    )
  }
  const names = behaviors.map((r) => r.name)
  assert(new Set(names).size === names.length, 'behavior names are unique')
  assert(names.every((n) => /^[a-z0-9][a-z0-9-]*$/.test(n)), 'behavior names are slug-shaped')
  assert(behaviors.some((r) => /@[A-Za-z0-9_/-]/.test(r.text)), 'behavior text includes @ references')

  const boxes = boxRefsOf(map)
  assert(boxes.length === map.boxes.length, 'boxRefs built for every box')
  const parsedList = behaviors.map((r) => parse.renderBehavior(r, boxes))
  assert(
    parsedList.every((p) => !!p && Array.isArray(p.refs) && Array.isArray(p.parts) && Array.isArray(p.lines)),
    'renderBehavior returns refs, parts and lines for every behavior',
  )

  const resolvedIds = new Set()
  let ghostRefs = 0
  let ghostParts = 0
  for (const parsed of parsedList) {
    for (const ref of parsed.refs) {
      if (ref.kind === 'box' && typeof ref.boxId === 'string') {
        resolvedIds.add(ref.boxId)
      } else if (ref.kind === 'ghost') {
        ghostRefs += 1
        assert(
          !!ref.ghost &&
            typeof ref.ghost.title === 'string' &&
            ref.ghost.title.trim().length > 0 &&
            (ref.ghost.parent === null || typeof ref.ghost.parent === 'string'),
          `ghost ref ${ref.raw} carries a created ghost target`,
        )
      }
    }
    for (const part of parsed.parts) if (part.kind === 'ghost') ghostParts += 1
  }
  assert(resolvedIds.size >= 4, `behaviors resolve at least 4 distinct box refs (${resolvedIds.size})`)
  assert(ghostRefs >= 1, `behaviors include at least one ghost ref (${ghostRefs})`)
  assert(ghostParts >= 1, 'behaviors include at least one ghost pill part')
  const sceneIds = new Set(['add-item', 'use-by-timers', 'recipes', 'shared-list', 'cook-now', 'fridge'])
  assert(
    [...resolvedIds].some((id) => sceneIds.has(id)),
    'behaviors mention scene boxes like add-item, use-by-timers, recipes or shared-list',
  )
  const livePart = parsedList.flatMap((p) => p.parts).find((part) => part.kind === 'box')
  assert(!!livePart && Array.isArray(livePart.files) && livePart.files.length >= 1, 'resolved behavior parts list files behind the box')

  // --- deep clones: mutating behaviors() results does not stick ---
  const behaviorsBefore = JSON.stringify(behaviors)
  behaviors[0].name = 'mutated-name'
  behaviors[0].title = 'MUTATED'
  behaviors[0].text = 'MUTATED @Fridge.x()'
  behaviors.push({ name: 'injected', title: 'Injected', text: 'ON @Nothing.here():' })
  const behaviorsAgain = await api.behaviors()
  assert(JSON.stringify(behaviorsAgain) === behaviorsBefore, 'behaviors() returns deep clones')

  // --- deep clones: mutating load() results does not stick ---
  const map1 = await api.load()
  const mapBefore = JSON.stringify(map1)
  map1.idea = 'MUTATED'
  map1.boxes[0].title = 'MUTATED'
  map1.boxes[0].status = 'solid'
  map1.boxes.push({ id: 'fake', parent: null, title: 'Fake', note: '', x: 0, y: 0, status: 'ghost', owner: '' })
  map1.slice.push('fake')
  map1.needs.length = 0
  if (Array.isArray(map1.links)) map1.links.push(['fake', 'fridge'])
  if (map1.laptops && typeof map1.laptops === 'object') {
    const firstKey = Object.keys(map1.laptops)[0]
    if (firstKey) map1.laptops[firstKey].behind = 999
  }
  if (Array.isArray(map1.pings)) map1.pings.length = 0
  if (Array.isArray(map1.reviews)) map1.reviews.length = 0
  const map2 = await api.load()
  assert(JSON.stringify(map2) === mapBefore, 'load() returns deep clones')
}

// =====================================================================================
// G. watch()
// =====================================================================================

async function sectionWatch(peak) {
  console.log('\nG. watch() live updates')

  const api = peak.createPeakApi({ now: T, viewer: 'Sam' })
  const maps = []
  const statuses = []
  const people = []
  const stop = api.watch({
    onMap: (m) => maps.push(m),
    onStatus: (s) => statuses.push(s),
    onPeople: (p) => people.push(p),
  })
  assert(typeof stop === 'function', 'watch() returns an unsubscribe function')
  const ready = await waitFor(() => maps.length >= 1 && statuses.includes('live') && people.length >= 1, 300)
  assert(ready, 'watch emits map, live status and people within about 300ms')
  assert(!!maps[0] && Array.isArray(maps[0].boxes) && maps[0].boxes.length > 0, 'watch emits the fake map snapshot')
  assert(
    !!people[0] && Array.isArray(people[0].people) && people[0].people.length >= 3,
    'watch emits the team people list',
  )
  assert(maps[0].idea === (await api.load()).idea, 'watch emits the same map as load()')

  const mapCount = maps.length
  await api.send({ op: 'keep', id: 'whos-cooking' })
  const notified = await waitFor(() => maps.length > mapCount, 300)
  assert(notified, 'send() notifies watchers again')
  const latest = maps[maps.length - 1]
  const latestBox = boxOf(latest, 'whos-cooking')
  assert(!!latestBox && latestBox.quiet !== true, 'watch delivers the updated map after send()')

  stop()
  const afterMaps = maps.length
  const afterStatuses = statuses.length
  const afterPeople = people.length
  await api.send({ op: 'flag', id: 'use-by-timers', who: 'Sam', text: 'After unwatch' })
  await sleep(100)
  assert(
    maps.length === afterMaps && statuses.length === afterStatuses && people.length === afterPeople,
    'no watch callbacks arrive after unsubscribe',
  )
}

// =====================================================================================
// H. send() operations: keep, resolve, edit, flag, pingdone, add, restore (Undo/Redo)
// =====================================================================================

async function sectionSend(peak) {
  console.log('\nH. send() operations')

  // --- keep on a quiet claim ---
  {
    const api = peak.createPeakApi({ now: T, viewer: 'Sam' })
    const before = await api.load()
    const histBefore = await api.history()
    const wcBefore = boxOf(before, 'whos-cooking')
    assert(wcBefore.quiet === true && typeof wcBefore.releaseAt === 'string', 'fresh map starts with quiet whos-cooking and releaseAt')
    const after = await api.send({ op: 'keep', id: 'whos-cooking' })
    const wc = boxOf(after, 'whos-cooking')
    assert(!!wc && wc.quiet !== true, 'keep clears the quiet marker on whos-cooking')
    assert(!wc.releaseAt, 'keep removes releaseAt from whos-cooking')
    assert(wc.owner === wcBefore.owner, 'keep leaves the quiet claim owned')
    const histAfter = await api.history()
    assert(histAfter.length === histBefore.length + 1, 'keep grows history by one entry')
    assert(after.revision > before.revision, 'keep bumps the map revision')
    assert(histAfter[0].revision === after.revision, 'history newest revision matches after keep')
  }

  // --- resolve a finished check-it need with solid: true ---
  {
    const api = peak.createPeakApi({ now: T, viewer: 'Sam' })
    const before = await api.load()
    const histBefore = await api.history()
    const finished = before.needs.find((n) => /^finished\s+"/.test(String(n.text ?? '')))
    assert(!!finished, 'fresh map has a finished check-it need')
    const targetId = finished.box
    assert(typeof targetId === 'string' && !!boxOf(before, targetId), 'finished need names an existing box')
    const after = await api.send({ op: 'resolve', id: finished.id, solid: true })
    assert(!after.needs.some((n) => n.id === finished.id), 'resolve removes the check-it need')
    assert(
      !after.needs.some((n) => n.box === targetId && /^finished\s+"/.test(String(n.text ?? ''))),
      'resolve clears the finished need for that box',
    )
    const target = boxOf(after, targetId)
    assert(!!target && target.status === 'solid', `resolve with solid:true marks ${targetId} solid`)
    const histAfter = await api.history()
    assert(histAfter.length === histBefore.length + 1, 'resolve grows history by one entry')
    assert(histAfter[0].revision === after.revision && after.revision > before.revision, 'resolve bumps the revision')
  }

  // --- edit status solid on a ghost box ---
  {
    const api = peak.createPeakApi({ now: T, viewer: 'Sam' })
    const before = await api.load()
    const ghost = before.boxes.find((b) => b.status === 'ghost')
    assert(!!ghost, 'fresh map has a ghost box')
    const after = await api.send({ op: 'edit', id: ghost.id, status: 'solid' })
    const edited = boxOf(after, ghost.id)
    assert(!!edited && edited.status === 'solid', 'edit status solid turns the ghost box solid')
    assert(edited.title === ghost.title && edited.owner === ghost.owner, 'edit status keeps the other box fields')
  }

  // --- flag adds a need ---
  {
    const api = peak.createPeakApi({ now: T, viewer: 'Sam' })
    const before = await api.load()
    const histBefore = await api.history()
    const after = await api.send({ op: 'flag', who: 'Sam', text: 'Check timers', id: 'use-by-timers' })
    assert(after.needs.length === before.needs.length + 1, 'flag adds one need')
    const flagged = after.needs.find((n) => n.text === 'Check timers')
    assert(!!flagged && flagged.box === 'use-by-timers' && flagged.from === 'Sam', 'flag stores text, box and from')
    const histAfter = await api.history()
    assert(histAfter.length === histBefore.length + 1 && histAfter[0].revision === after.revision, 'flag records a history entry')
  }

  // --- pingdone dismisses a viewer ping ---
  {
    const api = peak.createPeakApi({ now: T, viewer: 'Sam' })
    const before = await api.load()
    assert(Array.isArray(before.pings) && before.pings.length >= 1, 'fresh map has a ping to dismiss')
    const victim = before.pings.find((p) => String(p.to ?? '').toLowerCase() === 'sam') || before.pings[0]
    const after = await api.send({ op: 'pingdone', id: victim.id })
    const afterPings = after.pings ?? []
    assert(afterPings.length === before.pings.length - 1, 'pingdone shrinks pings by one')
    assert(!afterPings.some((p) => p.id === victim.id), 'pingdone removes the dismissed ping')
  }

  // --- add creates a new ghost box ---
  {
    const api = peak.createPeakApi({ now: T, viewer: 'Sam' })
    const before = await api.load()
    const histBefore = await api.history()
    const after = await api.send({ op: 'add', parent: null, title: 'Demo extra' })
    assert(after.boxes.length === before.boxes.length + 1, 'add grows boxes by one')
    const added = after.boxes.find((b) => b.title === 'Demo extra')
    assert(!!added && typeof added.id === 'string' && added.id.length > 0, "add creates a box titled 'Demo extra'")
    assert(!before.boxes.some((b) => b.id === added.id), 'added box gets a fresh id')
    assert(added.status === 'ghost' && added.parent === null, 'added box is a top-level ghost')
    const histAfter = await api.history()
    assert(histAfter.length === histBefore.length + 1 && histAfter[0].revision === after.revision, 'add records a history entry')
  }

  // --- restore: Undo, Redo and unknown revision ---
  {
    const api = peak.createPeakApi({ now: T, viewer: 'Sam' })
    const initial = await api.load()
    const histInitial = await api.history()
    const R = initial.revision
    assert(Number.isFinite(R) && histInitial[0].revision === R, 'initial revision is the newest history entry')
    const target = initial.boxes.find((b) => b.status === 'ghost') || initial.boxes[0]
    const oldTitle = target.title
    const oldNote = target.note ?? ''

    const edited = await api.send({ op: 'edit', id: target.id, title: 'Undo target', note: 'changed note' })
    const E = edited.revision
    const editedBox = boxOf(edited, target.id)
    assert(editedBox.title === 'Undo target' && editedBox.note === 'changed note', 'edit changes the box before Undo')
    assert(E > R, 'edit bumps the revision past R')
    const histEdit = await api.history()
    assert(histEdit.length === histInitial.length + 1 && histEdit[0].revision === E, 'edit adds one history entry')

    const undone = await api.send({ op: 'restore', revision: R })
    const undoneBox = boxOf(undone, target.id)
    assert(!!undoneBox && undoneBox.title === oldTitle, 'restore R puts the earlier box title back (Undo)')
    assert(undoneBox.note === oldNote, 'restore R puts the earlier box note back (Undo)')
    assert(undone.revision > E, 'Undo restore records a newer revision than the edit')
    const histUndo = await api.history()
    assert(histUndo.length === histEdit.length + 1, 'Undo adds one history entry')
    assert(histUndo[0].revision === undone.revision && histUndo[0].revision > R, 'Undo history newest revision is new and higher than R')

    const redone = await api.send({ op: 'restore', revision: E })
    const redoneBox = boxOf(redone, target.id)
    assert(!!redoneBox && redoneBox.title === 'Undo target' && redoneBox.note === 'changed note', 'restore E redoes the edit (Redo)')
    assert(redone.revision > undone.revision && redone.revision > E, 'Redo restore records an even newer revision')
    const histRedo = await api.history()
    assert(histRedo.length === histUndo.length + 1 && histRedo[0].revision === redone.revision, 'Redo adds one history entry')

    const beforeUnknown = await api.load()
    let unknown
    let threw = false
    try {
      unknown = await api.send({ op: 'restore', revision: 999999 })
    } catch {
      threw = true
    }
    assert(!threw && !!unknown, 'restore to an unknown revision resolves without throwing')
    assert(unknown.boxes.length === beforeUnknown.boxes.length, 'unknown restore leaves the box count unchanged')
    assert(JSON.stringify(unknown.boxes) === JSON.stringify(beforeUnknown.boxes), 'unknown restore leaves boxes unchanged')
    assert(JSON.stringify(unknown.needs) === JSON.stringify(beforeUnknown.needs), 'unknown restore leaves needs unchanged')
    assert(JSON.stringify(unknown.slice) === JSON.stringify(beforeUnknown.slice), 'unknown restore leaves the slice unchanged')
  }
}

// =====================================================================================

async function main() {
  const url = (rel) => pathToFileURL(path.join(ROOT, rel)).href
  const peak = await import(url('web/src/peak/api.ts'))
  const war = await import(url('web/src/map/warRoom.ts'))
  const parse = await import(url('web/src/behaviors/parse.ts'))

  sectionStatic()
  sectionMeta(peak, war)
  await sectionLoad(peak, war)
  await sectionScene(peak, war)
  await sectionPeople(peak)
  await sectionBehaviors(peak, parse)
  await sectionWatch(peak)
  await sectionSend(peak)

  console.log(`\n${checks} checks passed`)
}

main().catch((err) => {
  console.error(err && err.message ? err.message : String(err))
  process.exit(1)
})
