// CONTRACT STUB — implemented by the live-model workstream.
// Pure helpers for the in-memory fake map server behind the Live Hackathon demo.
// Mirrors the parts of server.js the demo uses: claim clocks, lock tape, reviews,
// git snapshots, handoffs, needs, pings, history (undo/redo) and the feed log.

import type { HistoryEntry, MapOp, ServerStatus } from '@/map/api'
import type { BeatCtx, HandoffOpts, HistoryRecord, LiveBox, LiveMap, ReviewOpts, UpdateOpts } from './types'

export type { HandoffOpts, ReviewOpts, UpdateOpts }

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
  void s
  void id
  throw new Error('live model: not implemented yet')
}

/**
 * Recompute every box's lock tape from real state, mirroring server.js:
 * - none: never claimed (no owner, no branch, no claimedAt), or no owner and no review verdict
 * - red: claimed with no pass/skip/hold review at or after claimedAt (a fail keeps it red)
 * - amber: a pass/skip/hold review exists at or after claimedAt, or a released box has a verdict, and the branch is unmerged
 * - merged: a branch listed in any map.laptops[*].merged clears the lock only when a verdict exists
 */
export function recompute(s: LiveMap): void {
  void s
  throw new Error('live model: not implemented yet')
}

/**
 * Record one history revision: bump `s.revision`, push a cloned snapshot (newest last),
 * cap history at 240 entries. `by` is the person credited (used by Undo's toast).
 */
export function commit(s: LiveMap, history: HistoryRecord[], by: string, now: number): void {
  void s
  void history
  void by
  void now
  throw new Error('live model: not implemented yet')
}

/** Newest-first entries for MapApi.history(): `{ revision, at, by, who }`. */
export function historyEntries(history: HistoryRecord[]): HistoryEntry[] {
  void history
  throw new Error('live model: not implemented yet')
}

/** The viewer's own agent label, e.g. `Sam-Claude` (capped at 40 chars). */
export function agentYou(c: Pick<BeatCtx, 'viewer'>): string {
  void c
  throw new Error('live model: not implemented yet')
}

/**
 * hos claim <path>: no-op when the box is missing or already owned.
 * Sets owner=agent, by=person, status='building', claimedAt=now, branch when given,
 * lastSignal=now, clears quiet/releaseAt, marks a handoff takenBy the person.
 * Recomputes locks. Sets c.actor=by. Logs a `hos claim <path>` feed entry (tone 'claim'),
 * plus a second 'handoff' entry when the box carried a handoff note.
 */
export function claim(s: LiveMap, c: BeatCtx, id: string, o: { agent: string; by: string; branch?: string }): boolean {
  void s
  void c
  void id
  void o
  throw new Error('live model: not implemented yet')
}

/** Claim only when the box is currently unowned; otherwise leave it as it is. */
export function ensureClaimed(s: LiveMap, c: BeatCtx, id: string, o: { agent: string; by: string; branch?: string }): void {
  void s
  void c
  void id
  void o
  throw new Error('live model: not implemented yet')
}

/**
 * hos update <path> --pct N "line 1" "line 2": sets box.live { lines, pct, who: agent, at: now },
 * box.report, refreshes lastSignal (clears quiet/releaseAt). Sets c.actor=by.
 * Logs a `hos update ...` feed entry (tone 'update') with text `line 1 → line 2`.
 */
export function update(s: LiveMap, c: BeatCtx, id: string, o: UpdateOpts): void {
  void s
  void c
  void id
  void o
  throw new Error('live model: not implemented yet')
}

/**
 * hos done <path>: adds the check-it need `{ from: box.owner || agent, box: id, text: 'finished "<title>". Check it.', by }`.
 * Does NOT turn the box green. Sets c.actor=by. Logs a `hos done <path>` entry (tone 'done').
 */
export function done(s: LiveMap, c: BeatCtx, id: string, o: { agent: string; by: string }): void {
  void s
  void c
  void id
  void o
  throw new Error('live model: not implemented yet')
}

/**
 * The human click on Mark built: removes any `finished "<title>"` need for the box, sets status='solid',
 * recomputes locks. Sets c.actor=by. Logs a 'Mark built' feed entry (tone 'done') only when the box
 * was not already solid (or a finished need was removed).
 */
export function markBuilt(s: LiveMap, c: BeatCtx, id: string, o: { by: string; who?: string }): void {
  void s
  void c
  void id
  void o
  throw new Error('live model: not implemented yet')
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
  void s
  void c
  void id
  void o
  throw new Error('live model: not implemented yet')
}

/**
 * hos approve <path>: finds the latest review for the box; if it is a hold, turns it into a pass with
 * reason `approved by <by>`, mirrors it on box.review, resets failRounds, removes the `Review hold on` need,
 * recomputes locks. Sets c.actor=by. Logs a `hos approve <path>` entry (tone 'pass').
 */
export function approve(s: LiveMap, c: BeatCtx, id: string, o: { by: string; who: string }): void {
  void s
  void c
  void id
  void o
  throw new Error('live model: not implemented yet')
}

/**
 * A merged branch seen by a laptop's git snapshot: upserts that person's laptops row (adding the branch to
 * its merged list, timestamp now, branching to 'main' when the row was on the merged branch), recomputes locks.
 * Sets c.actor=person. Logs a `hos snapshot` entry (tone 'merge') saying `<branch> is merged into main` and
 * that the lock on the box's title clears when it had one.
 */
export function merge(s: LiveMap, c: BeatCtx, id: string, o: { person: string; branch: string; who?: string }): void {
  void s
  void c
  void id
  void o
  throw new Error('live model: not implemented yet')
}

/**
 * Upsert one person's laptop snapshot row (git scanner). No feed entry. Recomputes locks.
 * Used to show the viewer's `behind main` count (e.g. behind: 3) and clear it after a pull (behind: 0).
 */
export function setLaptop(
  s: LiveMap,
  c: BeatCtx,
  person: string,
  row: { branch?: string; behind?: number; merged?: string[]; worktrees?: number; stray?: number },
): void {
  void s
  void c
  void person
  void row
  throw new Error('live model: not implemented yet')
}

/**
 * hos handoff <path>: stores box.handoff { note: { done, next, gotchas }, branch, commit, who, at: now },
 * releases the claim (owner='', status='ghost', delete by/live/quiet/releaseAt), recomputes locks.
 * Sets c.actor=by. Logs a `hos handoff <path> --branch <branch> --commit <commit>` entry (tone 'handoff').
 * `o.who` and `o.by` are the person leaving the note.
 */
export function handoff(s: LiveMap, c: BeatCtx, id: string, o: HandoffOpts): void {
  void s
  void c
  void id
  void o
  throw new Error('live model: not implemented yet')
}

/**
 * hos release <path>: clears owner/by/live/report/quiet/releaseAt, status='ghost', recomputes locks.
 * When `o.by` or `o.who` is given, sets c.actor and logs a `hos release <path>` entry (tone 'release').
 */
export function release(s: LiveMap, c: BeatCtx, id: string, o?: { by?: string; who?: string }): void {
  void s
  void c
  void id
  void o
  throw new Error('live model: not implemented yet')
}

/**
 * The 45-minute sweep: only acts when the box is owned AND box.quiet === true.
 * Releases it like release(), then logs a system `server sweep` entry (tone 'system') saying it was released
 * automatically after 45 minutes of silence and the lock cleared. Returns true when it released, false otherwise.
 */
export function autoRelease(s: LiveMap, c: BeatCtx, id: string): boolean {
  void s
  void c
  void id
  throw new Error('live model: not implemented yet')
}

/**
 * The 20-minute sweep: marks the claim quiet. box.lastSignal = now - silentMin (default 20) minutes,
 * box.quiet = true, box.releaseAt = now + releaseInMin (default 25) minutes so the card says 25 min left.
 * Logs a system `server sweep` entry (tone 'system'). No-op when the box is missing or unowned.
 */
export function quiet(s: LiveMap, c: BeatCtx, id: string, o?: { silentMin?: number; releaseInMin?: number }): void {
  void s
  void c
  void id
  void o
  throw new Error('live model: not implemented yet')
}

/** hos need "<text>" [--box <path>]: adds a Needs attention entry from an agent/person, logs (tone 'need'). */
export function flag(s: LiveMap, c: BeatCtx, o: { from: string; by?: string; text: string; boxId?: string }): void {
  void s
  void c
  void o
  throw new Error('live model: not implemented yet')
}

/** hos ping <to> "<text>" [--box]: adds a ping addressed to a person, logs (tone 'ping'). */
export function ping(s: LiveMap, c: BeatCtx, o: { to: string; from: string; text: string; boxId?: string | null; by?: string }): void {
  void s
  void c
  void o
  throw new Error('live model: not implemented yet')
}

/** Trace: replaces s.slice with the given ids (keeping existing boxes), sets c.actor=viewer, logs (tone 'trace'). */
export function traceSlice(s: LiveMap, c: BeatCtx, ids: string[]): void {
  void s
  void c
  void ids
  throw new Error('live model: not implemented yet')
}

/** Build slice: every traced box still ghost becomes building; logs a Build slice prompt entry from the viewer's agent. */
export function buildSlice(s: LiveMap, c: BeatCtx): void {
  void s
  void c
  throw new Error('live model: not implemented yet')
}

/** Open to team: s.open = true, sets c.actor=viewer, logs an 'Open to team' entry (tone 'open'). */
export function openMap(s: LiveMap, c: BeatCtx): void {
  void s
  void c
  throw new Error('live model: not implemented yet')
}

/** Silent status change for leaf parts as an agent builds them (no feed entry, no history by itself). */
export function setStatus(s: LiveMap, id: string, status: ServerStatus): void {
  void s
  void id
  void status
  throw new Error('live model: not implemented yet')
}

/** Same as setStatus for a list of ids. */
export function setStatuses(s: LiveMap, ids: string[], status: ServerStatus): void {
  void s
  void ids
  void status
  throw new Error('live model: not implemented yet')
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
  void s
  void op
  void c
  void viewer
  throw new Error('live model: not implemented yet')
}

export type { BeatCtx, HistoryRecord, LiveBox, LiveMap }
