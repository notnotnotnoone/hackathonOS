// A scripted hour of team activity for the prototype's Simulate button.
// It only edits the placeholder tree; real maps will be driven by `hos` reports.

import type { MapNode } from './data'

export type SimEvent =
  | { at: number; kind: 'build'; feature: string; part: number }
  | { at: number; kind: 'claim'; feature: string; who: string; agent: string }

/** Minutes of simulated time per real second. */
export const SIM_SPEED = 2.5
export const SIM_LENGTH = 60
/** A claim with no report for this long is released. */
export const STALE_AFTER = 30

export const SCRIPT: SimEvent[] = [
  { at: 3, kind: 'build', feature: 'quick-add', part: 2 },
  { at: 6, kind: 'build', feature: 'week-view', part: 3 },
  { at: 9, kind: 'build', feature: 'quick-add', part: 3 },
  { at: 11, kind: 'claim', feature: 'projects', who: 'Owner', agent: 'opencode' },
  { at: 14, kind: 'build', feature: 'week-view', part: 4 },
  { at: 19, kind: 'build', feature: 'quick-add', part: 4 },
  { at: 21, kind: 'claim', feature: 'calendar-sync', who: 'Gretzky', agent: 'gemini' },
  { at: 24, kind: 'build', feature: 'projects', part: 0 },
  { at: 28, kind: 'build', feature: 'week-view', part: 5 },
  { at: 31, kind: 'build', feature: 'calendar-sync', part: 1 },
  { at: 34, kind: 'build', feature: 'projects', part: 1 },
  { at: 37, kind: 'claim', feature: 'notes-list', who: 'Jeremy', agent: 'claude-2' },
  { at: 40, kind: 'build', feature: 'calendar-sync', part: 2 },
  { at: 43, kind: 'build', feature: 'notes-list', part: 0 },
  { at: 46, kind: 'build', feature: 'projects', part: 2 },
  { at: 49, kind: 'build', feature: 'notes-list', part: 1 },
  { at: 52, kind: 'build', feature: 'calendar-sync', part: 3 },
  { at: 55, kind: 'build', feature: 'projects', part: 3 },
  { at: 58, kind: 'build', feature: 'notes-list', part: 2 },
]

export interface Happening {
  id: number
  who?: string
  /** The box it happened to. */
  box: string
  text: string
  tone: 'built' | 'claim' | 'release' | 'stale'
}

/** Copy-on-write update of one node by id. */
export function edit(n: MapNode, id: string, fn: (n: MapNode) => MapNode): MapNode {
  if (n.id === id) return fn(n)
  if (!n.children) return n
  let changed = false
  const children = n.children.map((c) => {
    const next = edit(c, id, fn)
    if (next !== c) changed = true
    return next
  })
  return changed ? { ...n, children } : n
}

export function find(n: MapNode, id: string): MapNode | undefined {
  if (n.id === id) return n
  for (const c of n.children ?? []) {
    const hit = find(c, id)
    if (hit) return hit
  }
}

/** Parents take their state from their parts. */
function derive(n: MapNode): MapNode {
  if (!n.children?.length) return n
  const children = n.children.map(derive)
  const states = children.map((c) => c.state)
  const state = states.every((s) => s === 'built') ? 'built' : n.claim || states.some((s) => s !== 'planned') ? 'building' : 'planned'
  return { ...n, children, state }
}

export interface StepResult {
  tree: MapNode
  /** Parts that just became built; the map sends a pulse up from each. */
  built: string[]
  said: Omit<Happening, 'id'>[]
}

/** Advance the tree by one simulated minute. */
export function step(tree: MapNode, minute: number): StepResult {
  const built: string[] = []
  const said: Omit<Happening, 'id'>[] = []

  // Claims age; a silent claim goes stale and is released at the limit.
  const age = (n: MapNode): MapNode => {
    let next = n
    if (n.claim) {
      const c = { ...n.claim, minutes: (n.claim.minutes ?? 0) + 1 }
      if (c.silentFor !== undefined) c.silentFor += 1
      if (c.silentFor !== undefined && c.silentFor >= STALE_AFTER) {
        said.push({ who: c.who, text: `${n.title} released: ${c.who}'s agent went quiet for ${STALE_AFTER} minutes`, tone: 'release', box: n.id })
        next = { ...n, claim: undefined, owner: undefined }
      } else next = { ...n, claim: c }
    }
    return next.children ? { ...next, children: next.children.map(age) } : next
  }
  tree = age(tree)

  for (const ev of SCRIPT.filter((e) => e.at === minute)) {
    const f = find(tree, ev.feature)
    if (!f?.children) continue
    if (ev.kind === 'claim') {
      tree = edit(tree, ev.feature, (n) => ({
        ...n,
        owner: ev.who,
        claim: { who: ev.who, agent: ev.agent, minutes: 0 },
        children: n.children!.map((c, i) => (i === 0 && c.state === 'planned' ? { ...c, state: 'building' } : c)),
      }))
      said.push({ who: ev.who, text: `${ev.who} claimed ${f.title} with ${ev.agent}`, tone: 'claim', box: f.id })
      continue
    }
    const part = f.children[ev.part]
    if (!part || part.state === 'built') continue
    built.push(part.id)
    tree = edit(tree, ev.feature, (n) => {
      const children = n.children!.map((c, i) =>
        i === ev.part ? { ...c, state: 'built' as const } : i === ev.part + 1 && c.state === 'planned' ? { ...c, state: 'building' as const } : c,
      )
      const done = children.every((c) => c.state === 'built')
      // A build is a report, so a quiet claim is fresh again.
      const claim = n.claim && !done ? { ...n.claim, silentFor: undefined } : undefined
      return { ...n, children, claim }
    })
    const who = f.claim?.who ?? f.owner
    const done = find(tree, ev.feature)!.children!.every((c) => c.state === 'built')
    said.push({ who, text: done ? `${f.title} is finished. ${who}'s claim is released` : `${who ?? 'Someone'}'s agent built ${part.title}`, tone: 'built', box: f.id })
  }

  // Warn once when a claim crosses the halfway mark of going stale.
  const warn = (n: MapNode) => {
    if (n.claim?.silentFor === 20) said.push({ who: n.claim.who, text: `No report on ${n.title} for 20 minutes`, tone: 'stale', box: n.id })
    n.children?.forEach(warn)
  }
  warn(tree)

  return { tree: derive(tree), built, said }
}

/** Reverse a single-cubic edge path so a pulse can travel child → parent. */
export function reversePath(d: string) {
  const n = d.match(/-?\d+(\.\d+)?/g)!.map(Number)
  const [x1, y1, c1x, c1y, c2x, c2y, x2, y2] = n
  return `M ${x2} ${y2} C ${c2x} ${c2y} ${c1x} ${c1y} ${x1} ${y1}`
}
