// Goals rail rules. Run: node scripts/test_goals_view.mjs
// Needs Node 22.18 or newer: it imports the .ts file directly. Older Node 22 fails on the import.
import assert from 'node:assert/strict'
import {
  bountyFitLabel,
  bountyTagsByBox,
  boxMarks,
  computedAgo,
  coversMostOfMap,
  findGoal,
  nearestVisible,
  normalizeGoals,
  partsLabel,
  threadPath,
  touchEntries,
} from '../web/src/map/goals/goalsView.ts'

const touch = (direct, ripple = [], why = {}) => ({ direct, ripple, why, at: '2026-12-22T11:20:00Z' })

const data = normalizeGoals({
  goals: [
    { id: 'g1', title: 'Fast demo', touch: touch(['mic'], ['screen'], { mic: 'records' }), children: [{ id: 'g2', title: 'Sub', touch: null }] },
    { id: 'g3', title: 'Hand edited', touch: { direct: 'mic' } },
    { title: 'no id' },
    null,
  ],
  bounties: [{ id: 'b1', sponsor: 'Acme' }, 5],
  problems: ['goals.json could not be read.', 7],
})
assert.deepEqual(data.goals.map((g) => g.id), ['g1', 'g3'])
assert.deepEqual(data.goals[0].children, [{ id: 'g2', title: 'Sub', children: [], touch: null }])
assert.deepEqual(data.goals[1].touch, { direct: [], ripple: [], why: {}, at: '' })
assert.deepEqual(data.rubric, [])
assert.deepEqual(data.bounties.map((b) => [b.id, b.boxes]), [['b1', []]])
assert.deepEqual(data.problems, ['goals.json could not be read.'])
// Anything that is not a goals answer is a failure, never an empty rail.
assert.throws(() => normalizeGoals(null))
assert.throws(() => normalizeGoals({ error: 'not found' }))
assert.equal(findGoal(data.goals, 'g2').title, 'Sub')
assert.equal(findGoal(data.goals, 'g9'), null)
console.log('  ok  answers are tidied, non-answers refused')

const known = new Set(['mic', 'screen', 'quiz'])
assert.deepEqual(touchEntries(touch(['mic', 'gone', 'mic'], ['mic', 'screen'], { screen: 'redraws' }), known), [
  { id: 'mic', kind: 'direct', why: '' },
  { id: 'screen', kind: 'ripple', why: 'redraws' },
])
assert.deepEqual(touchEntries(null, known), [])
assert.equal(partsLabel([]), 'no parts yet')
assert.equal(partsLabel(touchEntries(touch(['mic', 'quiz']), known)), '2 direct')
assert.equal(partsLabel(touchEntries(touch(['mic'], ['quiz', 'screen']), known)), '1 direct · 2 ripple')
console.log('  ok  deleted boxes ignored, direct wins over ripple')

assert.equal(coversMostOfMap(3, 4), false, 'fewer than 4 boxes never warns')
assert.equal(coversMostOfMap(4, 8), false, 'exactly half is not more than half')
assert.equal(coversMostOfMap(5, 8), true)
assert.equal(coversMostOfMap(4, 4), true)
console.log('  ok  split warning threshold')

const now = Date.parse('2026-12-22T12:00:00Z')
const ago = (minutes) => new Date(now - minutes * 60_000).toISOString()
assert.equal(computedAgo(ago(0.5), now), 'computed just now')
assert.equal(computedAgo(ago(40), now), 'computed 40 min ago')
assert.equal(computedAgo(ago(200), now), 'computed 3 h ago')
assert.equal(computedAgo(ago(24 * 60), now), 'computed 1 day ago')
assert.equal(computedAgo(ago(3000), now), 'computed 2 days ago')
assert.equal(computedAgo(ago(-5), now), 'computed just now', 'clock skew between laptops')
assert.equal(computedAgo('', now), '')
console.log('  ok  computed age')

const parents = new Map([['app', null], ['voice', 'app'], ['mic', 'voice'], ['wave', 'voice'], ['quiz', 'app']])
const onScreen = new Set(['app', 'voice', 'quiz'])
const see = (id) => onScreen.has(id)
assert.equal(nearestVisible('mic', parents, see), 'voice')
assert.equal(nearestVisible('quiz', parents, see), 'quiz')
assert.equal(nearestVisible('nope', parents, see), null)
assert.equal(nearestVisible('a', new Map([['a', 'b'], ['b', 'a']]), () => false), null, 'a parent loop ends')
const marks = boxMarks(
  [
    { id: 'mic', kind: 'ripple', why: '' },
    { id: 'wave', kind: 'direct', why: '' },
    { id: 'quiz', kind: 'ripple', why: '' },
  ],
  parents,
  see,
)
assert.deepEqual(marks, [
  { id: 'voice', kind: 'direct' },
  { id: 'quiz', kind: 'ripple' },
])
console.log('  ok  hidden boxes mark their nearest visible parent')

// Bounty badges: one entry per prize tagged on a box, hand-edited slips skipped.
const tagsByBox = bountyTagsByBox([
  {
    id: 'b1',
    sponsor: 'Acme',
    prize: 'Best voice app',
    requirement: 'Uses voice.',
    boxes: [
      { box: 'mic', fit: 'ready', work: '' },
      { box: 'ticker', fit: 'near', work: '  show a live ticker  ' },
      { box: 'mic', fit: 'near', work: 'duplicate skipped' },
      { box: '', fit: 'ready', work: '' },
      { box: 'quiz', fit: 'maybe', work: '' },
      { box: 'quiz', fit: 'near', work: 7 },
      'not a tag',
    ],
  },
  { id: 'b2', sponsor: 'Beta', prize: 'Best hardware hack', requirement: '', boxes: [{ box: 'mic', fit: 'near', work: 'one sensor' }] },
  { id: '', sponsor: 'Nobody', prize: 'No id', requirement: '', boxes: [{ box: 'mic', fit: 'ready', work: '' }] },
  { id: 'b3', sponsor: 'Broken', prize: 'Not a list', requirement: '', boxes: 'nope' },
])
assert.deepEqual(tagsByBox.get('mic'), [
  { bountyId: 'b1', sponsor: 'Acme', prize: 'Best voice app', fit: 'ready', work: '' },
  { bountyId: 'b2', sponsor: 'Beta', prize: 'Best hardware hack', fit: 'near', work: 'one sensor' },
])
assert.deepEqual(tagsByBox.get('ticker'), [
  { bountyId: 'b1', sponsor: 'Acme', prize: 'Best voice app', fit: 'near', work: 'show a live ticker' },
])
assert.equal(tagsByBox.has('quiz'), false)
assert.equal(bountyTagsByBox([]).size, 0)
assert.equal(bountyFitLabel(tagsByBox.get('mic')[0]), 'qualifies')
assert.equal(bountyFitLabel(tagsByBox.get('ticker')[0]), 'nearly: show a live ticker')
assert.equal(bountyFitLabel({ fit: 'near', work: '  ' }), 'nearly')
console.log('  ok  bounty tags grouped by box, fit labels')

// Level out of the card, then down onto the top of the box; from the left if it cannot drop.
const target = { left: 500, top: 200, right: 600, bottom: 260 }
assert.equal(threadPath({ x: 300, y: 100 }, target).d, 'M300 100C450 100 550 125 550 200')
assert.deepEqual(threadPath({ x: 300, y: 100 }, target, [{ left: 520, top: 120, right: 580, bottom: 180 }]).end, { x: 500, y: 230 })
assert.deepEqual(threadPath({ x: 300, y: 230 }, target).end, { x: 500, y: 230 })
assert.deepEqual(threadPath({ x: 300, y: 100 }, { left: 200, top: 0, right: 400, bottom: 300 }).end, { x: 322, y: 150 })
console.log('  ok  thread shape')
console.log('goals view tests passed')
