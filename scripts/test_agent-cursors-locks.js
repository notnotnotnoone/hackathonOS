// Plain-node check for the War Room map UI (task agent-cursors-locks):
// lock tape, parent-claim dimming, agent cursors, viewer laptop tags,
// copy warning and the UI wiring. No dependencies.
// Run with: node scripts/test_agent-cursors-locks.js

const fs = require('fs')
const path = require('path')
const { spawnSync } = require('child_process')
const { pathToFileURL } = require('url')

const ROOT = path.resolve(__dirname, '..')

let checks = 0
function ok(cond, msg) {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg)
  checks += 1
  console.log('  ok - ' + msg)
}

// The pure logic lives in a TypeScript file with no runtime imports, so a child
// node process can load it directly with type stripping.
async function logicChecks() {
  const mod = await import(pathToFileURL(path.join(ROOT, 'web/src/map/warRoom.ts')).href)
  const {
    claimDisplay,
    lockOf,
    assignCursorStacks,
    agentSeeds,
    viewerLaptop,
    behindCount,
    isLaptopQuiet,
    copyWarningFor,
    LAPTOP_QUIET_MS,
  } = mod

  const box = (over) => ({ id: 'b', parent: null, title: 'Box', note: '', x: 0, y: 0, status: 'ghost', owner: '', ...over })
  const boxes = [
    box({ id: 'settings', owner: 'Priya-Agent', lock: 'red' }),
    box({ id: 'profile', parent: 'settings', lock: 'red' }),
    box({ id: 'profile-avatar', parent: 'profile', lock: 'amber' }),
    box({
      id: 'waveform',
      owner: 'Maya-Claude',
      lock: 'red',
      live: { lines: ['Drawing bars', 'Then the peak'], pct: 40, who: 'Maya-Claude', at: '2026-12-18T10:00:00Z' },
    }),
    box({ id: 'quiz', lock: 'amber' }),
    box({ id: 'history' }),
    box({ id: 'bad', lock: 'green' }),
    box({ id: 'quickadd', owner: 'Gretzky-OpenCode', lock: 'red', quiet: true }),
  ]

  const d = claimDisplay(boxes)
  ok(lockOf('red') === 'red' && lockOf('amber') === 'amber' && lockOf('green') === undefined && lockOf(undefined) === undefined, 'lockOf accepts only red and amber')
  ok(d.get('settings').tape === 'red' && !d.get('settings').dimmed, 'a claimed parent wears its own tape')
  ok(d.get('profile').dimmed === true && d.get('profile').tape === undefined, 'a child of a claimed parent dims instead of wearing tape')
  ok(d.get('profile-avatar').dimmed === true && d.get('profile-avatar').tape === undefined, 'a grandchild of a claimed parent also dims and hides tape')
  ok(d.get('waveform').tape === 'red' && !d.get('waveform').dimmed, 'a claimed leaf wears red tape')
  ok(d.get('quiz').tape === 'amber' && !d.get('quiz').dimmed, 'amber tape shows while a box waits for review or merge')
  ok(d.get('history').tape === undefined && !d.get('history').dimmed, 'an unlocked box wears no tape')
  ok(d.get('bad').tape === undefined, 'unknown lock values are ignored')

  const free = claimDisplay([box({ id: 'settings' }), box({ id: 'profile', parent: 'settings', lock: 'red' })])
  ok(!free.get('profile').dimmed && free.get('profile').tape === 'red', 'children stay normal when the parent is not claimed')

  const cyc = claimDisplay([box({ id: 'a', parent: 'b', owner: 'X' }), box({ id: 'b', parent: 'a' })])
  ok(cyc.size === 2, 'parent cycles are safe')

  const stacked = assignCursorStacks([
    { key: 'z', boxId: 'quickadd', label: 'Zed' },
    { key: 'a', boxId: 'quickadd', label: 'Amy' },
    { key: 'm', boxId: 'waveform', label: 'Maya' },
  ])
  ok(
    stacked
      .filter((i) => i.boxId === 'quickadd')
      .map((i) => `${i.label}:${i.stack}`)
      .join() === 'Amy:0,Zed:1',
    'several cursors on one box stack in name order',
  )
  ok(stacked.find((i) => i.key === 'm').stack === 0, 'a lone cursor sits on row 0')

  const seeds = agentSeeds(boxes, ['settings', 'profile', 'profile-avatar', 'waveform', 'quiz', 'history', 'bad', 'quickadd'])
  const byKey = new Map(seeds.map((s) => [s.key, s]))
  ok(!byKey.has('') && seeds.length === 3, 'only boxes with an owner get a cursor')
  ok(
    byKey.get('maya-claude').boxId === 'waveform' &&
      byKey.get('maya-claude').status === 'Drawing bars' &&
      byKey.get('maya-claude').label === 'Maya-Claude',
    'a cursor carries the box owner and latest live line',
  )
  ok(byKey.get('gretzky-opencode').quiet === true && byKey.get('gretzky-opencode').stack === 0, 'a quiet claim is marked quiet')
  ok(!agentSeeds(boxes, ['settings', 'waveform']).some((s) => s.key === 'gretzky-opencode'), 'folded or invisible boxes get no cursor')
  ok(agentSeeds(boxes, ['waveform']).length === 1, 'only visible owned boxes are active')

  const dup = agentSeeds(
    [box({ id: 'a', owner: 'Maya-Claude', lock: 'red' }), box({ id: 'b', owner: 'maya-claude', lock: 'red' })],
    ['a', 'b'],
  )
  ok(dup.length === 1 && dup[0].key === 'maya-claude', 'an agent keeps one cursor identity when its box changes')
  const liveWho = agentSeeds(
    [box({ id: 'a', owner: 'Maya-Claude', live: { lines: ['x', ''], pct: 10, who: 'Maya-Claude-2', at: '' } })],
    ['a'],
  )
  ok(liveWho[0].label === 'Maya-Claude-2' && liveWho[0].status === 'x', 'the latest report names the agent and the status pill')

  const laptops = {
    Maya: { branch: 'main', behind: 3, worktrees: 2, merged: ['old'], stray: 1, at: '2026-12-18T10:00:00Z' },
    'No Behind': { branch: 'x', behind: 0, worktrees: 1, merged: [], stray: 0, at: '2026-12-18T10:00:00Z' },
  }
  ok(viewerLaptop(laptops, 'Maya').behind === 3, 'viewer laptop matched by exact name')
  ok(viewerLaptop(laptops, 'maya').behind === 3, 'viewer laptop matched case-insensitively')
  ok(viewerLaptop(laptops, 'Sam') === undefined && viewerLaptop(undefined, 'Maya') === undefined, 'missing viewer or laptops is undefined')
  ok(behindCount(viewerLaptop(laptops, 'Maya')) === 3 && behindCount(viewerLaptop(laptops, 'No Behind')) === 0, 'behind count only when positive')
  ok(behindCount({ behind: -2 }) === 0 && behindCount({ behind: 'nope' }) === 0 && behindCount(undefined) === 0, 'malformed behind is zero')

  const now = Date.parse('2026-12-18T12:00:00Z')
  ok(LAPTOP_QUIET_MS === 15 * 60_000, 'quiet threshold is 15 minutes')
  ok(isLaptopQuiet({ at: '2026-12-18T11:44:59Z' }, now) === true, 'a row older than 15 minutes is quiet')
  ok(isLaptopQuiet({ at: '2026-12-18T11:50:00Z' }, now) === false, 'a fresh row is not quiet')
  ok(isLaptopQuiet({ at: '' }, now) === false && isLaptopQuiet(undefined, now) === false, 'a missing timestamp is not quiet')

  // Round-2 review fixes
  const human = agentSeeds([box({ id: 'h1', owner: 'Maya', by: 'Maya', lock: 'red' }), box({ id: 'h2', owner: 'Maya-Claude', by: 'Maya', lock: 'red' })], ['h1', 'h2'])
  ok(human.length === 1 && human[0].boxId === 'h2', 'a box a person claimed by hand gets no cursor, an agent claim does')
  ok(agentSeeds([box({ id: 's1', owner: 'Maya-Claude', status: 'solid' })], ['s1']).length === 0, 'a finished box keeps no cursor')
  const stale = claimDisplay([box({ id: 'p', owner: 'Maya-Claude' }), box({ id: 'c', parent: 'p', lock: 'red' })])
  ok(stale.get('c').dimmed === false && stale.get('c').tape === 'red', 'a parent with no lock (finished or merged) does not dim or untape its children')
  ok(behindCount({ behind: true }) === 0 && behindCount({ behind: [3] }) === 0, 'only real numbers count as commits behind')
  ok(viewerLaptop({ 'Ada  Lovelace': { behind: 4 } }, 'Ada Lovelace')?.behind === 4, 'viewer names match across extra spaces')
  ok(viewerLaptop({ teammate: { behind: 2 } }, 'You')?.behind === 2 && viewerLaptop({ a: { behind: 1 }, b: { behind: 1 } }, 'You') === undefined, 'in local mode the one laptop row is the viewer')
  ok(copyWarningFor(undefined, 'Waveform', 'Maya') === undefined, 'no lock means no copy warning')
  const red = copyWarningFor('red', 'Waveform', 'Maya-Claude', 'maya/bars')
  ok(
    red.tone === 'red' &&
      /locked/i.test(red.title) &&
      red.body.includes('Maya-Claude') &&
      red.body.includes('Waveform') &&
      /copy/i.test(red.body),
    'red warning names the owner and never blocks',
  )
  const amber = copyWarningFor('amber', 'Quiz brain', '', 'sam/quiz-next')
  ok(
    amber.tone === 'amber' &&
      /review|merge/i.test(`${amber.title} ${amber.body}`) &&
      amber.body.includes('sam/quiz-next'),
    'amber warning mentions review/merge and the branch',
  )
  ok(!copyWarningFor('amber', 'Quiz brain', '', 'main').body.includes(' on main'), 'main is not named in the amber warning')
}

if (process.env.HOS_TS_CHILD === '1') {
  logicChecks().catch((e) => {
    console.error(e && e.stack ? e.stack : String(e))
    process.exit(1)
  })
} else {
  const child = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', __filename], {
    env: { ...process.env, HOS_TS_CHILD: '1' },
    encoding: 'utf8',
  })
  if (child.status !== 0) {
    console.error(child.stdout || '')
    console.error(child.stderr || 'logic checks failed')
    process.exit(1)
  }
  const lines = (child.stdout || '').split(/\r?\n/).filter((l) => l.trim().startsWith('ok - '))
  for (const line of lines) console.log(line)
  checks += lines.length

  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

  const api = read('web/src/map/api.ts')
  ok(
    /lock\?: LockState/.test(api) && /branch\?: string/.test(api) && /review\?: BoxReview/.test(api) && /files\?: string\[\]/.test(api),
    'api.ts types box.lock, box.branch, box.review and box.files',
  )
  ok(
    /laptops\?: Record<string, LaptopSnapshot>/.test(api) &&
      /function normLaptops/.test(api) &&
      /function boxExtras/.test(api) &&
      /boxExtras\(b\)/.test(api) &&
      /normLaptops\(r\.laptops\)/.test(api),
    'api.ts normalises map.laptops and the new box fields',
  )

  const copy = read('web/src/map/copy.ts')
  ok(
    copy.includes('warning?: CopyWarning') && copy.includes('const warn = !!options.warning') && copy.includes('options.warning'),
    'copy.ts opens the dialog when a lock warning is present and carries it along',
  )
  const dialog = read('web/src/map/CopyDialog.tsx')
  ok(
    dialog.includes('warning?: CopyWarning') && dialog.includes("'Copy anyway'") && dialog.includes('TriangleAlert'),
    'CopyDialog shows the short warning and a Copy anyway button',
  )
  const map = read('web/src/map/Map.tsx')
  ok(
    ['AgentCursors', 'LockTape', 'BehindMainTag', 'claimDisplay', 'agentSeeds', 'viewerLaptop', 'copyWarningFor'].every((s) =>
      map.includes(s),
    ),
    'Map.tsx wires cursors, lock tape, behind-main tag and the copy warning',
  )
  ok(map.includes('laptops: m.laptops ?? null'), 'the map fingerprint tracks laptop snapshots')
  ok(
    map.includes('reduce={!!reduce}') && read('web/src/map/WarRoomUI.tsx').includes('StaticCursors'),
    'agent cursors respect reduced motion and fall back to static labels',
  )

  const css = read('web/src/index.css')
  ok(
    css.includes('.lock-tape') &&
      css.includes(".lock-tape[data-lock='amber']") &&
      css.includes('.lock-wash') &&
      css.includes('.box-dimmed'),
    'stylesheet carries tape, colour wash and parent-claim dimming',
  )
  ok(css.includes('min(var(--inv, 1), 4)'), 'tape thickness holds its screen size across zoom levels')

  const pg = read('web/src/playgrounds/agent-cursors-locks.tsx')
  ok(
    pg.includes('export const meta') &&
      pg.includes('export default function Playground') &&
      pg.includes('AgentCursors') &&
      pg.includes('LockTape') &&
      pg.includes('BehindMainTag') &&
      pg.includes('CopyDialog') &&
      !pg.includes('fetch('),
    'playground agent-cursors-locks.tsx previews the feature on fake data',
  )

  console.log(`\n${checks} checks passed`)
}
