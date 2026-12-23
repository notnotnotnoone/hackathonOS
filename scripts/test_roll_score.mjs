// Priority score and roulette eligibility rules. Run: node scripts/test_roll_score.mjs
// Needs Node 22.18 or newer: it imports the .ts file directly. Older Node 22 fails on the import.
import assert from 'node:assert/strict'
import { isEligible, rankPicks, scoreBox } from '../web/src/map/roll/score.ts'

let checks = 0
function check(name, fn) {
  fn()
  checks++
  console.log(`  ok  ${name}`)
}

const rubric = [
  { name: 'Works in a live demo', weight: 40 },
  { name: 'Useful after the hackathon', weight: 30 },
  { name: 'Design', weight: 30 },
]

const box = (overrides = {}) => ({
  id: 'b1',
  parent: null,
  title: 'Waveform',
  ...overrides,
})

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `expected ${a} to be close to ${b}`)

check('defaults: core, no rubric, level zero', () => {
  const s = scoreBox(box(), {})
  assert.deepEqual(s, { total: 2, importance: 2, rubric: 1, hunger: 1, bounty: 0, level: 0 })
  assert.equal(s.total, 2)
})

check('scoreBox returns every score term', () => {
  const s = scoreBox(box({ id: 'mic', importance: 'hero', category: 'Design' }), { rubric, levels: { mic: 0 } })
  assert.deepEqual(Object.keys(s).sort(), ['bounty', 'hunger', 'importance', 'level', 'rubric', 'total'])
  assert.equal(s.importance, 3)
  close(s.rubric, 0.3)
  assert.equal(s.hunger, 1)
  assert.equal(s.bounty, 0)
  assert.equal(s.level, 0)
  assert.equal(s.total, 0.9)
})

check('importance values', () => {
  assert.equal(scoreBox(box({ importance: 'hero' })).importance, 3)
  assert.equal(scoreBox(box({ importance: 'core' })).importance, 2)
  assert.equal(scoreBox(box({ importance: 'sidequest' })).importance, 1)
  assert.equal(scoreBox(box({ importance: 'boss' })).importance, 2, 'unknown importance falls back to core')
})

check('rubric weight and hunger multiply, bounty adds after', () => {
  const ctx = { rubric, bountyTags: { mic: [{ bountyId: 'p1', fit: 'near' }] } }
  const s = scoreBox(box({ id: 'mic', importance: 'hero', category: 'Works in a live demo' }), { ...ctx, levels: { mic: 1 } })
  assert.equal(s.level, 1)
  assert.equal(s.hunger, 0.5)
  close(s.rubric, 0.4)
  close(s.bounty, 0.3)
  // 3 * 0.4 * 0.5 + 0.3 = 0.9
  assert.equal(s.total, 0.9)
})

check('rubric ignores surrounding space and letter case when matching a category', () => {
  const a = scoreBox(box({ category: '  design  ' }), { rubric })
  const b = scoreBox(box({ category: 'DESIGN' }), { rubric })
  close(a.rubric, 0.3)
  close(b.rubric, 0.3)
})

check('rubric exists but the box has no category: equal share of every category', () => {
  const noCat = scoreBox(box({ importance: 'core' }), { rubric })
  close(noCat.rubric, 1 / 3)
  close(noCat.total, 2 / 3)

  const wrongCat = scoreBox(box({ importance: 'core', category: 'Backend' }), { rubric })
  close(wrongCat.rubric, 1 / 3)

  const one = scoreBox(box({ category: '' }), { rubric: [{ name: 'Only', weight: 100 }] })
  close(one.rubric, 1)
})

check('empty or unusable rubric counts as 1', () => {
  for (const r of [[], null, undefined, [{ name: '', weight: 50 }, { name: 'Bad', weight: 'x' }, null, 7]]) {
    const s = scoreBox(box({ importance: 'core', category: 'Design' }), { rubric: r })
    assert.equal(s.rubric, 1)
  }
  // A zero weight still matches and zeroes the rubric term.
  const zero = scoreBox(box({ importance: 'hero', category: 'Nothing' }), {
    rubric: [{ name: 'Nothing', weight: 0 }],
  })
  assert.equal(zero.rubric, 0)
  assert.equal(zero.total, 0)
})

check('bounty: 0.3 near, 0.1 ready, distinct prizes, capped at 0.6', () => {
  const b = (id, tags) => scoreBox(box({ id }), { bountyTags: { [id]: tags } }).bounty
  close(b('r1', [{ bountyId: 'p1', fit: 'ready' }]), 0.1)
  close(b('n1', [{ bountyId: 'p1', fit: 'near' }]), 0.3)
  close(b('mix', [{ bountyId: 'p1', fit: 'near' }, { bountyId: 'p2', fit: 'ready' }]), 0.4)
  close(b('three-ready', [{ bountyId: 'p1', fit: 'ready' }, { bountyId: 'p2', fit: 'ready' }, { bountyId: 'p3', fit: 'ready' }]), 0.3)
  close(b('cap', [{ bountyId: 'p1', fit: 'near' }, { bountyId: 'p2', fit: 'near' }, { bountyId: 'p3', fit: 'near' }]), 0.6)
  close(b('many', Array.from({ length: 8 }, (_, i) => ({ bountyId: `p${i}`, fit: 'near' }))), 0.6)
})

check('bounty counts each distinct prize once, keeping the better fit', () => {
  const s = scoreBox(box({ id: 'dup' }), {
    bountyTags: {
      dup: [
        { bountyId: 'p1', fit: 'ready' },
        { bountyId: 'p1', fit: 'near' },
        { bountyId: 'p2', fit: 'ready' },
        { bountyId: 'p3', fit: 'ready' },
        { bountyId: 'p4', fit: 'ready' },
      ],
    },
  })
  // p1 near (0.3) + p2..p4 ready (0.3) = 0.6
  close(s.bounty, 0.6)
  // Tags without a bounty id fall back to the prize name.
  const byPrize = scoreBox(box({ id: 'prize' }), {
    bountyTags: {
      prize: [
        { prize: 'Best demo', fit: 'near' },
        { prize: 'Best demo', fit: 'near' },
      ],
    },
  })
  close(byPrize.bounty, 0.3)
})

check('bounty ignores unknown fit values and bad tags', () => {
  const s = scoreBox(box({ id: 'bad' }), {
    bountyTags: {
      bad: [{ bountyId: 'p1', fit: 'maybe' }, null, 5, { bountyId: '' }],
    },
  })
  assert.equal(s.bounty, 0)
  assert.equal(scoreBox(box(), { bountyTags: null }).bounty, 0)
})

check('bounty tags may be a Map keyed by box id', () => {
  const tags = new Map([['mic', [{ bountyId: 'p1', fit: 'near' }]]])
  close(scoreBox(box({ id: 'mic' }), { bountyTags: tags }).bounty, 0.3)
})

check('levels: hunger is 1 / (level + 1), bad levels read as 0', () => {
  close(scoreBox(box({ id: 'a' }), { levels: { a: 2 } }).hunger, 1 / 3)
  assert.equal(scoreBox(box({ id: 'a' }), { levels: { a: 2 } }).level, 2)
  assert.equal(scoreBox(box({ id: 'a' }), { levels: { a: -4 } }).level, 0)
  assert.equal(scoreBox(box({ id: 'a' }), { levels: { a: Number.NaN } }).level, 0)
  assert.equal(scoreBox(box({ id: 'a' }), { levels: { a: 2.9 } }).level, 2)
  assert.equal(scoreBox(box({ id: 'a' }), { levels: { a: '3' } }).level, 0)
  close(scoreBox(box({ id: 'a' }), { levels: { a: 2 } }).total, 2 / 3)
  const levels = new Map([['a', 1]])
  assert.equal(scoreBox(box({ id: 'a' }), { levels }).hunger, 0.5)
})

check('why: one plain sentence', () => {
  const [pick] = rankPicks([box({ id: 'b1', title: 'Home', importance: 'hero', category: 'Design' })], { rubric, levels: {} })
  assert.equal(pick.why, 'Hero, Design is 30% of the rubric, never leveled.')

  const [core] = rankPicks([box({ id: 'b1', title: 'Home', category: 'Design' })], { rubric })
  assert.equal(core.why, 'Core, Design is 30% of the rubric, never leveled.')

  const [leveled] = rankPicks([box({ id: 'b1', title: 'Home', importance: 'sidequest', category: 'Design' })], {
    rubric,
    levels: { b1: 2 },
  })
  assert.equal(leveled.why, 'Sidequest, Design is 30% of the rubric, level 2.')

  const [noCat] = rankPicks([box({ id: 'b1', title: 'Home' })], { rubric })
  assert.equal(noCat.why, 'Core, no category set, split across 3 categories, never leveled.')

  const [wrongCat] = rankPicks([box({ id: 'b1', title: 'Home', category: 'Backend' })], { rubric })
  assert.equal(wrongCat.why, 'Core, Backend is not in the rubric, split across 3 categories, never leveled.')

  const [emptyRubric] = rankPicks([box({ id: 'b1', title: 'Home' })], { rubric: [] })
  assert.equal(emptyRubric.why, 'Core, no rubric yet, never leveled.')

  const [bounty] = rankPicks([box({ id: 'b1', title: 'Home', category: 'Design' })], {
    rubric,
    bountyTags: { b1: [{ bountyId: 'p1', fit: 'near' }] },
  })
  assert.equal(bounty.why, 'Core, Design is 30% of the rubric, never leveled, near 1 bounty.')

  const [mixedBounty] = rankPicks([box({ id: 'b1', title: 'Home', category: 'Design' })], {
    rubric,
    bountyTags: {
      b1: [
        { bountyId: 'p1', fit: 'near' },
        { bountyId: 'p2', fit: 'ready' },
        { bountyId: 'p3', fit: 'ready' },
      ],
    },
  })
  assert.equal(mixedBounty.why, 'Core, Design is 30% of the rubric, never leveled, near 1 bounty and ready for 2.')
  assert.ok(!mixedBounty.why.includes('\n'))
  assert.ok(mixedBounty.why.endsWith('.'))
})

check('fractional rubric weights print cleanly in why', () => {
  const [pick] = rankPicks([box({ id: 'b1', title: 'Home', category: 'Design' })], {
    rubric: [{ name: 'Design', weight: 33.333 }],
  })
  assert.ok(pick.why.startsWith('Core, Design is 33.33% of the rubric'), pick.why)
})

check('eligibility: defaults and plain eligible leaf', () => {
  const leaf = box()
  assert.equal(isEligible(leaf), true)
  assert.equal(isEligible(box({ owner: '', sealed: false, tasteLocked: false })), true)
  assert.equal(isEligible(box({ owner: '   ' })), true, 'blank owner is not a claim')
})

check('eligibility: sealed, claimed or taste-locked frontend are out', () => {
  assert.equal(isEligible(box({ sealed: true })), false)
  assert.equal(isEligible(box({ owner: 'Sam' })), false)
  assert.equal(isEligible(box({ owner: ' Sam ' })), false)
  assert.equal(isEligible(box({ tasteLocked: true })), false, 'default kind is frontend')
  assert.equal(isEligible(box({ tasteLocked: true, kind: 'frontend' })), false)
  assert.equal(isEligible(box({ tasteLocked: true, kind: 'backend' })), true, 'backend logic work stays eligible')
  assert.equal(isEligible(box({ tasteLocked: true, kind: 'nonsense' })), false, 'bad kind reads as frontend')
})

check('eligibility: only leaf boxes', () => {
  const parent = box({ id: 'p', title: 'Parent' })
  const child = box({ id: 'c', parent: 'p', title: 'Child' })
  assert.equal(isEligible(parent, [parent, child]), false)
  assert.equal(isEligible(child, [parent, child]), true)
  assert.equal(isEligible({ ...parent, children: [child] }), false)
  assert.equal(isEligible({ ...parent, children: [] }), true)
  // A self-parent is still a leaf.
  const self = box({ id: 's', parent: 's' })
  assert.equal(isEligible(self, [self]), true)
})

check('rankPicks: best first, ties by title then id', () => {
  const boxes = [
    box({ id: 'low', title: 'Alpha', importance: 'sidequest' }),
    box({ id: 'tie-b', title: 'Zeta', importance: 'core' }),
    box({ id: 'tie-a2', title: 'zebra', importance: 'core' }),
    box({ id: 'tie-a1', title: 'Zebra', importance: 'core' }),
    box({ id: 'top', title: 'Omega', importance: 'hero', category: 'Design' }),
  ]
  const picks = rankPicks(boxes, { rubric })
  assert.deepEqual(
    picks.map((p) => p.id),
    ['top', 'tie-a1', 'tie-a2', 'tie-b', 'low'],
  )
  assert.ok(picks.every((p) => typeof p.why === 'string' && p.why.endsWith('.')))
})

check('rankPicks: excludes every ineligible box and non-leaves', () => {
  const boxes = [
    box({ id: 'parent', title: 'Parent' }),
    box({ id: 'ok', parent: 'parent', title: 'Okay' }),
    box({ id: 'sealed', parent: 'parent', title: 'Sealed', sealed: true }),
    box({ id: 'owned', parent: 'parent', title: 'Owned', owner: 'Priya' }),
    box({ id: 'locked-front', parent: 'parent', title: 'Taste', tasteLocked: true }),
    box({ id: 'locked-back', parent: 'parent', title: 'Taste back', tasteLocked: true, kind: 'backend' }),
  ]
  const picks = rankPicks(boxes, { rubric })
  assert.deepEqual(picks.map((p) => p.id), ['ok', 'locked-back'])
})

check('rankPicks: picks carry id, title, path, score and why', () => {
  const boxes = [
    box({ id: 'voice', parent: null, title: 'Voice' }),
    box({ id: 'mic', parent: 'voice', title: 'Mic!' }),
    box({ id: 'provided', parent: 'voice', title: 'Provided', path: 'custom/path' }),
  ]
  const picks = rankPicks(boxes, {})
  const mic = picks.find((p) => p.id === 'mic')
  assert.deepEqual(Object.keys(mic).sort(), ['id', 'path', 'score', 'title', 'why'])
  assert.equal(mic.path, 'voice/mic')
  assert.equal(mic.title, 'Mic!')
  assert.equal(picks.find((p) => p.id === 'provided').path, 'custom/path')
  assert.equal(picks.some((p) => p.id === 'voice'), false, 'parent is not a leaf')
})

check('rankPicks: nested tree boxes work too', () => {
  const tree = [
    box({
      id: 'root',
      parent: undefined,
      title: 'Our app',
      children: [
        box({ id: 'voice', title: 'Voice', importance: 'hero', category: 'Design' }),
        box({ id: 'quiz', title: 'Quiz', children: [box({ id: 'marking', title: 'Marking' })] }),
      ],
    }),
  ]
  const picks = rankPicks(tree, { rubric })
  assert.deepEqual(picks.map((p) => [p.id, p.path]), [
    ['voice', 'voice'],
    ['marking', 'quiz/marking'],
  ])
  assert.deepEqual(rankPicks([box({ id: 'root', title: 'Our app', children: [] })], {}), [], 'an empty page map')
})

check('rankPicks: empty map, all ineligible, junk entries and broken parent loops', () => {
  assert.deepEqual(rankPicks([], {}), [])
  assert.deepEqual(rankPicks([box({ sealed: true }), box({ owner: 'Sam' })], {}), [])
  const junk = [null, 7, { title: 'no id' }, { id: '', title: 'empty' }, box({ id: 'ok' })]
  assert.deepEqual(rankPicks(junk, {}).map((p) => p.id), ['ok'])
  // A parent loop must not hang and leaves nothing eligible (both are parents of each other).
  const loop = [box({ id: 'a', parent: 'b', title: 'A' }), box({ id: 'b', parent: 'a', title: 'B' })]
  assert.deepEqual(rankPicks(loop, {}), [])
})

check('rankPicks: duplicate ids kept once, inputs not mutated', () => {
  const boxes = [box({ id: 'dup', title: 'First' }), box({ id: 'dup', title: 'Second' })]
  const before = JSON.stringify(boxes)
  const picks = rankPicks(boxes, { rubric })
  assert.deepEqual(picks.map((p) => p.title), ['First'])
  assert.equal(JSON.stringify(boxes), before)
})

check('rankPicks: seals and claims interact with score, not with each other', () => {
  const boxes = [
    box({ id: 'hero', title: 'Hero', importance: 'hero', category: 'Design' }),
    box({ id: 'side', title: 'Side', importance: 'sidequest', category: 'Design' }),
    box({ id: 'bounty', title: 'Bounty', category: 'Design' }),
  ]
  const tags = { bounty: [{ bountyId: 'p1', fit: 'near' }, { bountyId: 'p2', fit: 'near' }] }
  const picks = rankPicks(boxes, { rubric, bountyTags: tags })
  // hero = 0.9; bounty = 2 * 0.3 + 0.6 = 1.2; side = 0.3
  assert.deepEqual(picks.map((p) => p.id), ['bounty', 'hero', 'side'])
  assert.equal(picks[0].score.total, 1.2)
})

console.log(`\n  ${checks} checks passed`)
