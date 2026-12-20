// Live Hackathon demo mode: shared types for the scripted show, the fake map
// server and the director UI. Nothing here touches the real server or storage.

import type { BoxReview, HistoryEntry, LaptopSnapshot, MapOp, ServerBox, ServerMap, ServerStatus } from '@/map/api'

/** A director camera cue. `nonce` lets the map tell a repeated cue apart from the last one. */
export interface Cue {
  nonce: number
  kind: 'fit' | 'focus' | 'dive' | 'needs'
  box?: string
}

/** A camera cue as written in the script; the engine adds the nonce. */
export interface BeatCue {
  kind: 'fit' | 'focus' | 'dive' | 'needs'
  box?: string
}

export type FeedTone =
  | 'claim'
  | 'update'
  | 'done'
  | 'review'
  | 'fail'
  | 'pass'
  | 'hold'
  | 'need'
  | 'ping'
  | 'snap'
  | 'merge'
  | 'gate'
  | 'handoff'
  | 'release'
  | 'trace'
  | 'open'
  | 'map'
  | 'system'
  | 'you'

/** One line in the live event feed (the fake `hos` history of the night). */
export interface FeedEntry {
  id: number
  /** Virtual clock label like 19:42. */
  clock: string
  /** Real arrival time (ms) so the Activity feed can show relative times; set by the engine. */
  at?: number
  /** Actor label: an agent name, a person, `system` or `red-team`. */
  who: string
  /** Person behind the actor, used for the coloured dot. */
  whoName?: string
  /** Short command or action, e.g. `hos claim fridge/add-item`. */
  cmd: string
  text: string
  boxId?: string
  tone: FeedTone
}

export type LogDraft = Omit<FeedEntry, 'id' | 'clock'>

/** A box on the fake server. Extra fields mirror what server.js keeps out of ServerBox. */
export interface LiveBox extends ServerBox {
  claimedAt?: string
  failRounds?: number
}

export interface LiveMap extends ServerMap {
  boxes: LiveBox[]
  reviews?: BoxReview[]
}

export interface HistoryRecord {
  revision: number
  at: string
  by: string
  snapshot: LiveMap
}

/** What a beat's apply() can see while it runs. */
export interface BeatCtx {
  /** Real wall-clock milliseconds used for data timestamps, so "4 min ago" reads right. */
  now: number
  /** The person who joined the map in this tab. */
  viewer: string
  /** Virtual clock label for the beat. */
  clock: string
  /** Person credited with the last change (for Undo's plain-English toast). */
  actor: string
  log: FeedEntry[]
  addLog: (entry: LogDraft) => void
}

export interface Beat {
  /** Seconds to wait after the previous beat before this one fires, at 1x. */
  gap: number
  /** Virtual clock label shown in the HUD, e.g. 19:18. */
  clock: string
  /** Feature chip override; defaults to the chapter's feature. */
  feature?: string
  text: string | ((s: LiveMap, c: BeatCtx) => string)
  note?: string
  cue?: BeatCue | ((s: LiveMap, c: BeatCtx) => BeatCue | undefined)
  say?: LogDraft[] | ((s: LiveMap, c: BeatCtx) => LogDraft[])
  apply?: (s: LiveMap, c: BeatCtx) => void
}

export interface Chapter {
  id: string
  title: string
  feature: string
  /** Which app release the featured behaviour shipped in. */
  release: string
  beats: Beat[]
}

export interface ChapterInfo {
  id: string
  title: string
  feature: string
  release: string
  /** Index of the chapter's first beat in the flat beat list. */
  start: number
  count: number
  done: boolean
}

/** Immutable-ish view of the show for React. */
export interface ShowSnapshot {
  joined: boolean
  viewer: string
  /** Number of beats already fired. */
  cursor: number
  total: number
  playing: boolean
  speed: number
  ended: boolean
  started: boolean
  /** 0-based chapter of the beat currently being narrated. */
  chapterIndex: number
  act: number
  chapterTitle: string
  feature: string
  text: string
  note?: string
  clock: string
  log: FeedEntry[]
  logCount: number
  chapters: ChapterInfo[]
  cue: Cue | null
}

/** Options shared by the model's script actions. */
export interface ClaimOpts {
  agent: string
  by: string
  branch?: string
}

export interface UpdateOpts {
  agent: string
  by: string
  pct: number
  lines: [string, string]
}

export interface ReviewOpts {
  verdict: 'pass' | 'fail' | 'hold' | 'skip'
  reason: string
  /** Reviewer label; defaults to `red-team`. */
  who?: string
  by: string
  tree: string
}

export interface HandoffOpts {
  who: string
  by: string
  branch: string
  commit: string
  done: string
  next: string
  gotchas: string
}

export type { BoxReview, HistoryEntry, LaptopSnapshot, MapOp, ServerBox, ServerMap, ServerStatus }
