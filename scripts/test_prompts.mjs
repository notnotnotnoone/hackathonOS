// Plain Node tests for the map prompt builders and map-draft validator.
// Run from the repo root: node scripts/test_prompts.mjs
// Node 22.18+ strips the TypeScript types on import, so no build step or deps.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  HOMING_TAG,
  MAP_DRAFT_EXAMPLE,
  REPORT_PROTOCOL_FOOTER,
  RULES_REMINDER,
  buildSlicePrompt,
  checkMapDraft,
  drawMapPrompt,
  hosBoxPath,
  pullFirstLine,
  reportProtocolFooter,
  withPullFirst,
} from '../web/src/map/prompts.ts'

let checks = 0
function check(name, fn) {
  fn()
  checks++
  console.log(`  ok  ${name}`)
}

const IDEA = 'Talk to it and it quizzes you back.'

// ---- Draw my map prompt ----------------------------------------------------
const EXISTING = [
  { title: 'Accounts', note: 'Sign in with just a name so quiz history follows you.', parent: null, x: 40, y: 40 },
  { title: 'Saved quizzes', note: 'Every quiz you finish stays on your list.', parent: 'Accounts', x: 250, y: 40 },
]
const EXISTING_LINKS = [['Accounts', 'Saved quizzes']]
const draw = drawMapPrompt(IDEA, EXISTING, EXISTING_LINKS)

check('draw prompt starts with [hos:map] homing tag and rules reminder', () => {
  const lines = draw.split('\n')
  assert.equal(lines[0], HOMING_TAG)
  assert.equal(lines[0], '[hos:map]')
  assert.equal(lines[1], RULES_REMINDER)
  assert.match(lines[1], /Read AGENTS\.md\. Report with hos\. Stay inside your box\./)
})

check('draw prompt has idea, task, fence and finish sections', () => {
  for (const section of ['IDEA:', 'TASK:', 'FENCE:', 'FINISH:']) assert.ok(draw.includes(section), `missing ${section}`)
  assert.ok(draw.includes(IDEA))
  assert.ok(draw.indexOf('IDEA:') < draw.indexOf('TASK:'))
  assert.ok(draw.indexOf('TASK:') < draw.indexOf('FENCE:'))
  assert.ok(draw.indexOf('FENCE:') < draw.indexOf('FINISH:'))
})

check('draw prompt includes every existing box and link verbatim', () => {
  for (const box of EXISTING) {
    assert.ok(draw.includes(box.title), `missing box title ${box.title}`)
    assert.ok(draw.includes(box.note), `missing box note verbatim: ${box.note}`)
  }
  assert.ok(draw.includes('EXISTING BOXES'))
  assert.ok(draw.includes('EXISTING LINKS'))
  assert.ok(draw.includes('- ["Accounts", "Saved quizzes"]'))
  assert.ok(draw.includes('keep every one'))
})

check('draw prompt states the exact schema, layout rules, ghost status and no-code fence', () => {
  assert.ok(draw.includes('3 to 7'))
  assert.ok(draw.includes('210'))
  assert.ok(draw.includes('130'))
  assert.ok(draw.includes('"status": "ghost"') || draw.includes('status" is always "ghost"'))
  assert.ok(draw.includes('"boxes"'))
  assert.ok(draw.includes('"links"'))
  assert.ok(draw.includes('[titleA, titleB]') || draw.includes('["Title A", "Title B"]'))
  assert.ok(draw.includes('Write no app code'))
  assert.ok(draw.includes('technical layer'))
  assert.ok(draw.includes('owner'))
})

check('draw prompt includes the tiny worked example of the exact JSON', () => {
  assert.ok(draw.includes(JSON.stringify(MAP_DRAFT_EXAMPLE, null, 2)))
  assert.ok(draw.includes('worked example'))
  // The worked example itself must pass the validator.
  assert.equal(checkMapDraft(JSON.stringify(MAP_DRAFT_EXAMPLE)).ok, true)
})

check('draw prompt ends with the hos map-import command and one-line report', () => {
  assert.ok(draw.includes('map-draft.json'))
  assert.ok(draw.includes('hos map-import map-draft.json'))
  assert.ok(draw.includes('one-line result'))
})

check('draw prompt works on an empty map', () => {
  const empty = drawMapPrompt(IDEA)
  assert.equal(empty.split('\n')[0], '[hos:map]')
  assert.ok(empty.includes('none yet'))
  assert.ok(empty.includes('hos map-import map-draft.json'))
})

// ---- Build slice prompt ----------------------------------------------------
const ROOT = {
  id: 'root',
  title: 'Our app',
  note: IDEA,
  state: 'planned',
  children: [
    { id: 'voice', title: 'Voice', note: 'Student talks out loud and the app hears the question.', state: 'planned' },
    { id: 'brain', title: 'Quiz brain', note: 'Turns notes into questions and asks follow-ups.', state: 'planned' },
    { id: 'screen', title: 'Screen', note: 'Shows each quiz card and the conversation.', state: 'planned' },
    { id: 'progress', title: 'Progress', note: 'Shows what you have mastered and what to revisit.', state: 'planned' },
  ],
}
const LINKS = [
  ['voice', 'brain'],
  ['brain', 'screen'],
  ['brain', 'progress'],
]
const SLICE = ['voice', 'brain', 'screen']
const slice = buildSlicePrompt(ROOT, LINKS, SLICE)

check('build slice prompt starts with [hos:map] and rules reminder', () => {
  const lines = slice.split('\n')
  assert.equal(lines[0], HOMING_TAG)
  assert.equal(lines[1], RULES_REMINDER)
})

check('build slice prompt has idea, ordered path, placeholders, task, fence and finish', () => {
  for (const section of ['IDEA:', 'THE SLICE', 'OUTSIDE THE SLICE', 'CONNECTIONS', 'TASK:', 'FENCE:', 'FINISH:']) {
    assert.ok(slice.includes(section), `missing ${section}`)
  }
  assert.ok(slice.includes(IDEA))
  const voiceAt = slice.indexOf('1. "Voice"')
  const brainAt = slice.indexOf('2. "Quiz brain"')
  const screenAt = slice.indexOf('3. "Screen"')
  assert.ok(voiceAt > 0 && brainAt > voiceAt && screenAt > brainAt, 'slice path must be listed in order')
  for (const id of SLICE) {
    const box = ROOT.children.find((c) => c.id === id)
    assert.ok(slice.includes(box.note), `missing slice note for ${id}`)
  }
})

check('build slice prompt leaves a README-only placeholder folder for every box outside the slice', () => {
  assert.ok(slice.includes('placeholder'))
  assert.ok(slice.includes('"Progress"'))
  assert.ok(slice.includes('Shows what you have mastered and what to revisit.'))
  assert.ok(slice.includes('progress/'))
  assert.ok(slice.includes('README.md'))
  assert.ok(slice.includes('ONLY a README.md'))
  assert.ok(slice.includes('Every box') || slice.includes('every box'))
  assert.ok(slice.includes('own folder'))
  assert.ok(slice.includes('kebab-case'))
})

check('build slice prompt asks for AGENTS.md with stack, folder rule, style rules and report protocol', () => {
  assert.ok(slice.includes('AGENTS.md'))
  assert.ok(slice.includes('stack'))
  assert.ok(slice.includes('folder rule'))
  assert.ok(slice.includes('style rules'))
  assert.ok(slice.includes('report protocol'))
})

check('build slice prompt includes the hos commands and solid-box finish', () => {
  for (const cmd of ['hos claim <path>', 'hos report <path>', 'hos need', 'hos done <path>']) {
    assert.ok(slice.includes(cmd), `missing ${cmd}`)
  }
  assert.ok(slice.includes('solid'))
  assert.ok(slice.includes('hos done <path>'))
})

check('build slice prompt ends with a short How to run it README section', () => {
  assert.ok(slice.includes('README.md'))
  assert.ok(slice.includes('How to run it'))
  assert.ok(slice.includes('teammate'))
  assert.ok(slice.includes('without asking'))
})

// ---- Report protocol footer ------------------------------------------------
const PROTOCOL_MD = readFileSync(new URL('../tools/protocol.md', import.meta.url), 'utf8')
const commandNames = (line) => [...line.matchAll(/`hos ([a-z][a-z-]*)/g)].map((m) => m[1])

check('report protocol footer mirrors every rule line in tools/protocol.md', () => {
  const protocolRules = PROTOCOL_MD.split(/\r?\n/).filter((line) => /^\d+\.\s/.test(line))
  const footerRules = REPORT_PROTOCOL_FOOTER.split(/\r?\n/).filter((line) => /^\d+\.\s/.test(line))
  assert.ok(protocolRules.length >= 8, `expected at least 8 protocol rules; got ${protocolRules.length}`)
  assert.equal(footerRules.length, protocolRules.length, 'footer must have one line per numbered protocol rule')
  protocolRules.forEach((line, i) => {
    const names = commandNames(line)
    assert.ok(names.length > 0, `protocol rule ${i + 1} names no hos command`)
    for (const name of names) {
      assert.ok(footerRules[i].includes(`hos ${name}`), `footer rule ${i + 1} is missing hos ${name}`)
    }
  })
})

check('report protocol footer mirrors the red-team review rule (rule 9)', () => {
  const protocolRules = PROTOCOL_MD.split(/\r?\n/).filter((line) => /^\d+\.\s/.test(line))
  assert.match(protocolRules[8], /Before you push, spawn a fresh reviewer sub-agent with the red-team skill\./)
  assert.match(protocolRules[8], /`hos review <box> pass\|skip\|fail\|hold "<reason>"`/)
  assert.match(protocolRules[8], /`hos review <box> skip "<why>"`/)
  const footerRules = REPORT_PROTOCOL_FOOTER.split(/\r?\n/).filter((line) => /^\d+\.\s/.test(line))
  assert.match(footerRules[8], /^9\. Before you push, spawn a fresh reviewer sub-agent with the red-team skill\./)
  assert.match(footerRules[8], /`hos review <box> pass\|skip\|fail\|hold "<reason>"`/)
  assert.match(footerRules[8], /`hos review <box> skip "<why>"`/)
})

check('report protocol footer is short, firm and harness-neutral', () => {
  const lines = REPORT_PROTOCOL_FOOTER.split('\n')
  assert.ok(lines.length >= 8 && lines.length <= 12, `footer should be roughly 10 short lines; got ${lines.length}`)
  assert.match(REPORT_PROTOCOL_FOOTER, /after EVERY major step/i)
  assert.match(REPORT_PROTOCOL_FOOTER, /not on a timer/i)
  assert.match(REPORT_PROTOCOL_FOOTER, /hos done/)
  assert.match(REPORT_PROTOCOL_FOOTER, /hos need/)
  assert.match(REPORT_PROTOCOL_FOOTER, /hos ping/)
  assert.match(REPORT_PROTOCOL_FOOTER, /hos handoff/)
  assert.match(REPORT_PROTOCOL_FOOTER, /commit and push/i)
  assert.match(REPORT_PROTOCOL_FOOTER, /never guess/i)
  for (const harness of ['Claude Code', 'OpenCode', 'Antigravity']) {
    assert.equal(REPORT_PROTOCOL_FOOTER.includes(harness), false, `footer must not name the ${harness} harness`)
  }
})

check('reportProtocolFooter fills in the prompt box path and leaves no placeholder behind', () => {
  const filled = reportProtocolFooter('voice/quiz-brain')
  assert.ok(filled.includes('hos claim voice/quiz-brain'))
  assert.ok(filled.includes('hos update voice/quiz-brain --pct N'))
  assert.ok(filled.includes('hos done voice/quiz-brain'))
  assert.ok(filled.includes('hos handoff voice/quiz-brain'))
  assert.ok(filled.includes('hos review voice/quiz-brain pass|skip|fail|hold'))
  assert.ok(filled.includes('hos review voice/quiz-brain skip'))
  assert.equal(filled.includes('<box>'), false)
  assert.ok(REPORT_PROTOCOL_FOOTER.includes('<box>'))
})

check('hosBoxPath uses the same kebab-case path as hos for nested boxes', () => {
  assert.equal(hosBoxPath(['Voice', 'Quiz brain!']), 'voice/quiz-brain')
  assert.equal(hosBoxPath(['  ']), 'box')
})

check('draw and build slice prompts end with the report protocol footer', () => {
  for (const [name, prompt] of [['draw', draw], ['build slice', slice]]) {
    assert.ok(prompt.endsWith(reportProtocolFooter()), `${name} prompt must end with the footer`)
  }
})

check('Copy box prompt appends the footer with the box path', () => {
  const teamSrc = readFileSync(new URL('../web/src/map/team.ts', import.meta.url), 'utf8')
  assert.ok(teamSrc.includes('reportProtocolFooter(boxPath)'))
  assert.ok(teamSrc.includes('hosBoxPath(pathNodes'))
  assert.ok(teamSrc.includes("from './prompts'"))
})

// ---- git-scanner: git pull first line for a laptop behind origin/main ------
check('withPullFirst leaves the prompt unchanged when the laptop is level or unknown', () => {
  const base = 'Work on one part of our app.\n'
  assert.equal(withPullFirst(base, 0), base)
  assert.equal(withPullFirst(base, undefined), base)
  assert.equal(withPullFirst(base, null), base)
  assert.equal(withPullFirst(base, -2), base)
  assert.equal(withPullFirst(base, NaN), base)
})

check('withPullFirst adds a first line telling the agent to run git pull first', () => {
  const base = 'Work on one part of our app.\n\nIDEA: test'
  const behind = withPullFirst(base, 3)
  const lines = behind.split('\n')
  assert.match(lines[0], /behind origin\/main/)
  assert.match(lines[0], /`git pull`/)
  assert.match(lines[0], /first/i)
  assert.equal(lines[0], pullFirstLine(3))
  assert.ok(behind.endsWith(base), 'the original prompt stays intact below the new first line')
  assert.match(pullFirstLine(1), /1 commit behind/)
  assert.match(pullFirstLine(4), /4 commits behind/)
})

check('boxPrompt passes the viewing laptop behind count into the git pull line', () => {
  const teamSrc = readFileSync(new URL('../web/src/map/team.ts', import.meta.url), 'utf8')
  assert.ok(teamSrc.includes('withPullFirst('), 'boxPrompt uses withPullFirst')
  assert.ok(teamSrc.includes('opts.behind'), 'boxPrompt reads the behind option')
  const mapSrc = readFileSync(new URL('../web/src/map/Map.tsx', import.meta.url), 'utf8')
  assert.ok(mapSrc.includes('laptopBehind(server?.laptops, who)'), 'Map passes the viewer laptop behind count')
  assert.ok(mapSrc.includes('boxPrompt(root, links, node.id, { behind })'), 'Copy prompt uses the behind count')
})

// ---- checkMapDraft ---------------------------------------------------------
check('checkMapDraft accepts the worked example (object and JSON string)', () => {
  const a = checkMapDraft(MAP_DRAFT_EXAMPLE)
  assert.equal(a.ok, true, a.errors.join('; '))
  assert.equal(a.errors.length, 0)
  assert.equal(a.draft.boxes.length, MAP_DRAFT_EXAMPLE.boxes.length)
  const b = checkMapDraft(JSON.stringify(MAP_DRAFT_EXAMPLE))
  assert.equal(b.ok, true, b.errors.join('; '))
})

const clone = () => JSON.parse(JSON.stringify(MAP_DRAFT_EXAMPLE))

const BAD_DRAFTS = [
  ['unparseable JSON', '{ "boxes": [ '],
  [
    'fewer than 3 boxes',
    JSON.stringify({
      boxes: clone().boxes.slice(0, 2),
      links: [],
    }),
  ],
  [
    'status other than ghost',
    JSON.stringify({
      ...clone(),
      boxes: clone().boxes.map((b, i) => (i === 0 ? { ...b, status: 'solid' } : b)),
    }),
  ],
  [
    'link to an unknown box',
    JSON.stringify({ ...clone(), links: [...clone().links, ['Voice', 'Nowhere']] }),
  ],
  [
    'x position off the 210px grid',
    JSON.stringify({
      ...clone(),
      boxes: clone().boxes.map((b, i) => (i === 1 ? { ...b, x: 100 } : b)),
    }),
  ],
]

for (const [name, bad] of BAD_DRAFTS) {
  check(`checkMapDraft rejects bad draft: ${name}`, () => {
    const result = checkMapDraft(bad)
    assert.equal(result.ok, false, `should reject: ${name}`)
    assert.ok(result.errors.length > 0, 'should explain why')
    assert.equal(result.draft, undefined)
  })
}
assert.equal(BAD_DRAFTS.length, 5)

// Extra guard rails for the schema, not counted among the 5 bad drafts above.
check('checkMapDraft rejects wrong top-level shape and non-empty owner', () => {
  assert.equal(checkMapDraft({ title: 'App', boxes: clone().boxes, links: [] }).ok, false)
  assert.equal(checkMapDraft({ boxes: [{ ...clone().boxes[0], owner: 'Owner' }, ...clone().boxes.slice(1)], links: [] }).ok, false)
})

console.log(`\nprompts ok (${checks} checks)`)
