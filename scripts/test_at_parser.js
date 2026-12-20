// Plain-node checks for at-parser (0.4.0 Laws): @ reference scanning, resolution,
// ambiguity markers, removed-box warning ghosts, and the single needs-you warning.
// Run with: node scripts/test_at_parser.js
'use strict'

const http = require('http')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawn } = require('child_process')
const { pathToFileURL } = require('url')

const ROOT = path.resolve(__dirname, '..')
const SERVER = path.join(ROOT, 'server.js')

let checks = 0
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`)
  checks += 1
  console.log(`  ok - ${msg}`)
}

const beh = (name, text, extra = {}) => ({ name, title: name, text, ...extra })

// =====================================================================================
// 1. Token scanning and reference resolution
// =====================================================================================

function section1(findRefTokens, renderBehavior) {
  console.log('\n1. Token scanning and resolution')

  const prose = findRefTokens('Call @Voice and @Quiz.next() then stop.')
  assert(prose.length === 2, 'plain prose between two @ names yields two tokens')
  assert(prose[0].raw === '@Voice' && prose[0].boxName === 'Voice', 'a bare @Name before prose does not eat the next word')
  assert(prose[1].raw === '@Quiz.next()' && prose[1].boxName === 'Quiz' && prose[1].member === 'next', 'the next @ reference still parses its member and args')

  const multi = findRefTokens('@Cook now.match(heat)')
  assert(multi.length === 1 && multi[0].boxName === 'Cook now' && multi[0].member === 'match' && multi[0].args === 'heat', 'multi-word title stays joined when anchored by a member')

  const boxes = [
    { id: 'box-voice', parent: null, title: 'Voice', path: 'voice', status: 'solid' },
    { id: 'box-wave', parent: 'box-voice', title: 'Waveform', path: 'voice/waveform', status: 'building' },
  ]

  const titleCase = renderBehavior(beh('t', 'ON @vOiCe.release(audio):\n  RETURN'), boxes)
  const rTitle = titleCase.refs[0]
  assert(rTitle.kind === 'box' && rTitle.boxId === 'box-voice' && rTitle.matchedBy === 'title', 'title lookup ignores case')
  assert(rTitle.member === 'release' && rTitle.args === 'audio' && rTitle.raw === '@vOiCe.release(audio)', 'member and args survive resolution')
  assert(titleCase.refs.length === 1 && titleCase.parts[0].key === 'box:box-voice', 'resolved box produces one box part')

  const pathCase = renderBehavior(beh('p', 'ON @VOICE/WAVEFORM.play(1, x):\n  @Waveform.minutes'), boxes)
  const rPath = pathCase.refs[0]
  assert(rPath.kind === 'box' && rPath.boxId === 'box-wave' && rPath.boxPath === 'voice/waveform' && rPath.matchedBy === 'path', 'path lookup ignores case and reports matchedBy path')
  assert(rPath.member === 'play' && rPath.args === '1, x', 'path reference keeps member and args')
  const rBareMember = pathCase.refs[1]
  assert(rBareMember.kind === 'box' && rBareMember.boxId === 'box-wave' && rBareMember.member === 'minutes', 'bare @Box.member resolves to the box')

  const unknown = renderBehavior(beh('g', 'ON @Missing.cue(x):\n  @voice/never'), boxes)
  assert(unknown.refs.length === 2 && unknown.refs.every((r) => r.kind === 'ghost' && r.warning === undefined), 'unknown names become ordinary ghosts, not errors')
  assert(unknown.refs[0].ghost.title === 'Missing' && unknown.refs[0].ghost.label === 'Missing' && unknown.refs[0].member === 'cue', 'unknown title ghost keeps title, label and member')
  assert(unknown.refs[1].ghost.title === 'never' && unknown.refs[1].ghost.label === 'voice/never' && unknown.refs[1].ghost.parent === 'box-voice', 'unknown path ghost uses last segment and nearest existing parent')
  assert(unknown.hasGhosts === true && unknown.parts.every((p) => p.kind === 'ghost'), 'unknown refs mark hasGhosts and ghost parts')
}

// =====================================================================================
// 2. Ambiguous nearest-to-home resolution
// =====================================================================================

function section2(renderBehavior) {
  console.log('\n2. Ambiguous nearest-to-home resolution')

  const AMB = [
    { id: 'a', parent: null, title: 'A', path: 'a' },
    { id: 'b', parent: null, title: 'B', path: 'b' },
    { id: 'a-voice', parent: 'a', title: 'Voice', path: 'a/voice' },
    { id: 'b-voice', parent: 'b', title: 'Voice', path: 'b/voice' },
    { id: 'a-deep', parent: 'a-voice', title: 'Mic', path: 'a/voice/mic' },
  ]
  const REVERSED = [...AMB].reverse()

  const fromA = renderBehavior(beh('amb', 'ON @Voice.play():', { home: 'a' }), AMB)
  const aRef = fromA.refs[0]
  assert(aRef.kind === 'box' && aRef.boxId === 'a-voice', 'home A picks the Voice box under A')
  assert(aRef.ambiguous && aRef.ambiguous.count === 2 && aRef.ambiguous.pickedId === 'a-voice' && aRef.ambiguous.pickedPath === 'a/voice', 'ambiguous records count, picked id and picked path')
  assert(JSON.stringify(aRef.ambiguous.candidates) === JSON.stringify(['a/voice', 'b/voice']), 'ambiguous candidates list both paths sorted')
  assert(fromA.homeBoxId === 'a', 'behavior home resolves to the home box id')

  const fromB = renderBehavior(beh('amb', 'ON @Voice.play():', { home: 'b' }), AMB)
  assert(fromB.refs[0].boxId === 'b-voice' && fromB.refs[0].ambiguous.pickedPath === 'b/voice', 'home B picks the Voice box under B')

  const fromDeep = renderBehavior(beh('amb', 'ON @Voice.play():', { home: 'a/voice/mic' }), AMB)
  assert(fromDeep.refs[0].boxId === 'a-voice' && fromDeep.homeBoxId === 'a-deep', 'a deep home box still picks the nearest ancestor Voice')

  const fromPathHome = renderBehavior(beh('amb', 'ON @VOICE.play():', { home: 'B/VOICE' }), AMB)
  assert(fromPathHome.refs[0].boxId === 'b-voice' && fromPathHome.homeBoxId === 'b-voice', 'home matches path ignoring case and can be the picked box itself')

  const homeOverride = renderBehavior(beh('amb', 'ON @Voice.play():', { home: 'a' }), AMB, { homeBoxId: 'b-voice' })
  assert(homeOverride.refs[0].boxId === 'b-voice' && homeOverride.homeBoxId === 'b-voice', 'opts.homeBoxId overrides behavior.home for nearest picks')

  const noHome = renderBehavior(beh('amb', 'ON @Voice.play():'), AMB)
  const noHomeRev = renderBehavior(beh('amb', 'ON @Voice.play():'), REVERSED)
  assert(noHome.refs[0].boxId === 'a-voice', 'no home still resolves deterministically by path')
  assert(noHome.refs[0].boxId === noHomeRev.refs[0].boxId, 'reversing the box list does not change a tie break')
  assert(JSON.stringify(noHome.refs[0].ambiguous) === JSON.stringify(noHomeRev.refs[0].ambiguous), 'tie break is fully deterministic across box order')

  const samePath = [
    { id: 'z', parent: null, title: 'Twin', path: 'shared' },
    { id: 'a', parent: null, title: 'Twin', path: 'shared' },
  ]
  const tie = renderBehavior(beh('tie', '@Twin.go()'), samePath)
  assert(tie.refs[0].ambiguous && tie.refs[0].ambiguous.count === 2 && tie.refs[0].boxId === 'a', 'identical distance and path tie breaks by id')

  const unique = renderBehavior(beh('one', '@Waveform.go()'), [{ id: 'w', parent: null, title: 'Waveform', path: 'waveform' }])
  assert(unique.refs[0].ambiguous === undefined && unique.refs[0].kind === 'box', 'a unique match is not marked ambiguous')

  const pair = renderBehavior(beh('two', '@Voice.go()'), AMB)
  assert(pair.refs[0].ambiguous.count === 2, 'two same-title boxes make the reference ambiguous')
}

// =====================================================================================
// 3. Removed box warning ghosts
// =====================================================================================

function section3(renderBehavior) {
  console.log('\n3. Removed box warning ghosts')

  const boxes = [
    { id: 'q', parent: null, title: 'Quiz', path: 'quiz' },
    { id: 'v', parent: null, title: 'Voice', path: 'voice' },
  ]
  const removed = [{ title: 'Voice', path: 'voice' }, { title: 'Waveform', path: 'voice/waveform' }]

  const deleted = renderBehavior(beh('w', 'ON @voice.reset():\n  @VOICE.minDuration\n  @Missing.cue()'), boxes.filter((b) => b.id !== 'v'), { removedBoxes: removed })
  assert(deleted.refs.length === 3, 'deleted references still parse as refs')
  assert(deleted.refs[0].kind === 'ghost' && deleted.refs[0].warning === true, 'a known deleted title becomes a warning ghost ignoring case')
  assert(deleted.refs[1].kind === 'ghost' && deleted.refs[1].warning === true, 'another mention of the removed box also warns')
  assert(deleted.refs[2].kind === 'ghost' && deleted.refs[2].warning === undefined, 'a never-known name stays a plain ghost without warning')
  assert(deleted.parts[0].kind === 'ghost' && deleted.parts[0].warning === true && deleted.parts[0].key === 'ghost:voice', 'warning ghost part carries warning and dedupes by lowercased name')
  assert(deleted.parts.length === 2 && deleted.parts[1].key === 'ghost:missing', 'unknown ghost and removed ghost remain distinct parts')

  const deletedPath = renderBehavior(beh('wp', '@voice/waveform.play()'), boxes, { removedBoxes: removed })
  assert(deletedPath.refs[0].kind === 'ghost' && deletedPath.refs[0].warning === true, 'a known deleted path also becomes a warning ghost')
  assert(deletedPath.refs[0].ghost.label === 'voice/waveform' && deletedPath.refs[0].ghost.parent === 'v', 'deleted path ghost keeps written label and current parent prefix')

  const restored = renderBehavior(beh('r', '@Voice.reset()'), boxes, { removedBoxes: removed })
  assert(restored.refs[0].kind === 'box' && restored.refs[0].boxId === 'v' && restored.refs[0].warning === undefined, 'an existing box wins over a stale removed-box entry')
  assert(restored.parts[0].kind === 'box' && restored.parts[0].warning === undefined, 'restored box part has no warning')

  const plainDeleted = renderBehavior(beh('p', '@Waveform.play()'), boxes, { removedBoxes: removed })
  assert(plainDeleted.refs[0].kind === 'ghost' && plainDeleted.refs[0].warning === true && plainDeleted.refs[0].ghost.title === 'Waveform', 'bare deleted title ghost keeps its canonical title target')

  const noContext = renderBehavior(beh('n', '@Waveform.play()'), boxes)
  assert(noContext.refs[0].kind === 'ghost' && noContext.refs[0].warning === undefined, 'without removed context the same unknown name is a plain ghost')
}

// =====================================================================================
// 4. Ambiguity marker and removed-warning UI wiring
// =====================================================================================

function section4() {
  console.log('\n4. Marker and UI wiring')

  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
  const view = read('web/src/behaviors/BehaviorView.tsx')
  assert(view.includes('data-ambiguous={refItem.ambiguous'), 'BehaviorView marks ambiguous pills with data-ambiguous')
  assert(view.includes('data-ambiguous-count={refItem.ambiguous'), 'BehaviorView exposes the match count on the pill')
  assert(view.includes('bv-pill-name'), 'BehaviorView wraps the box name for the dotted underline')
  assert(view.includes('Picked {refItem.ambiguous.pickedPath}, {refItem.ambiguous.count} matches'), 'peek text keeps the full picked detail')
  assert(view.includes('data-warning={refItem.warning'), 'BehaviorView keeps the warning ghost attribute')

  const css = read('web/src/index.css')
  assert(css.includes(".bv-pill[data-ambiguous='true'] .bv-pill-name"), 'CSS styles the ambiguous box name')
  assert(css.includes('text-decoration-style: dotted'), 'ambiguous pills show a dotted underline without hovering')
  assert(css.includes(".bv-pill[data-ambiguous='true']::after"), 'CSS adds the small ambiguous count marker')
  assert(css.includes('attr(data-ambiguous-count)'), 'the ambiguous marker renders the match count string')
  assert(css.includes("content: attr(data-ambiguous-count)"), 'CSS marker content uses the match count attribute')
  assert(css.includes('user-select: none'), 'the marker count does not block text selection')

  const panel = read('web/src/behaviors/BehaviorsPanel.tsx')
  assert(panel.includes('removedBoxes'), 'BehaviorsPanel accepts removedBoxes for parsing')
  assert(panel.includes('renderBehavior(behavior, boxes'), 'BehaviorsPanel parses behaviors with removed-box context')

  const map = read('web/src/map/Map.tsx')
  assert(map.includes('removedBoxes={server?.removedBoxes}') || map.includes('removedBoxes={server?.removedBoxes ?? undefined}'), 'Map passes server removedBoxes to BehaviorsPanel')
  assert(map.includes('onOpenBehavior={(name) => openBehaviors(name)}'), 'Map wires needs-you behavior links to the Behaviors panel')

  const team = read('web/src/map/TeamUI.tsx')
  assert(team.includes('behavior-removed-box'), 'NeedsPanel recognizes behavior-removed-box items')
  assert(team.includes('Open behavior'), 'NeedsPanel renders an Open behavior link')
  assert(team.includes('!autoWarning'), 'auto behavior warnings do not show bogus resolve actions')

  const api = read('web/src/map/api.ts')
  assert(api.includes('removedBoxes?: RemovedBoxRef[]'), 'ServerMap carries removedBoxes')
  assert(api.includes('behavior?: string'), 'ServerNeed carries the linked behavior slug')
  assert(api.includes("n.kind === 'behavior-removed-box'") || api.includes('kind: n.kind') || api.includes("n.kind ? { kind: n.kind }"), 'API normalizer keeps need kind/behavior fields')

  const pgPath = 'web/src/playgrounds/at-parser.tsx'
  assert(fs.existsSync(path.join(ROOT, pgPath)), `${pgPath} exists`)
  const pg = read(pgPath)
  assert(/export\s+const\s+meta\s*=/.test(pg), 'at-parser playground exports meta')
  assert(/export\s+default\s+function\s+Playground/.test(pg), 'at-parser playground default-exports Playground')
  assert(!pg.includes('fetch('), 'at-parser playground makes no fetch call')
  assert(!pg.includes("'/api") && !pg.includes('"/api') && !pg.includes('`/api'), 'at-parser playground references no /api URL')
  assert(!pg.includes('localStorage'), 'at-parser playground does not touch localStorage')
  assert(pg.includes('removedBoxes') && pg.includes('FAKE_REMOVED'), 'at-parser playground shows removed warning ghosts')
  assert(pg.includes('ambiguous'), 'at-parser playground shows ambiguous references')
}

// =====================================================================================
// 5. Server: one needs-you item per deleted box name
// =====================================================================================

function freePort() {
  return new Promise((resolve, reject) => {
    const s = http.createServer()
    s.on('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port
      s.close(() => resolve(p))
    })
  })
}

const children = []

async function startServer(mapFile) {
  const port = await freePort()
  const base = `http://127.0.0.1:${port}`
  const logs = []
  const child = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOS_MAP: mapFile },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  children.push(child)
  child.stdout.on('data', (d) => logs.push(d.toString()))
  child.stderr.on('data', (d) => logs.push(d.toString()))
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`server exited early:\n${logs.join('')}`)
    try {
      const r = await fetch(`${base}/api/map`, { headers: { 'x-hos': '1' } })
      if (r.ok) return { base, child, logs }
    } catch {}
    await new Promise((r) => setTimeout(r, 80))
  }
  throw new Error(`server did not start:\n${logs.join('')}`)
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return
  child.kill()
  await new Promise((resolve) => child.once('exit', resolve))
}

async function call(base, method, pathname, body) {
  const headers = { 'x-hos': '1' }
  const init = { method, headers }
  if (body !== undefined) {
    headers['content-type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  const res = await fetch(base + pathname, init)
  let json = null
  try { json = await res.json() } catch {}
  return { status: res.status, body: json }
}

async function section5() {
  console.log('\n5. Server: deleted box warning once in needs-you')

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-at-parser-'))
  const mapFile = path.join(tmp, 'map.json')
  const behaviorsDir = path.join(tmp, 'behaviors')
  let child = null

  try {
    fs.mkdirSync(behaviorsDir, { recursive: true })
    fs.writeFileSync(mapFile, JSON.stringify({
      revision: 1,
      idea: '',
      open: false,
      boxes: [
        { id: 'v', parent: null, title: 'Voice', note: '', x: 0, y: 0, status: 'solid', owner: '' },
        { id: 'q', parent: null, title: 'Quiz', note: '', x: 200, y: 0, status: 'solid', owner: '' },
      ],
      links: [],
      slice: [],
      needs: [],
    }, null, 2), 'utf8')

    fs.writeFileSync(path.join(behaviorsDir, 'voice.md'), '# Voice\nON @Voice.reset():\n  @Voice.minDuration\n  @Voice.reset()\n  @Network.offline\n', 'utf8')
    fs.writeFileSync(path.join(behaviorsDir, 'other.md'), '# Other\nON @voice.release(audio):\n  RETURN\n', 'utf8')
    fs.writeFileSync(path.join(behaviorsDir, 'quiz.md'), '# Quiz\n@Quiz.next()\n', 'utf8')

    const srv = await startServer(mapFile)
    child = srv.child
    const base = srv.base

    const before = await call(base, 'GET', '/api/map')
    const autoOf = (body) => ((body && body.needs) || []).filter((n) => n && n.kind === 'behavior-removed-box')
    assert(before.status === 200 && autoOf(before.body).length === 0, 'no warning needs-you item before a box is deleted')

    const deleted = await call(base, 'POST', '/api/op', { op: 'delete', id: 'v', who: 'Tester' })
    assert(deleted.status === 200 && !deleted.body.boxes.some((b) => b.id === 'v'), 'delete removes the Voice box')
    assert(Array.isArray(deleted.body.removedBoxes) && deleted.body.removedBoxes.some((r) => r.title === 'Voice' && r.path === 'voice'), 'delete remembers the removed Voice title and path')

    const auto = autoOf(deleted.body)
    assert(auto.length === 1, `multiple mentions across behaviors create exactly one warning (got ${auto.length})`)
    const item = auto[0]
    assert(item.text === 'Behavior mentions removed box Voice', `warning text is plain and terse (got ${JSON.stringify(item.text)})`)
    assert(item.box === null, 'warning box is null so it survives map normalization')
    assert(typeof item.behavior === 'string' && item.behavior.length > 0, 'warning links to a behavior')
    assert(item.behavior === 'other', 'warning links deterministically to the first behavior mentioning the box')
    assert(!auto.some((n) => n.text.includes('Network')), 'a never-known ghost does not create a removed-box warning')

    const afterRead = await call(base, 'GET', '/api/map')
    assert(autoOf(afterRead.body).length === 1, 'reading the map again does not duplicate the warning')
    const revAfterDelete = afterRead.body.revision
    const listed = await call(base, 'GET', '/api/behaviors')
    assert(listed.status === 200 && listed.body.behaviors.length === 3, 'GET /api/behaviors still returns all behavior records')
    const afterBehaviors = await call(base, 'GET', '/api/map')
    assert(autoOf(afterBehaviors.body).length === 1, 'reconciling on behavior fetch keeps exactly one warning')
    assert(afterBehaviors.body.revision === revAfterDelete, 'a no-op reconcile does not churn the map revision')

    const persisted = JSON.parse(fs.readFileSync(mapFile, 'utf8'))
    assert(autoOf(persisted).length === 1 && persisted.removedBoxes.some((r) => r.title === 'Voice'), 'removed box and warning needs are saved in map.json')

    // Fix the behaviors: warnings disappear on the next behavior fetch.
    fs.writeFileSync(path.join(behaviorsDir, 'voice.md'), '# Voice\nON @Quiz.next():\n  RETURN\n', 'utf8')
    fs.writeFileSync(path.join(behaviorsDir, 'other.md'), '# Other\nON @Quiz.next():\n  RETURN\n', 'utf8')
    const fixedFetch = await call(base, 'GET', '/api/behaviors')
    assert(fixedFetch.status === 200, 'GET /api/behaviors works after editing the behavior files')
    const afterFix = await call(base, 'GET', '/api/map')
    assert(autoOf(afterFix.body).length === 0, 'warning disappears when no behavior mentions the removed box')

    // Mention it again, then recreate the box: the warning clears because the box exists again.
    fs.writeFileSync(path.join(behaviorsDir, 'voice.md'), '# Voice\nON @Voice.reset():\n  RETURN\n', 'utf8')
    await call(base, 'GET', '/api/behaviors')
    const warnedAgain = await call(base, 'GET', '/api/map')
    assert(autoOf(warnedAgain.body).length === 1, 'editing a behavior back to mention the removed box adds the warning again')
    const readded = await call(base, 'POST', '/api/op', { op: 'add', parent: null, title: 'Voice', x: 40, y: 80, who: 'Tester' })
    assert(readded.status === 200 && readded.body.boxes.some((b) => b.title === 'Voice'), 'a box named Voice can be added again')
    assert(autoOf(readded.body).length === 0, 'recreating the box clears the removed-box warning')

    await stopServer(child)
    child = null
  } finally {
    if (child) await stopServer(child)
    try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
  }
}

// =====================================================================================
// Run
// =====================================================================================

async function main() {
  const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href)
  const parseMod = await load('web/src/behaviors/parse.ts')
  const { findRefTokens, renderBehavior } = parseMod

  section1(findRefTokens, renderBehavior)
  section2(renderBehavior)
  section3(renderBehavior)
  section4()
  await section5()

  console.log(`\n${checks} checks passed`)
}

main()
  .then(() => {
    process.exit(0)
  })
  .catch((err) => {
    for (const c of children) {
      if (c.exitCode === null) {
        try { c.kill() } catch {}
      }
    }
    console.error(err && err.stack ? err.stack : err)
    process.exit(1)
  })
