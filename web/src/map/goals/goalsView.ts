// Pure rules of the goals rail: tidying the server's answer, what a goal touches,
// where its threads and rings go. No React, so scripts/test_goals_view.mjs can run it.

import type { Bounty, Goal, GoalsData, Touch } from '../goalTypes'

export type TouchKind = 'direct' | 'ripple'
export type TouchEntry = { id: string; kind: TouchKind; why: string }
export type BoxBounty = {
  bountyId: string
  sponsor: string
  prize: string
  fit: 'ready' | 'near'
  work: string
}

const record = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const strings = (v: unknown): string[] => list(v).filter((x): x is string => typeof x === 'string')

function normalizeTouch(raw: unknown): Touch | null {
  const r = record(raw)
  if (!r) return null
  const why: Record<string, string> = {}
  for (const [id, text] of Object.entries(record(r.why) ?? {})) if (typeof text === 'string') why[id] = text
  return { direct: strings(r.direct), ripple: strings(r.ripple), why, at: typeof r.at === 'string' ? r.at : '' }
}

function normalizeGoal(raw: unknown, depth: number): Goal | null {
  const r = record(raw)
  if (!r || typeof r.id !== 'string' || !r.id) return null
  return {
    id: r.id,
    title: typeof r.title === 'string' ? r.title : r.id,
    children: depth > 0 ? [] : list(r.children).map((c) => normalizeGoal(c, depth + 1)).filter((g): g is Goal => !!g),
    touch: normalizeTouch(r.touch),
  }
}

/** Throws on anything that is not a goals answer, so an error is never shown as "no goals". */
export function normalizeGoals(raw: unknown): GoalsData {
  const r = record(raw)
  if (!r || !Array.isArray(r.goals)) throw new Error('Not a goals answer.')
  return {
    goals: r.goals.map((g) => normalizeGoal(g, 0)).filter((g): g is Goal => !!g),
    rubric: list(r.rubric)
      .map(record)
      .filter((c): c is Record<string, unknown> => !!c && typeof c.name === 'string')
      .map((c) => ({ name: String(c.name), weight: Number(c.weight) || 0 })),
    bounties: list(r.bounties)
      .map(record)
      .filter((b): b is Record<string, unknown> => !!b && typeof b.id === 'string')
      .map((b) => ({ ...(b as unknown as Bounty), boxes: list(b.boxes) as Bounty['boxes'] })),
    problems: strings(r.problems),
  }
}

export function findGoal(goals: Goal[], id: string | null): Goal | null {
  for (const g of goals) {
    if (g.id === id) return g
    const child = g.children.find((c) => c.id === id)
    if (child) return child
  }
  return null
}

/**
 * Every prize tagged on each box, in bounty order. Slips in a hand-edited file are
 * skipped, and a bounty tagging the same box twice counts once.
 */
export function bountyTagsByBox(bounties: Bounty[]): Map<string, BoxBounty[]> {
  const out = new Map<string, BoxBounty[]>()
  for (const rawBounty of list(bounties)) {
    const bounty = record(rawBounty)
    if (!bounty || typeof bounty.id !== 'string' || !bounty.id) continue
    const sponsor = typeof bounty.sponsor === 'string' ? bounty.sponsor : ''
    const prize = typeof bounty.prize === 'string' ? bounty.prize : ''
    const seen = new Set<string>()
    for (const rawTag of list(bounty.boxes)) {
      const tag = record(rawTag)
      if (!tag || typeof tag.box !== 'string' || !tag.box || seen.has(tag.box)) continue
      if (tag.fit !== 'ready' && tag.fit !== 'near') continue
      if (tag.work !== undefined && typeof tag.work !== 'string') continue
      const work = typeof tag.work === 'string' ? tag.work.trim() : ''
      seen.add(tag.box)
      const entry: BoxBounty = { bountyId: bounty.id, sponsor, prize, fit: tag.fit, work }
      const at = out.get(tag.box)
      if (at) at.push(entry)
      else out.set(tag.box, [entry])
    }
  }
  return out
}

/** What a bounty tag says on the badge. */
export function bountyFitLabel(tag: { fit: 'ready' | 'near'; work: string }): string {
  if (tag.fit === 'ready') return 'qualifies'
  return tag.work.trim() ? `nearly: ${tag.work.trim()}` : 'nearly'
}

/** Direct first, then ripple. A box in both lists counts as direct; deleted boxes are left out. */
export function touchEntries(touch: Touch | null, knownBoxes: { has(id: string): boolean }): TouchEntry[] {
  if (!touch) return []
  const seen = new Set<string>()
  const out: TouchEntry[] = []
  for (const kind of ['direct', 'ripple'] as const) {
    for (const id of touch[kind]) {
      if (seen.has(id) || !knownBoxes.has(id)) continue
      seen.add(id)
      out.push({ id, kind, why: touch.why[id] ?? '' })
    }
  }
  return out
}

export function partsLabel(entries: TouchEntry[]): string {
  if (!entries.length) return 'no parts yet'
  const direct = entries.filter((e) => e.kind === 'direct').length
  const ripple = entries.length - direct
  return [direct && `${direct} direct`, ripple && `${ripple} ripple`].filter(Boolean).join(' · ')
}

/** At least 4 boxes and more than half of them all: time to split the goal. */
export const coversMostOfMap = (touched: number, total: number) => touched >= 4 && touched * 2 > total

export function computedAgo(at: string, now: number): string {
  const then = Date.parse(at)
  if (!Number.isFinite(then)) return ''
  const min = Math.floor((now - then) / 60_000)
  if (min < 1) return 'computed just now'
  if (min < 60) return `computed ${min} min ago`
  if (min < 24 * 60) return `computed ${Math.floor(min / 60)} h ago`
  const days = Math.floor(min / (24 * 60))
  return `computed ${days} ${days === 1 ? 'day' : 'days'} ago`
}

/** The box itself when it is on screen, otherwise the closest parent that is. */
export function nearestVisible(id: string, parents: Map<string, string | null>, isVisible: (id: string) => boolean): string | null {
  const seen = new Set<string>()
  let at: string | null | undefined = id
  while (at && parents.has(at) && !seen.has(at)) {
    if (isVisible(at)) return at
    seen.add(at)
    at = parents.get(at)
  }
  return null
}

/** One mark per visible box; a parent standing in for several hidden ones is direct if any of them is. */
export function boxMarks(entries: TouchEntry[], parents: Map<string, string | null>, isVisible: (id: string) => boolean) {
  const marks = new Map<string, TouchKind>()
  for (const e of entries) {
    const id = nearestVisible(e.id, parents, isVisible)
    if (id && marks.get(id) !== 'direct') marks.set(id, e.kind)
  }
  return [...marks].map(([id, kind]) => ({ id, kind }))
}

export type Point = { x: number; y: number }
export type Rect = { left: number; top: number; right: number; bottom: number }

/** How far a thread runs level out of its card before it turns. All threads share this stub. */
export const STUB = 18

export function threadPath(from: Point, to: Rect): { d: string; end: Point } {
  const bend = from.x + STUB
  const clamp = (v: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, v)))
  const end = { x: clamp(bend, to.left, to.right), y: clamp(from.y, to.top, to.bottom) }
  return { d: `M${Math.round(from.x)} ${Math.round(from.y)}H${Math.round(bend)}L${end.x} ${end.y}`, end }
}
