// Pure helpers for the in-memory fake map server behind the Live Hackathon demo.
// Mirrors the parts of server.js the demo uses: claim clocks, lock tape, reviews,
// git snapshots, handoffs, needs, pings, history (undo/redo) and the feed log.

import type { BoxReview, HistoryEntry, LaptopSnapshot, MapOp, ServerNeed, ServerStatus } from '@/map/api'
import type { BeatCtx, HandoffOpts, HistoryRecord, LiveBox, LiveMap, ReviewOpts, UpdateOpts } from './types'

export type { HandoffOpts, ReviewOpts, UpdateOpts }

type StoredReport = { text: string; who: string; at: string; by?: string }
type StoredBox = LiveBox & { report?: StoredReport }

const textOf = (v: unknown, max: number): string => String(v ?? '').slice(0, max)
const labelOf = (v: unknown, max = 40): string => textOf(v, max).trim()
const clip = (v: string, n: number): string => (v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v)
const shortHash = (v: unknown): string => String(v ?? '').slice(0, 7)

function pushNeed(s: LiveMap, from: string, box: string | null, text: string, by?: string): ServerNeed {
  const entry: ServerNeed = {
    id: newId('need'),
    from: textOf(from, 40),
    box,
    text: textOf(text, 500),
  }
  if (by) entry.by = textOf(by, 40)
  if (!Array.isArray(s.needs)) s.needs = []
  s.needs.push(entry)
  return entry
}

function mergedBranches(s: LiveMap): Set<string> {
  const merged = new Set<string>()
  const laptops = s.laptops
  if (!laptops || typeof laptops !== 'object') return merged
  for (const row of Object.values(laptops)) {
    if (!row || typeof row !== 'object' || !Array.isArray(row.merged)) continue
    for (const name of row.merged) {
      if (typeof name === 'string' && name.trim()) merged.add(name.trim())
    }
  }
  return merged
}

function logYou(c: BeatCtx, viewer: string, cmd: string, text: string, boxId?: string): void {
  c.addLog({
    who: viewer,
    whoName: viewer,
    cmd,
    text,
    ...(boxId ? { boxId } : {}),
    tone: 'you',
  })
}

/** Deep copy through JSON, the same way the real store clones maps. */
export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

/** Short unique id for new needs, pings, reviews and user-added boxes. */
export function newId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`
}

/** ISO timestamp for a real wall-clock millisecond value. */
export function iso(now: number): string {
  return new Date(now).toISOString()
}

/** Slug rule shared with tools/hos.js and claimCopy.ts. */
export function slugify(value: unknown): string {
  return (
    String(value ?? '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'box'
  )
}

export function boxOf(s: LiveMap, id: string): LiveBox | undefined {
  return s.boxes.find((b) => b.id === id)
}

/** Box id to hos-style path (e.g. `fridge/add-item`), built from parent links and titles. */
export function pathOf(s: LiveMap, id: string): string {
  const boxes = Array.isArray(s.boxes) ? s.boxes : []
  const byId = new Map(boxes.map((b) => [b.id, b]))
  const box = byId.get(id)
  if (!box) return slugify(id)
  const cache = new Map<string, string>()
  const walk = (b: LiveBox, seen: Set<string>): string => {
    const known = cache.get(b.id)
    if (known !== undefined) return known
    if (seen.has(b.id)) return slugify(b.title)
    seen.add(b.id)
    const parent = b.parent ? byId.get(b.parent) : undefined
    const path = parent ? `${walk(parent, seen)}/${slugify(b.title)}` : slugify(b.title)
    cache.set(b.id, path)
    return path
  }
  return walk(box, new Set())
}

/**
 * Recompute every box's lock tape from real state, mirroring server.js:
 * - none: never claimed (no owner, no branch, no claimedAt), or no owner and no review verdict
 * - red: claimed with no pass/skip/hold review at or after claimedAt (a fail keeps it red)
 * - amber: a pass/skip/hold review exists at or after claimedAt, or a released box has a verdict, and the branch is unmerged
 * - merged: a branch listed in any map.laptops[*].merged clears the lock only when a verdict exists
 */
export function recompute(s: LiveMap): void {
  const merged = mergedBranches(s)
  const reviews = Array.isArray(s.reviews) ? s.reviews : []
  const boxes = Array.isArray(s.boxes) ? s.boxes : []
  for (const box of boxes) {
    if (!box || typeof box !== 'object') continue
    const owner = typeof box.owner === 'string' ? box.owner.trim() : ''
    const branch = typeof box.branch === 'string' ? box.branch.trim() : ''
    const mergedHit = !!branch && merged.has(branch)
    const claimedRaw = typeof box.claimedAt === 'string' ? Date.parse(box.claimedAt) : NaN
    const claimedMs = Number.isFinite(claimedRaw) ? claimedRaw : null
    // Never claimed: no owner, no claim time and no branch recorded.
    if (!owner && !branch && claimedMs === null) {
      delete box.lock
      continue
    }
    // A review counts only when it was recorded at or after this claim.
    const verdict = reviews.some((r) => {
      if (!r || typeof r !== 'object' || r.box !== box.id) return false
      if (typeof r.at !== 'string') return false
      const atMs = Date.parse(r.at)
      if (!Number.isFinite(atMs)) return false
      if (claimedMs !== null && atMs < claimedMs) return false
      return r.verdict === 'pass' || r.verdict === 'skip' || r.verdict === 'hold'
    })
    let next: 'red' | 'amber' | null
    if (!owner) next = verdict && !mergedHit ? 'amber' : null
    // A merged branch clears the lock only once a verdict exists.
    else if (mergedHit) next = verdict ? null : 'red'
    else next = verdict ? 'amber' : 'red'
    if (next === null) delete box.lock
    else box.lock = next
  }
}

/**
 * Record one history revision: bump `s.revision`, push a cloned snapshot (newest last),
 * cap history at 240 entries. `by` is the person credited (used by Undo's toast).
 */
export function commit(s: LiveMap, history: HistoryRecord[], by: string, now: number): void {
  const current = typeof s.revision === 'number' && Number.isFinite(s.revision) ? Math.floor(s.revision) : 0
  s.revision = current + 1
  const snapshot = clone(s)
  snapshot.revision = s.revision
  history.push({ revision: s.revision, at: iso(now), by, snapshot })
  if (history.length > 240) history.splice(0, history.length - 240)
}

/** Newest-first entries for MapApi.history(): `{ revision, at, by, who }`. */
export function historyEntries(history: HistoryRecord[]): HistoryEntry[] {
  const list = Array.isArray(history) ? history : []
  const out: HistoryEntry[] = []
  for (let i = list.length - 1; i >= 0; i--) {
    const h = list[i]
    if (!h || typeof h !== 'object') continue
    out.push({ revision: h.revision, at: h.at, by: h.by, who: h.by })
  }
  return out
}

/** The viewer's own agent label, e.g. `Sam-Claude` (capped at 40 chars). */
export function agentYou(c: Pick<BeatCtx, 'viewer'>): string {
  const base = String(c.viewer ?? '').trim().replace(/\s+/g, '-') || 'You'
  return `${base}-Claude`.slice(0, 40)
}

/**
 * hos claim <path>: no-op when the box is missing or already owned.
 * Sets owner=agent, by=person, status='building', claimedAt=now, branch when given,
 * lastSignal=now, clears quiet/releaseAt, marks a handoff takenBy the person.
 * Recomputes locks. Sets c.actor=by. Logs a `hos claim <path>` feed entry (tone 'claim'),
 * plus a second 'handoff' entry when the box carried a handoff note.
 */
export function claim(s: LiveMap, c: BeatCtx, id: string, o: { agent: string; by: string; branch?: string }): boolean {
  const box = boxOf(s, id)
  if (!box || box.owner) return false
  const agent = labelOf(o.agent, 40)
  const by = labelOf(o.by, 40)
  const now = iso(c.now)
  box.owner = agent
  box.by = by
  box.status = 'building'
  box.claimedAt = now
  if (typeof o.branch === 'string' && o.branch.trim()) box.branch = textOf(o.branch.trim(), 120)
  else delete box.branch
  box.lastSignal = now
  delete box.quiet
  delete box.releaseAt
  if (box.handoff) box.handoff.takenBy = by
  recompute(s)
  c.actor = by
  const path = pathOf(s, id)
  c.addLog({
    who: agent,
    whoName: by,
    cmd: `hos claim ${path}`,
    text: `Claimed ${box.title}${box.branch ? ` on branch ${box.branch}` : ''}.`,
    boxId: id,
    tone: 'claim',
  })
  if (box.handoff) {
    const h = box.handoff
    const branch = h.branch || '?'
    const commitShort = shortHash(h.commit) || '?'
    c.addLog({
      who: agent,
      whoName: by,
      cmd: `handoff note ${path}`,
      text: `Handoff from ${h.who || 'teammate'}: branch ${branch}, commit ${commitShort}.`,
      boxId: id,
      tone: 'handoff',
    })
  }
  return true
}

/** Claim only when the box is currently unowned; otherwise leave it as it is. */
export function ensureClaimed(s: LiveMap, c: BeatCtx, id: string, o: { agent: string; by: string; branch?: string }): void {
  const box = boxOf(s, id)
  if (box && !box.owner) claim(s, c, id, o)
}

/**
 * hos update <path> --pct N "line 1" "line 2": sets box.live { lines, pct, who: agent, at: now },
 * box.report, refreshes lastSignal (clears quiet/releaseAt). Sets c.actor=by.
 * Logs a `hos update ...` feed entry (tone 'update') with text `line 1 → line 2`.
 */
export function update(s: LiveMap, c: BeatCtx, id: string, o: UpdateOpts): void {
  const box = boxOf(s, id) as StoredBox | undefined
  if (!box) return
  const agent = labelOf(o.agent, 40)
  const by = labelOf(o.by, 40)
  const now = iso(c.now)
  const rawLines = Array.isArray(o.lines) ? o.lines : []
  const lines: [string, string] = [textOf(rawLines[0], 120), textOf(rawLines[1], 120)]
  const pct = typeof o.pct === 'number' && Number.isFinite(o.pct) ? Math.max(0, Math.min(100, Math.round(o.pct))) : null
  box.live = { lines, pct, who: agent, at: now }
  box.report = {
    text: lines.filter((l) => l).join('\n').slice(0, 500),
    who: agent,
    at: now,
    ...(by ? { by } : {}),
  }
  box.lastSignal = now
  delete box.quiet
  delete box.releaseAt
  c.actor = by
  const pctFlag = pct !== null ? ` --pct ${pct}` : ''
  c.addLog({
    who: agent,
    whoName: by,
    cmd: `hos update ${pathOf(s, id)}${pctFlag} "${lines[0]}" "${lines[1]}"`,
    text: `${lines[0]} → ${lines[1]}`,
    boxId: id,
    tone: 'update',
  })
}

/**
 * hos done <path>: adds the check-it need `{ from: box.owner || agent, box: id, text: 'finished "<title>". Check it.', by }`.
 * Does NOT turn the box green. Sets c.actor=by. Logs a `hos done <path>` entry (tone 'done').
 */
export function done(s: LiveMap, c: BeatCtx, id: string, o: { agent: string; by: string }): void {
  const box = boxOf(s, id)
  if (!box) return
  const agent = labelOf(o.agent, 40)
  const by = labelOf(o.by, 40)
  pushNeed(s, box.owner || agent, id, `finished "${box.title}". Check it.`, by)
  c.actor = by
  c.addLog({
    who: agent,
    whoName: by,
    cmd: `hos done ${pathOf(s, id)}`,
    text: `Marked ${box.title} done. Added a check-it item for the team.`,
    boxId: id,
    tone: 'done',
  })
}

/**
 * The human click on Mark built: removes any `finished "<title>"` need for the box, sets status='solid',
 * recomputes locks. Sets c.actor=by. Logs a 'Mark built' feed entry (tone 'done') only when the box
 * was not already solid (or a finished need was removed).
 */
export function markBuilt(s: LiveMap, c: BeatCtx, id: string, o: { by: string; who?: string }): void {
  const box = boxOf(s, id)
  if (!box) return
  const by = labelOf(o.by, 40)
  const needs = Array.isArray(s.needs) ? s.needs : []
  const kept = needs.filter((n) => !(n && n.box === id && typeof n.text === 'string' && n.text.startsWith('finished "')))
  const removed = needs.length - kept.length
  s.needs = kept
  const changed = box.status !== 'solid' || removed > 0
  box.status = 'solid'
  delete box.quiet
  delete box.releaseAt
  recompute(s)
  c.actor = by
  if (!changed) return
  c.addLog({
    who: labelOf(o.who, 40) || by,
    whoName: by,
    cmd: 'Mark built',
    text: `Marked ${box.title} built.`,
    boxId: id,
    tone: 'done',
  })
}

/**
 * hos review <path> pass|skip|fail|hold "<reason>": pushes a review record { box: id, verdict, reason, who: who ?? 'red-team', by, tree, at: now }
 * into s.reviews (cap 200) and mirrors it on box.review; tracks failRounds (a fail +1, anything else resets to 0).
 * A second fail on the same box adds a need `Review failed twice on "<title>": first "<first>", then "<second>". Fix both before pushing.`
 * A hold adds a need `Review hold on "<title>" (any teammate can approve with: hos approve <path>): <why>`.
 * Recomputes locks. Sets c.actor=by. Logs a `hos review <path> <verdict> "<short reason>"` entry:
 *   fail: text `Failed: <reason>` and lock stays red; pass: says lock turned amber (waiting for merge) or cleared;
 *   hold: says it waits for a teammate to approve; skip: says skipped with reason. Tones: fail→'fail', hold→'hold', pass/skip→'pass'.
 */
export function review(s: LiveMap, c: BeatCtx, id: string, o: ReviewOpts): void {
  const box = boxOf(s, id)
  if (!box) return
  const verdict = o.verdict
  if (verdict !== 'pass' && verdict !== 'skip' && verdict !== 'fail' && verdict !== 'hold') return
  const by = labelOf(o.by, 40)
  const reason = textOf(o.reason, 500).trim()
  const who = textOf(o.who ?? 'red-team', 40)
  const list = Array.isArray(s.reviews) ? s.reviews : []
  s.reviews = list
  let lastFail: BoxReview | null = null
  for (let i = list.length - 1; i >= 0; i--) {
    const r = list[i]
    if (r && r.box === id && r.verdict === 'fail') {
      lastFail = r
      break
    }
  }
  const record: BoxReview = {
    id: newId('r'),
    box: id,
    verdict,
    reason,
    who,
    by,
    tree: textOf(o.tree, 64).trim().toLowerCase(),
    at: iso(c.now),
  }
  list.push(record)
  if (list.length > 200) s.reviews = list.slice(-200)
  box.review = record
  let failRounds = Number.isInteger(box.failRounds) && (box.failRounds ?? 0) > 0 ? (box.failRounds as number) : 0
  if (verdict === 'fail') failRounds += 1
  else failRounds = 0
  box.failRounds = failRounds
  const path = pathOf(s, id)
  if (verdict === 'fail' && failRounds === 2) {
    const first = clip(lastFail && lastFail.reason ? lastFail.reason : '(no reason given)', 170)
    const second = clip(reason, 170)
    pushNeed(
      s,
      box.owner || who,
      id,
      `Review failed twice on "${clip(box.title, 40)}": first "${first}", then "${second}". Fix both before pushing.`,
      by,
    )
  }
  if (verdict === 'hold') {
    const why = (reason || 'a teammate must look').slice(0, 220)
    pushNeed(
      s,
      box.owner || by,
      id,
      `Review hold on "${textOf(box.title, 40)}" (any teammate can approve with: hos approve ${path}): ${why}`,
      by,
    )
  }
  recompute(s)
  c.actor = by
  const shortReason = clip(reason, 80)
  let body: string
  let tone: 'fail' | 'hold' | 'pass'
  if (verdict === 'fail') {
    body = `Failed: ${reason || '(no reason given)'}. Lock stays red.`
    tone = 'fail'
  } else if (verdict === 'hold') {
    body = `Hold: ${reason || 'a teammate must look'}. Waiting for a teammate to approve with hos approve ${path}.`
    tone = 'hold'
  } else if (verdict === 'skip') {
    body = `Skipped: ${reason || 'no reason given'}.`
    tone = 'pass'
  } else {
    tone = 'pass'
    if (box.lock === 'amber') body = `Passed: ${reason || 'looks good'}. The lock turned amber, waiting for merge.`
    else if (!box.lock) body = `Passed: ${reason || 'looks good'}. The lock cleared.`
    else body = `Passed: ${reason || 'looks good'}.`
  }
  c.addLog({
    who,
    whoName: by,
    cmd: `hos review ${path} ${verdict} "${shortReason}"`,
    text: body,
    boxId: id,
    tone,
  })
}

/**
 * hos approve <path>: finds the latest review for the box; if it is a hold, turns it into a pass with
 * reason `approved by <by>`, mirrors it on box.review, resets failRounds, removes the `Review hold on` need,
 * recomputes locks. Sets c.actor=by. Logs a `hos approve <path>` entry (tone 'pass').
 */
export function approve(s: LiveMap, c: BeatCtx, id: string, o: { by: string; who: string }): void {
  const box = boxOf(s, id)
  if (!box) return
  const list = Array.isArray(s.reviews) ? s.reviews : []
  let latest: BoxReview | null = null
  for (let i = list.length - 1; i >= 0; i--) {
    const r = list[i]
    if (r && r.box === id) {
      latest = r
      break
    }
  }
  if (!latest || latest.verdict !== 'hold') return
  const by = labelOf(o.by, 40)
  latest.verdict = 'pass'
  latest.reason = `approved by ${by || 'teammate'}`
  box.review = latest
  box.failRounds = 0
  if (Array.isArray(s.needs)) {
    s.needs = s.needs.filter(
      (n) => !(n && n.box === id && typeof n.text === 'string' && n.text.startsWith('Review hold on')),
    )
  }
  recompute(s)
  c.actor = by
  const path = pathOf(s, id)
  const lockText = box.lock === 'amber' ? 'The lock turned amber, waiting for merge.' : box.lock ? 'The lock stays red.' : 'The lock cleared.'
  c.addLog({
    who: labelOf(o.who, 40) || by || 'teammate',
    whoName: by || labelOf(o.who, 40),
    cmd: `hos approve ${path}`,
    text: `Approved ${box.title}. ${lockText}`,
    boxId: id,
    tone: 'pass',
  })
}

/**
 * A merged branch seen by a laptop's git snapshot: upserts that person's laptops row (adding the branch to
 * its merged list, timestamp now, branching to 'main' when the row was on the merged branch), recomputes locks.
 * Sets c.actor=person. Logs a `hos snapshot` entry (tone 'merge') saying `<branch> is merged into main` and
 * that the lock on the box's title clears when it had one.
 */
export function merge(s: LiveMap, c: BeatCtx, id: string, o: { person: string; branch: string; who?: string }): void {
  const box = boxOf(s, id)
  if (!box) return
  if (!s.laptops || typeof s.laptops !== 'object') s.laptops = {}
  const laptops = s.laptops
  const person = String(o.person ?? '')
  const branch = textOf(o.branch, 120).trim()
  const prev = laptops[person]
  const merged: string[] = Array.isArray(prev?.merged)
    ? prev.merged.filter((m) => typeof m === 'string' && m.trim()).map((m) => textOf(m.trim(), 120))
    : []
  if (branch && !merged.includes(branch)) merged.push(branch)
  const prevBranch = prev && typeof prev.branch === 'string' && prev.branch ? prev.branch : 'main'
  const next: LaptopSnapshot = {
    branch: prevBranch === branch ? 'main' : prevBranch,
    behind: prev && Number.isFinite(prev.behind) ? prev.behind : 0,
    worktrees: prev && Number.isFinite(prev.worktrees) ? prev.worktrees : 1,
    merged,
    stray: prev && Number.isFinite(prev.stray) ? prev.stray : 0,
    zombieWorktrees:
      prev && typeof prev.zombieWorktrees === 'number' && Number.isFinite(prev.zombieWorktrees) ? prev.zombieWorktrees : 0,
    staleBranches:
      prev && typeof prev.staleBranches === 'number' && Number.isFinite(prev.staleBranches) ? prev.staleBranches : 0,
    trash: prev && typeof prev.trash === 'number' && Number.isFinite(prev.trash) ? prev.trash : 0,
    at: iso(c.now),
  }
  laptops[person] = next
  const hadLock = box.lock === 'amber' || box.lock === 'red'
  recompute(s)
  c.actor = person
  const who = labelOf(o.who, 40) || person
  c.addLog({
    who,
    whoName: person,
    cmd: 'hos snapshot',
    text: hadLock
      ? `${branch || 'The branch'} is merged into main. The lock on ${box.title} clears.`
      : `${branch || 'The branch'} is merged into main.`,
    boxId: id,
    tone: 'merge',
  })
}

/**
 * Upsert one person's laptop snapshot row (git scanner). No feed entry. Recomputes locks.
 * Used to show the viewer's `behind main` count (e.g. behind: 3) and clear it after a pull (behind: 0).
 */
export function setLaptop(
  s: LiveMap,
  c: BeatCtx,
  person: string,
  row: {
    branch?: string
    behind?: number
    merged?: string[]
    worktrees?: number
    stray?: number
    zombieWorktrees?: number
    staleBranches?: number
    trash?: number
  },
): void {
  if (!s.laptops || typeof s.laptops !== 'object') s.laptops = {}
  const laptops = s.laptops
  const key = String(person ?? '')
  const prev = laptops[key]
  const branch = row.branch !== undefined ? textOf(row.branch, 120) : prev?.branch ?? 'main'
  const behind =
    row.behind !== undefined ? Math.max(0, Math.floor(Number(row.behind) || 0)) : prev && Number.isFinite(prev.behind) ? prev.behind : 0
  const worktrees =
    row.worktrees !== undefined
      ? Math.max(0, Math.floor(Number(row.worktrees) || 0))
      : prev && Number.isFinite(prev.worktrees)
        ? prev.worktrees
        : 1
  const stray =
    row.stray !== undefined ? Math.max(0, Math.floor(Number(row.stray) || 0)) : prev && Number.isFinite(prev.stray) ? prev.stray : 0
  const zombieWorktrees =
    row.zombieWorktrees !== undefined
      ? Math.max(0, Math.floor(Number(row.zombieWorktrees) || 0))
      : prev && typeof prev.zombieWorktrees === 'number' && Number.isFinite(prev.zombieWorktrees)
        ? prev.zombieWorktrees
        : 0
  const staleBranches =
    row.staleBranches !== undefined
      ? Math.max(0, Math.floor(Number(row.staleBranches) || 0))
      : prev && typeof prev.staleBranches === 'number' && Number.isFinite(prev.staleBranches)
        ? prev.staleBranches
        : 0
  const trash =
    row.trash !== undefined
      ? Math.max(0, Math.floor(Number(row.trash) || 0))
      : prev && typeof prev.trash === 'number' && Number.isFinite(prev.trash)
        ? prev.trash
        : 0
  const merged =
    row.merged !== undefined
      ? Array.from(new Set(row.merged.filter((m) => typeof m === 'string' && m.trim()).map((m) => textOf(m.trim(), 120))))
      : Array.isArray(prev?.merged)
        ? [...prev.merged]
        : []
  const next: LaptopSnapshot = {
    branch,
    behind,
    worktrees,
    merged,
    stray,
    zombieWorktrees,
    staleBranches,
    trash,
    at: iso(c.now),
  }
  laptops[key] = next
  recompute(s)
}

/**
 * hos handoff <path>: stores box.handoff { note: { done, next, gotchas }, branch, commit, who, at: now },
 * releases the claim (owner='', status='ghost', delete by/live/quiet/releaseAt), recomputes locks.
 * Sets c.actor=by. Logs a `hos handoff <path> --branch <branch> --commit <commit>` entry (tone 'handoff').
 * `o.who` and `o.by` are the person leaving the note.
 */
export function handoff(s: LiveMap, c: BeatCtx, id: string, o: HandoffOpts): void {
  const box = boxOf(s, id) as StoredBox | undefined
  if (!box) return
  const by = labelOf(o.by, 40)
  const who = textOf(o.who, 40)
  box.handoff = {
    note: {
      done: textOf(o.done, 800),
      next: textOf(o.next, 800),
      gotchas: textOf(o.gotchas, 800),
    },
    branch: textOf(o.branch, 120),
    commit: textOf(o.commit, 64),
    who,
    at: iso(c.now),
  }
  box.owner = ''
  box.status = 'ghost'
  delete box.by
  delete box.live
  delete box.report
  delete box.quiet
  delete box.releaseAt
  recompute(s)
  c.actor = by || who
  const path = pathOf(s, id)
  const h = box.handoff
  c.addLog({
    who: who || by,
    whoName: by || who,
    cmd: `hos handoff ${path} --branch ${h.branch} --commit ${h.commit}`,
    text: `Handed off ${box.title}: branch ${h.branch || '?'}, commit ${shortHash(h.commit) || '?'}.`,
    boxId: id,
    tone: 'handoff',
  })
}

/**
 * hos release <path>: clears owner/by/live/report/quiet/releaseAt, status='ghost', recomputes locks.
 * When `o.by` or `o.who` is given, sets c.actor and logs a `hos release <path>` entry (tone 'release').
 */
export function release(s: LiveMap, c: BeatCtx, id: string, o?: { by?: string; who?: string }): void {
  const box = boxOf(s, id) as StoredBox | undefined
  if (!box) return
  box.owner = ''
  box.status = 'ghost'
  delete box.by
  delete box.live
  delete box.report
  delete box.quiet
  delete box.releaseAt
  recompute(s)
  const by = labelOf(o?.by, 40)
  const who = labelOf(o?.who, 40)
  if (!by && !who) return
  c.actor = by || who
  const path = pathOf(s, id)
  c.addLog({
    who: who || by,
    whoName: by || who,
    cmd: `hos release ${path}`,
    text: `Released ${box.title}.`,
    boxId: id,
    tone: 'release',
  })
}

/**
 * The 45-minute sweep: only acts when the box is owned AND box.quiet === true.
 * Releases it like release(), then logs a system `server sweep` entry (tone 'system') saying it was released
 * automatically after 45 minutes of silence and the lock cleared. Returns true when it released, false otherwise.
 */
export function autoRelease(s: LiveMap, c: BeatCtx, id: string): boolean {
  const box = boxOf(s, id) as StoredBox | undefined
  if (!box || !box.owner || box.quiet !== true) return false
  box.owner = ''
  box.status = 'ghost'
  delete box.by
  delete box.live
  delete box.report
  delete box.quiet
  delete box.releaseAt
  recompute(s)
  c.actor = 'system'
  c.addLog({
    who: 'system',
    whoName: 'system',
    cmd: 'server sweep',
    text: `No signal for 45 minutes: ${box.title} was released automatically and the lock clears.`,
    boxId: id,
    tone: 'system',
  })
  return true
}

/**
 * The 20-minute sweep: marks the claim quiet. box.lastSignal = now - silentMin (default 20) minutes,
 * box.quiet = true, box.releaseAt = now + releaseInMin (default 25) minutes so the card says 25 min left.
 * Logs a system `server sweep` entry (tone 'system'). No-op when the box is missing or unowned.
 */
export function quiet(s: LiveMap, c: BeatCtx, id: string, o?: { silentMin?: number; releaseInMin?: number }): void {
  const box = boxOf(s, id)
  if (!box || !box.owner) return
  const silentMin = o?.silentMin ?? 20
  const releaseInMin = o?.releaseInMin ?? 25
  box.lastSignal = iso(c.now - silentMin * 60_000)
  box.quiet = true
  box.releaseAt = iso(c.now + releaseInMin * 60_000)
  c.actor = 'system'
  c.addLog({
    who: 'system',
    whoName: 'system',
    cmd: 'server sweep',
    text: `No signal for ${silentMin} minutes: ${box.title} is marked quiet and releases in ${releaseInMin} min unless someone presses Still working.`,
    boxId: id,
    tone: 'system',
  })
}

/** hos need "<text>" [--box <path>]: adds a Needs attention entry from an agent/person, logs (tone 'need'). */
export function flag(s: LiveMap, c: BeatCtx, o: { from: string; by?: string; text: string; boxId?: string }): void {
  const from = textOf(o.from, 40)
  const by = o.by ? textOf(o.by, 40) : ''
  const text = textOf(o.text, 500)
  const box = o.boxId ? boxOf(s, o.boxId) : undefined
  pushNeed(s, from, box ? box.id : null, text, by)
  c.actor = by || from
  const path = box ? pathOf(s, box.id) : ''
  c.addLog({
    who: from || by,
    whoName: by || from,
    cmd: `hos need "${text}"${box ? ` --box ${path}` : ''}`,
    text,
    ...(box ? { boxId: box.id } : {}),
    tone: 'need',
  })
}

/** hos ping <to> "<text>" [--box]: adds a ping addressed to a person, logs (tone 'ping'). */
export function ping(s: LiveMap, c: BeatCtx, o: { to: string; from: string; text: string; boxId?: string | null; by?: string }): void {
  const to = textOf(o.to, 40)
  const from = textOf(o.from, 40)
  const by = o.by ? textOf(o.by, 40) : ''
  const text = textOf(o.text, 500)
  const box = o.boxId ? boxOf(s, o.boxId) : undefined
  const record = {
    id: newId('ping'),
    to,
    from,
    box: box ? box.id : null,
    text,
    at: iso(c.now),
  }
  if (!Array.isArray(s.pings)) s.pings = []
  s.pings.push(record)
  if (s.pings.length > 100) s.pings = s.pings.slice(-100)
  c.actor = by || from
  const path = box ? pathOf(s, box.id) : ''
  c.addLog({
    who: from || by,
    whoName: by || from,
    cmd: `hos ping ${to} "${text}"${box ? ` --box ${path}` : ''}`,
    text,
    ...(box ? { boxId: box.id } : {}),
    tone: 'ping',
  })
}

/** Trace: replaces s.slice with the given ids (keeping existing boxes), sets c.actor=viewer, logs (tone 'trace'). */
export function traceSlice(s: LiveMap, c: BeatCtx, ids: string[]): void {
  const seen = new Set<string>()
  const slice: string[] = []
  const titles: string[] = []
  for (const id of Array.isArray(ids) ? ids : []) {
    if (seen.has(id)) continue
    const box = boxOf(s, id)
    if (!box) continue
    seen.add(id)
    slice.push(id)
    titles.push(box.title)
  }
  s.slice = slice
  c.actor = c.viewer
  c.addLog({
    who: c.viewer,
    whoName: c.viewer,
    cmd: 'Trace',
    text: titles.length ? titles.join(' → ') : 'Cleared the traced slice.',
    tone: 'trace',
  })
}

/** Build slice: every traced box still ghost becomes building; logs a Build slice prompt entry from the viewer's agent. */
export function buildSlice(s: LiveMap, c: BeatCtx): void {
  const slice = Array.isArray(s.slice) ? s.slice : []
  for (const b of Array.isArray(s.boxes) ? s.boxes : []) {
    if (slice.includes(b.id) && b.status === 'ghost') b.status = 'building'
  }
  c.actor = c.viewer
  const titles = slice.map((id) => boxOf(s, id)?.title).filter((t): t is string => !!t)
  c.addLog({
    who: agentYou(c),
    whoName: c.viewer,
    cmd: 'Build slice prompt',
    text: titles.length ? `Build the traced slice: ${titles.join(' → ')}.` : 'Build the traced slice.',
    tone: 'map',
  })
}

/** Open to team: s.open = true, sets c.actor=viewer, logs an 'Open to team' entry (tone 'open'). */
export function openMap(s: LiveMap, c: BeatCtx): void {
  s.open = true
  c.actor = c.viewer
  c.addLog({
    who: c.viewer,
    whoName: c.viewer,
    cmd: 'Open to team',
    text: 'Opened the map to the team so they can claim boxes.',
    tone: 'open',
  })
}

/** Silent status change for leaf parts as an agent builds them (no feed entry, no history by itself). */
export function setStatus(s: LiveMap, id: string, status: ServerStatus): void {
  const box = boxOf(s, id)
  if (!box) return
  if (status === 'ghost' || status === 'building' || status === 'solid') box.status = status
}

/** Same as setStatus for a list of ids. */
export function setStatuses(s: LiveMap, ids: string[], status: ServerStatus): void {
  for (const id of Array.isArray(ids) ? ids : []) setStatus(s, id, status)
}

/**
 * Apply a MapOp sent by the map UI while the show is running (the viewer poking the real controls):
 * idea, add, edit, delete, link, trace, build, open, claim, release, handoff, handoffclear, keep, done,
 * flag, resolve, pingdone (restore is handled by the engine). Mirrors server.js semantics, sets c.actor
 * to the person, appends one readable feed entry for the action, refreshes the signal clock like server.js
 * (SIGNAL_OPS: claim, report, update, keep, flag, review) and recomputes locks. `viewer` is the person named
 * on the map (use it for `who` and `by`; op.who is the same value for claim/flag).
 */
export function applyUserOp(s: LiveMap, op: MapOp, c: BeatCtx, viewer: string): void {
  const box = ('id' in op && typeof op.id === 'string' ? boxOf(s, op.id) : undefined) as StoredBox | undefined
  const now = iso(c.now)
  switch (op.op) {
    case 'idea': {
      s.idea = textOf(op.text, 5000)
      logYou(c, viewer, 'Restore idea', s.idea ? `Idea: ${clip(s.idea, 80)}` : 'Cleared the idea.')
      break
    }
    case 'add': {
      if (!Array.isArray(s.boxes)) s.boxes = []
      let id = newId('box')
      while (boxOf(s, id)) id = newId('box')
      const parentBox = op.parent ? boxOf(s, op.parent) : undefined
      const title = textOf(op.title, 60) || 'New box'
      s.boxes.push({
        id,
        parent: op.parent || null,
        title,
        note: '',
        x: Number(op.x) || 0,
        y: Number(op.y) || 0,
        status: 'ghost',
        owner: '',
      })
      logYou(c, viewer, 'Add box', `Added "${title}"${parentBox ? ` under ${parentBox.title}` : ''}.`, id)
      break
    }
    case 'edit': {
      if (!box) break
      if ('title' in op) box.title = textOf(op.title, 60)
      if ('note' in op) box.note = textOf(op.note, 2000)
      if ('x' in op) box.x = Number(op.x) || 0
      if ('y' in op) box.y = Number(op.y) || 0
      const status = op.status
      if (status === 'ghost' || status === 'building' || status === 'solid') box.status = status
      const onlyStatus = !('title' in op) && !('note' in op) && !('x' in op) && !('y' in op) && !!status
      const cmd = onlyStatus && status === 'solid' ? 'Mark built' : 'Edit box'
      const title = box.title || 'box'
      logYou(c, viewer, cmd, onlyStatus ? `Set ${title} to ${status}.` : `Edited ${title}.`, box.id)
      break
    }
    case 'delete': {
      if (!box) break
      const title = box.title || 'box'
      const gone = new Set<string>([op.id])
      for (let grew = true; grew;) {
        grew = false
        for (const b of s.boxes) {
          if (b.parent && gone.has(b.parent) && !gone.has(b.id)) {
            gone.add(b.id)
            grew = true
          }
        }
      }
      const count = gone.size
      s.boxes = s.boxes.filter((b) => !gone.has(b.id))
      s.links = (Array.isArray(s.links) ? s.links : []).filter(([a, b]) => !gone.has(a) && !gone.has(b))
      s.slice = (Array.isArray(s.slice) ? s.slice : []).filter((x) => !gone.has(x))
      s.needs = (Array.isArray(s.needs) ? s.needs : []).filter((n) => !(n && typeof n.box === 'string' && gone.has(n.box)))
      const nested = count - 1
      logYou(
        c,
        viewer,
        'Delete box',
        `Deleted "${title}"${nested > 0 ? ` and ${nested} nested box${nested === 1 ? '' : 'es'}` : ''}.`,
        op.id,
      )
      break
    }
    case 'link': {
      const links = Array.isArray(s.links) ? s.links : (s.links = [])
      const aTitle = boxOf(s, op.a)?.title ?? op.a
      const bTitle = boxOf(s, op.b)?.title ?? op.b
      const i = links.findIndex(([a, b]) => (a === op.a && b === op.b) || (a === op.b && b === op.a))
      if (i >= 0) {
        links.splice(i, 1)
        logYou(c, viewer, 'Link', `Removed the link between ${aTitle} and ${bTitle}.`)
      } else if (op.a !== op.b) {
        links.push([op.a, op.b])
        logYou(c, viewer, 'Link', `Linked ${aTitle} and ${bTitle}.`)
      }
      break
    }
    case 'trace': {
      if (!box) break
      const slice = Array.isArray(s.slice) ? s.slice : []
      const had = slice.includes(op.id)
      s.slice = had ? slice.filter((x) => x !== op.id) : [...slice, op.id]
      logYou(
        c,
        viewer,
        'Trace',
        had ? `Removed ${box.title} from the traced slice.` : `Traced ${box.title}.`,
        box.id,
      )
      break
    }
    case 'build': {
      let count = 0
      const slice = Array.isArray(s.slice) ? s.slice : []
      for (const b of Array.isArray(s.boxes) ? s.boxes : []) {
        if (slice.includes(b.id) && b.status === 'ghost') {
          b.status = 'building'
          count += 1
        }
      }
      logYou(
        c,
        viewer,
        'Build slice',
        count ? `Started building ${count} traced box${count === 1 ? '' : 'es'}.` : 'Nothing to build on the traced slice.',
      )
      break
    }
    case 'open': {
      s.open = !s.open
      logYou(
        c,
        viewer,
        s.open ? 'Open to team' : 'Close to team',
        s.open ? 'Opened the map to the team so they can claim boxes.' : 'Closed the map to the team.',
      )
      break
    }
    case 'claim': {
      if (!box || !s.open || box.owner) break
      const owner = labelOf(op.who || viewer, 40) || labelOf(viewer, 40)
      box.owner = owner
      box.by = viewer
      box.status = 'building'
      box.claimedAt = now
      delete box.branch
      if (box.handoff) box.handoff.takenBy = viewer
      logYou(c, viewer, 'Claim', `Claimed ${box.title}.`, box.id)
      break
    }
    case 'release': {
      if (!box) break
      box.owner = ''
      box.status = 'ghost'
      delete box.by
      logYou(c, viewer, 'Release', `Released ${box.title}.`, box.id)
      break
    }
    case 'handoff': {
      if (!box) break
      box.handoff = {
        note: {
          done: textOf(op.note?.done, 800),
          next: textOf(op.note?.next, 800),
          gotchas: textOf(op.note?.gotchas, 800),
        },
        branch: textOf(op.branch, 120),
        commit: textOf(op.commit, 64),
        who: textOf(op.who, 40),
        at: now,
      }
      box.owner = ''
      box.status = 'ghost'
      delete box.by
      logYou(
        c,
        viewer,
        'Handoff',
        `Handed off ${box.title}: branch ${op.branch || '?'}, commit ${shortHash(op.commit) || '?'}.`,
        box.id,
      )
      break
    }
    case 'handoffclear': {
      if (!box || !box.handoff) break
      delete box.handoff
      logYou(c, viewer, 'Clear handoff note', `Cleared the handoff note on ${box.title}.`, box.id)
      break
    }
    case 'keep': {
      if (!box || !box.owner) break
      box.lastSignal = now
      delete box.quiet
      delete box.releaseAt
      logYou(c, viewer, 'Still working', `${box.title} is still being worked on.`, box.id)
      break
    }
    case 'done': {
      if (!box) break
      pushNeed(s, box.owner || op.who || viewer, box.id, `finished "${box.title}". Check it.`, viewer)
      logYou(c, viewer, 'Done', `Marked ${box.title} done. Added a check-it item for the team.`, box.id)
      break
    }
    case 'flag': {
      const from = op.who || viewer
      const text = textOf(op.text, 500)
      pushNeed(s, from, box ? box.id : null, text, viewer)
      logYou(c, viewer, 'Flag', `Flagged${box ? ` on ${box.title}` : ''}: ${text}`, box?.id)
      break
    }
    case 'resolve': {
      const needs = Array.isArray(s.needs) ? s.needs : []
      const n = needs.find((x) => x && x.id === op.id)
      if (!n) break
      const target = n.box ? boxOf(s, n.box) : undefined
      if (target && op.solid) target.status = 'solid'
      s.needs = needs.filter((x) => x !== n)
      const title = target?.title ?? 'the box'
      const cmd = op.solid ? 'Mark built' : 'Dismiss'
      logYou(
        c,
        viewer,
        cmd,
        op.solid ? `Marked ${title} built and resolved the need.` : `Dismissed the need${target ? ` on ${title}` : ''}.`,
        target?.id ?? n.box ?? undefined,
      )
      break
    }
    case 'pingdone': {
      const pings = Array.isArray(s.pings) ? s.pings : []
      const p = pings.find((x) => x && x.id === op.id)
      if (!p) break
      s.pings = pings.filter((x) => !!x && x.id !== op.id)
      logYou(c, viewer, 'Dismiss', `Dismissed ping from ${p.from || 'a teammate'}.`, p.box ?? undefined)
      break
    }
    case 'restore':
      return
    default:
      break
  }
  // ---- stale-claims: one generic signal rule after the ops switch ----
  if (box) {
    if (!box.owner) {
      delete box.quiet
      delete box.releaseAt
    } else if (op.op === 'claim' || op.op === 'keep' || op.op === 'flag') {
      box.lastSignal = now
      delete box.quiet
      delete box.releaseAt
    }
  }
  recompute(s)
  c.actor = viewer
}

export type { BeatCtx, HistoryRecord, LiveBox, LiveMap }
