// Plain-node checks for behaviors-pills (0.4.0 Laws): token scanning, resolution,
// parts, highlight-to-copy prompt building, the GET /api/behaviors endpoint and
// static UI wiring. No dependencies; uses built-in fetch and child_process.
// Run with: node scripts/test_behaviors_pills.js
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

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

function normText(text) {
  return text.replace(/\r\n?/g, '\n')
}

function beh(name, text, extra = {}) {
  return { name, title: name, text, ...extra }
}

function keys(parts) {
  return parts.map((p) => p.key)
}

// =====================================================================================
// 1. findRefTokens
// =====================================================================================

function section1(findRefTokens, renderBehavior, SAMPLE_BEHAVIORS, SAMPLE_BOXES) {
  console.log('\n1. findRefTokens')

  const t1 = 'ON @Voice.release(audio):'
  const r1 = findRefTokens(t1)
  assert(r1.length === 1, 'one token found in an ON line')
  const a = r1[0]
  assert(a.raw === '@Voice.release(audio)', 'token raw keeps box, member and args')
  assert(a.boxName === 'Voice' && a.member === 'release' && a.args === 'audio', 'boxName, member and args are parsed')
  assert(a.start === 3 && a.end === 3 + a.raw.length && t1.slice(a.start, a.end) === a.raw, 'start/end offsets slice back to raw')

  const t2 = '@Voice.minDuration'
  const r2 = findRefTokens(t2)
  assert(r2.length === 1 && r2[0].raw === '@Voice.minDuration' && r2[0].boxName === 'Voice' && r2[0].member === 'minDuration', 'bare @Name.member is a valid token')
  assert(r2[0].args === undefined && r2[0].start === 0 && r2[0].end === t2.length, 'member-only token has no args and spans the text')

  const r3 = findRefTokens('@Voice')
  assert(r3.length === 1 && r3[0].raw === '@Voice' && r3[0].boxName === 'Voice' && r3[0].member === undefined && r3[0].args === undefined, 'bare @Name token has no member or args')

  const r4 = findRefTokens('@voice/waveform.play')
  assert(r4.length === 1 && r4[0].raw === '@voice/waveform.play' && r4[0].boxName === 'voice/waveform' && r4[0].member === 'play', 'path token boxName keeps slash segments')

  const r5 = findRefTokens('@Cook now.match(heat)')
  assert(r5.length === 1 && r5[0].raw === '@Cook now.match(heat)' && r5[0].boxName === 'Cook now' && r5[0].member === 'match' && r5[0].args === 'heat', 'multi-word box name keeps a single internal space')

  const r5b = findRefTokens('@Voice-2.mute_all(1)')
  assert(r5b.length === 1 && r5b[0].boxName === 'Voice-2' && r5b[0].member === 'mute_all' && r5b[0].args === '1', 'digits, hyphens and underscores are valid in names and members')

  const tp = 'Call @Voice.reset(). Then @Quiz.next(), ok.'
  const rp = findRefTokens(tp)
  assert(rp.length === 2, 'sentence punctuation does not merge tokens')
  assert(rp[0].raw === '@Voice.reset()' && rp[0].boxName === 'Voice' && rp[0].member === 'reset', 'trailing period after () is excluded from raw')
  assert(rp[1].raw === '@Quiz.next()' && rp[1].boxName === 'Quiz' && rp[1].member === 'next', 'trailing comma after () is excluded from raw')
  assert(rp[0].args === '' || rp[0].args === undefined, 'empty parentheses carry empty or absent args')
  assert(rp[0].start === 5 && rp[1].start > rp[0].end && tp.slice(rp[1].start, rp[1].end) === rp[1].raw, 'multiple tokens keep ordered exact offsets')

  const rd = findRefTokens('Ask @Voice.minDuration.')
  assert(rd.length === 1 && rd[0].raw === '@Voice.minDuration' && rd[0].member === 'minDuration', 'a sentence-ending period after a member is excluded')

  const rc = findRefTokens('@Voice, then ok')
  assert(rc.length === 1 && rc[0].raw === '@Voice' && rc[0].boxName === 'Voice', 'a comma after a bare name is excluded')

  const rn = findRefTokens('@Quiz.next(fn(a)) then')
  assert(rn.length === 1 && rn[0].raw === '@Quiz.next(fn(a))' && rn[0].member === 'next' && rn[0].args === 'fn(a)', 'balanced nested parentheses stay inside args')

  const tu = '@Voice.cue(a'
  const ru = findRefTokens(tu)
  assert(ru.length === 1 && ru[0].boxName === 'Voice' && ru[0].raw.startsWith('@Voice') && tu.slice(ru[0].start, ru[0].end) === ru[0].raw, 'unbalanced parenthesis is tolerated without crashing')

  const tm = 'IF @Voice.minDuration > @Quiz.minDuration: @Voice.reset()'
  const rm = findRefTokens(tm)
  assert(rm.length === 3, 'three tokens on one line are all found')
  assert(rm.every((t) => tm.slice(t.start, t.end) === t.raw), 'every multi-token offset slices back to raw')
  assert(rm[0].start < rm[1].start && rm[1].start >= rm[0].end && rm[1].start < rm[2].start, 'multiple tokens have increasing non-overlapping offsets')
  assert(deepEqual(rm.map((t) => t.raw), ['@Voice.minDuration', '@Quiz.minDuration', '@Voice.reset()']), 'multiple tokens keep source order')

  for (const sample of SAMPLE_BEHAVIORS) {
    const tokens = findRefTokens(sample.text)
    const parsed = renderBehavior(sample, SAMPLE_BOXES)
    const fromTokens = tokens.map(({ raw, start, end }) => ({ raw, start, end }))
    const fromParsed = parsed.refs.map(({ raw, start, end }) => ({ raw, start, end }))
    assert(deepEqual(fromTokens, fromParsed), `findRefTokens agrees with renderBehavior on ${sample.name}`)
  }
}

// =====================================================================================
// 2. renderBehavior on SAMPLE_BEHAVIORS / SAMPLE_BOXES
// =====================================================================================

function section2(renderBehavior, SAMPLE_BEHAVIORS, SAMPLE_BOXES) {
  console.log('\n2. renderBehavior on samples')

  const voiceBeh = SAMPLE_BEHAVIORS.find((b) => b.name === 'voice-submit')
  const skipBeh = SAMPLE_BEHAVIORS.find((b) => b.name === 'skip-question')
  assert(!!voiceBeh && !!skipBeh && SAMPLE_BOXES.length === 4, 'sample behaviors and boxes are present')

  const voice = renderBehavior(voiceBeh, SAMPLE_BOXES)
  assert(voice.lines.length === 10, `voice-submit has 10 display lines (got ${voice.lines.length})`)
  assert(deepEqual(voice.lines.map((l) => l.role), ['on', 'if', 'text', 'return', 'if', 'text', 'text', 'return', 'text', 'text']), 'voice-submit line roles match on/if/text/return')
  assert(voice.lines.every((l, i) => l.index === i), 'voice-submit line indexes are sequential from 0')
  assert(voice.lines[0].indent === '' && voice.lines[1].indent === '  ' && voice.lines[2].indent === '    ', 'voice-submit indent strings keep leading spaces')
  assert(voice.lines[0].depth === 0 && voice.lines[1].depth === 1 && voice.lines[2].depth === 2 && voice.lines[3].depth === 2 && voice.lines[4].depth === 1 && voice.lines[5].depth === 2 && voice.lines[8].depth === 1 && voice.lines[9].depth === 1, 'voice-submit depths follow 2-space indentation steps')

  voice.lines.forEach((line, i) => {
    const joined = line.spans.map((s) => (s.kind === 'text' ? s.text : s.ref.raw)).join('')
    assert(joined === line.text, `voice-submit line ${i} spans concatenate to line.text`)
  })
  assert(voice.lines.every((l) => l.spans.every((s) => s.kind !== 'text' || s.text.length > 0)), 'voice-submit omits empty text spans')
  assert(voice.lines.every((l) => l.spans.filter((s) => s.kind === 'ref').length === l.refs.length), 'voice-submit ref span count matches line refs')
  assert(deepEqual(voice.lines.map((l) => l.refs.map((r) => r.id)), [['r0'], ['r1'], ['r2'], [], ['r3'], ['r4'], ['r5'], [], ['r6'], ['r7']]), 'voice-submit refs sit on the expected lines')
  const flatVoiceRefs = voice.lines.flatMap((l) => l.refs)
  assert(flatVoiceRefs.length === voice.refs.length && flatVoiceRefs.every((r, i) => r.id === voice.refs[i].id), 'voice-submit flattened line refs match parsed refs order')

  assert(voice.refs.length === 8 && deepEqual(voice.refs.map((r) => r.id), ['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7']), 'voice-submit refs have sequential ids r0..r7')
  assert(deepEqual(voice.refs.map((r) => r.raw), [
    '@Voice.release(audio)',
    '@Voice.minDuration',
    '@Voice.reset()',
    '@Network.offline',
    '@Quiz.saveDraft(audio)',
    '@Voice.setState("retry")',
    '@Quiz.next(audio.transcript)',
    '@Screen.show(question)',
  ]), 'voice-submit ref raws keep exact source text')
  voice.refs.forEach((r, i) => {
    assert(voiceBeh.text.slice(r.start, r.end) === r.raw, `voice-submit ref r${i} offsets slice back to raw`)
  })

  const vr0 = voice.refs[0]
  assert(vr0.kind === 'box' && vr0.boxId === 'box-voice' && vr0.boxPath === 'voice' && vr0.matchedBy === 'title', 'ref r0 resolves Voice by title')
  assert(vr0.member === 'release' && vr0.args === 'audio' && vr0.boxName === 'Voice', 'ref r0 keeps boxName, member and args')
  assert(vr0.ghost === undefined && vr0.ambiguous === undefined, 'resolved unambiguous ref has no ghost or ambiguous flag')
  const vr1 = voice.refs[1]
  assert(vr1.kind === 'box' && vr1.boxId === 'box-voice' && vr1.boxPath === 'voice' && vr1.matchedBy === 'title' && vr1.member === 'minDuration', 'ref r1 resolves @Voice.minDuration by title')
  const vr3 = voice.refs[3]
  assert(vr3.kind === 'ghost' && vr3.boxId === undefined && vr3.boxPath === undefined, 'ref r3 @Network.offline is a ghost')
  assert(deepEqual(vr3.ghost, { title: 'Network', parent: null, label: 'Network' }), 'bare ghost has title, label and null parent')
  assert(vr3.member === 'offline' && vr3.boxName === 'Network', 'ghost ref keeps boxName and member')

  assert(voice.parts.length === 4, `voice-submit has 4 distinct parts (got ${voice.parts.length})`)
  assert(deepEqual(keys(voice.parts), ['box:box-voice', 'ghost:network', 'box:box-quiz', 'box:box-screen']), 'voice-submit parts follow first mention order')
  assert(deepEqual(voice.parts.map((p) => p.boxName), ['Voice', 'Network', 'Quiz', 'Screen']), 'voice-submit part boxNames')
  const vPart = voice.parts[0]
  assert(vPart.kind === 'box' && vPart.boxId === 'box-voice' && vPart.label === 'Voice' && vPart.title === 'Voice' && vPart.path === 'voice', 'Voice part maps to box-voice with canonical label')
  assert(vPart.note === SAMPLE_BOXES[0].note && vPart.status === 'solid' && deepEqual(vPart.files, ['voice/**']), 'Voice part carries note, status and default folder files')
  const netPart = voice.parts[1]
  assert(netPart.kind === 'ghost' && netPart.boxName === 'Network' && netPart.label === 'Network' && netPart.path === 'Network' && netPart.title === 'Network', 'Network ghost part uses the label as name, path and title')
  assert(deepEqual(netPart.files, []) && netPart.note === undefined && netPart.status === undefined, 'ghost part has no files, note or status')
  const quizPart = voice.parts[2]
  assert(deepEqual(quizPart.files, ['quiz/**', 'src/quiz-data/**']) && quizPart.status === 'building' && quizPart.note === SAMPLE_BOXES[2].note, 'Quiz part lists folder glob plus declared files')
  assert(deepEqual(voice.parts[3].files, ['screen/**']), 'Screen part lists its folder glob')
  assert(voice.hasGhosts === true && voice.homeBoxId === 'box-voice', 'voice-submit has ghost refs and resolves home voice')

  const skip = renderBehavior(skipBeh, SAMPLE_BOXES)
  assert(skip.lines.length === 6, `skip-question has 6 display lines (got ${skip.lines.length})`)
  assert(deepEqual(skip.lines.map((l) => l.role), ['on', 'if', 'text', 'text', 'branch', 'text']), 'skip-question roles cover on/if/text/branch')
  skip.lines.forEach((line, i) => {
    const joined = line.spans.map((s) => (s.kind === 'text' ? s.text : s.ref.raw)).join('')
    assert(joined === line.text, `skip-question line ${i} spans concatenate to line.text`)
  })
  assert(skip.lines[4].text.trim() === 'ELSE:' && skip.lines[4].role === 'branch', 'ELSE line is a branch role')
  assert(skip.refs.length === 5 && deepEqual(skip.refs.map((r) => r.id), ['r0', 'r1', 'r2', 'r3', 'r4']), 'skip-question has 5 refs with ids r0..r4')
  assert(deepEqual(skip.refs.map((r) => r.raw), [
    '@Screen.skip()',
    '@Quiz.canSkip()',
    '@Quiz.next()',
    '@Screen.show(@Quiz.current())',
    '@Screen.toast("Finish this question first")',
  ]), 'skip-question ref raws keep nested args inside the outer token')
  skip.refs.forEach((r, i) => {
    assert(skipBeh.text.slice(r.start, r.end) === r.raw, `skip-question ref r${i} offsets slice back to raw`)
  })
  assert(skip.lines[3].refs.length === 1 && skip.lines[3].refs[0].raw === '@Screen.show(@Quiz.current())', 'line with nested @ inside args carries one outer ref')
  assert(deepEqual(skip.lines.map((l) => l.refs.length), [1, 1, 1, 1, 0, 1]), 'skip-question refs sit on the expected lines')
  assert(skip.refs.every((r) => r.kind === 'box'), 'skip-question has no ghost refs')
  assert(skip.refs[0].boxId === 'box-screen' && skip.refs[1].boxId === 'box-quiz' && skip.refs[3].boxId === 'box-screen' && skip.refs[4].boxId === 'box-screen', 'skip-question refs resolve to Screen and Quiz boxes')
  assert(deepEqual(keys(skip.parts), ['box:box-screen', 'box:box-quiz']), 'skip-question parts list Screen before Quiz')
  assert(skip.hasGhosts === false && skip.homeBoxId === 'box-screen', 'skip-question has no ghosts and home box-screen')
}

// =====================================================================================
// 3. Resolution edge cases
// =====================================================================================

function section3(renderBehavior, SAMPLE_BEHAVIORS, SAMPLE_BOXES) {
  console.log('\n3. Resolution edge cases')

  const AMB_BOXES = [
    { id: 'box-a', parent: null, title: 'A', path: 'a' },
    { id: 'box-b', parent: null, title: 'B', path: 'b' },
    { id: 'a-voice', parent: 'box-a', title: 'Voice', path: 'a/voice' },
    { id: 'b-voice', parent: 'box-b', title: 'Voice', path: 'b/voice' },
  ]
  const ambBeh = (home) => beh('amb', 'ON @Voice.play():', home ? { home } : {})

  const pa = renderBehavior(ambBeh('a'), AMB_BOXES)
  const ra = pa.refs[0]
  assert(ra.kind === 'box' && ra.boxId === 'a-voice' && ra.boxPath === 'a/voice' && ra.matchedBy === 'title', 'home in A picks a-voice by title')
  assert(ra.ghost === undefined, 'ambiguous box ref is still a box with no ghost')
  assert(ra.ambiguous && ra.ambiguous.count === 2 && ra.ambiguous.pickedId === 'a-voice' && ra.ambiguous.pickedPath === 'a/voice', 'ambiguous records count 2 and picked a-voice')
  assert(Array.isArray(ra.ambiguous.candidates) && ra.ambiguous.candidates.length === 2, 'ambiguous candidates list both boxes')
  assert(JSON.stringify(ra.ambiguous.candidates) === JSON.stringify([...ra.ambiguous.candidates].sort()), 'ambiguous candidates are sorted alphabetically')
  assert(deepEqual(ra.ambiguous.candidates, ['a/voice', 'b/voice']) || deepEqual(ra.ambiguous.candidates, ['a-voice', 'b-voice']), 'ambiguous candidates name the two paths or ids')
  assert(pa.homeBoxId === 'box-a', 'behavior.home a resolves to homeBoxId box-a')

  const pb = renderBehavior(ambBeh('a'), AMB_BOXES, { homeBoxId: 'b-voice' })
  assert(pb.refs[0].boxId === 'b-voice' && pb.refs[0].boxPath === 'b/voice' && pb.refs[0].ambiguous.pickedPath === 'b/voice', 'opts.homeBoxId b-voice overrides behavior.home')
  assert(pb.homeBoxId === 'b-voice', 'valid opts.homeBoxId becomes the parsed homeBoxId')
  const pParent = renderBehavior(ambBeh('b'), AMB_BOXES, { homeBoxId: 'box-a' })
  assert(pParent.refs[0].boxId === 'a-voice', 'root opts.homeBoxId picks the nearer child box')
  const pInvalid = renderBehavior(ambBeh('a'), AMB_BOXES, { homeBoxId: 'nope' })
  assert(pInvalid.refs[0].boxId === 'a-voice' && pInvalid.homeBoxId === 'box-a', 'invalid opts.homeBoxId falls back to behavior.home')

  const pB = renderBehavior(ambBeh('b'), AMB_BOXES)
  assert(pB.refs[0].boxId === 'b-voice' && pB.refs[0].ambiguous.pickedId === 'b-voice' && pB.homeBoxId === 'box-b', 'behavior.home b picks b-voice')
  const pBPath = renderBehavior(ambBeh('b/voice'), AMB_BOXES)
  assert(pBPath.refs[0].boxId === 'b-voice' && pBPath.homeBoxId === 'b-voice', 'behavior.home path b/voice resolves to b-voice itself')
  const pBCase = renderBehavior(ambBeh('B'), AMB_BOXES)
  assert(pBCase.refs[0].boxId === 'b-voice' && pBCase.homeBoxId === 'box-b', 'behavior.home matches title/path ignoring case')

  const pNone1 = renderBehavior(ambBeh(null), AMB_BOXES)
  const pNone2 = renderBehavior(ambBeh(null), AMB_BOXES)
  const n1 = pNone1.refs[0]
  assert(n1.kind === 'box' && (n1.boxId === 'a-voice' || n1.boxId === 'b-voice'), 'no home still resolves ambiguous token to a box')
  assert(pNone1.homeBoxId === undefined, 'no home leaves homeBoxId unset')
  assert(n1.ambiguous && n1.ambiguous.count === 2, 'no-home ambiguous ref still reports count 2')
  assert(n1.ambiguous.pickedId === n1.boxId && n1.ambiguous.pickedPath === n1.boxPath && n1.boxPath === (n1.boxId === 'a-voice' ? 'a/voice' : 'b/voice'), 'no-home pickedId and pickedPath agree with the box')
  assert(JSON.stringify(n1) === JSON.stringify(pNone2.refs[0]), 'no-home tie-break is deterministic across calls')

  const pMissingHome = renderBehavior(ambBeh('missing'), AMB_BOXES)
  assert(pMissingHome.homeBoxId === undefined, 'behavior.home that matches no box leaves homeBoxId unset')
  assert(pMissingHome.refs[0].kind === 'box' && (pMissingHome.refs[0].boxId === 'a-voice' || pMissingHome.refs[0].boxId === 'b-voice') && pMissingHome.refs[0].ambiguous.count === 2, 'unresolved behavior.home falls back to root distance among candidates')

  const pDedupe = renderBehavior(beh('d', 'ON @Voice.play():'), SAMPLE_BOXES)
  const rd = pDedupe.refs[0]
  assert(rd.kind === 'box' && rd.boxId === 'box-voice' && rd.ambiguous === undefined, 'title and path matching the same box dedupe without ambiguity')

  const CASE_BOXES = [{ id: 'c-voice', parent: null, title: 'Voice', path: 'sound/voice' }]
  const pCase = renderBehavior(beh('c', 'ON @vOiCe.reset():'), CASE_BOXES)
  const rc = pCase.refs[0]
  assert(rc.kind === 'box' && rc.boxId === 'c-voice' && rc.boxPath === 'sound/voice' && rc.matchedBy === 'title', 'case-insensitive title resolution reports matchedBy title')
  const pCaseSample = renderBehavior(beh('c', 'ON @vOiCe.reset():'), SAMPLE_BOXES)
  assert(pCaseSample.refs[0].kind === 'box' && pCaseSample.refs[0].boxId === 'box-voice', 'case-insensitive @vOiCe resolves on sample boxes')

  const pPath = renderBehavior(beh('p', 'ON @voice/WAVEFORM.play():'), SAMPLE_BOXES)
  const rw = pPath.refs[0]
  assert(rw.kind === 'box' && rw.boxId === 'box-waveform' && rw.boxPath === 'voice/waveform' && rw.matchedBy === 'path', 'case-insensitive path resolution reports matchedBy path')
  assert(rw.ambiguous === undefined, 'path-only match is not ambiguous')
  const pBarePath = renderBehavior(beh('p', 'ON @voice/WAVEFORM:'), SAMPLE_BOXES)
  assert(pBarePath.refs.length === 1 && pBarePath.refs[0].boxId === 'box-waveform', 'bare path token resolves too')

  const NO_WAVE = SAMPLE_BOXES.filter((b) => b.id !== 'box-waveform')
  const pGhostPath = renderBehavior(beh('g', 'ON @voice/waveform.play:'), NO_WAVE)
  const rg = pGhostPath.refs[0]
  assert(rg.kind === 'ghost' && rg.boxId === undefined && rg.boxPath === undefined, 'unknown path is a ghost ref')
  assert(deepEqual(rg.ghost, { title: 'waveform', parent: 'box-voice', label: 'voice/waveform' }), 'path ghost names last segment, existing parent box and label')
  assert(pGhostPath.hasGhosts === true, 'path ghost sets hasGhosts')
  const gp = pGhostPath.parts[0]
  assert(gp.kind === 'ghost' && gp.key === 'ghost:voice/waveform' && gp.boxName === 'voice/waveform' && gp.label === 'voice/waveform' && gp.path === 'voice/waveform' && gp.title === 'waveform', 'path ghost part keeps as-written label and last-segment title')
  assert(deepEqual(gp.files, []), 'path ghost part has no files')

  const pGhostUpper = renderBehavior(beh('g', 'ON @VOICE/waveform.play:'), NO_WAVE)
  assert(pGhostUpper.refs[0].ghost.parent === 'box-voice' && pGhostUpper.refs[0].ghost.label === 'VOICE/waveform' && pGhostUpper.refs[0].ghost.title === 'waveform', 'path ghost prefix matches case-insensitively and label stays as written')
  const pGhostDeep = renderBehavior(beh('g', 'ON @ghost/deep/leaf.play:'), SAMPLE_BOXES)
  assert(deepEqual(pGhostDeep.refs[0].ghost, { title: 'leaf', parent: null, label: 'ghost/deep/leaf' }), 'path ghost without matching prefix has parent null')
  const pGhostBare = renderBehavior(beh('g', 'ON @Network.offline:'), SAMPLE_BOXES)
  assert(deepEqual(pGhostBare.refs[0].ghost, { title: 'Network', parent: null, label: 'Network' }), 'bare ghost uses name as title and label with null parent')
  const pGhostDedupe = renderBehavior(beh('g', 'ON @Network.a():\n  IF @network.b():'), SAMPLE_BOXES)
  assert(pGhostDedupe.refs.length === 2 && pGhostDedupe.parts.length === 1 && pGhostDedupe.parts[0].key === 'ghost:network' && pGhostDedupe.parts[0].boxName === 'Network', 'ghost parts dedupe case-insensitively by lowercased name')

  const pBare = renderBehavior(beh('b', 'ON @Voice:'), SAMPLE_BOXES)
  assert(pBare.refs.length === 1 && pBare.refs[0].raw === '@Voice' && pBare.refs[0].kind === 'box' && pBare.refs[0].boxId === 'box-voice', 'bare @Name in a behavior resolves to its box')
}

// =====================================================================================
// 4. renderBehavior structure edge cases
// =====================================================================================

function section4(renderBehavior, SAMPLE_BEHAVIORS, SAMPLE_BOXES) {
  console.log('\n4. Structure edge cases')

  const fmText = '---\nhome: voice\nnote: "@Network.offline"\n---\n# My rule @Quiz\nON @Voice.release(audio):\n  RETURN'
  const fm = renderBehavior(beh('fm', fmText, { title: 'My rule', home: 'voice' }), SAMPLE_BOXES)
  assert(fm.lines.length === 2 && fm.lines[0].text === 'ON @Voice.release(audio):' && fm.lines[1].text === '  RETURN', 'leading front matter and # heading are hidden from lines')
  assert(fm.lines[0].index === 0 && fm.lines[1].index === 1, 'display line indexes restart at 0 after hidden lines')
  assert(fm.refs.length === 1 && fm.refs[0].raw === '@Voice.release(audio)' && fm.refs[0].boxId === 'box-voice', 'refs inside front matter and the heading are not resolved')
  assert(fm.parts.length === 1 && fm.parts[0].key === 'box:box-voice' && fm.hasGhosts === false, 'only the body ref contributes a part')
  assert(fmText.slice(fm.refs[0].start, fm.refs[0].end) === fm.refs[0].raw, 'body ref offset points into the full text')
  assert(fm.homeBoxId === 'box-voice', 'front matter behavior still resolves behavior.home')

  const h1 = renderBehavior(beh('h', '# Only title @Network\nRETURN'), SAMPLE_BOXES)
  assert(h1.lines.length === 1 && h1.lines[0].index === 0 && h1.lines[0].text === 'RETURN' && h1.lines[0].role === 'return', 'leading # heading is hidden and body starts at index 0')
  assert(h1.refs.length === 0 && h1.parts.length === 0 && h1.hasGhosts === false, 'a ref only in the heading is ignored')

  const crlfText = 'ON @Voice.release(audio):\r\n  IF @Quiz.canSkip():\r\n    RETURN'
  const crlfNorm = normText(crlfText)
  const crlf = renderBehavior(beh('crlf', crlfText), SAMPLE_BOXES)
  assert(crlf.lines.length === 3 && crlf.lines.every((l) => !l.text.includes('\r')), 'CRLF input yields lines without carriage returns')
  assert(crlf.lines[1].text === '  IF @Quiz.canSkip():' && crlf.lines[1].depth === 1 && crlf.lines[2].depth === 2, 'CRLF lines keep text, indent and depth')
  assert(crlf.refs.length === 2 && crlf.refs[1].raw === '@Quiz.canSkip()', 'CRLF refs still tokenize')
  assert(crlfNorm.slice(crlf.refs[1].start, crlf.refs[1].end) === '@Quiz.canSkip()' && crlf.refs[1].start !== crlfText.indexOf('@Quiz.canSkip()'), 'CRLF ref offsets refer to normalized LF text')

  const crText = 'ON @Voice.reset():\r  RETURN'
  const crNorm = normText(crText)
  const cr = renderBehavior(beh('cr', crText), SAMPLE_BOXES)
  assert(cr.lines.length === 2 && cr.lines[1].text === '  RETURN' && !cr.lines[0].text.includes('\r'), 'lone CR newlines are normalized to LF')
  assert(crNorm.slice(cr.refs[0].start, cr.refs[0].end) === cr.refs[0].raw, 'lone-CR ref offsets refer to normalized text')

  const roleText = 'ON @Voice.release(audio):\n  # hash comment\n  // slash comment\n\n  RETURN'
  const rp = renderBehavior(beh('roles', roleText), SAMPLE_BOXES)
  assert(deepEqual(rp.lines.map((l) => l.role), ['on', 'comment', 'comment', 'blank', 'return']), 'roles cover on, # comment, // comment, blank and return')
  assert(rp.lines[1].text === '  # hash comment' && rp.lines[1].indent === '  ' && rp.lines[1].depth === 1, 'comment line keeps its text, indent and depth')
  assert(rp.lines[3].text === '' && rp.lines[3].indent === '' && deepEqual(rp.lines[3].spans, []) && rp.lines[3].refs.length === 0, 'empty blank line has no spans or refs')

  const ws = renderBehavior(beh('ws', 'RETURN\n   \nRETURN'), SAMPLE_BOXES)
  const wsLine = ws.lines[1]
  assert(wsLine.role === 'blank' && wsLine.text === '   ' && wsLine.spans.map((s) => (s.kind === 'text' ? s.text : s.ref.raw)).join('') === '   ', 'whitespace-only line is blank and spans reproduce its text')

  const boundaryText = 'ONLINE @Voice.note()\nIF @Voice.minDuration:\nIFFY @Voice.note()\nELSE IF @Quiz.canSkip():\nELSE:\nRETURN\nRETURNING @Voice.note()'
  const boundary = renderBehavior(beh('wb', boundaryText), SAMPLE_BOXES)
  assert(deepEqual(boundary.lines.map((l) => l.role), ['text', 'if', 'text', 'branch', 'branch', 'return', 'text']), 'role keywords use word boundaries and ELSE wins over IF')

  const depthP = renderBehavior(beh('depth', 'ON @Voice.release(audio):\n\tRETURN\n\t\tRETURN\n   RETURN'), SAMPLE_BOXES)
  assert(depthP.lines[1].indent === '\t' && depthP.lines[1].depth === 1, 'one tab counts as one 2-space depth step')
  assert(depthP.lines[2].indent === '\t\t' && depthP.lines[2].depth === 2, 'two tabs count as two depth steps')
  assert(depthP.lines[3].indent === '   ' && depthP.lines[3].depth === 1, 'odd spaces round down to 2-space steps')

  const mixText = 'Mix @Voice.a(1) and @Quiz.b(2)!'
  const mix = renderBehavior(beh('mix', mixText), SAMPLE_BOXES)
  const mixLine = mix.lines[0]
  assert(deepEqual(mixLine.spans.map((s) => s.kind), ['text', 'ref', 'text', 'ref', 'text']), 'spans split text chunks and refs in order')
  assert(mixLine.spans[0].text === 'Mix ' && mixLine.spans[2].text === ' and ' && mixLine.spans[4].text === '!', 'text spans keep exact surrounding chunks')
  assert(mixLine.spans[1].ref.raw === '@Voice.a(1)' && mixLine.spans[3].ref.raw === '@Quiz.b(2)', 'ref spans carry their ref objects')

  const edge = renderBehavior(beh('edge', '@Voice.minDuration\n@Quiz.next()\nend @Voice.reset()'), SAMPLE_BOXES)
  assert(deepEqual(edge.lines[0].spans.map((s) => s.kind), ['ref']), 'ref-only line has just a ref span')
  assert(deepEqual(edge.lines[1].spans.map((s) => s.kind), ['ref']), 'second ref-only line has just a ref span')
  assert(deepEqual(edge.lines[2].spans.map((s) => s.kind), ['text', 'ref']), 'trailing ref keeps the leading text span')

  const empty = renderBehavior(beh('empty', ''), SAMPLE_BOXES)
  assert(empty.lines.length === 0 && empty.refs.length === 0 && empty.parts.length === 0, 'empty text yields empty lines, refs and parts')
  assert(empty.hasGhosts === false, 'empty text has no ghosts')
  const headingOnly = renderBehavior(beh('honly', '# Just a title'), SAMPLE_BOXES)
  assert(headingOnly.lines.length === 0 && headingOnly.refs.length === 0, 'heading-only behavior has no display lines or refs')

  const voiceBeh = SAMPLE_BEHAVIORS.find((b) => b.name === 'voice-submit')
  const voice = renderBehavior(voiceBeh, SAMPLE_BOXES)
  assert(voice.refs.filter((r) => r.boxId === 'box-voice').length === 4 && voice.parts.filter((p) => p.key === 'box:box-voice').length === 1, 'repeated @Voice refs dedupe to one box:box-voice part')

  const FILES_BOX = [{ id: 'q', parent: null, title: 'Quiz', path: 'quiz', files: ['src/quiz-data/**', 'quiz/**', 'src/quiz-data/**', 'extra/**'], note: 'Quiz stuff', status: 'building' }]
  const fp = renderBehavior(beh('f', 'ON @Quiz.next():'), FILES_BOX)
  assert(deepEqual(fp.parts[0].files, ['quiz/**', 'src/quiz-data/**', 'extra/**']), 'box files add the default folder first and dedupe repeats')

  const BARE_BOX = [{ id: 'bare', parent: null, title: 'Bare', path: 'bare' }]
  const bareP = renderBehavior(beh('b', 'ON @Bare.go():'), BARE_BOX)
  const barePart = bareP.parts[0]
  assert(barePart.boxName === 'Bare' && barePart.label === 'Bare' && barePart.title === 'Bare' && barePart.path === 'bare', 'box part fills name, label, title and path')
  assert(barePart.note === undefined && barePart.status === undefined && deepEqual(barePart.files, ['bare/**']), 'box without note or status keeps them absent and gets default files')
}

// =====================================================================================
// 5. Prompt builder
// =====================================================================================

function expectedPrompt(name, selectedBlock, partLines) {
  return [
    `[hos:${name}]`,
    'Implement exactly this behavior. Each @ name is a part of our app;',
    "the files for each are listed below. If a part it names doesn't exist",
    'yet, create it as a small placeholder in its own folder and tell me.',
    '',
    `BEHAVIOR (${name}; edit it with hos behavior-save if it's wrong):`,
    selectedBlock,
    '',
    'PARTS:',
    ...(partLines.length ? partLines : ['(none)']),
    '',
    'Stay inside these parts. If the behavior is wrong, fix it with',
    'hos behavior-save and say why in your report.',
  ].join('\n')
}

function section5(renderBehavior, partsForSelection, buildPrompt, SAMPLE_BEHAVIORS, SAMPLE_BOXES) {
  console.log('\n5. Prompt builder')

  const voiceBeh = SAMPLE_BEHAVIORS.find((b) => b.name === 'voice-submit')
  const skipBeh = SAMPLE_BEHAVIORS.find((b) => b.name === 'skip-question')
  const voiceP = renderBehavior(voiceBeh, SAMPLE_BOXES)
  const skipP = renderBehavior(skipBeh, SAMPLE_BOXES)
  const voiceLines = voiceBeh.text.split('\n')
  const selected4 = voiceLines.slice(0, 4).join('\n')

  const VOICE_LINE = '- @Voice: voice/**  (note: Hold to talk, release to send. The mic opens on press and closes on release.)'
  const NETWORK_LINE = '- @Network: does not exist yet - create a small placeholder in its own folder'
  const QUIZ_LINE = '- @Quiz: quiz/**, src/quiz-data/**  (note: Questions, drafts and the next-question picker.)'
  const SCREEN_LINE = '- @Screen: screen/**  (note: What the student sees while the quiz runs.)'

  const input4 = { behavior: voiceBeh, parsed: voiceP, selectedText: selected4, lineIndexes: [0, 1, 2, 3] }
  const parts4 = partsForSelection(input4)
  assert(parts4.length === 1 && parts4[0].key === 'box:box-voice' && parts4[0].boxName === 'Voice', 'lineIndexes 0..3 select only the Voice part')

  const partsOffsets = partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: selected4, selection: { start: 0, end: selected4.length } })
  assert(partsOffsets.length === 1 && partsOffsets[0].key === 'box:box-voice', 'selection offsets 0..selected4.end select only Voice')
  const partsText = partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: selected4 })
  assert(partsText.length === 1 && partsText[0].key === 'box:box-voice', 'selectedText fallback selects only Voice')
  const partsOneRef = partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: voiceP.refs[1].raw, selection: { start: voiceP.refs[1].start, end: voiceP.refs[1].end } })
  assert(partsOneRef.length === 1 && partsOneRef[0].key === 'box:box-voice', 'selection offsets around one ref select its part')

  const prompt4 = buildPrompt(input4)
  assert(prompt4 === expectedPrompt('voice-submit', selected4, [VOICE_LINE]), 'line-index prompt matches the exact expected format')
  const promptOffsets = buildPrompt({ behavior: voiceBeh, parsed: voiceP, selectedText: selected4, selection: { start: 0, end: selected4.length } })
  assert(promptOffsets === prompt4, 'selection offsets produce the same prompt as lineIndexes')
  const promptTextOnly = buildPrompt({ behavior: voiceBeh, parsed: voiceP, selectedText: selected4 })
  assert(promptTextOnly === prompt4, 'selectedText fallback produces the same prompt as lineIndexes')

  assert(prompt4.startsWith('[hos:voice-submit]\n'), 'prompt starts with the [hos:<name>] homing tag')
  assert(prompt4.includes('Implement exactly this behavior. Each @ name is a part of our app;'), 'prompt includes the implement-exactly instruction')
  assert(prompt4.includes("BEHAVIOR (voice-submit; edit it with hos behavior-save if it's wrong):"), 'prompt includes the BEHAVIOR heading')
  assert(prompt4.includes(selected4), 'prompt includes the selected lines verbatim')
  assert(prompt4.includes(`PARTS:\n${VOICE_LINE}\n\nStay inside these parts.`), 'PARTS lists Voice with files and note')
  assert(!prompt4.includes('@Quiz') && !prompt4.includes('@Screen') && !prompt4.includes('@Network'), 'selected-lines prompt excludes unselected parts')
  assert(prompt4.endsWith('Stay inside these parts. If the behavior is wrong, fix it with\nhos behavior-save and say why in your report.'), 'prompt ends with the stay-inside footer')
  assert(!prompt4.endsWith('\n'), 'prompt has no trailing newline')

  const allLines = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
  const wholeParts = partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: voiceBeh.text, lineIndexes: allLines })
  assert(deepEqual(keys(wholeParts), ['box:box-voice', 'ghost:network', 'box:box-quiz', 'box:box-screen']), 'whole behavior parts follow first mention order')
  const wholeOffsets = partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: voiceBeh.text, selection: { start: 0, end: voiceBeh.text.length } })
  assert(deepEqual(keys(wholeOffsets), ['box:box-voice', 'ghost:network', 'box:box-quiz', 'box:box-screen']), 'whole selection offsets give all four parts in order')
  const wholeTextOnly = partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: voiceBeh.text })
  assert(deepEqual(keys(wholeTextOnly), ['box:box-voice', 'ghost:network', 'box:box-quiz', 'box:box-screen']), 'selectedText raw tokens find all four parts in order')

  const wholePrompt = buildPrompt({ behavior: voiceBeh, parsed: voiceP, selectedText: voiceBeh.text, lineIndexes: allLines })
  assert(wholePrompt === expectedPrompt('voice-submit', voiceBeh.text, [VOICE_LINE, NETWORK_LINE, QUIZ_LINE, SCREEN_LINE]), 'whole-behavior prompt matches the exact PARTS format')
  assert(wholePrompt.includes(NETWORK_LINE) && wholePrompt.includes('does not exist yet'), 'ghost part says it does not exist yet')
  assert(wholePrompt.indexOf(VOICE_LINE) < wholePrompt.indexOf(NETWORK_LINE) && wholePrompt.indexOf(NETWORK_LINE) < wholePrompt.indexOf(QUIZ_LINE) && wholePrompt.indexOf(QUIZ_LINE) < wholePrompt.indexOf(SCREEN_LINE), 'whole-behavior PARTS keep first mention order')
  assert(!wholePrompt.endsWith('\n'), 'whole-behavior prompt has no trailing newline')

  const skipParts = partsForSelection({ behavior: skipBeh, parsed: skipP, selectedText: skipBeh.text })
  assert(deepEqual(keys(skipParts), ['box:box-screen', 'box:box-quiz']), 'skip-question parts start with Screen then Quiz')
  const skipPrompt = buildPrompt({ behavior: skipBeh, parsed: skipP, selectedText: skipBeh.text, lineIndexes: [0, 1, 2, 3, 4, 5] })
  assert(skipPrompt === expectedPrompt('skip-question', skipBeh.text, [SCREEN_LINE, QUIZ_LINE]), 'skip-question prompt matches the exact expected format')
  assert(skipPrompt.startsWith('[hos:skip-question]\n'), 'homing tag uses the selected behavior name')
  assert(!skipPrompt.includes('does not exist yet') && !skipPrompt.includes('- @Network'), 'skip-question prompt has no ghost line')

  const plainBeh = beh('plain', 'RETURN')
  const plainP = renderBehavior(plainBeh, SAMPLE_BOXES)
  assert(partsForSelection({ behavior: plainBeh, parsed: plainP, selectedText: 'RETURN', lineIndexes: [0] }).length === 0, 'partsForSelection returns [] for a selection with no refs')
  const plainPrompt = buildPrompt({ behavior: plainBeh, parsed: plainP, selectedText: 'RETURN', lineIndexes: [0] })
  assert(plainPrompt === expectedPrompt('plain', 'RETURN', []), 'prompt with no parts matches the exact format with (none)')
  assert(plainPrompt.includes('PARTS:\n(none)\n\nStay inside these parts.'), 'empty PARTS block prints (none)')
  const prosePrompt = buildPrompt({ behavior: voiceBeh, parsed: voiceP, selectedText: 'just plain prose' })
  assert(prosePrompt.includes('PARTS:\n(none)\n\nStay inside these parts.') && !prosePrompt.includes('- @'), 'selectedText without refs yields an empty PARTS list')

  const netRef = voiceP.refs.find((r) => r.raw === '@Network.offline')
  const beforeNet = partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: selected4, selection: { start: 0, end: netRef.start } })
  assert(deepEqual(keys(beforeNet), ['box:box-voice']), 'selection ending exactly at a ref start excludes that ref')
  const withNet = partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: voiceBeh.text, selection: { start: 0, end: netRef.start + 1 } })
  assert(deepEqual(keys(withNet), ['box:box-voice', 'ghost:network']), 'selection overlapping a ref start includes that ref')
  const partialRef = partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: voiceBeh.text, selection: { start: netRef.start + 2, end: netRef.end } })
  assert(deepEqual(keys(partialRef), ['ghost:network']), 'selection overlapping the tail of a ref includes it')

  const prioSelection = partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: '@Voice.reset()', lineIndexes: [0], selection: { start: netRef.start, end: netRef.end } })
  assert(deepEqual(keys(prioSelection), ['ghost:network']), 'selection offsets take priority over lineIndexes and selectedText')
  const prioLines = partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: '@Voice.reset()', lineIndexes: [4] })
  assert(deepEqual(keys(prioLines), ['ghost:network']), 'lineIndexes take priority over selectedText')
  const multiLines = partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: '', lineIndexes: [0, 4] })
  assert(deepEqual(keys(multiLines), ['box:box-voice', 'ghost:network']), 'multiple lineIndexes keep first appearance order')

  assert(deepEqual(keys(partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: '@Network.offline' })), ['ghost:network']), 'selectedText fallback resolves a raw ghost token')
  assert(deepEqual(keys(partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: '@Quiz.next(audio.transcript)' })), ['box:box-quiz']), 'selectedText fallback resolves a raw box token')
  assert(deepEqual(keys(partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: '@Screen' })), ['box:box-screen']), 'selectedText fallback matches a bare @boxName')
  assert(deepEqual(keys(partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: '@Voice, @Screen' })), ['box:box-voice', 'box:box-screen']), 'selectedText fallback preserves appearance order')
  assert(deepEqual(keys(partsForSelection({ behavior: voiceBeh, parsed: voiceP, selectedText: '@Voice.reset() then @Voice.minDuration' })), ['box:box-voice']), 'selectedText fallback dedupes repeated parts')

  const rawSel = '\n\n  ON @Voice.reset():\r\n    RETURN   '
  const normPrompt = buildPrompt({ behavior: voiceBeh, parsed: voiceP, selectedText: rawSel })
  assert(normPrompt === expectedPrompt('voice-submit', '  ON @Voice.reset():\n    RETURN', [VOICE_LINE]), 'prompt normalizes CRLF, trims leading blank lines and trailing whitespace')

  const NOTE_BOX = [{ id: 'nb', parent: null, title: 'Voice', path: 'voice', note: 'Hold   to\n  talk.\tRelease  to send.', status: 'solid' }]
  const noteBeh = beh('note', 'ON @Voice.release(audio):\n  RETURN')
  const noteP = renderBehavior(noteBeh, NOTE_BOX)
  const notePrompt = buildPrompt({ behavior: noteBeh, parsed: noteP, selectedText: noteBeh.text, lineIndexes: [0, 1] })
  assert(notePrompt.includes('- @Voice: voice/**  (note: Hold to talk. Release to send.)\n'), 'box note whitespace is collapsed in the PARTS line')

  const BARE_BOX = [{ id: 'nn', parent: null, title: 'Bare', path: 'bare' }]
  const bareBeh = beh('bare', 'ON @Bare.go():')
  const barePrompt = buildPrompt({ behavior: bareBeh, parsed: renderBehavior(bareBeh, BARE_BOX), selectedText: bareBeh.text })
  const bareLine = barePrompt.split('\n').find((l) => l.startsWith('- @Bare:'))
  assert(bareLine === '- @Bare: bare/**', 'box without note prints only its files')

  const MANY_BOX = [{ id: 'm', parent: null, title: 'Thing', path: 'thing', files: ['src/a.ts', 'src/b.ts'] }]
  const manyBeh = beh('many', 'ON @Thing.go():')
  const manyPrompt = buildPrompt({ behavior: manyBeh, parsed: renderBehavior(manyBeh, MANY_BOX), selectedText: manyBeh.text })
  assert(manyPrompt.includes('- @Thing: thing/**, src/a.ts, src/b.ts\n'), 'box files join with commas after the default folder')

  const NO_WAVE = SAMPLE_BOXES.filter((b) => b.id !== 'box-waveform')
  const gPathBeh = beh('gp', 'ON @voice/waveform.play():')
  const gPathP = renderBehavior(gPathBeh, NO_WAVE)
  const gPathPrompt = buildPrompt({ behavior: gPathBeh, parsed: gPathP, selectedText: gPathBeh.text })
  assert(gPathPrompt.includes('- @voice/waveform: does not exist yet - create a small placeholder in its own folder\n'), 'ghost path part uses its as-written label in PARTS')
}

// =====================================================================================
// 6. GET /api/behaviors server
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
    env: {
      ...process.env,
      PORT: String(port),
      HOS_MAP: mapFile,
      HOS_BEHAVIORS: path.join(path.dirname(mapFile), 'behaviors'),
    },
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
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    new Promise((resolve) => setTimeout(resolve, 2000)),
  ])
}

async function section6() {
  console.log('\n6. GET /api/behaviors server')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-behaviors-'))
  const mapFile = path.join(tmp, 'map.json')
  const behaviorsDir = path.join(tmp, 'behaviors')
  let child = null

  try {
    const srv = await startServer(mapFile)
    child = srv.child
    const base = srv.base
    const getBeh = async (headers = { 'x-hos': '1' }) => {
      const res = await fetch(`${base}/api/behaviors`, { headers })
      let body = null
      try { body = await res.json() } catch {}
      return { status: res.status, body }
    }

    const mapRes = await fetch(`${base}/api/map`, { headers: { 'x-hos': '1' } })
    assert(mapRes.status === 200, 'GET /api/map still returns 200 with the behaviors endpoint')

    const noAuth = await getBeh({})
    assert(noAuth.status === 401 && noAuth.body && noAuth.body.error === 'bad key', 'GET /api/behaviors without the local key is 401 bad key')
    const badAuth = await getBeh({ 'x-hos': 'wrong' })
    assert(badAuth.status === 401 && badAuth.body && badAuth.body.error === 'bad key', 'GET /api/behaviors with a wrong key is 401 bad key')

    const empty = await getBeh()
    assert(empty.status === 200 && empty.body && Array.isArray(empty.body.behaviors) && empty.body.behaviors.length === 0, 'missing behaviors dir returns 200 with an empty behaviors list')

    fs.mkdirSync(path.join(behaviorsDir, 'sub'), { recursive: true })
    fs.writeFileSync(path.join(behaviorsDir, 'voice-submit.md'), '# Voice submit\r\nON @Voice.release(audio):\r\n  RETURN\r\n', 'utf8')
    fs.writeFileSync(path.join(behaviorsDir, 'skip-question.md'), '---\nhome: screen\n---\nON @Screen.skip():\n  RETURN\n', 'utf8')
    fs.writeFileSync(path.join(behaviorsDir, 'notes.txt'), 'not a behavior\n', 'utf8')
    fs.writeFileSync(path.join(behaviorsDir, '.draft.md'), '# Hidden\nRETURN\n', 'utf8')
    fs.writeFileSync(path.join(behaviorsDir, 'sub', 'inner.md'), '# Inner\nRETURN\n', 'utf8')

    const listed = await getBeh()
    assert(listed.status === 200 && listed.body && Array.isArray(listed.body.behaviors), 'GET /api/behaviors returns a behaviors array')
    const list = (listed.body && listed.body.behaviors) || []
    assert(list.length === 2, `only the two top-level .md files are returned (got ${list.length})`)
    assert(deepEqual(list.map((b) => b.name), ['skip-question', 'voice-submit']), 'behaviors are sorted by name')
    assert(!list.some((b) => b.name === '.draft' || b.name === 'inner' || b.name === 'notes'), 'dotfiles, .txt files and subdirectories are ignored')

    const voice = list.find((b) => b.name === 'voice-submit')
    const skip = list.find((b) => b.name === 'skip-question')
    assert(!!voice && !!skip, 'both markdown files become behavior records')
    assert(voice.title === 'Voice submit', 'heading title is extracted from voice-submit.md')
    assert(!voice.text.includes('\r') && voice.text.includes('ON @Voice.release(audio):') && voice.text.includes('RETURN'), 'CRLF file text is normalized to LF')
    assert(voice.home === undefined, 'file without front-matter home has no home field')
    assert(skip.title === 'Skip question', 'slug fallback title prettifies skip-question.md')
    assert(skip.home === 'screen', 'front-matter home is extracted')
    assert(!skip.text.includes('---') && !skip.text.includes('home:') && skip.text.includes('ON @Screen.skip():'), 'front matter is stripped from text')
    assert(!skip.text.includes('\r'), 'front-matter file text has no carriage returns')

    fs.writeFileSync(path.join(behaviorsDir, 'skip-question.md'), '---\nhome: quiz\n---\n# Skip question\nON @Screen.skip():\n  @Voice.reset()\n  RETURN\n', 'utf8')
    const edited = await getBeh()
    const skip2 = edited.body && edited.body.behaviors && edited.body.behaviors.find((b) => b.name === 'skip-question')
    assert(edited.status === 200 && !!skip2 && skip2.home === 'quiz' && skip2.text.includes('@Voice.reset()'), 'editing a file and re-fetching returns fresh text')
    assert(!!skip2 && skip2.title === 'Skip question', 'title is still extracted after the edit')

    fs.writeFileSync(path.join(behaviorsDir, 'alpha.md'), '# Alpha\nRETURN\n', 'utf8')
    const withAlpha = await getBeh()
    assert(withAlpha.status === 200 && deepEqual((withAlpha.body.behaviors || []).map((b) => b.name), ['alpha', 'skip-question', 'voice-submit']), 'a newly added .md file appears sorted on the next fetch')

    const mapAfter = await fetch(`${base}/api/map`, { headers: { 'x-hos': '1' } })
    assert(mapAfter.status === 200, '/api/map still answers 200 after behavior fetches')

    await stopServer(child)
    child = null
  } finally {
    if (child) await stopServer(child)
    try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
  }
}

// =====================================================================================
// 7. Static wiring checks
// =====================================================================================

function section7() {
  console.log('\n7. Static wiring checks')

  const readFile = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
  const rels = [
    'web/src/behaviors/BehaviorView.tsx',
    'web/src/behaviors/BehaviorsPanel.tsx',
    'web/src/map/Map.tsx',
    'web/src/map/api.ts',
    'web/src/playgrounds/behaviors-pills.tsx',
  ]
  for (const rel of rels) {
    assert(fs.existsSync(path.join(ROOT, rel)), `${rel} exists`)
  }

  const bv = readFile('web/src/behaviors/BehaviorView.tsx')
  for (const needle of ['onOpenBox', 'onCreateGhost', 'preventDefault', 'Copy prompt', 'dashed', 'onCopyPrompt']) {
    assert(bv.includes(needle), `BehaviorView.tsx contains ${JSON.stringify(needle)}`)
  }
  assert(bv.includes('selectionchange') || bv.includes('getSelection'), 'BehaviorView.tsx tracks text selection (selectionchange or getSelection)')

  const panel = readFile('web/src/behaviors/BehaviorsPanel.tsx')
  for (const needle of ['renderBehavior', 'BehaviorView', 'aria-label="Behaviors"', 'Refresh']) {
    assert(panel.includes(needle), `BehaviorsPanel.tsx contains ${JSON.stringify(needle)}`)
  }

  const map = readFile('web/src/map/Map.tsx')
  for (const needle of ['BehaviorsPanel', 'renderBehavior', 'api.behaviors', 'Behaviors']) {
    assert(map.includes(needle), `Map.tsx contains ${JSON.stringify(needle)}`)
  }

  const api = readFile('web/src/map/api.ts')
  assert(api.includes('/api/behaviors'), "api.ts contains '/api/behaviors'")
  assert(api.includes('normalizeBehaviors'), 'api.ts contains normalizeBehaviors')

  const pg = readFile('web/src/playgrounds/behaviors-pills.tsx')
  assert(!pg.includes('fetch('), 'behaviors-pills.tsx makes no fetch call')
  assert(!pg.includes("'/api") && !pg.includes('"/api') && !pg.includes('`/api'), 'behaviors-pills.tsx references no /api URL')
  assert(pg.includes('SAMPLE_BEHAVIORS'), 'behaviors-pills.tsx uses SAMPLE_BEHAVIORS')
  assert(/export\s+default\s+/.test(pg), 'behaviors-pills.tsx has a default export')
}

// =====================================================================================
// Run
// =====================================================================================

async function main() {
  const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href)
  const parseMod = await load('web/src/behaviors/parse.ts')
  const promptMod = await load('web/src/behaviors/prompt.ts')
  const samples = await load('web/src/behaviors/samples.ts')

  const { findRefTokens, renderBehavior } = parseMod
  const { partsForSelection, buildPrompt } = promptMod
  const { SAMPLE_BEHAVIORS, SAMPLE_BOXES } = samples

  section1(findRefTokens, renderBehavior, SAMPLE_BEHAVIORS, SAMPLE_BOXES)
  section2(renderBehavior, SAMPLE_BEHAVIORS, SAMPLE_BOXES)
  section3(renderBehavior, SAMPLE_BEHAVIORS, SAMPLE_BOXES)
  section4(renderBehavior, SAMPLE_BEHAVIORS, SAMPLE_BOXES)
  section5(renderBehavior, partsForSelection, buildPrompt, SAMPLE_BEHAVIORS, SAMPLE_BOXES)
  await section6()
  section7()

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
