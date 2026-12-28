// All talk with the HackathonOS server lives here: the map shape conversion,
// the few endpoints, the key header and the polling interval. Later, live
// updates (SSE) only need to change this module.

import type { BoxState, Claim, MapNode } from './data'
import { storedName } from './person'
import type { Need } from './team'
import type { BehaviorRecord, RemovedBoxRef } from '@/behaviors/types'

import type { BoxKind, Importance } from './roll/types'
import { normalizeLevels, parseTraits } from './roll/traitsView'
import { normalizeGoals } from './goals/goalsView'
import type { BountyTag, GoalsData, RubricCategory } from './goalTypes'
import { normalizeSessions } from './sessionsView'
import type { SessionsPayload } from './sessionsView'

export type ServerStatus = 'ghost' | 'building' | 'solid'

export interface ServerBox {
  id: string
  parent: string | null
  title: string
  note: string
  x: number
  y: number
  status: ServerStatus
  owner: string
  /** The person behind the claim, taken from the key (not the agent label). */
  by?: string
  /** Latest report from the agent holding the box. Absent on older servers. */
  live?: { lines: [string, string]; pct: number | null; who: string; at: string }
  /** Last time the box had any signal (ISO text). */
  lastSignal?: string
  /** No signal for long enough to be flagged quiet. */
  quiet?: boolean
  /** When the server will release a quiet claim (ISO text). */
  releaseAt?: string
  /** Former path of a renamed box, so agents can still resolve it. */
  alias?: string
  /** Ideas teammates left for whoever picks this box up next. */
  suggestions?: { from: string; text: string; at: string }[]
  /** Handoff note left when the box was handed off. */
  handoff?: {
    note: { done: string; next: string; gotchas: string }
    branch: string
    commit: string
    who: string
    at: string
    takenBy?: string
  }
  /** Server-computed lock: 'red' while an agent edits, 'amber' while work waits for review or merge. */
  lock?: LockState
  /** Git branch recorded at claim time. */
  branch?: string
  /** Latest review record for this box, mirroring map.reviews. */
  review?: BoxReview
  /** Extra file globs this box owns beyond its folder. */
  files?: string[]
  /** Spin traits (0.7.0). Unset means frontend, core, no category, not locked, not sealed. */
  kind?: BoxKind
  importance?: Importance
  category?: string
  tasteLocked?: boolean
  sealed?: boolean
}

export interface ServerNeed {
  id: string
  from: string
  box: string | null
  text: string
  /** The person who created the entry, taken from the key. */
  by?: string
  /** Auto behavior warning kind, e.g. "behavior-removed-box". */
  kind?: string
  /** Behavior slug linked to this item, for "Open behavior". */
  behavior?: string
  /** Removed box name key for behavior warnings. */
  removed?: string
}

/** Read-only git snapshot sent by `hos` for one person's laptop. */
export interface LaptopSnapshot {
  branch: string
  behind: number
  worktrees: number
  merged: string[]
  stray: number
  /** Extra worktrees on an already-merged branch (hygiene); null when unknown. */
  zombieWorktrees: number | null
  /** Local branches merged into origin/main except the main branch (hygiene); null when unknown. */
  staleBranches: number | null
  /** Untracked files left on the floor (hygiene); null when unknown. */
  trash: number | null
  at: string
}

export interface ServerMap {
  revision?: number
  idea: string
  open: boolean
  boxes: ServerBox[]
  links: [string, string][]
  slice: string[]
  needs: ServerNeed[]
  /** Deleted box names remembered by the server, used to show warning ghosts. */
  removedBoxes?: RemovedBoxRef[]
  pings?: { id: string; to: string; from: string; box: string | null; text: string; at: string }[]
  file?: string
  /** Per-person laptop snapshots written by the git scanner (op snapshot). */
  laptops?: Record<string, LaptopSnapshot>
  /** Counted levels per box id from levels.json (0.7.0). Absent on older servers. */
  levels?: Record<string, number>
}

/** Who this client is. `local` is true for the no-share local server; `needsName` asks for the join card. */
export interface Me {
  person: string
  people: string[]
  local?: boolean
  needsName?: boolean
}

/** One person in the live team list. `lastSeen` may be ISO text, seconds or milliseconds. */
export interface PersonInfo {
  name: string
  online: boolean
  devices: number
  lastSeen: string | number | null
  claimed: number
  /** Hand-set fuel level; may be null or absent when the server has no fuel data. */
  fuel?: null | { level: 'full' | 'half' | 'low' | 'out'; note?: string; set?: string }
}

export interface PeopleInfo {
  people: PersonInfo[]
}

export interface HistoryEntry {
  revision: number
  at?: string
  who?: string
  by?: string
}

/** One activity event from the tail of events.jsonl (server or fake demo feed). */
export interface FeedEvent {
  id: string
  at: string
  who: string
  by?: string
  kind: string
  /** Box id the event links to: clicking the line flies the map there. */
  box?: string
  boxTitle?: string
  boxPath?: string
  /** Recipient of a ping. */
  to?: string
  /** Short detail (report, update, review reason, need text) kept for the tooltip. */
  text?: string
}

export type MapOp =
  | { op: 'idea'; text: string }
  | { op: 'add'; parent: string | null; title?: string; x?: number; y?: number }
  | { op: 'edit'; id: string; title?: string; note?: string; x?: number; y?: number; status?: ServerStatus }
  | { op: 'delete'; id: string }
  | { op: 'link'; a: string; b: string }
  | { op: 'trace'; id: string }
  | { op: 'build' }
  | { op: 'open' }
  | { op: 'claim'; id: string; who: string }
  | { op: 'release'; id: string }
  | { op: 'handoff'; id: string; who: string; note: { done: string; next: string; gotchas: string }; branch: string; commit: string }
  | { op: 'handoffclear'; id: string }
  | { op: 'keep'; id: string }
  | { op: 'done'; id: string; who?: string }
  | { op: 'flag'; id?: string | null; who: string; text: string }
  | { op: 'resolve'; id: string; solid?: boolean }
  | { op: 'pingdone'; id: string }
  | { op: 'restore'; revision: number }
  | {
      op: 'traits'
      id: string
      kind?: BoxKind
      importance?: Importance
      category?: string | null
      tasteLocked?: boolean
      sealed?: boolean
    }

/** One change to the goal, rubric or bounty stores (POST /api/goals). */
export type GoalOp =
  | { op: 'goal-add'; title: string; parent?: string }
  | { op: 'goal-edit'; id: string; title: string }
  | { op: 'goal-delete'; id: string }
  | { op: 'goal-touch'; id: string; direct: string[]; ripple: string[]; why: Record<string, string> }
  | { op: 'rubric-set'; categories: RubricCategory[] }
  | { op: 'bounties-set'; bounties: { id?: string; sponsor: string; prize: string; requirement: string }[] }
  | { op: 'bounty-tag'; id: string; boxes: BountyTag[] }

export type LiveStatus = 'live' | 'reconnecting' | 'badkey'

export interface WatchHandlers {
  onMap(map: ServerMap): void
  onStatus(status: LiveStatus): void
  /** Named SSE `people` events; the page falls back to polling until the first one arrives. */
  onPeople?(info: PeopleInfo): void
  /** Activity feed: each pushed event (or a fresh tail on reconnect), to merge into the list. */
  onFeed?(events: FeedEvent[]): void
  /** Named SSE `behaviors` events, pushed after every behavior save (and home rewrites). */
  onBehaviors?(behaviors: BehaviorRecord[]): void
  /** Named SSE `goals` events, sent on connect and after every change. */
  onGoals?(goals: GoalsData): void
}

/** One object the page can talk to: real HTTP, or an in-memory fake in the playground. */
export interface MapApi {
  load(): Promise<ServerMap>
  send(op: MapOp): Promise<ServerMap>
  /** Who this client is; fakes may omit it (the page then behaves like local mode). */
  me?(): Promise<Me>
  /** Live updates (EventSource + reconnect + slow fallback poll); fakes may omit it. */
  watch?(handlers: WatchHandlers): () => void
  /** Live team list; falls back to a 5 s poll when the stream sends no people event. */
  people?(): Promise<PeopleInfo>
  /** Map revision history, newest first, for Undo last change / Redo. */
  history?(): Promise<HistoryEntry[]>
  /** Behavior files from `.canvas/data/behaviors/` (0.4.0 Laws). Fakes may omit it. */
  behaviors?(): Promise<BehaviorRecord[]>
  /** Newest-first tail of events.jsonl (bounded to the last ~50). Fakes may omit it. */
  feed?(): Promise<FeedEvent[]>
  /** Agent sessions read from the harness logs, for the command overview. Fakes may omit it. */
  sessions?(): Promise<SessionsPayload>
  /** Team goals, rubric and bounties (0.6.0). The goals rail only shows when this exists. */
  goals?(): Promise<GoalsData>
  /** One goals change; resolves with the new stores, rejects with the server's message. */
  sendGoal?(op: GoalOp): Promise<GoalsData>
  /** Save one behavior through `PUT /api/behaviors/:name` (0.4.0 box-behaviors). Fakes may omit it. */
  saveBehavior?(name: string, raw: string): Promise<BehaviorRecord>
}

/** Slow safety-net poll, only used when the event stream is down or stale. */
export const FALLBACK_POLL_MS = 10_000
/** No stream message for this long counts as stale and lets the fallback poll fetch. */
export const STALE_MS = 30_000
/** Poll /api/people this often until the stream sends its first people event. */
export const PEOPLE_POLL_MS = 5000

/** The key rides in the URL hash (#KEY). Local mode has no hash, so the key is "1". */
export function hashKey(): string {
  if (typeof location === 'undefined') return '1'
  return location.hash.replace(/^#/, '') || '1'
}

/** The single team link: current page origin plus #<key>. */
export function teamLink(key = hashKey()): string {
  const k = String(key).replace(/^#/, '')
  if (typeof location === 'undefined') return `#${k}`
  return `${location.origin}/#${k}`
}

const statuses: ServerStatus[] = ['ghost', 'building', 'solid']
const FUEL_LEVELS = ['full', 'half', 'low', 'out'] as const

const nonEmpty = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined)

/** Pass through live status only when it has usable shape; malformed values are ignored. */
function normLive(raw: unknown): ServerBox['live'] {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  if (!Array.isArray(r.lines)) return undefined
  const lines: [string, string] = [String(r.lines[0] ?? ''), String(r.lines[1] ?? '')]
  if (!lines[0].trim() && !lines[1].trim()) return undefined
  const pct = typeof r.pct === 'number' && Number.isFinite(r.pct) ? Math.max(0, Math.min(100, r.pct)) : null
  return {
    lines,
    pct,
    who: typeof r.who === 'string' ? r.who : '',
    at: typeof r.at === 'string' ? r.at : '',
  }
}

/** Pass through a handoff note only when it is an object with at least one real field. */
function normHandoff(raw: unknown): ServerBox['handoff'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const r = raw as Record<string, unknown>
  const noteRaw = r.note && typeof r.note === 'object' && !Array.isArray(r.note) ? (r.note as Record<string, unknown>) : {}
  const note = {
    done: typeof noteRaw.done === 'string' ? noteRaw.done : '',
    next: typeof noteRaw.next === 'string' ? noteRaw.next : '',
    gotchas: typeof noteRaw.gotchas === 'string' ? noteRaw.gotchas : '',
  }
  const branch = typeof r.branch === 'string' ? r.branch : ''
  const commit = typeof r.commit === 'string' ? r.commit : ''
  const who = typeof r.who === 'string' ? r.who : ''
  const at = typeof r.at === 'string' ? r.at : ''
  if (!note.done && !note.next && !note.gotchas && !branch && !commit) return undefined
  const takenBy = nonEmpty(r.takenBy)
  return { note, branch, commit, who, at, ...(takenBy ? { takenBy } : {}) }
}

function normPing(raw: unknown): NonNullable<ServerMap['pings']>[number] | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'string' || !r.id) return null
  return {
    id: r.id,
    to: typeof r.to === 'string' ? r.to : '',
    from: typeof r.from === 'string' ? r.from : '',
    box: typeof r.box === 'string' && r.box ? r.box : null,
    text: typeof r.text === 'string' ? r.text : '',
    at: typeof r.at === 'string' ? r.at : '',
  }
}

function normFuel(raw: unknown): PersonInfo['fuel'] {
  if (raw === null) return null
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  if (typeof r.level !== 'string' || !(FUEL_LEVELS as readonly string[]).includes(r.level)) return undefined
  const note = nonEmpty(r.note)
  const set = nonEmpty(r.set)
  return {
    level: r.level as (typeof FUEL_LEVELS)[number],
    ...(note ? { note } : {}),
    ...(set ? { set } : {}),
  }
}

const normBox = (raw: unknown): ServerBox | null => {
  if (!raw || typeof raw !== 'object') return null
  const b = raw as Record<string, unknown>
  if (typeof b.id !== 'string' || !b.id) return null
  const status = statuses.includes(b.status as ServerStatus) ? (b.status as ServerStatus) : 'ghost'
  const live = normLive(b.live)
  const handoff = normHandoff(b.handoff)
  const lastSignal = nonEmpty(b.lastSignal)
  const releaseAt = nonEmpty(b.releaseAt)
  const alias = nonEmpty(b.alias)
  return {
    id: b.id,
    parent: typeof b.parent === 'string' && b.parent ? b.parent : null,
    title: String(b.title ?? ''),
    note: String(b.note ?? ''),
    x: Number.isFinite(Number(b.x)) ? Number(b.x) : 0,
    y: Number.isFinite(Number(b.y)) ? Number(b.y) : 0,
    status,
    owner: String(b.owner ?? ''),
    ...(typeof b.by === 'string' && b.by ? { by: b.by } : {}),
    ...(live ? { live } : {}),
    ...(lastSignal ? { lastSignal } : {}),
    ...(b.quiet === true ? { quiet: true } : {}),
    ...(releaseAt ? { releaseAt } : {}),
    ...(alias ? { alias } : {}),
    ...(handoff ? { handoff } : {}),
    ...boxExtras(b),
  }
}

/** Accept whichever fields an older or partial server response has. */
export function normalizeServerMap(raw: unknown): ServerMap {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ServerMap>
  const boxes = Array.isArray(r.boxes)
    ? r.boxes.map(normBox).filter((b): b is ServerBox => b !== null)
    : []
  const links: [string, string][] = Array.isArray(r.links)
    ? r.links.filter((l): l is [string, string] => Array.isArray(l) && l.length >= 2).map((l) => [String(l[0]), String(l[1])])
    : []
  const slice = Array.isArray(r.slice) ? r.slice.map(String) : []
  const needs: ServerNeed[] = Array.isArray(r.needs)
    ? r.needs
        .filter((n): n is ServerNeed => !!n && typeof n === 'object' && typeof (n as ServerNeed).id === 'string')
        .map((n) => ({
          id: String(n.id),
          from: String(n.from ?? ''),
          box: typeof n.box === 'string' && n.box ? n.box : null,
          text: String(n.text ?? ''),
          ...(typeof n.by === 'string' && n.by ? { by: n.by } : {}),
          ...(typeof n.kind === 'string' && n.kind ? { kind: n.kind } : {}),
          ...(typeof n.behavior === 'string' && n.behavior ? { behavior: n.behavior } : {}),
          ...(typeof n.removed === 'string' && n.removed ? { removed: n.removed } : {}),
        }))
    : []
  const removedRaw: unknown = r.removedBoxes
  const removedBoxes = Array.isArray(removedRaw)
    ? removedRaw
        .map((item: unknown): RemovedBoxRef | null => {
          if (typeof item === 'string') return item.trim() ? { title: item.trim() } : null
          if (!item || typeof item !== 'object') return null
          const rec = item as Record<string, unknown>
          const title = typeof rec.title === 'string' ? rec.title.trim() : ''
          const p = typeof rec.path === 'string' ? rec.path.trim() : ''
          const boxId = typeof rec.id === 'string' ? rec.id.trim() : ''
          if (!title && !p) return null
          return { ...(title ? { title } : {}), ...(p ? { path: p } : {}), ...(boxId ? { id: boxId } : {}) }
        })
        .filter((item): item is RemovedBoxRef => item !== null)
    : []
  const pings = Array.isArray(r.pings)
    ? r.pings.map(normPing).filter((p): p is NonNullable<typeof p> => p !== null)
    : null
  const revision = Number(r.revision)
  const laptops = normLaptops(r.laptops)
  const levels = normalizeLevels(r.levels)
  return {
    ...(Number.isFinite(revision) ? { revision } : {}),
    idea: String(r.idea ?? ''),
    open: !!r.open,
    boxes,
    links,
    slice,
    needs,
    ...(removedBoxes.length ? { removedBoxes } : {}),
    ...(pings ? { pings } : {}),
    ...(typeof r.file === 'string' ? { file: r.file } : {}),
    ...(laptops ? { laptops } : {}),
    ...(Object.keys(levels).length ? { levels } : {}),
  }
}

export const stateFromStatus = (s: ServerStatus): BoxState =>
  s === 'solid' ? 'built' : s === 'building' ? 'building' : 'planned'

export const statusFromState = (s: BoxState): ServerStatus =>
  s === 'built' ? 'solid' : s === 'building' ? 'building' : 'ghost'

/** Top-level sections cycle through the stylesheet's spectrum; children inherit it. */
const HUES = ['#ff9f2e', '#3ba8ff', '#18c9a8', '#ffd23f', '#1fd1e8', '#3ed46b', '#2e7bff', '#9be23c']

function paint(node: MapNode, hue: string) {
  node.hue = node.hue ?? hue
  node.children?.forEach((c) => paint(c, node.hue!))
}

/** Server flat box list -> the page's nested MapNode tree (with a synthetic root). */
export function serverMapToTree(map: ServerMap): MapNode {
  const boxes = map.boxes.filter((b) => b.id !== 'root')
  const nodes = new Map<string, MapNode>()
  for (const b of boxes) {
    if (nodes.has(b.id)) continue
    const state = stateFromStatus(b.status)
    const claim: Claim | undefined =
      b.owner && state === 'building' ? { who: b.owner } : undefined
    nodes.set(b.id, {
      id: b.id,
      title: b.title || 'Untitled',
      note: b.note || undefined,
      owner: b.owner || undefined,
      state,
      claim,
      x: b.x,
      y: b.y,
      ...(map.slice.includes(b.id) ? { demo: true } : {}),
    })
  }

  const placed = new Set<string>()
  const childrenOf = (parentId: string | null): MapNode[] => {
    const out: MapNode[] = []
    for (const b of boxes) {
      if (placed.has(b.id) || !nodes.has(b.id)) continue
      const parent = b.parent && b.parent !== b.id && nodes.has(b.parent) ? b.parent : null
      if (parent !== parentId) continue
      placed.add(b.id)
      const node = nodes.get(b.id)!
      const children = childrenOf(b.id)
      if (children.length) node.children = children
      out.push(node)
    }
    return out
  }

  const children = childrenOf(null)
  // Broken parent cycles have no top-level entry; show them at top level rather than lose them.
  for (const b of boxes) {
    if (placed.has(b.id) || !nodes.has(b.id)) continue
    placed.add(b.id)
    const node = nodes.get(b.id)!
    const kids = childrenOf(b.id)
    if (kids.length) node.children = kids
    children.push(node)
  }

  children.forEach((c, i) => paint(c, HUES[i % HUES.length]))

  const states = [...nodes.values()].map((n) => n.state)
  const state: BoxState = !states.length ? 'planned' : states.every((s) => s === 'built') ? 'built' : 'building'

  return {
    id: 'root',
    title: 'Our app',
    note: map.idea || undefined,
    icon: 'LayoutGrid',
    state,
    demo: map.slice.length > 0,
    children: children.length ? children : undefined,
  }
}

/** The nested MapNode tree -> the server's flat box list. */
export function treeToBoxes(root: MapNode): ServerBox[] {
  const out: ServerBox[] = []
  const walk = (n: MapNode, parent: string | null) => {
    out.push({
      id: n.id,
      parent,
      title: n.title,
      note: n.note ?? '',
      x: n.x ?? 0,
      y: n.y ?? 0,
      status: statusFromState(n.state),
      owner: n.owner ?? '',
    })
    n.children?.forEach((c) => walk(c, n.id))
  }
  root.children?.forEach((c) => walk(c, null))
  return out
}

/** Server needs list -> the page's needs list. */
export function serverNeedsToNeeds(needs: ServerNeed[]): Need[] {
  return needs.map((n) => ({
    id: n.id,
    from: n.from,
    box: n.box,
    text: n.text,
    ...(n.by ? { by: n.by } : {}),
    ...(n.kind ? { kind: n.kind } : {}),
    ...(n.behavior ? { behavior: n.behavior } : {}),
    ...(n.removed ? { removed: n.removed } : {}),
  }))
}

/** A non-2xx server answer; 401 means the link's key is wrong or missing. */
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export const isBadKeyError = (e: unknown): boolean => e instanceof ApiError && e.status === 401

async function callJson(url: string, init: RequestInit): Promise<unknown> {
  const res = await fetch(url, { ...init, cache: 'no-store' })
  let body: unknown
  try {
    body = await res.json()
  } catch {
    throw new ApiError(res.status, `Server error (${res.status})`)
  }
  if (!res.ok) {
    const msg = (body as { error?: string } | null)?.error
    throw new ApiError(res.status, msg || `Server error (${res.status})`)
  }
  return body
}

const isRefused = (body: unknown): boolean =>
  !!body && typeof body === 'object' && (body as { refused?: unknown }).refused === true

async function call(url: string, init: RequestInit): Promise<ServerMap> {
  return normalizeServerMap(await callJson(url, init))
}

function normalizeMe(raw: unknown): Me {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Me>
  const local = !!r.local
  const people = Array.isArray(r.people) ? r.people.map(String).filter(Boolean) : []
  const person = String(r.person ?? '').trim() || (local ? 'You' : '')
  const needsName = !local && r.needsName === true
  return {
    person,
    people: people.length ? people : person ? [person] : [],
    ...(local ? { local: true } : {}),
    ...(needsName ? { needsName: true } : {}),
  }
}

function normalizePerson(raw: unknown): PersonInfo | null {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Record<string, unknown>
  const name = String(p.name ?? '').trim().slice(0, 40)
  if (!name) return null
  const devices = Number(p.devices)
  const claimedRaw = p.claimed
  const claimed = typeof claimedRaw === 'number' ? claimedRaw : Array.isArray(claimedRaw) ? claimedRaw.length : Number(claimedRaw)
  const rawLastSeen = p.lastSeen
  const lastSeen =
    typeof rawLastSeen === 'string' || (typeof rawLastSeen === 'number' && Number.isFinite(rawLastSeen)) ? rawLastSeen : null
  const fuel = normFuel(p.fuel)
  return {
    name,
    online: !!p.online,
    devices: Number.isFinite(devices) && devices > 0 ? Math.floor(devices) : 0,
    lastSeen,
    claimed: Number.isFinite(claimed) && claimed > 0 ? Math.floor(claimed) : 0,
    ...(fuel !== undefined ? { fuel } : {}),
  }
}

/** Normalise `{ people: [...] }` (or a bare list) into the page's team list. */
export function normalizePeople(raw: unknown): PeopleInfo {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { people?: unknown }).people)
      ? ((raw as { people: unknown[] }).people)
      : []
  return { people: list.map(normalizePerson).filter((p): p is PersonInfo => p !== null) }
}

/** Normalise GET /api/history into newest-first entries. */
export function normalizeHistory(raw: unknown): HistoryEntry[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { history?: unknown }).history)
      ? ((raw as { history: unknown[] }).history)
      : []
  const out: HistoryEntry[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    const revision = Number(r.revision)
    if (!Number.isInteger(revision) || revision < 0) continue
    out.push({
      revision,
      ...(typeof r.at === 'string' && r.at ? { at: r.at } : {}),
      ...(typeof r.who === 'string' && r.who ? { who: r.who } : {}),
      ...(typeof r.by === 'string' && r.by ? { by: r.by } : {}),
    })
  }
  out.sort((a, b) => b.revision - a.revision)
  return out
}

/** Normalise one activity event; null when it has no kind. */
export function normalizeFeedEvent(raw: unknown, index = 0): FeedEvent | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const kind = nonEmpty(r.kind)
  if (!kind) return null
  const at = typeof r.at === 'string' ? r.at : ''
  const by = nonEmpty(r.by)
  const who = nonEmpty(r.who) ?? by ?? 'someone'
  const box = nonEmpty(r.box)
  const boxTitle = nonEmpty(r.boxTitle)
  const boxPath = nonEmpty(r.boxPath)
  const to = nonEmpty(r.to)
  const text = nonEmpty(r.text)
  return {
    id: nonEmpty(r.id) ?? `line-${index + 1}`,
    at,
    who,
    kind,
    ...(by ? { by } : {}),
    ...(box ? { box } : {}),
    ...(boxTitle ? { boxTitle } : {}),
    ...(boxPath ? { boxPath } : {}),
    ...(to ? { to } : {}),
    ...(text ? { text } : {}),
  }
}

/** Normalise GET /api/feed (`{ events: [...] }` or a bare list) into valid events, keeping order. */
export function normalizeFeedEvents(raw: unknown): FeedEvent[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { events?: unknown }).events)
      ? (raw as { events: unknown[] }).events
      : []
  return list.map((item, i) => normalizeFeedEvent(item, i)).filter((e): e is FeedEvent => e !== null)
}

/** Normalise GET /api/behaviors into behavior records, dropping nameless or duplicate entries. */
export function normalizeBehaviors(raw: unknown): BehaviorRecord[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { behaviors?: unknown }).behaviors)
      ? (raw as { behaviors: unknown[] }).behaviors
      : []
  const out: BehaviorRecord[] = []
  const seen = new Set<string>()
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    const name = typeof r.name === 'string' ? r.name.trim() : ''
    if (!name || seen.has(name)) continue
    seen.add(name)
    const text = typeof r.text === 'string' ? r.text : ''
    const title = (typeof r.title === 'string' && r.title.trim()) || name
    const home = typeof r.home === 'string' && r.home.trim() ? r.home.trim() : undefined
    out.push({ name, title, text, ...(home ? { home } : {}) })
  }
  return out
}

/** Real server client. The key is read from #KEY at creation time; the name comes from storage per request. */
export function createHttpApi(key = hashKey(), base = ''): MapApi {
  const authHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'x-hos': key }
    const name = storedName()
    if (name) headers['x-hos-name'] = name
    return headers
  }
  const api: MapApi = {
    load() {
      return call(`${base}/api/map`, { method: 'GET', headers: authHeaders() })
    },
    async send(op) {
      const body = await callJson(`${base}/api/op`, {
        method: 'POST',
        headers: { ...authHeaders(), 'content-type': 'application/json' },
        body: JSON.stringify(op),
      })
      // A refused op leaves the map alone: reload calmly.
      if (isRefused(body)) return api.load()
      return normalizeServerMap(body)
    },
    async me() {
      return normalizeMe(await callJson(`${base}/api/me`, { method: 'GET', headers: authHeaders() }))
    },
    async people() {
      return normalizePeople(await callJson(`${base}/api/people`, { method: 'GET', headers: authHeaders() }))
    },
    async history() {
      return normalizeHistory(await callJson(`${base}/api/history`, { method: 'GET', headers: authHeaders() }))
    },
    async behaviors() {
      return normalizeBehaviors(await callJson(`${base}/api/behaviors`, { method: 'GET', headers: authHeaders() }))
    },
    async feed() {
      return normalizeFeedEvents(await callJson(`${base}/api/feed?limit=50`, { method: 'GET', headers: authHeaders() }))
    },
    async sessions() {
      return normalizeSessions(await callJson(`${base}/api/sessions`, { method: 'GET', headers: authHeaders(), signal: AbortSignal.timeout(8000) }))
    },
    async goals() {
      return normalizeGoals(await callJson(`${base}/api/goals`, { method: 'GET', headers: authHeaders(), signal: AbortSignal.timeout(8000) }))
    },
    async sendGoal(op) {
      return normalizeGoals(
        await callJson(`${base}/api/goals`, {
          method: 'POST',
          headers: { ...authHeaders(), 'content-type': 'application/json' },
          body: JSON.stringify(op),
          signal: AbortSignal.timeout(8000),
        }),
      )
    },
    async saveBehavior(name, raw) {
      const body = await callJson(`${base}/api/behaviors/${encodeURIComponent(name)}`, {
        method: 'PUT',
        headers: { ...authHeaders(), 'content-type': 'text/markdown; charset=utf-8' },
        body: raw,
      })
      const record = body && typeof body === 'object' ? (body as { behavior?: unknown }).behavior : null
      const saved = normalizeBehaviors(record ? [record] : [])
      if (saved.length) return saved[0]
      return { name, title: name, text: raw }
    },
    watch({ onMap, onStatus, onPeople, onFeed, onBehaviors, onGoals }) {
      let closed = false
      let streamUp = false
      let hadError = false
      let lastStreamAt = Date.now()
      let loading = false
      let source: EventSource | null = null
      let pollTimer: number | undefined

      const stop = () => {
        if (closed) return
        closed = true
        source?.close()
        source = null
        if (pollTimer !== undefined) window.clearInterval(pollTimer)
        pollTimer = undefined
      }

      const refresh = async (initial = false) => {
        if (closed || loading) return
        loading = true
        try {
          const next = await api.load()
          if (closed) return
          onMap(next)
          // Without EventSource support the slow poll is the connection.
          if (!source && !initial) onStatus('live')
        } catch (e) {
          if (closed) return
          if (isBadKeyError(e)) {
            onStatus('badkey')
            stop()
            return
          }
          onStatus('reconnecting')
        } finally {
          loading = false
        }
      }

      // Re-read the feed tail after a dropped stream so no line is lost while offline.
      const refreshFeed = async () => {
        if (closed || !api.feed) return
        try {
          const list = await api.feed()
          if (!closed) onFeed?.(list)
        } catch {
          // The live frames or the page's slow poll will catch up.
        }
      }

      const openStream = () => {
        if (closed || typeof EventSource === 'undefined') return false
        const name = storedName()
        source = new EventSource(`${base}/api/stream?key=${encodeURIComponent(key)}&name=${encodeURIComponent(name)}`)
        source.addEventListener('map', (event) => {
          if (closed) return
          try {
            const next = normalizeServerMap(JSON.parse((event as MessageEvent).data))
            streamUp = true
            lastStreamAt = Date.now()
            onMap(next)
            onStatus('live')
          } catch {
            // Ignore a malformed frame; the next one or the fallback poll will recover.
          }
        })
        source.addEventListener('people', (event) => {
          if (closed) return
          try {
            onPeople?.(normalizePeople(JSON.parse((event as MessageEvent).data)))
          } catch {
            // Ignore a malformed people frame; the next one or the fallback poll will recover.
          }
        })
        source.addEventListener('feed', (event) => {
          if (closed) return
          try {
            const ev = normalizeFeedEvent(JSON.parse((event as MessageEvent).data))
            if (ev) onFeed?.([ev])
          } catch {
            // Ignore a malformed feed frame; the next one or the fallback poll will recover.
          }
        })
        source.addEventListener('behaviors', (event) => {
          if (closed) return
          try {
            const next = normalizeBehaviors(JSON.parse((event as MessageEvent).data))
            streamUp = true
            lastStreamAt = Date.now()
            onBehaviors?.(next)
          } catch {
            // Ignore a malformed behaviors frame; the next save or refresh will recover.
          }
        })
        source.addEventListener('goals', (event) => {
          if (closed) return
          try {
            const next = normalizeGoals(JSON.parse((event as MessageEvent).data))
            streamUp = true
            lastStreamAt = Date.now()
            onGoals?.(next)
          } catch {
            // Ignore a malformed goals frame; the rail's own poll will recover.
          }
        })
        source.onopen = () => {
          if (closed) return
          const reconnected = hadError
          hadError = false
          streamUp = true
          lastStreamAt = Date.now()
          onStatus('live')
          // Once on reconnect, catch anything missed while the stream was down.
          if (reconnected) {
            void refresh()
            if (onFeed) void refreshFeed()
            if (onBehaviors && api.behaviors) {
              void api
                .behaviors()
                .then((list) => {
                  if (!closed) onBehaviors(list)
                })
                .catch(() => undefined)
            }
          }
        }
        source.onerror = () => {
          if (closed) return
          streamUp = false
          hadError = true
          onStatus('reconnecting')
        }
        return true
      }

      // Initial load gets the page up even before the stream opens.
      void refresh(true)
      openStream()
      pollTimer = window.setInterval(() => {
        if (closed) return
        const stale = Date.now() - lastStreamAt > STALE_MS
        if (!streamUp || stale) {
          void refresh()
          if (onFeed) void refreshFeed()
        }
      }, FALLBACK_POLL_MS)
      if (typeof EventSource === 'undefined') onStatus('live')

      return stop
    },
  }
  return api
}

// ---- War Room (0.3.0): lock state, claim branch, review, owned files and laptop snapshots ----

export type LockState = 'red' | 'amber'
export type ReviewVerdict = 'pass' | 'skip' | 'fail' | 'hold'

export interface BoxReview {
  id?: string
  box?: string
  verdict: ReviewVerdict
  reason?: string
  who?: string
  by?: string
  tree?: string
  at?: string
}

function normLock(raw: unknown): LockState | undefined {
  return raw === 'red' || raw === 'amber' ? raw : undefined
}

function normReview(raw: unknown): BoxReview | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const r = raw as Record<string, unknown>
  const verdict = r.verdict
  if (verdict !== 'pass' && verdict !== 'skip' && verdict !== 'fail' && verdict !== 'hold') return undefined
  const review: BoxReview = { verdict }
  if (typeof r.id === 'string' && r.id) review.id = r.id
  if (typeof r.box === 'string' && r.box) review.box = r.box
  if (typeof r.reason === 'string' && r.reason) review.reason = r.reason
  if (typeof r.who === 'string' && r.who) review.who = r.who
  if (typeof r.by === 'string' && r.by) review.by = r.by
  if (typeof r.tree === 'string' && r.tree) review.tree = r.tree
  if (typeof r.at === 'string' && r.at) review.at = r.at
  return review
}

function normFiles(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const files = [...new Set(raw.map((f) => String(f ?? '').trim()).filter(Boolean))]
  return files.length ? files : undefined
}

/** Extra box fields, kept out of normBox's body so parallel edits stay small. */
function boxExtras(
  b: Record<string, unknown>,
): Pick<
  ServerBox,
  'lock' | 'branch' | 'review' | 'files' | 'kind' | 'importance' | 'category' | 'tasteLocked' | 'sealed' | 'suggestions'
> {
  const out: Pick<
    ServerBox,
    'lock' | 'branch' | 'review' | 'files' | 'kind' | 'importance' | 'category' | 'tasteLocked' | 'sealed' | 'suggestions'
  > = {}
  const lock = normLock(b.lock)
  if (lock) out.lock = lock
  const branch = nonEmpty(b.branch)
  if (branch) out.branch = branch
  const review = normReview(b.review)
  if (review) out.review = review
  const files = normFiles(b.files)
  if (files) out.files = files
  Object.assign(out, parseTraits(b))
  if (Array.isArray(b.suggestions)) out.suggestions = b.suggestions as ServerBox['suggestions']
  return out
}

function normLaptops(raw: unknown): Record<string, LaptopSnapshot> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const count = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0)
  // Missing or null hygiene counts stay null (unknown) so the card can show a dash instead of a fake zero.
  const optCount = (v: unknown) => {
    if (v === null || v === undefined) return null
    const n = Number(v)
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null
  }
  const out: Record<string, LaptopSnapshot> = {}
  let any = false
  for (const [person, value] of Object.entries(raw as Record<string, unknown>)) {
    const name = person.trim()
    if (!name || !value || typeof value !== 'object' || Array.isArray(value)) continue
    const v = value as Record<string, unknown>
    out[name] = {
      branch: typeof v.branch === 'string' ? v.branch : '',
      behind: count(v.behind),
      worktrees: count(v.worktrees),
      merged: Array.isArray(v.merged) ? v.merged.map(String).filter(Boolean) : [],
      stray: count(v.stray),
      zombieWorktrees: optCount(v.zombieWorktrees),
      staleBranches: optCount(v.staleBranches),
      trash: optCount(v.trash),
      at: typeof v.at === 'string' ? v.at : '',
    }
    any = true
  }
  return any ? out : undefined
}
