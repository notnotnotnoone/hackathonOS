// Pure helpers for the Activity feed: merging live events into a bounded list,
// terse relative times, and the one-line description of each event.
// No React and no browser APIs, so plain Node tests can import this file directly.
import type { FeedEvent } from './api.ts'

/** The list in memory never grows past this many lines. */
export const FEED_CAP = 100

export interface ActivityBoxRef {
  box: string
  title: string
}

export type ActivityPart = string | ActivityBoxRef

export interface ActivityDescription {
  who: string
  parts: ActivityPart[]
  /** Only review failures and needs get a quiet highlight. */
  tone: 'fail' | 'need' | 'normal'
  /** Hover text: the event's detail when it has one. */
  detail: string
}

/** kind -> [verb phrase, preposition before the box]. Covers server kinds plus live-demo tones. */
const PHRASES: Record<string, [string, string]> = {
  claim: ['claimed', ''],
  report: ['reported', 'on'],
  update: ['updated', ''],
  handoff: ['handed off', ''],
  ping: ['pinged', ''],
  need: ['needed help', 'on'],
  release: ['released', ''],
  done: ['finished', ''],
  'review-fail': ['failed review', 'on'],
  'review-pass': ['passed review', 'on'],
  'review-hold': ['held review', 'on'],
  'review-skip': ['skipped review', 'on'],
  review: ['reviewed', ''],
  cleaned: ['cleaned up', ''],
  approved: ['approved a hold', 'on'],
  pingdone: ['cleared a ping', 'on'],
  handoffclear: ['cleared the handoff', 'on'],
  alias: ['set an alias', 'for'],
  files: ['set files', 'for'],
  import: ['imported boxes', ''],
  keep: ['is still working', 'on'],
  quiet: ['flagged', ''],
  freed: ['freed', ''],
  snapshot: ['took a snapshot', 'of'],
  merge: ['merged', ''],
  gate: ['pushed', ''],
  trace: ['traced', ''],
  open: ['opened the map', ''],
  map: ['updated the map', ''],
  system: ['noted', ''],
  you: ['updated', ''],
}

export function activityTone(kind: string): ActivityDescription['tone'] {
  if (kind === 'review-fail') return 'fail'
  if (kind === 'need') return 'need'
  return 'normal'
}

/** Describe one event as: actor, verb, optional recipient, and box link (with the current box title). */
export function describeEvent(event: FeedEvent, currentTitle?: string): ActivityDescription {
  const who = event.who.trim() || event.by?.trim() || 'someone'
  const kind = event.kind
  const boxId = event.box?.trim() || ''
  const title = currentTitle?.trim() || event.boxTitle?.trim() || event.boxPath?.trim() || boxId
  const box: ActivityBoxRef | null = boxId ? { box: boxId, title } : null
  const parts: ActivityPart[] = []
  if (kind === 'ping') {
    parts.push(event.to ? `pinged ${event.to}` : 'pinged')
    if (box) {
      parts.push('on')
      parts.push(box)
    }
  } else if (kind === 'quiet') {
    if (box) {
      parts.push('flagged')
      parts.push(box)
      parts.push('quiet')
    } else {
      parts.push('went quiet')
    }
  } else {
    const [verb, prep] = PHRASES[kind] ?? [kind.replace(/[-_]+/g, ' '), 'on']
    parts.push(verb)
    if (box) {
      if (prep) parts.push(prep)
      parts.push(box)
    }
  }
  const detail = [event.text?.trim(), event.by && event.by !== who ? `by ${event.by}` : ''].filter(Boolean).join(' · ')
  return { who, parts, tone: activityTone(kind), detail }
}

/** Merge a pushed event or fresh tail into the list: newest first, no duplicates, capped at 100. */
export function mergeFeed(prev: FeedEvent[], incoming: FeedEvent[], cap = FEED_CAP): FeedEvent[] {
  if (!incoming.length) return prev
  const seen = new Set(prev.map((e) => e.id))
  const fresh: FeedEvent[] = []
  for (const ev of incoming) {
    if (!ev || !ev.id || seen.has(ev.id)) continue
    seen.add(ev.id)
    fresh.push(ev)
  }
  if (!fresh.length) return prev
  const next = [...fresh, ...prev]
  next.sort((a, b) => {
    const ta = Date.parse(a.at)
    const tb = Date.parse(b.at)
    if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return tb - ta
    return 0
  })
  return next.slice(0, cap)
}

/** Terse relative time: now, 12s ago, 3m ago, 2h ago, 4d ago. */
export function relativeTime(at: string, now: number): string {
  const t = Date.parse(at)
  if (!Number.isFinite(t)) return ''
  const sec = Math.max(0, Math.round((now - t) / 1000))
  if (sec < 10) return 'now'
  if (sec < 60) return `${sec}s ago`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h ago`
  const day = Math.floor(hr / 24)
  if (day < 14) return `${day}d ago`
  return `${Math.floor(day / 7)}w ago`
}

/** Full local timestamp for the hover tooltip. */
export function fullTime(at: string): string {
  const t = Date.parse(at)
  return Number.isFinite(t) ? new Date(t).toLocaleString() : at
}
