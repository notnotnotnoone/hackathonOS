// Priority score and roulette eligibility: the pure rules of Spin (0.7.0).
// No React and no runtime imports, so scripts/test_roll_score.mjs can import
// this file directly in plain Node.

import type { BoxKind, Importance, Pick, Score } from './types'

export type RollBountyTag = { bountyId?: unknown; prize?: unknown; fit?: unknown }

export type RollBox = {
  id: string
  title?: string | null
  parent?: string | null
  path?: string | null
  owner?: string | null
  kind?: BoxKind | string | null
  importance?: Importance | string | null
  category?: string | null
  tasteLocked?: boolean | null
  sealed?: boolean | null
  children?: RollBox[] | null
}

export type RollContext = {
  rubric?: readonly { name?: unknown; weight?: unknown }[] | null
  bountyTags?:
    | ReadonlyMap<string, readonly RollBountyTag[]>
    | Record<string, readonly RollBountyTag[] | undefined>
    | null
  levels?: ReadonlyMap<string, number> | Record<string, number | undefined> | null
}

const IMPORTANCE_VALUE: Record<Importance, number> = { hero: 3, core: 2, sidequest: 1 }
const IMPORTANCE_LABEL: Record<Importance, string> = { hero: 'Hero', core: 'Core', sidequest: 'Sidequest' }

type CleanRubric = { name: string; key: string; weight: number }
type BountyTerm = { value: number; near: number; ready: number }

/** Keep score arithmetic free of floating-point dust so equal maths ties cleanly. */
const tidy = (n: number) => Math.round(n * 1e9) / 1e9

const oneLine = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')

function importanceOf(box: RollBox): Importance {
  return box.importance === 'hero' || box.importance === 'core' || box.importance === 'sidequest' ? box.importance : 'core'
}

function kindOf(box: RollBox): BoxKind {
  return box.kind === 'backend' ? 'backend' : 'frontend'
}

function cleanRubric(rubric: RollContext['rubric']): CleanRubric[] {
  if (!Array.isArray(rubric)) return []
  const out: CleanRubric[] = []
  for (const raw of rubric) {
    if (!raw || typeof raw !== 'object') continue
    const name = oneLine((raw as { name?: unknown }).name)
    if (!name) continue
    const rawWeight = (raw as { weight?: unknown }).weight
    const weight = typeof rawWeight === 'number' ? rawWeight : typeof rawWeight === 'string' && rawWeight.trim() ? Number(rawWeight) : NaN
    if (!Number.isFinite(weight)) continue
    out.push({ name, key: name.toLowerCase(), weight: Math.max(0, weight) })
  }
  return out
}

function formatNumber(n: number): string {
  return String(Math.round(n * 100) / 100)
}

function rubricTerm(box: RollBox, rubric: CleanRubric[]): { factor: number; why: string } {
  if (!rubric.length) return { factor: 1, why: 'no rubric yet' }
  const category = oneLine(box.category)
  if (category) {
    const key = category.toLowerCase()
    const hit = rubric.find((c) => c.key === key)
    if (hit) return { factor: hit.weight / 100, why: `${hit.name} is ${formatNumber(hit.weight)}% of the rubric` }
  }
  const noun = rubric.length === 1 ? 'category' : 'categories'
  const why = category
    ? `${category} is not in the rubric, split across ${rubric.length} ${noun}`
    : `no category set, split across ${rubric.length} ${noun}`
  return { factor: 1 / rubric.length, why }
}

function levelOf(id: string, levels: RollContext['levels']): number {
  if (!levels) return 0
  let raw: unknown
  if (typeof (levels as { get?: unknown }).get === 'function') raw = (levels as ReadonlyMap<string, unknown>).get(id)
  else if (Object.prototype.hasOwnProperty.call(levels, id)) raw = (levels as Record<string, unknown>)[id]
  const n = typeof raw === 'number' ? raw : NaN
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

function bountyTerm(id: string, bountyTags: RollContext['bountyTags']): BountyTerm {
  const none: BountyTerm = { value: 0, near: 0, ready: 0 }
  if (!bountyTags || !id) return none
  let rawTags: unknown
  if (typeof (bountyTags as { get?: unknown }).get === 'function') rawTags = (bountyTags as ReadonlyMap<string, unknown>).get(id)
  else if (Object.prototype.hasOwnProperty.call(bountyTags, id)) rawTags = (bountyTags as Record<string, unknown>)[id]
  if (!Array.isArray(rawTags)) return none
  // One entry per distinct prize; a prize tagged twice keeps its better fit.
  const best = new Map<string, number>()
  for (let i = 0; i < rawTags.length; i++) {
    const tag = rawTags[i]
    if (!tag || typeof tag !== 'object') continue
    const t = tag as Record<string, unknown>
    const fit = t.fit === 'near' ? 0.3 : t.fit === 'ready' ? 0.1 : 0
    if (!fit) continue
    const bountyId = oneLine(t.bountyId)
    const prize = oneLine(t.prize)
    const key = bountyId ? `id:${bountyId}` : prize ? `prize:${prize.toLowerCase()}` : `tag:${i}`
    const prev = best.get(key) ?? 0
    if (fit > prev) best.set(key, fit)
  }
  let near = 0
  let ready = 0
  let sum = 0
  for (const fit of best.values()) {
    if (fit === 0.3) near += 1
    else ready += 1
    sum += fit
  }
  return { value: Math.min(0.6, sum), near, ready }
}

function bountyWhy(b: BountyTerm): string {
  const bountyNoun = (n: number) => (n === 1 ? 'bounty' : 'bounties')
  if (b.near && b.ready) return `near ${b.near} ${bountyNoun(b.near)} and ready for ${b.ready}`
  if (b.near) return `near ${b.near} ${bountyNoun(b.near)}`
  if (b.ready) return `ready for ${b.ready} ${bountyNoun(b.ready)}`
  return ''
}

function titleOf(box: RollBox): string {
  return oneLine(box.title) || 'Untitled'
}

function slug(value: unknown): string {
  return (
    String(value ?? '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'box'
  )
}

function scoreWith(box: RollBox, rubric: CleanRubric[], ctx: RollContext): Score {
  const importance = IMPORTANCE_VALUE[importanceOf(box)]
  const id = typeof box.id === 'string' ? box.id : ''
  const rubricRaw = rubricTerm(box, rubric).factor
  const level = levelOf(id, ctx.levels)
  const hungerRaw = 1 / (level + 1)
  const bountyRaw = bountyTerm(id, ctx.bountyTags).value
  return {
    total: tidy(importance * rubricRaw * hungerRaw + bountyRaw),
    importance,
    rubric: tidy(rubricRaw),
    hunger: tidy(hungerRaw),
    bounty: tidy(bountyRaw),
    level,
  }
}

/** The score breakdown for one box against the rubric, bounties and levels. */
export function scoreBox(box: RollBox, ctx: RollContext = {}): Score {
  const safe = box && typeof box === 'object' ? box : ({ id: '' } as RollBox)
  const context = ctx && typeof ctx === 'object' ? ctx : {}
  return scoreWith(safe, cleanRubric(context.rubric), context)
}

function isLeaf(box: RollBox, boxes: readonly RollBox[]): boolean {
  if (Array.isArray(box.children) && box.children.length > 0) return false
  if (Array.isArray(boxes)) {
    for (const other of boxes) {
      if (!other || typeof other !== 'object') continue
      if (other.id !== box.id && other.parent === box.id) return false
    }
  }
  return true
}

/**
 * Whether the roulette may offer this box: a leaf that is not sealed, not claimed
 * by anyone, and not a taste-locked frontend box (visual work). Pass the whole
 * box list so parent boxes are recognised as non-leaves in flat lists too.
 */
export function isEligible(box: RollBox, boxes: readonly RollBox[] = []): boolean {
  if (!box || typeof box !== 'object') return false
  if (typeof box.id !== 'string' || !box.id) return false
  if (Array.isArray(box.children) && box.children.length > 0) return false
  if (!isLeaf(box, boxes)) return false
  if (box.sealed === true) return false
  if (oneLine(box.owner)) return false
  if (box.tasteLocked === true && kindOf(box) === 'frontend') return false
  return true
}

/** Flatten nested trees (and drop junk or duplicate ids) without touching the input. */
function flattenBoxes(boxes: readonly RollBox[]): RollBox[] {
  const out: RollBox[] = []
  const seen = new Set<string>()
  const add = (raw: unknown, parentId: string | null) => {
    if (!raw || typeof raw !== 'object') return
    const b = raw as RollBox
    if (typeof b.id !== 'string' || !b.id || seen.has(b.id)) return
    seen.add(b.id)
    const kids = Array.isArray(b.children) ? b.children : []
    // The page's tree has a made-up 'root' box that the server and `hos` do not know.
    if (b.id === 'root') {
      for (const kid of kids) add(kid, null)
      return
    }
    const parent = typeof b.parent === 'string' && b.parent ? b.parent : parentId
    out.push({ ...b, parent, children: kids.length ? kids : undefined })
    for (const kid of kids) add(kid, b.id)
  }
  if (Array.isArray(boxes)) for (const raw of boxes) add(raw, null)
  return out
}

function pathOf(box: RollBox, byId: Map<string, RollBox>): string {
  const given = oneLine(box.path)
  if (given) return given
  const parts: string[] = []
  const seen = new Set<string>()
  let cur: RollBox | undefined = box
  while (cur && typeof cur.id === 'string' && !seen.has(cur.id)) {
    seen.add(cur.id)
    parts.unshift(slug(cur.title))
    cur = cur.parent ? byId.get(cur.parent) : undefined
  }
  return parts.join('/') || slug(box.title)
}

function whyFor(box: RollBox, rubric: CleanRubric[], ctx: RollContext, score: Score): string {
  const clauses = [
    IMPORTANCE_LABEL[importanceOf(box)],
    rubricTerm(box, rubric).why,
    score.level === 0 ? 'never leveled' : `level ${score.level}`,
  ]
  const id = typeof box.id === 'string' ? box.id : ''
  const bounty = bountyWhy(bountyTerm(id, ctx.bountyTags))
  if (bounty) clauses.push(bounty)
  return `${clauses.join(', ')}.`
}

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** Every eligible leaf box, best score first. Ties break by title, then id. No randomness. */
export function rankPicks(boxes: readonly RollBox[], ctx: RollContext = {}): Pick[] {
  const context = ctx && typeof ctx === 'object' ? ctx : {}
  const rubric = cleanRubric(context.rubric)
  const flat = flattenBoxes(boxes)
  const byId = new Map(flat.map((b) => [b.id, b]))
  const picks: Pick[] = []
  for (const box of flat) {
    if (!isEligible(box, flat)) continue
    const score = scoreWith(box, rubric, context)
    picks.push({
      id: box.id,
      title: titleOf(box),
      path: pathOf(box, byId),
      score,
      why: whyFor(box, rubric, context, score),
    })
  }
  picks.sort(
    (a, b) =>
      b.score.total - a.score.total ||
      compareText(a.title.toLowerCase(), b.title.toLowerCase()) ||
      compareText(a.title, b.title) ||
      compareText(a.id, b.id),
  )
  return picks
}
