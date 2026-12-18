// All talk with the HackathonOS server lives here: the map shape conversion,
// the few endpoints, the key header and the polling interval. Later, live
// updates (SSE) only need to change this module.

import type { BoxState, Claim, MapNode } from './data'
import { storedName } from './person'
import type { Need } from './team'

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
  /** Handoff note left when the claim was released; survives the next claim via takenBy. */
  handoff?: {
    note: { done: string; next: string; gotchas: string }
    branch: string
    commit: string
    who: string
    at: string
    takenBy?: string
  }
  /** stale-claims: last signal time, quiet flag and planned auto-release time. */
  lastSignal?: string
  quiet?: boolean
  releaseAt?: string
}

export interface ServerNeed {
  id: string
  from: string
  box: string | null
  text: string
  /** The person who created the entry, taken from the key. */
  by?: string
}

export interface ServerMap {
  revision?: number
  idea: string
  open: boolean
  boxes: ServerBox[]
  links: [string, string][]
  slice: string[]
  needs: ServerNeed[]
  file?: string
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
  /** Reserved fuel placeholder; the server sends null for now. */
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
  | { op: 'restore'; revision: number }

export type LiveStatus = 'live' | 'reconnecting' | 'badkey'

export interface WatchHandlers {
  onMap(map: ServerMap): void
  onStatus(status: LiveStatus): void
  /** Named SSE `people` events; the page falls back to polling until the first one arrives. */
  onPeople?(info: PeopleInfo): void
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

const normBox = (raw: unknown): ServerBox | null => {
  if (!raw || typeof raw !== 'object') return null
  const b = raw as Partial<ServerBox>
  if (typeof b.id !== 'string' || !b.id) return null
  const status = statuses.includes(b.status as ServerStatus) ? (b.status as ServerStatus) : 'ghost'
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
    ...(typeof b.lastSignal === 'string' && b.lastSignal ? { lastSignal: b.lastSignal } : {}),
    ...(b.quiet ? { quiet: true } : {}),
    ...(typeof b.releaseAt === 'string' && b.releaseAt ? { releaseAt: b.releaseAt } : {}),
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
        }))
    : []
  const revision = Number(r.revision)
  return {
    ...(Number.isFinite(revision) ? { revision } : {}),
    idea: String(r.idea ?? ''),
    open: !!r.open,
    boxes,
    links,
    slice,
    needs,
    ...(typeof r.file === 'string' ? { file: r.file } : {}),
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
  return needs.map((n) => ({ id: n.id, from: n.from, box: n.box, text: n.text, ...(n.by ? { by: n.by } : {}) }))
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
  return {
    name,
    online: !!p.online,
    devices: Number.isFinite(devices) && devices > 0 ? Math.floor(devices) : 0,
    lastSeen,
    claimed: Number.isFinite(claimed) && claimed > 0 ? Math.floor(claimed) : 0,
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
    watch({ onMap, onStatus, onPeople }) {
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
        source.onopen = () => {
          if (closed) return
          const reconnected = hadError
          hadError = false
          streamUp = true
          lastStreamAt = Date.now()
          onStatus('live')
          // Once on reconnect, catch anything missed while the stream was down.
          if (reconnected) void refresh()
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
        if (!streamUp || stale) void refresh()
      }, FALLBACK_POLL_MS)
      if (typeof EventSource === 'undefined') onStatus('live')

      return stop
    },
  }
  return api
}
