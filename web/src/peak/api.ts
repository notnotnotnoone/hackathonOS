// Peak-hour demo moment: a frozen, in-memory fake snapshot shown on the real
// map so almost every feature is in use at once. Nothing here touches the
// network, the real server, or storage; exiting the demo returns to the real map.
//
// Runtime relative imports MUST keep the `.ts` extension so plain Node tests
// can import this file directly with Node 22 type stripping.

import type { FeedEvent, MapApi, MapOp, Me, PeopleInfo, PersonInfo, ServerMap, WatchHandlers } from '@/map/api'
import type { BehaviorRecord } from '../behaviors/types.ts'
import type { BeatCtx, HistoryRecord, LiveMap } from '../live/types.ts'
import {
  agentYou,
  applyUserOp,
  buildSlice,
  claim,
  clone,
  commit,
  done,
  flag,
  handoff,
  historyEntries,
  iso,
  openMap,
  ping,
  quiet,
  recompute,
  release,
  review,
  setLaptop,
  setStatuses,
  slugify,
  traceSlice,
  update,
} from '../live/model.ts'
import { initialMap, SLICE_IDS } from '../live/world.ts'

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

/** Three short V1 behaviors for Fridge Raid. "Receipt scan" is deliberately a ghost part. */
export const PEAK_BEHAVIORS: BehaviorRecord[] = [
  {
    name: 'quick-add',
    title: 'One-tap add',
    home: 'fridge/add-item',
    text: `# One-tap add

ON @Add item.submit(text):
  IF text is empty:
    @Input bar.focus()
    RETURN
  date = @Date guess.read(text)
  IF date is missing:
    @Quick picks.ask("Eat tonight or this week?")
    RETURN
  @Use-by timers.start(date)
  @Receipt scan.scan(text)`,
  },
  {
    name: 'dinner-leftovers',
    title: 'Dinner from what is left',
    home: 'recipes/cook-now',
    text: `# Dinner from what is left

ON @Cook now.open():
  urgent = @Use-by timers.urgent()
  best = @Match score.rank(urgent)
  @Cook now.show(best)
  IF best is empty:
    @Shared list.offer("Order in?")`,
  },
  {
    name: 'shared-list-sync',
    title: 'Shared list stays in sync',
    home: 'shopping/shared-list',
    text: `# Shared list stays in sync

ON @Shared list.tick(item):
  @Auto-add.recount()
  IF stock is low:
    @Shared list.add(item, 1)`,
  },
]

const sameWords = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()

const peakBoxFields = (map: LiveMap, id: string): Partial<FeedEvent> => {
  const box = map.boxes.find((b) => b.id === id)
  return box ? { box: box.id, boxTitle: box.title } : {}
}

/** Chronological fake activity feed for the frozen Hour 3 scene, matching buildPeakFixture's steps. */
function buildPeakFeed(map: LiveMap, baseNow: number, viewer: string): FeedEvent[] {
  const you = agentYou({ viewer })
  const at = (minutesAgo: number): string => new Date(baseNow - minutesAgo * 60_000).toISOString()
  let seq = 0
  const add = (minutesAgo: number, kind: string, boxId: string | null, who: string, by: string | undefined, text?: string, to?: string): void => {
    seq += 1
    const out: FeedEvent = {
      id: `peak-${seq}`,
      at: at(minutesAgo),
      who,
      kind,
      ...(by && by !== who ? { by } : {}),
      ...(boxId ? peakBoxFields(map, boxId) : {}),
      ...(to ? { to } : {}),
      ...(text ? { text } : {}),
    }
    feed.push(out)
  }
  const feed: FeedEvent[] = []
  add(42, 'claim', 'add-date', you, viewer, 'branch sam/add-date')
  add(40, 'update', 'add-date', you, viewer, '60% · Wiring date shortcuts / Next: tonight vs tomorrow')
  add(38, 'review-fail', 'add-date', 'red-team', viewer, "Date guess still ignores 'tonight'")
  add(36, 'claim', 'use-by-timers', 'Priya-Claude-2', 'Priya', 'branch priya/timers')
  add(34, 'update', 'use-by-timers', 'Priya-Claude-2', 'Priya', '82% · Amber bar sweeping in / Next: hold for shape review')
  add(32, 'review-hold', 'use-by-timers', 'red-team', 'Priya', 'Touches the shared timers shape - needs a teammate to approve')
  add(30, 'claim', 'recipes', 'Lee-Gemini', 'Lee', 'branch lee/recipes')
  add(28, 'update', 'recipes', 'Lee-Gemini', 'Lee', '35% · Ranking dinner ideas by use-by date / Next: wire leftover matches')
  add(26, 'claim', 'whos-cooking', 'Lee-OpenCode', 'Lee', 'branch lee/cook-tonight')
  add(24, 'update', 'whos-cooking', 'Lee-OpenCode', 'Lee', '20% · Claim button locks dinner duty / Next: nudge the house at six')
  add(22, 'claim', 'add-picks', 'Priya-Claude-2', 'Priya', 'branch priya/picks')
  add(21, 'update', 'add-picks', 'Priya-Claude-2', 'Priya', '70% · Shortcut chips for the usual foods / Next: hand over for a check')
  add(20, 'done', 'add-picks', 'Priya-Claude-2', 'Priya', 'finished "Quick picks"')
  add(19, 'release', 'add-picks', 'Priya-Claude-2', 'Priya')
  add(17, 'need', 'add-date', 'Priya', 'Priya', "Should 'tonight' mean 7pm or 11pm?")
  add(14, 'ping', 'use-by-timers', 'Priya', 'Priya', 'Can you glance at the timer bar before I push?', viewer)
  add(11, 'handoff', 'shared-list', 'Priya', 'Priya', 'branch priya/shared-list · List rows and tick-off are built; the sync stub is in place.')
  add(0, 'quiet', 'whos-cooking', 'system', undefined, 'Lee-OpenCode has not reported for 22 minutes')
  return feed
}

/** One feed event for a viewer op sent on the frozen demo map; quiet edits (move, add, delete) stay out. */
function peakFeedForOp(op: MapOp, before: LiveMap, after: LiveMap, actor: string, at: string, seq: number): FeedEvent | null {
  const find = (m: LiveMap, id: string) => m.boxes.find((b) => b.id === id)
  const reviewer = actor || 'teammate'
  const id = `peak-op-${seq}`
  switch (op.op) {
    case 'claim': {
      const was = find(before, op.id)
      const box = find(after, op.id)
      if (!was || !box || box.owner === was.owner || !box.owner) return null
      return { id, at, who: box.owner, by: actor, kind: 'claim', ...peakBoxFields(after, box.id) }
    }
    case 'release': {
      const was = find(before, op.id)
      const box = find(after, op.id)
      if (!was || !box || !was.owner || box.owner) return null
      return { id, at, who: actor || 'teammate', kind: 'release', ...peakBoxFields(after, box.id) }
    }
    case 'keep': {
      const box = find(after, op.id)
      if (!box || !box.owner) return null
      return { id, at, who: box.owner, by: actor, kind: 'keep', ...peakBoxFields(after, box.id) }
    }
    case 'done': {
      const box = find(after, op.id)
      if (!box) return null
      return { id, at, who: actor || 'teammate', kind: 'done', ...peakBoxFields(after, box.id), text: `finished "${box.title}"` }
    }
    case 'flag': {
      const prev = new Set((before.needs || []).map((n) => n.id))
      const added = (after.needs || []).find((n) => !prev.has(n.id))
      if (!added) return null
      return {
        id,
        at,
        who: added.from || actor || 'teammate',
        ...(actor && actor !== added.from ? { by: actor } : {}),
        kind: 'need',
        ...(added.box ? peakBoxFields(after, added.box) : {}),
        text: added.text,
      }
    }
    case 'resolve': {
      const need = (before.needs || []).find((n) => n.id === op.id)
      if (!need) return null
      return {
        id,
        at,
        who: reviewer,
        kind: 'cleaned',
        ...(need.box ? peakBoxFields(after, need.box) : {}),
        text: need.text,
      }
    }
    case 'handoff': {
      const box = find(after, op.id)
      if (!box || !box.handoff) return null
      return {
        id,
        at,
        who: box.handoff.who || actor || 'teammate',
        ...(actor && actor !== box.handoff.who ? { by: actor } : {}),
        kind: 'handoff',
        ...peakBoxFields(after, box.id),
        text: [box.handoff.branch ? `branch ${box.handoff.branch}` : '', box.handoff.note.done || box.handoff.note.next]
          .filter(Boolean)
          .join(' · '),
      }
    }
    case 'handoffclear': {
      const was = find(before, op.id)
      const box = find(after, op.id)
      if (!was || !box || !was.handoff || box.handoff) return null
      return { id, at, who: actor || 'teammate', kind: 'handoffclear', ...peakBoxFields(after, box.id) }
    }
    case 'pingdone': {
      const was = (before.pings || []).find((p) => p.id === op.id)
      if (!was) return null
      return {
        id,
        at,
        who: actor || 'teammate',
        kind: 'pingdone',
        ...(was.box ? peakBoxFields(after, was.box) : {}),
        ...(was.to ? { text: `to ${was.to}` } : {}),
      }
    }
    default:
      return null
  }
}

interface PeakEnv {
  map: LiveMap
  history: HistoryRecord[]
  viewer: string
  baseNow: number
  makeCtx: (now: number, actor?: string) => BeatCtx
  /** Recompute locks, then commit one history revision at `minutesAgo` before the frozen base time. */
  snap: (by: string, minutesAgo: number) => void
}

/** Build the frozen Hour 3 scene in place, committing one history revision per logical step. */
function buildPeakFixture(env: PeakEnv): void {
  const { map, viewer, makeCtx, snap } = env
  const at = (minutesAgo: number): BeatCtx => makeCtx(env.baseNow - minutesAgo * 60_000)
  const you = agentYou({ viewer })

  // Kickoff: the map exists, opens to the team, the demo path is traced and built.
  snap(viewer, 54)
  openMap(map, at(52))
  snap(viewer, 52)
  traceSlice(map, at(51), SLICE_IDS)
  snap(viewer, 51)
  buildSlice(map, at(50))
  snap(viewer, 50)

  // Leaves already built (solid) and work in progress (building); the rest stay ghost.
  setStatuses(
    map,
    ['add-input', 'add-photo', 'timers-chips', 'cook-cards', 'score-check', 'list-rows', 'list-tick'],
    'solid',
  )
  setStatuses(
    map,
    [
      'timers-amber',
      'timers-red',
      'cook-time',
      'match-score',
      'score-missing',
      'auto-add',
      'auto-rule',
      'list-who',
      'list-undo',
      'cook-tonight',
      'cook-claim',
    ],
    'building',
  )
  snap(viewer, 46)

  // The viewer's agent claims Date guess, reports, and fails review: red tape stays on.
  claim(map, at(42), 'add-date', { agent: you, by: viewer, branch: `${slugify(viewer)}/add-date` })
  snap(viewer, 42)
  update(map, at(40), 'add-date', {
    agent: you,
    by: viewer,
    pct: 60,
    lines: ['Wiring date shortcuts', 'Next: tonight vs tomorrow'],
  })
  snap(viewer, 40)
  review(map, at(38), 'add-date', {
    verdict: 'fail',
    reason: "Date guess still ignores 'tonight'",
    by: viewer,
    who: 'red-team',
    tree: '',
  })
  snap(viewer, 38)

  // Priya's agent gets a review hold on Use-by timers: amber tape plus a Needs attention card.
  claim(map, at(36), 'use-by-timers', { agent: 'Priya-Claude-2', by: 'Priya', branch: 'priya/timers' })
  snap('Priya', 36)
  update(map, at(34), 'use-by-timers', {
    agent: 'Priya-Claude-2',
    by: 'Priya',
    pct: 82,
    lines: ['Amber bar sweeping in', 'Next: hold for shape review'],
  })
  snap('Priya', 34)
  review(map, at(32), 'use-by-timers', {
    verdict: 'hold',
    reason: 'Touches the shared timers shape - needs a teammate to approve',
    by: 'Priya',
    who: 'red-team',
    tree: '',
  })
  snap('Priya', 32)

  // Lee's agent claims the Recipes parent: its children dim instead of wearing tape.
  claim(map, at(30), 'recipes', { agent: 'Lee-Gemini', by: 'Lee', branch: 'lee/recipes' })
  snap('Lee', 30)
  update(map, at(28), 'recipes', {
    agent: 'Lee-Gemini',
    by: 'Lee',
    pct: 35,
    lines: ['Ranking dinner ideas by use-by date', 'Next: wire leftover matches'],
  })
  snap('Lee', 28)

  // Another Lee agent claims whos-cooking (Who's cooking); the sweep later marks it quiet.
  claim(map, at(26), 'whos-cooking', { agent: 'Lee-OpenCode', by: 'Lee', branch: 'lee/cook-tonight' })
  snap('Lee', 26)
  update(map, at(24), 'whos-cooking', {
    agent: 'Lee-OpenCode',
    by: 'Lee',
    pct: 20,
    lines: ['Claim button locks dinner duty', 'Next: nudge the house at six'],
  })
  snap('Lee', 24)

  // Quick picks is finished and handed back for a human check, so the box is ghost again
  // while the check-it need stays until someone presses Mark built.
  claim(map, at(22), 'add-picks', { agent: 'Priya-Claude-2', by: 'Priya', branch: 'priya/picks' })
  snap('Priya', 22)
  update(map, at(21), 'add-picks', {
    agent: 'Priya-Claude-2',
    by: 'Priya',
    pct: 70,
    lines: ['Shortcut chips for the usual foods', 'Next: hand over for a check'],
  })
  snap('Priya', 21)
  done(map, at(20), 'add-picks', { agent: 'Priya-Claude-2', by: 'Priya' })
  snap('Priya', 20)
  release(map, at(19), 'add-picks', { by: 'Priya', who: 'Priya-Claude-2' })
  snap('Priya', 19)

  // A plain question on Date guess, a ping to the viewer, and Priya's handoff on Shared list.
  flag(map, at(17), { from: 'Priya', by: 'Priya', text: "Should 'tonight' mean 7pm or 11pm?", boxId: 'add-date' })
  snap('Priya', 17)
  ping(map, at(14), {
    to: viewer,
    from: 'Priya',
    by: 'Priya',
    text: 'Can you glance at the timer bar before I push?',
    boxId: 'use-by-timers',
  })
  snap('Priya', 14)
  handoff(map, at(11), 'shared-list', {
    who: 'Priya',
    by: 'Priya',
    branch: 'priya/shared-list',
    commit: 'a1b2c3d4e5f6',
    done: 'List rows and tick-off are built; the sync stub is in place.',
    next: 'Wire live sync so both phones update, then add the who-added badge.',
    gotchas: "Undo tick must stay per item so it never wipes another phone's ticks.",
  })
  snap('Priya', 11)

  // Laptop snapshots: the viewer's row is written last so it always wins, then the quiet sweep.
  setLaptop(map, at(8), 'Priya', { branch: 'priya/timers', behind: 0, worktrees: 2, merged: [], stray: 0 })
  setLaptop(map, at(8), 'Lee', { branch: 'lee/recipes', behind: 0, worktrees: 2, merged: [], stray: 0 })
  setLaptop(map, at(8), viewer, { branch: 'main', behind: 2, worktrees: 2, merged: [], stray: 1 })
  snap(viewer, 8)

  // The 20-minute sweep marks Who's cooking quiet at the frozen base time: 23 minutes left.
  quiet(map, at(0), 'whos-cooking', { silentMin: 22, releaseInMin: 23 })
  recompute(map)
  snap('system', 0)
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
export function createPeakApi(opts?: PeakApiOptions): MapApi {
  const viewer = String(opts?.viewer ?? '').replace(/\s+/g, ' ').trim() || PEAK_META.viewer
  const baseNow = typeof opts?.now === 'number' && Number.isFinite(opts.now) ? opts.now : Date.now()
  let map = initialMap()
  const history: HistoryRecord[] = []
  const watchers = new Set<WatchHandlers>()

  const makeCtx = (now: number, actor = viewer): BeatCtx => ({
    now,
    viewer,
    clock: PEAK_META.clock,
    actor,
    log: [],
    addLog: () => undefined,
  })

  const snap = (by: string, minutesAgo: number): void => {
    recompute(map)
    commit(map, history, by, baseNow - minutesAgo * 60_000)
  }

  buildPeakFixture({ map, history, viewer, baseNow, makeCtx, snap })
  const feedEvents: FeedEvent[] = buildPeakFeed(map, baseNow, viewer)
  let feedSeq = feedEvents.length
  const feedTail = (): FeedEvent[] => clone([...feedEvents].reverse())

  const sameWordsList = (names: string[]): string[] => {
    const out: string[] = []
    for (const raw of names) {
      const name = raw.trim()
      if (name && !out.some((x) => sameWords(x, name))) out.push(name)
    }
    return out
  }

  const peopleInfo = (): PeopleInfo => {
    const people: PersonInfo[] = []
    const add = (name: string, devices: number): void => {
      const clean = name.trim()
      if (!clean || people.some((p) => sameWords(p.name, clean))) return
      const claimed = map.boxes.filter(
        (b) => typeof b.owner === 'string' && b.owner.trim() !== '' && typeof b.by === 'string' && sameWords(b.by, clean),
      ).length
      people.push({ name: clean, online: true, devices, lastSeen: iso(baseNow), claimed })
    }
    add(viewer, 1)
    add('Priya', 2)
    add('Lee', 1)
    return { people }
  }

  const emitTo = (handlers: WatchHandlers): void => {
    try {
      handlers.onMap(clone(map))
    } catch {
      // Ignore one watcher's failure; keep notifying the rest.
    }
    try {
      handlers.onStatus('live')
    } catch {
      // Ignore one watcher's failure; keep notifying the rest.
    }
    try {
      handlers.onPeople?.(peopleInfo())
    } catch {
      // Ignore one watcher's failure; keep notifying the rest.
    }
    try {
      handlers.onFeed?.(feedTail())
      handlers.onBehaviors?.(clone(PEAK_BEHAVIORS))
    } catch {
      // Ignore one watcher's failure; keep notifying the rest.
    }
  }

  const emitAll = (): void => {
    for (const handlers of [...watchers]) {
      if (!watchers.has(handlers)) continue
      emitTo(handlers)
    }
  }

  const api: MapApi = {
    async load(): Promise<ServerMap> {
      return clone(map)
    },

    async send(op: MapOp): Promise<ServerMap> {
      const now = Date.now()
      const ctx = makeCtx(now)
      if (op.op === 'restore') {
        const cur = typeof map.revision === 'number' && Number.isFinite(map.revision) ? Math.floor(map.revision) : 0
        const rec = history.find((h) => h.revision === op.revision)
        if (rec) {
          const next = clone(rec.snapshot)
          next.revision = cur
          recompute(next)
          commit(next, history, viewer, now)
          map = next
        }
      } else {
        const before = clone(map)
        applyUserOp(map, op, ctx, viewer)
        commit(map, history, ctx.actor || viewer, now)
        const ev = peakFeedForOp(op, before, map, ctx.actor || viewer, new Date(now).toISOString(), ++feedSeq)
        if (ev) {
          feedEvents.push(ev)
          if (feedEvents.length > 100) feedEvents.splice(0, feedEvents.length - 100)
        }
      }
      emitAll()
      return clone(map)
    },

    async me(): Promise<Me> {
      return { person: viewer, people: sameWordsList([viewer, 'Priya', 'Lee']), needsName: false }
    },

    async people(): Promise<PeopleInfo> {
      return peopleInfo()
    },

    async history() {
      return historyEntries(history)
    },

    async behaviors(): Promise<BehaviorRecord[]> {
      return clone(PEAK_BEHAVIORS)
    },

    async feed(): Promise<FeedEvent[]> {
      return feedTail()
    },

    watch(handlers: WatchHandlers): () => void {
      watchers.add(handlers)
      let active = true
      const timer = setTimeout(() => {
        if (!active || !watchers.has(handlers)) return
        emitTo(handlers)
      }, 0)
      return () => {
        active = false
        clearTimeout(timer)
        watchers.delete(handlers)
      }
    },
  }

  return api
}
