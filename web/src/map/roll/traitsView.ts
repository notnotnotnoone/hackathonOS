// Pure rules for box traits and levels on the page (Spin 0.7.0).
// No React and no runtime imports, so scripts/test_level_text.mjs can import
// this file directly in plain Node.

import type { BoxKind, BoxTraits, Importance } from './types'

export type TraitField = 'kind' | 'importance' | 'category' | 'tasteLocked' | 'sealed'

export type TraitPatch = {
  kind?: BoxKind
  importance?: Importance
  category?: string | null
  tasteLocked?: boolean
  sealed?: boolean
}

export type ResolvedTraits = {
  kind: BoxKind
  importance: Importance
  category: string
  tasteLocked: boolean
  sealed: boolean
}

export type BoxFaceText = { level: string | null; sealed: boolean }

export const KIND_OPTIONS: readonly { value: BoxKind; label: string }[] = [
  { value: 'frontend', label: 'Frontend' },
  { value: 'backend', label: 'Backend' },
]

export const IMPORTANCE_OPTIONS: readonly { value: Importance; label: string }[] = [
  { value: 'hero', label: 'Hero' },
  { value: 'core', label: 'Core' },
  { value: 'sidequest', label: 'Sidequest' },
]

const isKind = (value: unknown): value is BoxKind => value === 'frontend' || value === 'backend'
const isImportance = (value: unknown): value is Importance =>
  value === 'hero' || value === 'core' || value === 'sidequest'

const asRecord = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}

/** Valid trait fields from a server box; junk and unknown keys are dropped. */
export function parseTraits(raw: unknown): BoxTraits {
  const b = asRecord(raw)
  const out: BoxTraits = {}
  if (isKind(b.kind)) out.kind = b.kind
  if (isImportance(b.importance)) out.importance = b.importance
  if (typeof b.category === 'string') {
    const category = b.category.trim()
    if (category) out.category = category
  }
  if (b.tasteLocked === true) out.tasteLocked = true
  // Only a backend box can be sealed; ignore a hand-edited frontend flag.
  if (b.sealed === true && b.kind === 'backend') out.sealed = true
  return out
}

/** Apply defaults: unset means frontend, core, no category, not locked, not sealed. */
export function resolveTraits(raw: unknown): ResolvedTraits {
  const t = parseTraits(raw)
  return {
    kind: t.kind ?? 'frontend',
    importance: t.importance ?? 'core',
    category: t.category ?? '',
    tasteLocked: t.tasteLocked === true,
    sealed: t.kind === 'backend' && t.sealed === true,
  }
}

/** Stable signature of a box's resolved traits, for resetting the trait form. */
export function traitsSignature(raw: unknown): string {
  const t = resolveTraits(raw)
  return `${t.kind}|${t.importance}|${t.category}|${t.tasteLocked ? 1 : 0}|${t.sealed ? 1 : 0}`
}

/** Counted levels per box id, with junk dropped. Missing or broken input gives {}. */
export function normalizeLevels(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, number> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const boxId = key.trim()
    if (!boxId) continue
    const n =
      typeof value === 'number'
        ? value
        : typeof value === 'string' && value.trim()
          ? Number(value)
          : NaN
    if (!Number.isFinite(n) || n < 1) continue
    out[boxId] = Math.floor(n)
  }
  return out
}

/** One box's level; anything missing or invalid is 0. */
export function levelOf(levels: unknown, boxId: string): number {
  if (!levels || typeof levels !== 'object' || Array.isArray(levels) || !boxId) return 0
  const raw = (levels as Record<string, unknown>)[boxId]
  const n = typeof raw === 'number' ? raw : NaN
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 0
}

/** Plain text a box shows on the map: frontend level or Sealed. Nothing at level 0. */
export function boxFaceText(raw: unknown, level: unknown): BoxFaceText {
  const traits = resolveTraits(raw)
  const n = typeof level === 'number' && Number.isFinite(level) && level >= 1 ? Math.floor(level) : 0
  if (traits.sealed) return { level: null, sealed: true }
  if (traits.kind === 'frontend' && n > 0) return { level: `Lv. ${n}`, sealed: false }
  return { level: null, sealed: false }
}

/** Category names from the rubric in order, plus the box's current category when not listed. */
export function categoryChoices(rubric: unknown, current: unknown): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const add = (value: unknown) => {
    const name = typeof value === 'string' ? value.trim() : ''
    const key = name.toLowerCase()
    if (!name || seen.has(key)) return
    seen.add(key)
    out.push(name)
  }
  if (Array.isArray(rubric)) {
    for (const item of rubric) {
      if (item && typeof item === 'object' && !Array.isArray(item)) add((item as { name?: unknown }).name)
    }
  }
  add(current)
  return out
}

/** The option value that matches the box's category, ignoring letter case. */
export function categoryValue(choices: readonly string[], current: unknown): string {
  const text = typeof current === 'string' ? current.trim() : ''
  if (!text) return ''
  const key = text.toLowerCase()
  return choices.find((choice) => choice.toLowerCase() === key) ?? text
}

/** Button text for the backend-only seal toggle; null on a frontend box. */
export function sealLabel(raw: unknown): string | null {
  const traits = resolveTraits(raw)
  if (traits.kind !== 'backend') return null
  return traits.sealed ? 'Unseal' : 'Seal (behaviors pass)'
}

/** Validate one traits form value into the fields of a `traits` op. */
export function traitPatch(field: TraitField, value: unknown): TraitPatch | null {
  switch (field) {
    case 'kind':
      return isKind(value) ? { kind: value } : null
    case 'importance':
      return isImportance(value) ? { importance: value } : null
    case 'category': {
      if (value === null || value === undefined) return { category: null }
      if (typeof value !== 'string') return null
      const category = value.trim()
      return { category: category || null }
    }
    case 'tasteLocked':
      return typeof value === 'boolean' ? { tasteLocked: value } : null
    case 'sealed':
      return typeof value === 'boolean' ? { sealed: value } : null
    default:
      return null
  }
}
