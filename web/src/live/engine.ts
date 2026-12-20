// LiveShow is the director, the fake map server (a MapApi) and the playback clock
// for the Live Hackathon demo mode. It never touches the network, the real map
// or localStorage for show data; the only storage read is the existing player
// name (storedName) so the real Join card works unchanged.

import type { FeedEvent, MapApi, MapOp, Me, PeopleInfo, PersonInfo, WatchHandlers } from '@/map/api'
import type {
  Beat,
  BeatCtx,
  ChapterInfo,
  Cue,
  FeedEntry,
  HistoryRecord,
  LiveMap,
  LogDraft,
  ShowSnapshot,
} from './types'
import { applyUserOp, clone, commit, historyEntries } from './model.ts'
import { CHAPTERS } from './script.ts'
import { initialMap, LIVE_BEHAVIORS } from './world.ts'
import { cleanName, storedName } from '../map/person.ts'

function sameWords(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false
  return cleanName(a).toLowerCase() === cleanName(b).toLowerCase()
}

/** Map a live-demo log entry onto one of the activity feed's event kinds. */
function liveKind(entry: FeedEntry): string {
  const cmd = entry.cmd || ''
  if (cmd.startsWith('server sweep')) return /released automatically/i.test(entry.text) ? 'freed' : 'quiet'
  if (cmd.startsWith('hos approve')) return 'approved'
  if (cmd.startsWith('hos review')) {
    if (entry.tone === 'fail') return 'review-fail'
    if (entry.tone === 'hold') return 'review-hold'
    return /\bskip\b/i.test(cmd) ? 'review-skip' : 'review-pass'
  }
  if (cmd.startsWith('hos map-import')) return 'import'
  if (cmd.startsWith('hos rules')) return 'map'
  if (cmd.startsWith('hos claim')) return 'claim'
  if (cmd.startsWith('hos update')) return 'update'
  if (cmd.startsWith('hos done')) return 'done'
  if (cmd.startsWith('hos ping')) return 'ping'
  if (cmd.startsWith('hos handoff')) return 'handoff'
  if (cmd.startsWith('hos release')) return 'release'
  if (cmd.startsWith('hos snapshot')) return entry.tone === 'merge' ? 'merge' : 'snapshot'
  if (cmd === 'git push') return 'gate'
  if (cmd === 'Open to team') return 'open'
  if (cmd === 'Trace') return 'trace'
  const byTone: Record<string, string> = {
    claim: 'claim',
    update: 'update',
    done: 'done',
    fail: 'review-fail',
    pass: 'review-pass',
    hold: 'review-hold',
    review: 'review',
    need: 'need',
    ping: 'ping',
    handoff: 'handoff',
    release: 'release',
    merge: 'merge',
    trace: 'trace',
    open: 'open',
    map: 'map',
    system: 'system',
    you: 'update',
    snap: 'snapshot',
    gate: 'gate',
  }
  return byTone[entry.tone] || 'update'
}

const INTRO_TEXT = 'Type a name to join the map. The show starts the moment you press Join.'
const INTRO_NOTE = 'A fake hackathon on a throwaway copy of the app: nothing here touches your real map.'

interface BeatEntry {
  beat: Beat
  chapter: number
}

interface PendingWatch {
  active: boolean
  timer: number
}

export class LiveShow {
  readonly api: MapApi

  private beats: BeatEntry[] = []
  private chapterInfos: ChapterInfo[] = []
  private map: LiveMap
  private history: HistoryRecord[] = []
  private logs: FeedEntry[] = []
  private logSeq = 0
  private viewer = 'You'
  private joined = false
  private playing = true
  private speed = 1
  private cursor = 0
  private cue: Cue | null = null
  private cueNonce = 0
  private timer: number | undefined
  private listeners = new Set<() => void>()
  private watchHandlers = new Set<WatchHandlers>()
  private watchPending = new Set<PendingWatch>()
  private snapshot: ShowSnapshot
  private initialStoredName: string
  private firstMeAt: number | null = null

  constructor() {
    this.initialStoredName = cleanName(storedName())
    this.map = initialMap()
    let start = 0
    CHAPTERS.forEach((ch, chapterIndex) => {
      this.chapterInfos.push({
        id: ch.id,
        title: ch.title,
        feature: ch.feature,
        release: ch.release,
        start,
        count: ch.beats.length,
        done: false,
      })
      for (const beat of ch.beats) this.beats.push({ beat, chapter: chapterIndex })
      start += ch.beats.length
    })
    this.resetTo(0)

    this.api = {
      load: async () => clone(this.map),
      send: async (op: MapOp) => this.userSend(op),
      me: async () => this.meInfo(),
      people: async () => this.peopleInfo(),
      history: async () => historyEntries(this.history),
      feed: async () => this.feedEvents(),
      behaviors: async () => clone(LIVE_BEHAVIORS),
      watch: (handlers: WatchHandlers) => this.watch(handlers),
    }

    this.snapshot = this.buildSnapshot()
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = (): ShowSnapshot => this.snapshot

  play(): void {
    if (this.isEnded()) {
      this.restart()
      return
    }
    if (!this.playing) {
      this.playing = true
      this.emitSnapshot()
      if (this.joined) this.scheduleNext()
    }
  }

  pause(): void {
    if (!this.playing) return
    this.playing = false
    this.clearTimer()
    this.emitSnapshot()
  }

  toggle(): void {
    if (this.isEnded()) this.restart()
    else if (this.playing) this.pause()
    else this.play()
  }

  next(): void {
    if (this.cursor >= this.beats.length) return
    this.clearTimer()
    this.applyBeatAt(this.cursor)
    this.emitMapAndPeople()
    if (this.cursor >= this.beats.length) this.playing = false
    this.emitSnapshot()
    if (this.playing && this.joined && this.cursor < this.beats.length) this.scheduleNext()
  }

  prev(): void {
    if (this.cursor <= 0) return
    this.clearTimer()
    const target = this.cursor - 1
    this.resetTo(target)
    const entry = this.beats[target > 0 ? target - 1 : 0]
    if (entry) {
      const beat = entry.beat
      const ctx = this.noopCtx(beat.clock)
      const evaluated = typeof beat.cue === 'function' ? beat.cue(this.map, ctx) : beat.cue
      this.cue = evaluated ? { ...evaluated, nonce: ++this.cueNonce } : null
    } else {
      this.cue = null
    }
    this.emitMapAndPeople()
    this.emitSnapshot()
    if (this.playing && this.joined && this.cursor < this.beats.length) this.scheduleNext()
  }

  restart(): void {
    this.clearTimer()
    this.playing = true
    this.resetTo(0)
    if (this.beats.length > 0) this.applyBeatAt(0)
    this.emitMapAndPeople()
    if (this.cursor >= this.beats.length) {
      this.playing = false
      this.emitSnapshot()
      return
    }
    this.emitSnapshot()
    if (this.playing && this.joined) this.scheduleNext()
  }

  jumpToChapter(index: number): void {
    if (!this.chapterInfos.length) return
    const raw = Number.isFinite(index) ? Math.floor(index) : 0
    const i = Math.max(0, Math.min(this.chapterInfos.length - 1, raw))
    const wasEnded = this.isEnded()
    const start = this.chapterInfos[i].start
    this.clearTimer()
    this.resetTo(start)
    if (wasEnded) this.playing = true
    if (start < this.beats.length) this.applyBeatAt(start)
    this.emitMapAndPeople()
    if (this.cursor >= this.beats.length) {
      this.playing = false
      this.emitSnapshot()
      return
    }
    this.emitSnapshot()
    if (this.playing && this.joined) this.scheduleNext()
  }

  setSpeed(speed: number): void {
    if (!Number.isFinite(speed) || speed <= 0) return
    this.speed = speed
    if (this.playing && this.joined && this.cursor < this.beats.length) this.scheduleNext()
    this.emitSnapshot()
  }

  focusBox(boxId: string): void {
    if (!this.map.boxes.some((b) => b.id === boxId)) return
    this.cue = { nonce: ++this.cueNonce, kind: 'focus', box: boxId }
    this.emitSnapshot()
  }

  dispose(): void {
    this.clearTimer()
    for (const pending of this.watchPending) {
      pending.active = false
      window.clearTimeout(pending.timer)
    }
    this.watchPending.clear()
    this.listeners.clear()
    this.watchHandlers.clear()
  }

  private isEnded(): boolean {
    return this.beats.length > 0 && this.cursor >= this.beats.length
  }

  private clearTimer(): void {
    if (this.timer !== undefined) {
      window.clearTimeout(this.timer)
      this.timer = undefined
    }
  }

  private scheduleNext(): void {
    this.clearTimer()
    if (!this.playing || !this.joined || this.cursor >= this.beats.length) return
    const beat = this.beats[this.cursor].beat
    const delay = Math.max(120, (beat.gap * 1000) / this.speed)
    this.timer = window.setTimeout(() => {
      this.timer = undefined
      this.fireNext()
    }, delay)
  }

  private fireNext(): void {
    if (this.cursor >= this.beats.length) {
      this.playing = false
      this.clearTimer()
      this.emitSnapshot()
      return
    }
    this.clearTimer()
    this.applyBeatAt(this.cursor)
    this.emitMapAndPeople()
    if (this.cursor >= this.beats.length) {
      this.playing = false
      this.emitSnapshot()
      return
    }
    this.emitSnapshot()
    if (this.playing && this.joined) this.scheduleNext()
  }

  private applyBeatAt(index: number): void {
    const entry = this.beats[index]
    if (!entry) return
    const beat = entry.beat
    const now = Date.now()
    const ctx = this.makeCtx(beat.clock, this.viewer, now)
    if (beat.apply) beat.apply(this.map, ctx)
    if (beat.say) {
      const drafts = typeof beat.say === 'function' ? beat.say(this.map, ctx) : beat.say
      for (const draft of drafts) ctx.addLog(draft)
    }
    commit(this.map, this.history, ctx.actor, now)
    this.cursor = index + 1
    const evaluated = typeof beat.cue === 'function' ? beat.cue(this.map, ctx) : beat.cue
    if (evaluated) this.cue = { ...evaluated, nonce: ++this.cueNonce }
  }

  private resetTo(target: number): void {
    this.map = initialMap()
    this.history = []
    this.logs = []
    this.logSeq = 0
    this.cue = null
    this.cursor = Math.max(0, Math.min(target, this.beats.length))
    commit(this.map, this.history, '', Date.now())
    for (let i = 0; i < this.cursor; i++) {
      const beat = this.beats[i].beat
      const now = Date.now()
      const ctx = this.makeCtx(beat.clock, this.viewer, now)
      if (beat.apply) beat.apply(this.map, ctx)
      if (beat.say) {
        const drafts = typeof beat.say === 'function' ? beat.say(this.map, ctx) : beat.say
        for (const draft of drafts) ctx.addLog(draft)
      }
      commit(this.map, this.history, ctx.actor, now)
    }
  }

  private makeCtx(clock: string, actor: string, now: number): BeatCtx {
    return {
      now,
      viewer: this.viewer,
      clock,
      actor,
      log: this.logs,
      addLog: (entry: LogDraft) => {
        this.logs.push({ ...entry, id: ++this.logSeq, clock, at: now })
      },
    }
  }

  private noopCtx(clock: string): BeatCtx {
    return {
      now: Date.now(),
      viewer: this.viewer,
      clock,
      actor: this.viewer,
      log: this.logs,
      addLog: () => undefined,
    }
  }

  private currentClock(): string {
    if (!this.beats.length) return '19:00'
    const idx = Math.max(0, Math.min(this.cursor - 1, this.beats.length - 1))
    return this.beats[idx].beat.clock ?? '19:00'
  }

  private buildSnapshot(): ShowSnapshot {
    const total = this.beats.length
    const cursor = this.cursor
    const ended = total > 0 && cursor >= total
    const started = cursor > 0
    const last = cursor > 0 ? this.beats[Math.min(cursor - 1, total - 1)] : undefined
    const chapterIndex = last ? last.chapter : 0
    const act = chapterIndex + 1
    const chapterTitle = CHAPTERS[chapterIndex]?.title ?? ''
    const feature =
      cursor === 0
        ? (CHAPTERS[0]?.feature ?? 'Join by name')
        : (last?.beat.feature ?? CHAPTERS[chapterIndex]?.feature ?? '')
    const clock =
      cursor === 0 ? (CHAPTERS[0]?.beats[0]?.clock ?? '19:00') : (last?.beat.clock ?? '19:00')
    const text =
      cursor === 0 || !last
        ? INTRO_TEXT
        : typeof last.beat.text === 'function'
          ? last.beat.text(this.map, this.noopCtx(clock))
          : last.beat.text
    const note = cursor === 0 || !last ? INTRO_NOTE : last.beat.note
    const chapters = this.chapterInfos.map((ch, i) => ({
      ...ch,
      done: i < chapterIndex || ended,
    }))
    return {
      joined: this.joined,
      viewer: this.viewer,
      cursor,
      total,
      playing: this.playing,
      speed: this.speed,
      ended,
      started,
      chapterIndex,
      act,
      chapterTitle,
      feature,
      text,
      note,
      clock,
      log: [...this.logs],
      logCount: this.logs.length,
      chapters,
      cue: this.cue,
    }
  }

  private emitSnapshot(): void {
    this.snapshot = this.buildSnapshot()
    for (const listener of [...this.listeners]) {
      try {
        listener()
      } catch {
        // A broken subscriber must not stop the show.
      }
    }
  }

  /** Newest-first fake activity feed built from the show's log, with box titles resolved. */
  private feedEvents(): FeedEvent[] {
    const boxes = new Map(this.map.boxes.map((b) => [b.id, b]))
    const out: FeedEvent[] = []
    for (let i = this.logs.length - 1; i >= 0; i--) {
      const entry = this.logs[i]
      const kind = liveKind(entry)
      const box = entry.boxId ? boxes.get(entry.boxId) : undefined
      const pingTo = kind === 'ping' ? /^hos ping (\S+)/.exec(entry.cmd || '')?.[1] : undefined
      out.push({
        id: `live-${entry.id}`,
        at: new Date(entry.at ?? Date.now()).toISOString(),
        who: entry.who || entry.whoName || 'someone',
        ...(entry.whoName && entry.whoName !== entry.who ? { by: entry.whoName } : {}),
        kind,
        ...(entry.boxId ? { box: entry.boxId, boxTitle: box?.title ?? entry.boxId } : {}),
        ...(pingTo ? { to: pingTo } : {}),
        ...(entry.text ? { text: entry.text } : {}),
      })
    }
    return out
  }

  private emitMapAndPeople(): void {
    for (const handlers of [...this.watchHandlers]) {
      try {
        handlers.onMap(clone(this.map))
      } catch {
        // Ignore one watcher's failure; keep notifying the rest.
      }
      try {
        handlers.onStatus('live')
      } catch {
        // Ignore one watcher's failure; keep notifying the rest.
      }
      try {
        handlers.onPeople?.(this.peopleInfo())
      } catch {
        // Ignore one watcher's failure; keep notifying the rest.
      }
      try {
        handlers.onFeed?.(this.feedEvents())
        handlers.onBehaviors?.(clone(LIVE_BEHAVIORS))
      } catch {
        // Ignore one watcher's failure; keep notifying the rest.
      }
    }
  }

  private watch(handlers: WatchHandlers): () => void {
    this.watchHandlers.add(handlers)
    const pending: PendingWatch = { active: true, timer: 0 }
    pending.timer = window.setTimeout(() => {
      this.watchPending.delete(pending)
      if (!pending.active) return
      try {
        handlers.onMap(clone(this.map))
      } catch {
        // Ignore one watcher's failure.
      }
      try {
        handlers.onStatus('live')
      } catch {
        // Ignore one watcher's failure.
      }
      try {
        handlers.onPeople?.(this.peopleInfo())
      } catch {
        // Ignore one watcher's failure.
      }
      try {
        handlers.onFeed?.(this.feedEvents())
        handlers.onBehaviors?.(clone(LIVE_BEHAVIORS))
      } catch {
        // Ignore one watcher's failure.
      }
    }, 0)
    this.watchPending.add(pending)
    return () => {
      pending.active = false
      window.clearTimeout(pending.timer)
      this.watchPending.delete(pending)
      this.watchHandlers.delete(handlers)
    }
  }

  private peopleInfo(): PeopleInfo {
    const people: PersonInfo[] = []
    const lastSeen = new Date().toISOString()
    const claimedBy = (name: string): number =>
      this.map.boxes.filter((b) => b.owner && b.by && sameWords(b.by, name)).length
    const add = (name: string, devices: number): void => {
      if (people.some((p) => sameWords(p.name, name))) return
      people.push({ name, online: true, devices, lastSeen, claimed: claimedBy(name) })
    }
    if (this.viewer && !sameWords(this.viewer, 'You')) add(this.viewer, 1)
    add('Priya', 2)
    add('Lee', 1)
    return { people }
  }

  private userSend(op: MapOp): LiveMap {
    const now = Date.now()
    const clock = this.currentClock()
    const ctx = this.makeCtx(clock, this.viewer, now)
    if (op.op === 'restore') {
      const cur = this.map.revision ?? 0
      const rec = this.history.find((h) => h.revision === op.revision)
      if (rec) {
        const next = clone(rec.snapshot)
        next.revision = cur
        commit(next, this.history, this.viewer, now)
        this.map = next
        ctx.addLog({
          who: this.viewer,
          whoName: this.viewer,
          cmd: 'Undo / Restore',
          text: `Restored revision ${op.revision} from history.`,
          tone: 'you',
        })
      }
    } else {
      applyUserOp(this.map, op, ctx, this.viewer)
      commit(this.map, this.history, ctx.actor, now)
    }
    this.emitMapAndPeople()
    this.emitSnapshot()
    return clone(this.map)
  }

  private meInfo(): Me {
    const s = cleanName(storedName())
    const people = (): string[] => this.peopleInfo().people.map((p) => p.name)
    if (this.joined) {
      if (s && s !== this.viewer) {
        this.adoptViewer(s)
        this.emitMapAndPeople()
        this.emitSnapshot()
      }
      return { person: this.viewer, people: people(), needsName: false }
    }
    const now = Date.now()
    if (this.firstMeAt === null) this.firstMeAt = now
    if (now - this.firstMeAt < 300 && s === this.initialStoredName) {
      return { person: '', people: people(), needsName: true }
    }
    this.joined = true
    this.adoptViewer(s || 'Sam')
    if (this.cursor === 0) {
      this.fireNext()
    } else {
      this.emitMapAndPeople()
      this.emitSnapshot()
      if (this.playing) this.scheduleNext()
    }
    return { person: this.viewer, people: people(), needsName: false }
  }

  private adoptViewer(next: string): void {
    if (next === this.viewer) return
    const old = this.viewer
    if (old && old !== 'You') {
      const laptops = this.map.laptops
      if (laptops && Object.prototype.hasOwnProperty.call(laptops, old)) {
        const row = laptops[old]
        if (!Object.prototype.hasOwnProperty.call(laptops, next)) {
          laptops[next] = { ...row, at: new Date().toISOString() }
        }
        delete laptops[old]
      }
      for (const ping of this.map.pings ?? []) {
        if (sameWords(ping.to, old)) ping.to = next
      }
      for (const box of this.map.boxes) {
        if (box.by && sameWords(box.by, old)) box.by = next
      }
    }
    this.viewer = next
  }
}
