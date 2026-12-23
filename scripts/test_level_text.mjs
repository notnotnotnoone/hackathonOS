// Level text and traits controls rules. Run: node scripts/test_level_text.mjs
// Needs Node 22.18 or newer: it imports the .ts file directly.
import assert from 'node:assert/strict'
import {
  categoryChoices,
  categoryValue,
  boxFaceText,
  levelOf,
  normalizeLevels,
  parseTraits,
  resolveTraits,
  sealLabel,
  traitPatch,
  traitsSignature,
} from '../web/src/map/roll/traitsView.ts'

assert.deepEqual(
  parseTraits({
    kind: 'backend',
    importance: 'hero',
    category: '  Design  ',
    tasteLocked: true,
    sealed: true,
    unknown: 'ignored',
  }),
  { kind: 'backend', importance: 'hero', category: 'Design', tasteLocked: true, sealed: true },
)
assert.deepEqual(parseTraits({ kind: 'bogus', importance: 'big', category: '   ', tasteLocked: 'yes', sealed: 'true' }), {})
assert.deepEqual(parseTraits({ sealed: true }), {}, 'sealed without a backend kind is dropped')
assert.deepEqual(parseTraits({ kind: 'frontend', sealed: true }), { kind: 'frontend' })
assert.deepEqual(parseTraits(null), {})
assert.deepEqual(parseTraits([]), {})
console.log('  ok  traits parse tolerantly and drops junk')

assert.deepEqual(resolveTraits({}), {
  kind: 'frontend',
  importance: 'core',
  category: '',
  tasteLocked: false,
  sealed: false,
})
assert.deepEqual(resolveTraits({ kind: 'backend', sealed: true }), {
  kind: 'backend',
  importance: 'core',
  category: '',
  tasteLocked: false,
  sealed: true,
})
assert.equal(resolveTraits({ kind: 'backend', sealed: false }).sealed, false)
console.log('  ok  unset traits mean frontend, core, no category, unlocked, unsealed')

assert.deepEqual(normalizeLevels(undefined), {})
assert.deepEqual(normalizeLevels(null), {})
assert.deepEqual(normalizeLevels([]), {})
assert.deepEqual(
  normalizeLevels({ mic: 4, quiz: '2', bad: 'x', zero: 0, neg: -3, frac: 2.9, '': 5, gone: null }),
  { mic: 4, quiz: 2, frac: 2 },
)
assert.equal(levelOf({ mic: 4 }, 'mic'), 4)
assert.equal(levelOf({ mic: 4 }, 'quiz'), 0)
assert.equal(levelOf(undefined, 'mic'), 0)
assert.equal(levelOf([], 'mic'), 0)
console.log('  ok  levels are cleaned per box and default to zero')

assert.deepEqual(boxFaceText({ kind: 'frontend' }, 0), { level: null, sealed: false })
assert.deepEqual(boxFaceText({}, 4), { level: 'Lv. 4', sealed: false })
assert.deepEqual(boxFaceText({ kind: 'frontend' }, 2.9), { level: 'Lv. 2', sealed: false })
assert.deepEqual(boxFaceText({ kind: 'backend' }, 3), { level: null, sealed: false })
assert.deepEqual(boxFaceText({ kind: 'backend', sealed: true }, 3), { level: null, sealed: true })
assert.deepEqual(boxFaceText({ sealed: true }, 3), { level: 'Lv. 3', sealed: false })
assert.deepEqual(boxFaceText(undefined, -1), { level: null, sealed: false })
console.log('  ok  boxes show Lv. for frontend and Sealed for sealed backend')

const rubric = [
  { name: 'Design', weight: 30 },
  { name: 'Works in a live demo', weight: 40 },
  { name: 'design', weight: 10 },
  null,
  { weight: 5 },
  { name: '  ' },
]
assert.deepEqual(categoryChoices(rubric, ''), ['Design', 'Works in a live demo'])
assert.deepEqual(categoryChoices(rubric, 'Speed'), ['Design', 'Works in a live demo', 'Speed'])
assert.deepEqual(categoryChoices(rubric, 'design'), ['Design', 'Works in a live demo'])
assert.deepEqual(categoryChoices(undefined, 'Speed'), ['Speed'])
assert.deepEqual(categoryChoices([], ''), [])
assert.equal(categoryValue(['Design', 'Speed'], '  design '), 'Design')
assert.equal(categoryValue(['Design'], ''), '')
assert.equal(categoryValue(['Design'], 'Other'), 'Other')
console.log('  ok  category picker follows the rubric and keeps an unlisted current value')

assert.equal(sealLabel({ kind: 'frontend' }), null)
assert.equal(sealLabel({}), null)
assert.equal(sealLabel({ kind: 'backend' }), 'Seal (behaviors pass)')
assert.equal(sealLabel({ kind: 'backend', sealed: true }), 'Unseal')
console.log('  ok  only backend boxes offer the seal toggle')

assert.deepEqual(traitPatch('kind', 'backend'), { kind: 'backend' })
assert.equal(traitPatch('kind', 'server'), null)
assert.deepEqual(traitPatch('importance', 'sidequest'), { importance: 'sidequest' })
assert.equal(traitPatch('importance', 'large'), null)
assert.deepEqual(traitPatch('category', ' Design '), { category: 'Design' })
assert.deepEqual(traitPatch('category', ''), { category: null })
assert.deepEqual(traitPatch('category', null), { category: null })
assert.equal(traitPatch('category', 3), null)
assert.deepEqual(traitPatch('tasteLocked', true), { tasteLocked: true })
assert.equal(traitPatch('tasteLocked', 'true'), null)
assert.deepEqual(traitPatch('sealed', false), { sealed: false })
assert.equal(traitPatch('sealed', 1), null)
console.log('  ok  trait changes become safe op fields or are rejected')

assert.equal(traitsSignature({ kind: 'backend', sealed: true }), 'backend|core||0|1')
assert.notEqual(traitsSignature({ kind: 'backend' }), traitsSignature({ kind: 'backend', sealed: true }))
console.log('  ok  trait signature changes when any trait changes')

console.log('level text tests passed')
