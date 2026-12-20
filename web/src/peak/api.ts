// Peak-hour demo moment: a frozen, in-memory fake snapshot shown on the real
// map so almost every feature is in use at once. Nothing here touches the
// network, the real server, or storage; exiting the demo returns to the real map.
//
// Runtime relative imports MUST keep the `.ts` extension so plain Node tests
// can import this file directly with Node 22 type stripping.

import type { MapApi } from '@/map/api'

/** Text used by the demo banner and toggle. */
export interface PeakMeta {
  /** Frozen local clock label shown in the demo banner, e.g. "22:14". */
  clock: string
  /** Short scene name, e.g. "Hour 3 - peak hour". */
  scene: string
  /** One-sentence safety line, e.g. "Fake data - nothing saved". */
  notice: string
  /** Default viewer name when no saved name is given. */
  viewer: string
}

export const PEAK_META: PeakMeta = {
  clock: '22:14',
  scene: 'Hour 3 - peak hour',
  notice: 'Fake data - nothing saved',
  viewer: 'Sam',
}

export interface PeakApiOptions {
  /** Fixed wall-clock milliseconds for relative timestamps (quiet/behind-main). Defaults to Date.now(). */
  now?: number
  /** Person viewing the frozen map; the ping and the laptop snapshot address them. Default "Sam". */
  viewer?: string
}

/**
 * Create a fresh in-memory fake map frozen at Hour 3 of the Fridge Raid hackathon.
 * The returned MapApi carries the whole peak snapshot and applies edits locally
 * (claim, release, keep, done, flag, resolve, add/edit/delete, link, trace, build,
 * open, handoff, restore for Undo/Redo), emits to watch() subscribers, and serves
 * history(), people(), me(), and behaviors() (resolved plus ghost pills).
 *
 * It must expose every real map feature at once without touching the network or
 * real map data: traced slice, built/building/ghost boxes, red and amber lock tape,
 * several agent cursors with update lines/pct, a claimed parent whose children dim,
 * a quiet claim, a ping to the viewer, a check-it need, a review hold, a plain need,
 * a handoff note, a laptop behind main, and seeded history.
 */
export function createPeakApi(_opts?: PeakApiOptions): MapApi {
  throw new Error('createPeakApi is not implemented yet')
}
