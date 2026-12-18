// War Room pure logic (0.3.0): lock tape, parent-claim dimming, agent cursors,
// viewer laptop tags and the copy warning. No React and no runtime imports, so
// the plain-node test can load this file directly with type stripping.

import type { LaptopSnapshot, LockState, ServerBox } from './api'

/** How long a laptop snapshot stays fresh before its tags fade. */
export const LAPTOP_QUIET_MS = 15 * 60_000

export interface ClaimDisplay {
  /** Lock tape this box wears itself. Children of a claimed parent wear none. */
  tape?: LockState
  /** True when an ancestor box is claimed, so this box dims instead of wearing tape. */
  dimmed: boolean
}

export interface CopyWarning {
  tone: LockState
  title: string
  body: string
}

export interface AgentSeed {
  /** Stable identity: one cursor per agent, so it glides when the agent changes box. */
  key: string
  boxId: string
  label: string
  status?: string
  quiet: boolean
}

export interface AgentCursorModel extends AgentSeed {
  /** Row on the stack when several agents sit on one box. */
  stack: number
  /** World anchor of the pointer (top-left corner, or the right edge middle of a leaf row). */
  x: number
  y: number
  anchor: 'corner' | 'side'
}

export function lockOf(value: unknown): LockState | undefined {
  return value === 'red' || value === 'amber' ? value : undefined
}

/**
 * Which boxes wear lock tape and which dim inside a claimed parent.
 * A box with an owner and children claims the whole group: it wears its own
 * tape, and its children (and their children) dim instead of wearing tape.
 */
export function claimDisplay(boxes: ServerBox[]): Map<string, ClaimDisplay> {
  const byId = new Map(boxes.map((b) => [b.id, b]))
  const children = new Map<string, string[]>()
  for (const b of boxes) {
    if (!b.parent || b.parent === b.id || !byId.has(b.parent)) continue
    const list = children.get(b.parent)
    if (list) list.push(b.id)
    else children.set(b.parent, [b.id])
  }
  const claimedParent = new Set<string>()
  for (const b of boxes) {
    // A claimed parent still carries a lock from the server; a finished or merged one has none and stops dimming its children.
    if (String(b.owner ?? '').trim() && lockOf(b.lock) && (children.get(b.id)?.length ?? 0) > 0) claimedParent.add(b.id)
  }
  const dimMemo = new Map<string, boolean>()
  const underClaimedParent = (id: string, seen: Set<string>): boolean => {
    const cached = dimMemo.get(id)
    if (cached !== undefined) return cached
    if (seen.has(id)) return false
    seen.add(id)
    const parentId = byId.get(id)?.parent
    const parent = parentId && parentId !== id ? byId.get(parentId) : undefined
    const result = !!parent && (claimedParent.has(parent.id) || underClaimedParent(parent.id, seen))
    dimMemo.set(id, result)
    return result
  }
  const out = new Map<string, ClaimDisplay>()
  for (const b of boxes) {
    const dimmed = underClaimedParent(b.id, new Set())
    out.set(b.id, { dimmed, tape: dimmed ? undefined : lockOf(b.lock) })
  }
  return out
}

/** Give cursors that share a box neat rows: sorted by label within each box. */
export function assignCursorStacks<T extends { boxId: string; label: string }>(items: T[]): (T & { stack: number })[] {
  const rows = new Map<string, number>()
  return [...items]
    .sort((a, b) => a.boxId.localeCompare(b.boxId) || a.label.toLowerCase().localeCompare(b.label.toLowerCase()))
    .map((item) => {
      const stack = rows.get(item.boxId) ?? 0
      rows.set(item.boxId, stack + 1)
      return { ...item, stack }
    })
}

/**
 * One cursor per active agent: boxes with an owner, limited to boxes currently
 * on screen. The latest report names the agent and supplies the status pill.
 */
export function agentSeeds(boxes: ServerBox[], visibleIds: Iterable<string>): (AgentSeed & { stack: number })[] {
  const visible = new Set(visibleIds)
  const agents = new Map<string, AgentSeed>()
  for (const box of [...boxes].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!visible.has(box.id)) continue
    const owner = String(box.owner ?? '').trim()
    if (!owner) continue
    // Finished boxes keep their last owner; only live claims get a cursor.
    if (box.status === 'solid') continue
    // Human cursors are not drawn: a person who pressed Claim on the map is owner and claimer at once.
    if (box.by && sameWords(box.by, owner)) continue
    const key = owner.toLowerCase()
    if (agents.has(key)) continue
    const live = box.live
    const label = (live?.who || owner).trim() || owner
    const status = live?.lines?.[0]?.trim() || undefined
    agents.set(key, {
      key,
      boxId: box.id,
      label,
      ...(status ? { status } : {}),
      quiet: box.quiet === true,
    })
  }
  return assignCursorStacks([...agents.values()])
}

const words = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase()
const sameWords = (a: string, b: string) => words(a) === words(b)

/** The viewer's laptop row, matched the same calm way names are matched elsewhere. */
export function viewerLaptop(
  laptops: Record<string, LaptopSnapshot> | undefined,
  viewer: string,
): LaptopSnapshot | undefined {
  const name = viewer.trim()
  if (!laptops || !name) return undefined
  if (Object.prototype.hasOwnProperty.call(laptops, name)) return laptops[name]
  const lower = words(name)
  for (const [key, value] of Object.entries(laptops)) {
    if (words(key) === lower) return value
  }
  // Local mode: the page calls the viewer "You" while hos sends the saved name. With one laptop row, it is theirs.
  const keys = Object.keys(laptops)
  if (lower === 'you' && keys.length === 1) return laptops[keys[0]]
  return undefined
}

/** Whole commits behind origin/main, or 0 when missing or malformed. */
export function behindCount(laptop: LaptopSnapshot | undefined): number {
  if (!laptop) return 0
  const n = laptop.behind as unknown
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/** A laptop row older than 15 minutes is quiet: the UI fades its tag. */
export function isLaptopQuiet(laptop: LaptopSnapshot | undefined, now: number): boolean {
  if (!laptop?.at) return false
  const ms = Date.parse(laptop.at)
  if (!Number.isFinite(ms)) return false
  return now - ms > LAPTOP_QUIET_MS
}

/** Short warning for copying a prompt out of a locked box. Never blocks copying. */
export function copyWarningFor(
  lock: LockState | undefined,
  title: string,
  owner?: string,
  branch?: string,
): CopyWarning | undefined {
  if (lock !== 'red' && lock !== 'amber') return undefined
  const name = title.trim() || 'this box'
  const who = (owner ?? '').trim()
  if (lock === 'red') {
    return {
      tone: 'red',
      title: 'This box is locked',
      body: `${who || 'An agent'} is editing “${name}” right now. You can still copy the prompt; check the box first so two agents don't collide.`,
    }
  }
  const cleanBranch = (branch ?? '').trim()
  const onBranch = cleanBranch && cleanBranch !== 'main' ? ` on ${cleanBranch}` : ''
  return {
    tone: 'amber',
    title: 'Waiting on review or merge',
    body: `${who ? `${who}’s change to` : 'A change to'} “${name}”${onBranch} hasn’t merged yet. Copy the prompt if you’re reviewing it or building on it.`,
  }
}
