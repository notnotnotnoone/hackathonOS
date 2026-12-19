// CONTRACT STUB — implemented by the live-engine workstream.
// LiveShow is the director, the fake map server (a MapApi) and the playback clock
// for the Live Hackathon demo mode. It never touches the network, the real map
// or localStorage for show data; the only storage read is the existing player
// name (storedName) so the real Join card works unchanged.

import type { MapApi } from '@/map/api'
import type { ShowSnapshot } from './types'

/**
 * Public contract used by web/src/live/Live.tsx, the map (through MapApi) and
 * scripts/test_live.js:
 *
 * - `new LiveShow()` builds the initial fake map from world.ts `initialMap()`,
 *   flattens CHAPTERS into one beat list and starts paused behind the Join card.
 *   `getSnapshot()` is ready immediately.
 * - `api: MapApi` is a stable object implementing load/send/me/watch/people/history:
 *     load()    -> deep clone of the current fake ServerMap
 *     send(op)  -> applies the viewer's op (or restores a history revision), records a
 *                  history revision, emits the new map/people to watchers and the new
 *                  snapshot to subscribers, resolves with the cloned new map.
 *                  A refused/unknown op resolves with the unchanged map, not a rejection.
 *     me()      -> drives the real Join card: the first call on mount returns
 *                  `{ person: '', people, needsName: true }`. The call that follows the
 *                  player pressing Join (Map's applyName saved the name first) returns
 *                  `{ person: viewer, people, needsName: false }`, flips joined, adopts
 *                  the viewer name and starts the show. Never confuse a React StrictMode
 *                  double mount call with a join: a second call within ~300 ms of the
 *                  first only joins early when storedName() changed from the name read
 *                  at construction. Later calls after a rename in Who's here adopt the
 *                  new stored name, migrate pings/laptops/box.by from the old name, and
 *                  emit map/people/snapshot.
 *     watch(h)  -> registers handlers, soon emits onMap(load()), onStatus('live'),
 *                  onPeople(info); returns an unsubscribe that also cancels the initial
 *                  queued emit. Every beat/op emit calls every handler (try/catch each).
 *     people()  -> `{ people: [viewer?, Priya, Lee] }` (viewer omitted while unknown/'You';
 *                  dedupe if the viewer picked the same name); devices viewer 1, Priya 2,
 *                  Lee 1; online true; lastSeen now ISO; claimed = boxes with an owner
 *                  whose `by` matches that person.
 *     history() -> newest-first entries via model.historyEntries(this.history).
 * - Playback:
 *     playing starts true; nothing is scheduled until `joined` (so the Join card never
 *     races the show). When join flips, fire beat 0 immediately, then schedule each
 *     following beat after `nextBeat.gap * 1000 / speed` ms (min 120 ms), firing it and
 *     scheduling the next. Beat fields are listed in types.ts: apply(s, ctx) mutates the
 *     map, ctx text/cue/say functions are evaluated AFTER apply on the new state, `say`
 *     entries are appended to the feed, `commit(...)` records one history revision with
 *     ctx.actor as `by`, cursor increments, director cue gets a fresh nonce, watchers and
 *     subscribers are notified. When cursor reaches the last beat, playing becomes false
 *     and ended becomes true (the UI offers Replay).
 *     play() resumes (if ended, restart instead), pause() clears the timer, toggle()
 *     picks between them, next() fires the next beat at once (stays paused if paused,
 *     reschedules a full gap when playing), prev() steps back one beat by rebuilding
 *     state from the start, restart() rebuilds from beat 0 and plays beat 0 again,
 *     jumpToChapter(i) rebuilds to that chapter's first beat and fires it immediately,
 *     setSpeed(n) stores speed and reschedules the pending beat when playing.
 * - Rebuilding (prev/jump/restart): start again from `initialMap()`, fresh history/logs,
 *   apply beats 0..target-1 in order with the current viewer name and real timestamps
 *   (Date.now()), committing each, without emitting intermediate states or cues. The
 *   jumped-to beat's own cue (if any) is emitted.
 * - Dynamic beat text is re-evaluated against the current map in getSnapshot().
 * - `focusBox(boxId)` emits a fresh 'focus' cue for that box only when the current fake
 *   map has it (no map change, no history revision); used when a feed line is clicked.
 *   No-op for missing boxes.
 * - prev() at cursor 0 is a no-op. After rebuilding, it re-emits the cue of the last
 *   fired beat (beat at max(0, cursor-1)) evaluated on the rebuilt state, keeps the
 *   playing state and reschedules when playing & joined. jumpToChapter clamps its index,
 *   keeps playing as it is except when the show had ended (then playing becomes true so
 *   the chosen chapter plays), and fires that chapter's first beat immediately.
 *   restart() sets playing=true, rebuilds to 0 and fires beat 0. next() at the end is a
 *   no-op; toggle() at the end calls restart().
 * - All runtime relative imports inside web/src/live MUST keep the `.ts` extension
 *   (e.g. `./model.ts`, `./world.ts`, `../map/person.ts`) so scripts/test_live.js can
 *   import the TypeScript modules directly with Node 22 type stripping. Type-only
 *   imports from '@/map/api' are erased and need no extension.
 * - `dispose()` clears timers and drops listeners/watchers (safe to call twice).
 */
export class LiveShow {
  readonly api: MapApi = {} as MapApi

  constructor() {
    // implemented by the live-engine workstream
  }

  subscribe = (_listener: () => void): (() => void) => {
    void _listener
    throw new Error('live engine: not implemented yet')
  }

  getSnapshot = (): ShowSnapshot => {
    throw new Error('live engine: not implemented yet')
  }

  play(): void {
    throw new Error('live engine: not implemented yet')
  }

  pause(): void {
    throw new Error('live engine: not implemented yet')
  }

  toggle(): void {
    throw new Error('live engine: not implemented yet')
  }

  next(): void {
    throw new Error('live engine: not implemented yet')
  }

  prev(): void {
    throw new Error('live engine: not implemented yet')
  }

  restart(): void {
    throw new Error('live engine: not implemented yet')
  }

  jumpToChapter(_index: number): void {
    void _index
    throw new Error('live engine: not implemented yet')
  }

  setSpeed(_speed: number): void {
    void _speed
    throw new Error('live engine: not implemented yet')
  }

  focusBox(_boxId: string): void {
    void _boxId
    throw new Error('live engine: not implemented yet')
  }

  dispose(): void {
    throw new Error('live engine: not implemented yet')
  }
}
