// Plain Node tests for the North Star goal prompt builders.
// Run from the repo root: node scripts/test_goal_prompts.mjs
// Node 22.18+ strips the TypeScript types on import, so no build step or deps.

import assert from 'node:assert/strict'
import {
  blastRadiusPrompt,
  bountyTagPrompt,
  fencedGoalPrompt,
  rubricImportPrompt,
} from '../web/src/map/goalPrompts.ts'
import { REPORT_PROTOCOL_FOOTER, RULES_REMINDER, reportProtocolFooter } from '../web/src/map/prompts.ts'

let checks = 0
function check(name, fn) {
  fn()
  checks++
  console.log(`  ok  ${name}`)
}

function makeGoal(overrides = {}) {
  return { id: 'g1', title: 'Voice answers', children: [], touch: null, ...overrides }
}

function makeBounties() {
  return [
    {
      id: 'b1',
      sponsor: 'Acme Cloud',
      prize: 'Best voice demo',
      requirement: 'Use our speech API for at least one spoken answer.',
      boxes: [],
    },
    {
      id: 'b2',
      sponsor: 'Beta Labs',
      prize: 'Best hardware hack',
      requirement: 'Run on a physical microcontroller.',
      boxes: [],
    },
  ]
}

const BOXES = [
  { id: 'b7f2', title: 'Voice', kind: 'direct', why: 'Mic capture must send audio to the quiz brain.' },
  { id: 'c4d1', title: 'Ticker', kind: 'ripple', why: 'Polling during capture makes the ticker stutter.' },
]

// ---- blastRadiusPrompt -----------------------------------------------------

const blast = blastRadiusPrompt(makeGoal())

check('blast radius prompt starts with the goal marker and rules reminder', () => {
  const lines = blast.split('\n')
  assert.equal(lines[0], '[hos:goals/g1]')
  assert.equal(lines[1], RULES_REMINDER)
})

check('blast radius prompt names the goal and reads map, behaviors then code with hos', () => {
  assert.ok(blast.includes('"Voice answers"'))
  assert.ok(blast.includes('hos boxes'))
  assert.ok(blast.includes('hos goals'))
  assert.ok(blast.includes('hos behavior-show'))
  assert.ok(blast.indexOf('hos boxes') < blast.indexOf('hos behavior-show'))
  assert.ok(blast.includes('code'))
})

check('blast radius prompt never points at local .canvas data files', () => {
  assert.ok(!blast.includes('.canvas'))
})

check('blast radius prompt explains direct and ripple, one reason per box, fewer and surer', () => {
  assert.ok(blast.includes('direct'))
  assert.ok(blast.includes('ripple'))
  assert.ok(blast.includes('timing'))
  assert.ok(blast.includes('shared data'))
  assert.ok(blast.includes('one line of reason per box'))
  assert.ok(blast.includes('fewer, surer'))
})

check('blast radius prompt has the exact goal-touch command and makes no code changes', () => {
  assert.ok(blast.includes('hos goal-touch g1 --direct a,b --ripple c --why "c: ..."') || blast.includes('hos goal-touch g1 --direct a,b --ripple c --why "c: reason"'))
  assert.ok(blast.includes('--why'))
  assert.ok(blast.includes('Write no app code'))
  assert.ok(!blast.includes('REPORT PROTOCOL'))
  assert.ok(!blast.includes('```'))
})

check('blast radius prompt collapses a multiline goal title and lists sub-goals', () => {
  const text = blastRadiusPrompt(makeGoal({ id: 'g7', title: 'Line one\nLine two\tthree', children: [makeGoal({ id: 'g8', title: 'Sub goal' })] }))
  assert.equal(text.split('\n')[0], '[hos:goals/g7]')
  assert.ok(text.includes('"Line one Line two three"'))
  assert.ok(text.includes('Sub goal'))
  assert.ok(text.includes('hos goal-touch g7'))
})

// ---- fencedGoalPrompt ------------------------------------------------------

const fenced = fencedGoalPrompt(makeGoal(), BOXES)

check('fenced goal prompt starts with the goal marker and rules reminder', () => {
  const lines = fenced.split('\n')
  assert.equal(lines[0], '[hos:goals/g1]')
  assert.equal(lines[1], RULES_REMINDER)
})

check('fenced goal prompt names the goal and every box with its kind and reason', () => {
  assert.ok(fenced.includes('"Voice answers"'))
  for (const box of BOXES) {
    assert.ok(fenced.includes(box.id), `missing box id ${box.id}`)
    assert.ok(fenced.includes(box.title), `missing box title ${box.title}`)
    assert.ok(fenced.includes(box.kind), `missing box kind ${box.kind}`)
    assert.ok(fenced.includes(box.why), `missing box reason ${box.why}`)
  }
})

check('fenced goal prompt fences the boxes, points to hos need and makes claims explicit', () => {
  assert.ok(fenced.includes('change only these boxes'))
  assert.ok(fenced.includes('hos need'))
  assert.ok(fenced.includes('claim a box before editing it'))
  assert.ok(fenced.includes('hos claim <box id>'))
  assert.ok(fenced.includes('hos claim'))
})

check('fenced goal prompt ends with the shared report-protocol footer exactly once', () => {
  assert.ok(fenced.endsWith(reportProtocolFooter()))
  assert.ok(fenced.includes(REPORT_PROTOCOL_FOOTER))
  assert.equal(fenced.split('REPORT PROTOCOL').length - 1, 1)
})

check('fenced goal prompt handles an empty box list and odd characters without breaking lines', () => {
  const empty = fencedGoalPrompt(makeGoal(), [])
  assert.equal(empty.split('\n')[0], '[hos:goals/g1]')
  assert.ok(empty.includes('none listed'))
  assert.ok(empty.includes('change only these boxes'))
  assert.ok(empty.endsWith(reportProtocolFooter()))

  const odd = fencedGoalPrompt(makeGoal({ title: 'Voice & "Quiz" <v2>' }), [
    { id: 'b1', title: 'Line\nBreak', kind: 'direct', why: 'Reason with\nnewline and `ticks`.' },
  ])
  assert.ok(odd.includes('"Voice & "Quiz" <v2>"'))
  assert.ok(odd.includes('- b1 "Line Break" (direct): Reason with newline and `ticks`.'))
})

// ---- bountyTagPrompt -------------------------------------------------------

const bounties = makeBounties()
const bountyText = bountyTagPrompt(bounties)

check('bounty prompt starts with [hos:bounties] and the rules reminder', () => {
  const lines = bountyText.split('\n')
  assert.equal(lines[0], '[hos:bounties]')
  assert.equal(lines[1], RULES_REMINDER)
})

check('bounty prompt lists every prize with its id, sponsor, prize and requirement', () => {
  for (const b of bounties) {
    assert.ok(bountyText.includes(b.id))
    assert.ok(bountyText.includes(b.sponsor))
    assert.ok(bountyText.includes(b.prize))
    assert.ok(bountyText.includes(b.requirement))
  }
})

check('bounty prompt asks for ready and near boxes with smallest extra work', () => {
  assert.ok(bountyText.includes('hos boxes'))
  assert.ok(bountyText.includes('--ready'))
  assert.ok(bountyText.includes('--near'))
  assert.ok(bountyText.includes('--work'))
  assert.ok(bountyText.includes('already qualify'))
  assert.ok(bountyText.includes('nearly qualify'))
  assert.ok(bountyText.includes('smallest extra work'))
  assert.ok(bountyText.includes('hos bounty-tag b1 --ready a,b --near c --work "c: smallest extra work"'))
})

check('bounty prompt sends new top-level system prizes to the owner without tagging them', () => {
  assert.ok(bountyText.includes('new top-level system'))
  assert.ok(bountyText.includes('owner'))
  assert.ok(bountyText.includes('not tag') || bountyText.includes('do not tag'))
  assert.ok(bountyText.includes('skip'))
})

check('bounty prompt makes no code changes and has no footer or code fence', () => {
  assert.ok(bountyText.includes('Write no app code'))
  assert.ok(!bountyText.includes('REPORT PROTOCOL'))
  assert.ok(!bountyText.includes('```'))
  assert.ok(!bountyText.includes('.canvas'))
})

check('bounty prompt handles an empty bounty list and odd text', () => {
  const empty = bountyTagPrompt([])
  assert.equal(empty.split('\n')[0], '[hos:bounties]')
  assert.ok(empty.includes('no prizes'))
  const odd = bountyTagPrompt([{ id: 'b9', sponsor: 'A & "B"', prize: 'Line\nPrize', requirement: 'Must\nkeep words.' }])
  assert.ok(odd.includes('A & "B"'))
  assert.ok(odd.includes('Line Prize'))
  assert.ok(odd.includes('Must keep words.'))
})

// ---- rubricImportPrompt('rubric') -----------------------------------------

const rubric = rubricImportPrompt('rubric')

check('rubric prompt starts with [hos:rubric] and the rules reminder', () => {
  const lines = rubric.split('\n')
  assert.equal(lines[0], '[hos:rubric]')
  assert.equal(lines[1], RULES_REMINDER)
})

check('rubric prompt takes pasted text under the prompt and mentions 100 weights and asking', () => {
  assert.ok(rubric.includes('paste'))
  assert.ok(rubric.includes('below this prompt'))
  assert.equal(rubric.trimEnd().split('\n').at(-1).includes('PASTED'), true)
  assert.ok(rubric.includes('sum to 100'))
  assert.ok(rubric.includes('weight'))
  assert.ok(rubric.includes('ask the owner'))
  assert.ok(rubric.includes('do not guess'))
})

check('rubric prompt writes JSON outside the repo and saves with hos rubric-set', () => {
  assert.ok(rubric.includes('outside the repo'))
  assert.ok(rubric.includes('hos rubric-set'))
  assert.ok(rubric.includes('"name"'))
  assert.ok(rubric.includes('"weight"'))
  assert.ok(rubric.includes('[{"name":"Working demo","weight":40},{"name":"Design","weight":30},{"name":"Technical depth","weight":30}]'))
  assert.ok(rubric.includes('Write no app code'))
})

check('rubric prompt has no footer and does not read local canvas files', () => {
  assert.ok(!rubric.includes('REPORT PROTOCOL'))
  assert.ok(!rubric.includes('.canvas'))
})

// ---- rubricImportPrompt('prizes') -----------------------------------------

const prizes = rubricImportPrompt('prizes')

check('prizes prompt starts with [hos:prizes] and the rules reminder', () => {
  const lines = prizes.split('\n')
  assert.equal(lines[0], '[hos:prizes]')
  assert.equal(lines[1], RULES_REMINDER)
})

check('prizes prompt takes pasted text, keeps requirement wording and existing ids', () => {
  assert.ok(prizes.includes('paste'))
  assert.ok(prizes.includes('below this prompt'))
  assert.equal(prizes.trimEnd().split('\n').at(-1).includes('PASTED'), true)
  assert.ok(prizes.includes('word for word'))
  assert.ok(prizes.includes('keep') || prizes.includes('Keep'))
  assert.ok(prizes.includes('existing'))
  assert.ok(prizes.includes('id'))
  assert.ok(prizes.includes('hos goals'))
})

check('prizes prompt writes JSON outside the repo and saves with hos bounties-set', () => {
  assert.ok(prizes.includes('outside the repo'))
  assert.ok(prizes.includes('hos bounties-set'))
  assert.ok(prizes.includes('"sponsor"'))
  assert.ok(prizes.includes('"prize"'))
  assert.ok(prizes.includes('"requirement"'))
  assert.ok(prizes.includes('"id"'))
  assert.ok(!prizes.includes('hos rubric-set'))
  assert.ok(prizes.includes('Write no app code'))
})

check('prizes prompt has no footer and does not read local canvas files', () => {
  assert.ok(!prizes.includes('REPORT PROTOCOL'))
  assert.ok(!prizes.includes('.canvas'))
})

// ---- generic markers and footers ------------------------------------------

check('only the fenced goal prompt carries the report-protocol footer', () => {
  for (const text of [blast, bountyText, rubric, prizes]) {
    assert.ok(!text.includes('REPORT PROTOCOL'))
  }
  assert.ok(fenced.includes('REPORT PROTOCOL'))
})

console.log(`\ngoal prompts ok (${checks} checks)`)
