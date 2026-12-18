// Plain Node tests for the handoff prompt builders.
// Run from the repo root: node scripts/test_handoff_prompts.mjs
// Node 22.18+ strips the TypeScript types on import, so no build step or deps.

import assert from 'node:assert/strict'
import { continuePrompt, leavePrompt } from '../web/src/map/handoffPrompts.ts'

let checks = 0
function check(name, fn) {
  fn()
  checks++
  console.log(`  ok  ${name}`)
}

function makeBox(overrides = {}) {
  return {
    id: 'b7f2',
    parent: null,
    title: 'Voice',
    note: 'Hold to talk, release to send.',
    x: 40,
    y: 60,
    status: 'building',
    owner: 'Sam-agent',
    ...overrides,
  }
}

const NOTE = {
  done: 'Built the record button and the release-to-send path.',
  next: 'Add the pause state and test at narrow widths.',
  gotchas: 'The recorder clears on resize; redraw after resizing.',
  branch: 'feat/voice-record',
  commit: '4f2c9ab',
}

const BOX_WITH_NOTE = makeBox({ handoff: NOTE })

function assertLineBudget(name, text) {
  const count = text.split('\n').length
  assert.ok(count <= 25, `${name} should be at most 25 lines, got ${count}`)
}

// ---- leavePrompt -----------------------------------------------------------

const leave = leavePrompt(makeBox({ handoff: NOTE }))

check('leave prompt starts with the box homing tag and rules reminder', () => {
  const lines = leave.split('\n')
  assert.equal(lines[0], '[hos:voice]')
  assert.equal(lines[1], 'Read AGENTS.md. Report with hos. Stay inside your box.')
})

check('leave prompt names the box title and path', () => {
  assert.ok(leave.includes('"Voice"'))
  assert.ok(leave.includes('box path: voice'))
  assert.ok(leave.includes('hos handoff voice --done'))
})

check('leave prompt asks the agent to commit and push without force-pushing', () => {
  assert.ok(leave.includes('Commit all your work'))
  assert.ok(leave.includes('push it to the remote'))
  assert.ok(leave.includes('Never force-push'))
})

check('leave prompt gives the exact hos handoff command with all three note flags', () => {
  assert.ok(leave.includes('hos handoff voice --done "<what is done>" --next "<what is next>" --gotchas "<traps and gotchas>"'))
  assert.ok(leave.includes('honest notes'))
})

check('leave prompt says to fix unpushed work and rerun, and never guess box names', () => {
  assert.ok(leave.includes('uncommitted or unpushed'))
  assert.ok(leave.includes('run the same command again'))
  assert.ok(leave.includes('Do not guess box names'))
})

check('leave prompt stays under 25 plain lines', () => {
  assertLineBudget('leave prompt', leave)
  assert.ok(!leave.includes('```'))
})

// ---- continuePrompt with a handoff note ------------------------------------

const cont = continuePrompt(BOX_WITH_NOTE)

check('continue prompt starts with the box homing tag and rules reminder', () => {
  const lines = cont.split('\n')
  assert.equal(lines[0], '[hos:voice]')
  assert.equal(lines[1], 'Read AGENTS.md. Report with hos. Stay inside your box.')
})

check('continue prompt claims the box and includes the full handoff note inline', () => {
  assert.ok(cont.includes('"Voice"'))
  assert.ok(cont.includes('box path: voice'))
  assert.ok(cont.includes('hos claim voice'))
  assert.ok(cont.includes(`- Done: ${NOTE.done}`))
  assert.ok(cont.includes(`- Next: ${NOTE.next}`))
  assert.ok(cont.includes(`- Gotchas: ${NOTE.gotchas}`))
  assert.ok(cont.includes(`- Branch: ${NOTE.branch}`))
  assert.ok(cont.includes(`- Commit: ${NOTE.commit}`))
})

check('continue prompt fetches and checks out the branch at the commit', () => {
  assert.ok(cont.includes('git fetch'))
  assert.ok(cont.includes('Check out branch feat/voice-record at commit 4f2c9ab'))
  assert.ok(cont.includes('git checkout feat/voice-record'))
  assert.ok(cont.includes('git reset --hard 4f2c9ab'))
})

check('continue prompt says to continue from Next, report with hos update and finish with hos done', () => {
  assert.ok(cont.includes('Continue from "Next" above'))
  assert.ok(cont.includes('hos update voice --pct <0-100> "<what is done>" "<what is next>"'))
  assert.ok(cont.includes('after every major step') || cont.includes('After every major step'))
  assert.ok(cont.includes('hos done voice'))
  assert.ok(cont.includes('trust the code'))
})

check('continue prompt with a note stays under 25 plain lines', () => {
  assertLineBudget('continue prompt', cont)
  assert.ok(!cont.includes('```'))
})

// ---- continuePrompt without a handoff note ---------------------------------

const noNoteCases = [
  ['missing handoff', makeBox()],
  ['null handoff', makeBox({ handoff: null })],
  ['empty handoff object', makeBox({ handoff: {} })],
  ['blank handoff fields', makeBox({ handoff: { done: '  ', next: '', gotchas: null, branch: undefined, commit: '' } })],
]

for (const [name, box] of noNoteCases) {
  check(`continue prompt without a note falls back to a claim-first start (${name})`, () => {
    const text = continuePrompt(box)
    assert.equal(text.split('\n')[0], '[hos:voice]')
    assert.ok(text.includes('no handoff note'))
    assert.ok(text.includes('hos claim voice'))
    assert.ok(text.includes('hos update voice --pct <0-100>'))
    assert.ok(text.includes('hos done voice'))
    assert.ok(text.includes('Box description: Hold to talk, release to send.'))
    assert.ok(!text.includes('\nHandoff note:'))
    assertLineBudget('continue fallback prompt', text)
  })
}

check('continue prompt without a note handles a box with no description', () => {
  const text = continuePrompt(makeBox({ note: '' }))
  assert.ok(text.includes('no handoff note'))
  assert.ok(!text.includes('Box description:'))
})

check('continue prompt fills missing note fields with (not stated) and handles partial notes', () => {
  const partial = continuePrompt(makeBox({ handoff: { done: 'Half the work.' } }))
  assert.ok(partial.includes('- Done: Half the work.'))
  assert.ok(partial.includes('- Next: (not stated)'))
  assert.ok(partial.includes('- Gotchas: (not stated)'))
  assert.ok(partial.includes('- Branch: (not stated)'))
  assert.ok(partial.includes('- Commit: (not stated)'))
  assert.ok(partial.includes('No branch or commit was named in the note'))
  assert.ok(partial.includes('git fetch'))
  assertLineBudget('partial-note continue prompt', partial)
})

check('continue prompt handles a branch without a commit and a commit without a branch', () => {
  const branchOnly = continuePrompt(makeBox({ handoff: { next: 'Continue.', branch: 'feat/only' } }))
  assert.ok(branchOnly.includes('Check out branch feat/only'))
  assert.ok(!branchOnly.includes('git reset --hard'))

  const commitOnly = continuePrompt(makeBox({ handoff: { next: 'Continue.', commit: 'abc1234' } }))
  assert.ok(commitOnly.includes('Check out commit abc1234'))
  assert.ok(commitOnly.includes('git checkout abc1234'))
})

// ---- odd characters in titles and notes ------------------------------------

check('leave prompt handles odd characters and newlines in a box title', () => {
  const title = 'Tea & Cake "Special" <v2> 100% 🎉'
  const text = leavePrompt(makeBox({ title }))
  assert.ok(text.includes(title))
  assert.ok(text.includes('box path: tea-cake-special-v2-100'))
  assert.ok(text.includes('hos handoff tea-cake-special-v2-100 --done'))
  assert.ok(text.split('\n')[0] === '[hos:tea-cake-special-v2-100]')

  const multiline = leavePrompt(makeBox({ title: 'Line one\nLine two\tthree' }))
  assert.ok(multiline.includes('"Line one Line two three"'))
  assert.ok(multiline.includes('box path: line-one-line-two-three'))
  assert.equal(multiline.split('\n')[0], '[hos:line-one-line-two-three]')
  assertLineBudget('odd-title leave prompt', multiline)
})

check('continue prompt handles odd characters in title and note fields without breaking lines', () => {
  const box = makeBox({
    title: 'Quiz & "Score" <3>',
    handoff: {
      done: 'Made <input> and "quoted" text: done.',
      next: 'Line A\nLine B with 100% & $pecial chars',
      gotchas: 'Never use `rm -rf` or $(cmd) here.',
      branch: 'feat/quiz-score_v2',
      commit: 'deadbee',
    },
  })
  const text = continuePrompt(box)
  assert.ok(text.includes('"Quiz & "Score" <3>"'))
  assert.ok(text.includes('box path: quiz-score-3'))
  assert.ok(text.includes('hos claim quiz-score-3'))
  assert.ok(text.includes('- Done: Made <input> and "quoted" text: done.'))
  assert.ok(text.includes('- Next: Line A Line B with 100% & $pecial chars'))
  assert.ok(text.includes('- Gotchas: Never use `rm -rf` or $(cmd) here.'))
  assert.ok(text.includes('git checkout feat/quiz-score_v2'))
  assert.ok(text.includes('git reset --hard deadbee'))
  assertLineBudget('odd-title continue prompt', text)
})

check('empty or non-latin titles fall back to safe tags and paths', () => {
  const empty = leavePrompt(makeBox({ title: '   ' }))
  assert.ok(empty.includes('"Untitled"'))
  assert.ok(empty.includes('box path: box'))
  assert.equal(empty.split('\n')[0], '[hos:box]')

  const nonLatin = continuePrompt(makeBox({ title: '日本語', handoff: NOTE }))
  assert.ok(nonLatin.includes('日本語'))
  assert.ok(nonLatin.includes('box path: box'))
  assert.equal(nonLatin.split('\n')[0], '[hos:box]')
})

console.log(`\nhandoff prompts ok (${checks} checks)`)
