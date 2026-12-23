import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useTransform, type MotionValue } from 'motion/react'
import { BookOpen, Check, ChevronDown, Clock, Copy, Maximize, Minus, Plus, QrCode, Sparkles, Undo2, User, WifiOff, X } from 'lucide-react'
import { BehaviorsPanel } from '@/behaviors/BehaviorsPanel'
import { BoxBehaviorsSection, RuleCountBadge } from '@/behaviors/BoxBehaviors'
import { renderBehavior } from '@/behaviors/parse.ts'
import type { BehaviorRecord, BoxRef, GhostTarget } from '@/behaviors/types.ts'
import { createPeakApi, PEAK_META } from '@/peak/api'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { audio } from '@/theme/audio'
import { fx } from '@/theme/fx'
import { grid, mountGrid } from '@/theme/live'
import { settings } from '@/theme/settings'
import { Dev, applySettings } from './Dev'
import { useCamera } from './camera'
import { climbTarget, diveMaxScale, needsExpandForDive, useDoubleClickDive } from './dive'
import BountyBadge from './goals/BountyBadge'
import GoalsRail, { RAIL_SPACE } from './goals/GoalsRail'
import { bountyTagsByBox, boxMarks, touchEntries, type BoxBounty, type TouchKind } from './goals/goalsView'
import { useGoals } from './goals/useGoals'
import { BoxTraitTag } from './roll/BoxTraitTag'
import { TraitsSection } from './roll/TraitsControls'
import { boxFaceText, type TraitPatch } from './roll/traitsView'
import Roulette from './roll/Roulette'
import type { MapNode } from './data'
import { ICONS } from './icons'
import { layoutTree, type Bounds, type LaidNode } from './layout'
import {
  createHttpApi,
  isBadKeyError,
  PEOPLE_POLL_MS,
  serverMapToTree,
  serverNeedsToNeeds,
  statusFromState,
  teamLink,
  type FeedEvent,
  type LockState,
  type MapApi,
  type MapOp,
  type Me,
  type PersonInfo,
  type ServerBox,
  type ServerMap,
  type ServerStatus,
} from './api'
import ActivityFeed from './ActivityFeed'
import { mergeFeed } from './activity'
import { ActivityDot, FarBar, hasLiveStatus, LeafClose, LeafLive, liveAriaLabel, LiveDetail, NearLiveCard } from './BoxStatus'
import { boxPathMap, laptopBehind, sameName, useNow } from './claimCopy'
import { AgentCursors, BehindMainTag, LockTape } from './WarRoomUI'
import {
  agentSeeds,
  behindCount,
  claimDisplay,
  copyWarningFor,
  isLaptopQuiet,
  lockOf,
  viewerLaptop,
  type AgentCursorModel,
  type CopyWarning,
} from './warRoom'
import { HandoffSection } from './HandoffSection'
import { PingCards } from './PingCards'
import { QuietCards } from './QuietCard'
import { boxPrompt, canClaim, trail, workers, type Need, type Worker } from './team'
import { NeedsPanel, panelMotion } from './TeamUI'
import { JoinCard, WhoHere } from './PeopleUI'
import { CopyDialog } from './CopyDialog'
import { ShareDialog } from './ShareDialog'
import { UndoToast } from './UndoToast'
import HygieneCard from './HygieneCard'
import SessionsPanel from './SessionsPanel'
import { copyText, registerCopyFallback } from './copy'
import { cleanName, personOf, saveStoredName, storedName } from './person'
import { describeRestore } from './undo'
import { buildSlicePrompt, drawMapPrompt } from './prompts'
import { find } from './sim'

/** World width of a box at each depth (matches layout SIZE). */
const W = [900, 680, 320, 270]
const smooth = (v: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** Boxes unmount only once they are specks; everything else fades continuously. */
const shownAt = (depth: number, k: number) => W[Math.min(depth, 3)] * k >= 10

/**
 * Level of detail, driven straight from the zoom without re-rendering:
 * shapes stay put, text fades in as it becomes readable, and a grey
 * skeleton bar stands in for a label while it is too small to read.
 */
interface Lod {
  /** Title legible in the compact face (per depth 0-2). */
  title: MotionValue<number>[]
  leafLabel: MotionValue<number>
  leafShape: MotionValue<number>
  /** Live status bar fades in at mid zoom (per depth 0-2); leaves get a bottom strip and a close face. */
  liveBar: MotionValue<number>[]
  liveLeaf: MotionValue<number>
  liveLeafClose: MotionValue<number>
}

const BOX_SPRING = { type: 'spring', bounce: 0, visualDuration: 0.38 } as const

function collect(n: MapNode, out: MapNode[] = []) {
  out.push(n)
  n.children?.forEach((c) => collect(c, out))
  return out
}
const leafCount = (n: MapNode): { all: number; built: number } =>
  !n.children?.length
    ? { all: 1, built: n.state === 'built' ? 1 : 0 }
    : n.children.map(leafCount).reduce((a, b) => ({ all: a.all + b.all, built: a.built + b.built }), { all: 0, built: 0 })

/** Room reserved for the right-hand panel when framing the camera. */
const PANEL_SPACE = 352
/** Below this width the goals rail and the right-hand panels cannot share the screen. */
const PHONE = '(max-width: 639px)'
/** Slow safety-net poll for the activity feed when the event stream is down or a fake omits pushes. */
const FEED_POLL_MS = 10_000

type Tone = 'built' | 'claim' | 'release' | 'stale'

/** Open the app and its top sections by default; deeper parts fold under their box. */
function initialExpanded(root: MapNode): Set<string> {
  const open = new Set<string>()
  if (root.children?.length) open.add(root.id)
  for (const c of root.children ?? []) if (c.children?.length) open.add(c.id)
  return open
}

/** Everything that matters for whether the page should re-render after a poll. */
const fingerprint = (m: ServerMap) =>
  JSON.stringify({
    idea: m.idea,
    open: m.open,
    boxes: m.boxes,
    links: m.links,
    slice: m.slice,
    needs: m.needs,
    pings: m.pings ?? [],
    laptops: m.laptops ?? null,
    levels: m.levels ?? {},
  })

const EMPTY_ROOT: MapNode = { id: 'root', title: 'Our app', state: 'planned' }
const BAR_BUTTON = 'press flex h-11 items-center gap-1.5 rounded-[6px] px-2.5 font-medium hover:bg-secondary disabled:pointer-events-none disabled:opacity-40 sm:px-3'

/** A director cue for the Live Hackathon demo mode: fit the map, open or dive into a box, or show Needs attention. */
export interface MapCue {
  nonce: number
  kind: 'fit' | 'focus' | 'dive' | 'needs'
  box?: string
}

export function TreeMap({
  api: apiProp,
  cue,
  insets,
}: {
  api?: MapApi
  cue?: MapCue | null
  /** Space kept clear when the camera frames a box; the Live Hackathon mode reserves room for its top bar. */
  insets?: { top?: number; bottom?: number }
}) {
  const baseApi = useMemo(() => apiProp ?? createHttpApi(), [apiProp])
  // The frozen Demo moment lives on the real map page only (never in Live or playgrounds).
  const canDemo = !apiProp
  const [peakApi, setPeakApi] = useState<MapApi | null>(null)
  const api = peakApi ?? baseApi
  const demoOn = peakApi !== null
  const currentApi = useRef(api)
  currentApi.current = api
  const [server, setServer] = useState<ServerMap | null>(null)
  const [reachable, setReachable] = useState(true)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const [selected, setSelected] = useState<string | null>(null)
  /** Box the camera is currently framing (whole map when null), so Escape climbs predictably. */
  const [diveBox, setDiveBox] = useState<string | null>(null)
  const [needsOpen, setNeedsOpen] = useState(false)
  const [behaviorsOpen, setBehaviorsOpen] = useState(false)
  const [sessionsOpen, setSessionsOpen] = useState(false)
  // Built once per api so the open overview keeps one polling loop.
  const loadSessions = useMemo(() => api.sessions?.bind(api), [api])
  const [behaviors, setBehaviors] = useState<BehaviorRecord[]>([])
  const [behaviorsLoading, setBehaviorsLoading] = useState(false)
  const [behaviorsError, setBehaviorsError] = useState<string | null>(null)
  const [behaviorFocus, setBehaviorFocus] = useState<string | null>(null)
  const [feedEvents, setFeedEvents] = useState<FeedEvent[]>([])
  const feedReq = useRef(0)
  const [behaviorFilter, setBehaviorFilter] = useState<string | null>(null)
  const [rulesFocus, setRulesFocus] = useState<{ id: string; nonce: number } | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [dev, setDev] = useState(false)
  const [tracing, setTracing] = useState(false)
  const [linking, setLinking] = useState(false)
  const [name, setName] = useState<string>(() => storedName())
  const [me, setMe] = useState<Me | null>(null)
  const [authError, setAuthError] = useState(false)
  const identityReady = !api.me || me !== null
  const keyed = !!me && !me.local
  const who = me ? (me.local ? name || 'You' : cleanName(me.person) || name || '') : name || 'You'
  const needsName = !!me && !me.local && !!me.needsName
  const [people, setPeople] = useState<PersonInfo[]>([])
  const [pings, setPings] = useState<Map<string, number>>(() => new Map())
  const [copyDialog, setCopyDialog] = useState<{ text: string; title: string; warning?: CopyWarning } | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [undoToast, setUndoToast] = useState<{ message: string; redoRevision: number | null } | null>(null)
  const [undoBusy, setUndoBusy] = useState(false)
  const undoToastTimer = useRef<number | undefined>(undefined)
  const streamPeople = useRef(false)
  const serial = useRef(0)
  const timers = useRef<number[]>([])
  const ring = useCallback((id: string) => setPings((m) => new Map(m).set(id, ++serial.current)), [])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => registerCopyFallback((text, title, warning) => setCopyDialog({ text, title, ...(warning ? { warning } : {}) })), [])
  useEffect(
    () => () => {
      if (undoToastTimer.current !== undefined) window.clearTimeout(undoToastTimer.current)
    },
    [],
  )

  const showUndoToast = useCallback((next: { message: string; redoRevision: number | null } | null) => {
    if (undoToastTimer.current !== undefined) window.clearTimeout(undoToastTimer.current)
    setUndoToast(next)
    if (next) {
      undoToastTimer.current = window.setTimeout(() => setUndoToast(null), 15_000)
    }
  }, [])

  /** Join or rename: save locally, update the UI at once, then refresh who the server says we are. */
  const applyName = useCallback(
    async (raw: string) => {
      const next = cleanName(raw)
      if (!next) return
      const previous = who
      saveStoredName(next)
      setName(next)
      setPeople((list) =>
        list.map((p) => (p.name === previous || p.name.toLowerCase() === previous.toLowerCase() ? { ...p, name: next } : p)),
      )
      setMe((prev) => (prev ? { ...prev, person: next, needsName: false } : prev))
      try {
        if (api.me) {
          const fresh = await api.me()
          if (currentApi.current === api) setMe(fresh)
        }
      } catch {
        // Keep the optimistic name; every later request still carries it in x-hos-name.
      }
    },
    [api, who],
  )

  const lastFp = useRef('')
  const lastRev = useRef<number | null>(null)
  const inited = useRef(false)
  const pendingFit = useRef(false)
  const lastCount = useRef(0)
  const pending = useRef<string | null>(null)
  const pendingDive = useRef<string | null>(null)
  const pendingFrame = useRef<string | null>(null)
  const writeSeq = useRef(0)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const behaviorReq = useRef(0)
  const behaviorAlive = useRef(true)
  const prevApi = useRef(api)

  /**
   * Every api switch (into the Demo moment and back out) starts from a clean slate:
   * a fake snapshot may carry lower revisions or different box ids, so no cache,
   * pending send, panel or toast from the other map may survive the switch.
   */
  const resetForApi = useCallback(() => {
    lastFp.current = ''
    lastRev.current = null
    inited.current = false
    pendingFit.current = false
    lastCount.current = 0
    pending.current = null
    pendingDive.current = null
    pendingFrame.current = null
    writeSeq.current = 0
    queue.current = Promise.resolve()
    streamPeople.current = false
    behaviorReq.current++
    feedReq.current++
    setServer(null)
    setReachable(true)
    setExpanded(new Set())
    setSelected(null)
    setDiveBox(null)
    setNeedsOpen(false)
    setBehaviorsOpen(false)
    setSessionsOpen(false)
    setBehaviors([])
    setBehaviorsLoading(false)
    setBehaviorsError(null)
    setBehaviorFocus(null)
    setFeedEvents([])
    setBehaviorFilter(null)
    setRulesFocus(null)
    setHelpOpen(false)
    setDev(false)
    setTracing(false)
    setLinking(false)
    setMe(null)
    setAuthError(false)
    setPeople([])
    setPings(new Map())
    setShareOpen(false)
    setCopyDialog(null)
    setUndoBusy(false)
    showUndoToast(null)
  }, [showUndoToast])

  const enterDemo = useCallback(() => {
    if (!canDemo) return
    resetForApi()
    setPeakApi(createPeakApi({ now: Date.now(), viewer: cleanName(storedName()) || PEAK_META.viewer }))
  }, [canDemo, resetForApi])

  const exitDemo = useCallback(() => {
    resetForApi()
    setPeakApi(null)
  }, [resetForApi])

  const toggleDemo = useCallback(() => {
    setHelpOpen(false)
    if (demoOn) exitDemo()
    else enterDemo()
  }, [demoOn, enterDemo, exitDemo])

  // Safety net: if the api ever changes without going through enterDemo/exitDemo, reset anyway.
  // Declared before the me/watch effects so a new api always starts from the cleared refs.
  useEffect(() => {
    if (prevApi.current === api) return
    prevApi.current = api
    resetForApi()
  }, [api, resetForApi])

  const applyServer = useCallback((next: ServerMap) => {
    const rev = typeof next.revision === 'number' ? next.revision : null
    // Never let a late older revision overwrite a newer one; equal revisions are
    // fine because a hand-fixed map.json can be adopted without bumping revision.
    if (rev !== null && lastRev.current !== null && rev < lastRev.current) return
    if (rev !== null) lastRev.current = rev
    const fp = fingerprint(next)
    if (fp === lastFp.current) return
    lastFp.current = fp
    setServer(next)
    if (!inited.current) {
      inited.current = true
      setExpanded(initialExpanded(serverMapToTree(next)))
      pendingFit.current = true
    }
  }, [])

  // Shared links ask for a name on first open; local mode skips the join card.
  useEffect(() => {
    if (!api.me) return
    let alive = true
    let retry: number | undefined
    const ask = () => {
      api.me!()
        .then((m) => {
          if (alive && currentApi.current === api) setMe(m)
        })
        .catch((e) => {
          if (!alive) return
          if (isBadKeyError(e)) {
            setAuthError(true)
            setReachable(false)
            return
          }
          retry = window.setTimeout(ask, 3000)
        })
    }
    ask()
    return () => {
      alive = false
      window.clearTimeout(retry)
    }
  }, [api])

  const goals = useGoals(api, reachable)
  const receiveGoals = goals.receive

  // Live updates: api.ts owns the event stream, reconnect refetch and slow fallback poll.
  // Fakes without watch() just load once; their send() already returns the new map.
  useEffect(() => {
    let alive = true
    streamPeople.current = false
    if (api.watch) {
      const stop = api.watch({
        onMap: (next) => {
          if (alive) applyServer(next)
        },
        onStatus: (status) => {
          if (!alive) return
          if (status === 'badkey') {
            setAuthError(true)
            setReachable(false)
          } else if (status === 'reconnecting') {
            setReachable(false)
            streamPeople.current = false
          } else {
            setAuthError(false)
            setReachable(true)
          }
        },
        onPeople: (info) => {
          if (!alive) return
          streamPeople.current = true
          setPeople(info.people)
        },
        onFeed: (batch) => {
          if (alive) setFeedEvents((prev) => mergeFeed(prev, batch))
        },
        onBehaviors: (list) => {
          if (!alive) return
          behaviorReq.current++
          setBehaviors(Array.isArray(list) ? list : [])
          setBehaviorsLoading(false)
          setBehaviorsError(null)
        },
        onGoals: (next) => {
          if (alive) receiveGoals(next)
        },
      })
      return () => {
        alive = false
        stop()
      }
    }
    const seq = writeSeq.current
    api.load()
      .then((next) => {
        if (!alive) return
        if (writeSeq.current === seq) applyServer(next)
        setReachable(true)
      })
      .catch((e) => {
        if (!alive) return
        if (isBadKeyError(e)) setAuthError(true)
        else setReachable(false)
      })
    return () => {
      alive = false
    }
  }, [api, applyServer, name, receiveGoals])

  // Live team list: poll /api/people every 5 s until a stream `people` event arrives.
  useEffect(() => {
    if (!identityReady || authError || !api.people) return
    let alive = true
    let loading = false
    const pull = async () => {
      if (!alive || loading || streamPeople.current) return
      loading = true
      try {
        const info = await api.people!()
        if (alive && !streamPeople.current) setPeople(info.people)
      } catch {
        // Keep the last list; an older server may not expose /api/people yet.
      } finally {
        loading = false
      }
    }
    void pull()
    const timer = window.setInterval(() => {
      if (!streamPeople.current) void pull()
    }, PEOPLE_POLL_MS)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [api, identityReady, authError, name])

  /** Send one op; responses arrive in order and replace the view when the server answers. */
  const sendOp = useCallback(
    (op: MapOp): Promise<ServerMap | null> => {
      writeSeq.current++
      let result: ServerMap | null = null
      const run = async () => {
        // A queued op belongs to the api it was sent to; drop it if the map switched.
        if (currentApi.current !== api) return
        try {
          const next = await api.send(op)
          if (currentApi.current !== api) return
          result = next
          applyServer(next)
          setAuthError(false)
          setReachable(true)
        } catch (e) {
          if (currentApi.current !== api) return
          if (isBadKeyError(e)) setAuthError(true)
          else setReachable(false)
        }
      }
      queue.current = queue.current
        .then(run)
        .catch(() => undefined)
      return queue.current.then(() => result)
    },
    [api, applyServer],
  )

  /** Behaviors side module (0.4.0 Laws): real servers and the Demo moment expose api.behaviors(). */
  const canBehaviors = typeof api.behaviors === 'function'
  useEffect(() => {
    behaviorAlive.current = true
    return () => {
      behaviorAlive.current = false
    }
  }, [])
  const loadBehaviors = useCallback(async () => {
    const read = api.behaviors
    if (!read) return
    const req = ++behaviorReq.current
    setBehaviorsLoading(true)
    setBehaviorsError(null)
    try {
      const list = await read.call(api)
      if (!behaviorAlive.current || req !== behaviorReq.current) return
      setBehaviors(Array.isArray(list) ? list : [])
      setBehaviorsLoading(false)
    } catch (e) {
      if (!behaviorAlive.current || req !== behaviorReq.current) return
      const detail = e instanceof Error && e.message ? e.message : ''
      setBehaviorsError(detail ? `Could not load behaviors: ${detail}` : 'Could not load behaviors. Check the server, then press Refresh.')
      setBehaviorsLoading(false)
    }
  }, [api])
  const openBehaviors = useCallback(
    (name?: string | null, boxId?: string | null) => {
      setSelected(null)
      setNeedsOpen(false)
      setTracing(false)
      setLinking(false)
      setBehaviorFocus(name ?? null)
      setBehaviorFilter(boxId ?? null)
      setBehaviorsOpen(true)
      void loadBehaviors()
    },
    [loadBehaviors],
  )
  const closeBehaviors = useCallback(() => {
    setBehaviorsOpen(false)
    setBehaviorFocus(null)
    setBehaviorFilter(null)
  }, [])
  const toggleNeeds = useCallback(() => {
    setSelected(null)
    setBehaviorsOpen(false)
    setBehaviorFocus(null)
    setBehaviorFilter(null)
    setNeedsOpen((v) => !v)
  }, [])
  const createBehaviorGhost = useCallback(
    async (ghost: GhostTarget) => {
      const next = await sendOp({ op: 'add', parent: ghost.parent ?? null, title: ghost.title })
      if (!next) throw new Error('Could not create the box.')
    },
    [sendOp],
  )
  const canSaveBehavior = typeof api.saveBehavior === 'function'
  const saveBehavior = useCallback(
    async (name: string, raw: string) => {
      const save = api.saveBehavior
      if (!save) throw new Error('This map cannot save behaviors.')
      const saved = await save.call(api, name, raw)
      await loadBehaviors()
      return saved
    },
    [api, loadBehaviors],
  )
  useEffect(() => {
    if (canBehaviors) void loadBehaviors()
  }, [canBehaviors, loadBehaviors])

  /** Activity feed (0.4.0): bounded tail from api.feed(), live pushes via watch().onFeed, slow poll as a safety net. */
  useEffect(() => {
    const read = api.feed
    if (!read) {
      setFeedEvents([])
      return
    }
    let alive = true
    const req = ++feedReq.current
    const pull = async () => {
      try {
        const list = await read.call(api)
        if (!alive || req !== feedReq.current) return
        setFeedEvents((prev) => mergeFeed(prev, Array.isArray(list) ? list : []))
      } catch {
        // Keep the last list; the stream or the next slow poll will catch up.
      }
    }
    void pull()
    const timer = window.setInterval(() => {
      if (!document.hidden) void pull()
    }, FEED_POLL_MS)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [api])

  const root = useMemo<MapNode>(() => (server ? serverMapToTree(server) : EMPTY_ROOT), [server])
  const links = useMemo<[string, string][]>(() => server?.links ?? [], [server])
  const slice = useMemo(() => server?.slice ?? [], [server])
  const open = server?.open ?? false
  const needs = useMemo<Need[]>(() => (server ? serverNeedsToNeeds(server.needs) : []), [server])
  const serverBoxList = useMemo(() => server?.boxes ?? [], [server])
  const serverBoxes = useMemo(() => new Map(serverBoxList.map((b) => [b.id, b])), [serverBoxList])
  const boxPaths = useMemo(() => boxPathMap(serverBoxList), [serverBoxList])
  const behaviorBoxRefs = useMemo<BoxRef[]>(() => {
    const out: BoxRef[] = []
    for (const b of serverBoxList) {
      if (b.id === 'root') continue
      out.push({
        id: b.id,
        parent: b.parent ?? null,
        title: b.title,
        path: boxPaths.get(b.id) ?? b.title,
        status: b.status,
        ...(b.note ? { note: b.note } : {}),
        ...(b.owner ? { owner: b.owner } : {}),
        ...(b.files?.length ? { files: b.files } : {}),
      })
    }
    return out
  }, [serverBoxList, boxPaths])
  const rulesByBox = useMemo(() => {
    const out = new Map<string, { rules: BehaviorRecord[]; mentioned: BehaviorRecord[] }>()
    if (!behaviors.length || !behaviorBoxRefs.length) return out
    const entry = (id: string) => {
      let item = out.get(id)
      if (!item) {
        item = { rules: [], mentioned: [] }
        out.set(id, item)
      }
      return item
    }
    for (const behavior of behaviors) {
      try {
        const parsed = renderBehavior(
          behavior,
          behaviorBoxRefs,
          server?.removedBoxes?.length ? { removedBoxes: server.removedBoxes } : undefined,
        )
        const homeId = parsed.homeBoxId
        if (homeId) entry(homeId).rules.push(behavior)
        const seen = new Set<string>()
        for (const ref of parsed.refs) {
          if (ref.kind !== 'box' || !ref.boxId || ref.boxId === homeId || seen.has(ref.boxId)) continue
          seen.add(ref.boxId)
          entry(ref.boxId).mentioned.push(behavior)
        }
      } catch {
        // A malformed behavior must not take down the map or the other rules.
      }
    }
    return out
  }, [behaviors, behaviorBoxRefs, server?.removedBoxes])
  const ruleCountsByBox = useMemo(() => {
    const out = new Map<string, number>()
    for (const [id, item] of rulesByBox) if (item.rules.length) out.set(id, item.rules.length)
    return out
  }, [rulesByBox])
  const allBehaviorNames = useMemo(() => behaviors.map((b) => b.name), [behaviors])
  const quietBoxes = useMemo(() => serverBoxList.filter((b) => b.quiet === true), [serverBoxList])
  const myPings = useMemo(() => (server?.pings ?? []).filter((p) => sameName(p.to, who)), [server, who])
  const claims = useMemo(() => claimDisplay(serverBoxList), [serverBoxList])
  const laptopClock = useNow(60_000)
  const laptop = viewerLaptop(server?.laptops, who)
  const behind = behindCount(laptop)
  const laptopQuiet = isLaptopQuiet(laptop, laptopClock)

  const all = useMemo(() => collect(root), [root])
  const byId = useMemo(() => new Map(all.map((n) => [n.id, n])), [all])
  const { nodes, edges, bounds } = useMemo(() => layoutTree(root, expanded), [root, expanded])
  const laid = useMemo(() => new Map(nodes.map((b) => [b.id, b])), [nodes])

  const viewport = useRef<HTMLDivElement>(null)
  const topBar = useRef<HTMLDivElement>(null)
  const [topBarH, setTopBarH] = useState(0)
  // The top bar wraps on phones and the demo banner adds a row, so camera framing and
  // side panels follow the bar's measured height instead of a fixed offset.
  useLayoutEffect(() => {
    const bar = topBar.current
    if (!bar) return
    const measure = () => {
      // Track the whole bar (padding included) so panels sit just below it when controls wrap.
      const next = Math.ceil(bar.getBoundingClientRect().height)
      setTopBarH((prev) => (prev === next ? prev : next))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(bar)
    return () => ro.disconnect()
  }, [demoOn])
  // The goals rail stops above the legend, which wraps to more rows on narrower windows.
  const legend = useRef<HTMLDivElement>(null)
  const [legendH, setLegendH] = useState(0)
  useLayoutEffect(() => {
    const el = legend.current
    if (!el) return
    const measure = () => setLegendH(el.offsetHeight)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const railAvailable = goals.available && !dev && !authError
  const railSpace = railAvailable && goals.open ? RAIL_SPACE : 0
  const cameraInsets = useMemo(
    () => ({
      ...insets,
      ...(demoOn ? { top: Math.max(insets?.top ?? 88, 132, topBarH > 0 ? topBarH + 16 : 0) } : {}),
      left: railSpace,
    }),
    [demoOn, insets, topBarH, railSpace],
  )
  const { x, y, s, frame, zoomAt, reveal, touched: touchedRef } = useCamera(viewport, bounds, cameraInsets)
  const inv = useTransform(s, (k) => 1 / k)
  const reduce = useReducedMotion()
  /** Right-hand panel is open, so frame() should leave room for it. */
  const panelSpace = needsOpen || !!selected || behaviorsOpen

  const title0 = useTransform(s, (k) => smooth(W[0] * k, 30, 58))
  const title1 = useTransform(s, (k) => smooth(W[1] * k, 30, 58))
  const title2 = useTransform(s, (k) => smooth(W[2] * k, 30, 58))
  const leafLabel = useTransform(s, (k) => smooth(W[3] * k, 82, 116))
  const leafShape = useTransform(s, (k) => smooth(W[3] * k, 10, 26))
  // Mid zoom: the box is wide enough for a readable estimate bar and caption, before the close face takes over.
  const liveBar0 = useTransform(s, (k) => smooth(W[0] * k, 150, 215))
  const liveBar1 = useTransform(s, (k) => smooth(W[1] * k, 150, 215))
  const liveBar2 = useTransform(s, (k) => smooth(W[2] * k, 150, 215))
  const liveLeaf = useTransform(s, (k) => smooth(W[3] * k, 150, 215))
  const liveLeafClose = useTransform(s, (k) => smooth(W[3] * k, 220, 270))
  const lod = useMemo<Lod>(
    () => ({ title: [title0, title1, title2], leafLabel, leafShape, liveBar: [liveBar0, liveBar1, liveBar2], liveLeaf, liveLeafClose }),
    [title0, title1, title2, leafLabel, leafShape, liveBar0, liveBar1, liveBar2, liveLeaf, liveLeafClose],
  )

  // Re-render only when a box mounts or unmounts, not every frame.
  const bucket = (k: number) => [0, 1, 2, 3].map((d) => (shownAt(d, k) ? 1 : 0)).join()
  const [zoomKey, setZoomKey] = useState(() => bucket(s.get()))
  useMotionValueEvent(s, 'change', (k) => {
    const b = bucket(k)
    if (b !== zoomKey) setZoomKey(b)
  })
  const shown = useMemo(() => zoomKey.split(',').map((v) => v === '1'), [zoomKey])
  const cursorSeeds = useMemo(() => {
    if (!server) return []
    const visibleIds = nodes.filter((b) => shown[Math.min(b.depth, 3)]).map((b) => b.id)
    return agentSeeds(server.boxes, visibleIds)
  }, [server, nodes, shown])
  const cursors = useMemo<AgentCursorModel[]>(
    () =>
      cursorSeeds
        .map((seed) => {
          const b = laid.get(seed.boxId)
          if (!b) return null
          const side = b.depth >= 3
          return {
            ...seed,
            x: side ? b.x + b.w / 2 : b.x - b.w / 2,
            y: side ? b.y + b.h / 2 : b.y,
            anchor: side ? ('side' as const) : ('corner' as const),
          }
        })
        .filter((c): c is AgentCursorModel => c !== null),
    [cursorSeeds, laid],
  )
  const cursorBoxIds = useMemo(() => new Set(cursors.map((c) => c.boxId)), [cursors])

  // Near/far face per depth. Switching is a short timed fade, not tied to the
  // zoom, so a card can never rest half-way between faces. Hysteresis stops flicker.
  const NEAR_IN = [460, 440, 250]
  const NEAR_OUT = [420, 400, 230]
  const [near, setNear] = useState(() => [0, 1, 2].map((d) => W[d] * s.get() >= NEAR_IN[d]))
  useMotionValueEvent(s, 'change', (k) => {
    const next = near.map((on, d) => (on ? W[d] * k >= NEAR_OUT[d] : W[d] * k >= NEAR_IN[d]))
    if (next.some((v, d) => v !== near[d])) setNear(next)
  })
  // The first fit happens before the listener above is attached; settle once after mount.
  useEffect(() => {
    const k = s.get()
    setNear([0, 1, 2].map((d) => W[d] * k >= NEAR_IN[d]))
    setZoomKey(bucket(k))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Where each parent sits, so children grow out of it and shrink back into it.
  const parentPos = useRef(new Map<string, { x: number; y: number; w: number; h: number }>())
  if (parentPos.current.size === 0) parentPos.current = new Map(nodes.map((b) => [b.id, { x: b.x, y: b.y, w: b.w, h: b.h }]))
  // One authored moment: on first load the tree grows out level by level.
  const intro = useRef(true)
  useEffect(() => {
    const t = setTimeout(() => (intro.current = false), 1600)
    return () => clearTimeout(t)
  }, [])
  useLayoutEffect(() => {
    parentPos.current = new Map(nodes.map((b) => [b.id, { x: b.x, y: b.y, w: b.w, h: b.h }]))
  }, [nodes])

  const subtreeBounds = useCallback(
    (id: string) => {
      const inside = (b: LaidNode): boolean => b.id === id || (!!b.parentId && inside(laid.get(b.parentId)!))
      const sel = nodes.filter(inside)
      return {
        minX: Math.min(...sel.map((b) => b.x - b.w / 2)),
        maxX: Math.max(...sel.map((b) => b.x + b.w / 2)),
        minY: Math.min(...sel.map((b) => b.y)),
        maxY: Math.max(...sel.map((b) => b.y + b.h)),
      }
    },
    [laid, nodes],
  )

  const fitAll = useCallback(
    (instant = false, right = 0) => {
      frame(bounds, { maxScale: 1, instant, right })
      // Fit means "reset the view": a later resize should re-fit again.
      touchedRef.current = false
    },
    [bounds, frame, touchedRef],
  )
  const first = useRef(true)
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false
      fitAll(true, 0)
    }
  }, [fitAll])
  // Once the first real map (and its default open folders) is laid out, frame it.
  useLayoutEffect(() => {
    if (!pendingFit.current || !server) return
    if (server.boxes.length > 0 && !nodes.some((n) => n.depth > 0)) return
    pendingFit.current = false
    lastCount.current = server.boxes.length
    fitAll(true, 0)
  }, [nodes, server, fitAll])
  // Keep the whole map framed while the viewer hasn't moved the camera yet.
  useLayoutEffect(() => {
    if (!server || pendingFit.current || pending.current) return
    if (server.boxes.length === lastCount.current) return
    lastCount.current = server.boxes.length
    if (!touchedRef.current) fitAll(true, panelSpace ? PANEL_SPACE : 0)
  }, [server, nodes, fitAll, panelSpace, touchedRef])

  // Re-fit on window/viewport resize only while the user hasn't moved the camera.
  useEffect(() => {
    const el = viewport.current
    if (!el) return
    let w = el.clientWidth
    let h = el.clientHeight
    let raf = 0
    const ro = new ResizeObserver(() => {
      const nw = el.clientWidth
      const nh = el.clientHeight
      if (nw === w && nh === h) return
      w = nw
      h = nh
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        if (!touchedRef.current) fitAll(true, panelSpace ? PANEL_SPACE : 0)
      })
    })
    ro.observe(el)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitAll, panelSpace, touchedRef])

  // Opening or folding the goals rail re-frames the map, unless the viewer has moved the camera.
  const fittedRail = useRef(railSpace)
  useEffect(() => {
    if (fittedRail.current === railSpace) return
    fittedRail.current = railSpace
    if (!touchedRef.current) fitAll(false, panelSpace ? PANEL_SPACE : 0)
  }, [railSpace, fitAll, panelSpace, touchedRef])

  const focus = useCallback(
    (id: string) => {
      closeBehaviors()
      setTracing(false)
      setLinking(false)
      setSelected(id)
      setDiveBox(id)
      frame(subtreeBounds(id), { maxScale: 1, right: PANEL_SPACE })
    },
    [closeBehaviors, frame, subtreeBounds],
  )

  /** Frame a box as a dive: the box and its children fill the canvas, no panel reserved. */
  const frameDive = useCallback(
    (id: string) => {
      const r = subtreeBounds(id)
      if (!Number.isFinite(r.minX)) return
      frame(r, { maxScale: diveMaxScale(byId.get(id)), right: 0 })
    },
    [byId, frame, subtreeBounds],
  )

  const dive = useCallback(
    (id: string) => {
      const node = byId.get(id)
      if (!node) return
      closeBehaviors()
      setTracing(false)
      setLinking(false)
      setSelected(null)
      setNeedsOpen(false)
      setDiveBox(id)
      if (needsExpandForDive(node, expanded)) {
        // Folded box: open its children first, then dive once layout has caught up.
        pendingDive.current = id
        setExpanded((prev) => new Set(prev).add(id))
        return
      }
      frameDive(id)
    },
    [byId, closeBehaviors, expanded, frameDive],
  )
  useDoubleClickDive(viewport, dive)

  const toggle = useCallback(
    (id: string) => {
      const collapsing = expanded.has(id)
      setExpanded((prev) => {
        const next = new Set(prev)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      })
      if (collapsing) {
        // If the selected box is inside the collapsed branch, keep its ancestor selected instead of a stale panel.
        setSelected((prev) => (prev && prev !== id && trail(root, prev).some((n) => n.id === id) ? id : prev))
      } else {
        // Expanding should frame the newly opened subtree once layout has caught up.
        pendingFrame.current = id
      }
    },
    [expanded, root],
  )

  useEffect(() => {
    const id = pendingFrame.current
    if (!id || !laid.has(id)) return
    pendingFrame.current = null
    frame(subtreeBounds(id), { maxScale: 1, right: panelSpace ? PANEL_SPACE : 0 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laid, nodes, panelSpace])

  useEffect(() => {
    const id = pendingDive.current
    if (!id || !laid.has(id)) return
    pendingDive.current = null
    frameDive(id)
  }, [laid, nodes, frameDive])

  // Topmost panel, tracked in opening order, so Escape closes just that one.
  const panelStack = useRef<string[]>([])
  const syncPanel = useCallback((id: string, open: boolean) => {
    const next = panelStack.current.filter((x) => x !== id)
    if (open) next.push(id)
    panelStack.current = next
  }, [])
  useEffect(() => syncPanel('help', helpOpen), [helpOpen, syncPanel])
  useEffect(() => syncPanel('dev', dev), [dev, syncPanel])
  useEffect(() => syncPanel('needs', needsOpen), [needsOpen, syncPanel])
  useEffect(() => syncPanel('behaviors', behaviorsOpen), [behaviorsOpen, syncPanel])
  useEffect(() => syncPanel('sessions', sessionsOpen), [sessionsOpen, syncPanel])
  const lockedGoalId = goals.locked?.id
  useEffect(() => syncPanel('goal', !!lockedGoalId), [lockedGoalId, syncPanel])
  // The overview takes the right-hand column, so anything else that opens there closes it.
  useEffect(() => {
    if (selected || needsOpen || behaviorsOpen) setSessionsOpen(false)
  }, [selected, needsOpen, behaviorsOpen])
  useEffect(() => syncPanel('detail', !!selected && !needsOpen && !behaviorsOpen), [selected, needsOpen, behaviorsOpen, syncPanel])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (e.key === 'Escape') {
        // A native dialog (copy fallback) closes itself.
        if (target?.closest?.('dialog') || e.ctrlKey || e.metaKey || e.altKey) return
        const top = panelStack.current[panelStack.current.length - 1]
        if (top) {
          e.preventDefault()
          if (top === 'help') setHelpOpen(false)
          else if (top === 'dev') setDev(false)
          else if (top === 'needs') setNeedsOpen(false)
          else if (top === 'behaviors') closeBehaviors()
          else if (top === 'sessions') setSessionsOpen(false)
          else if (top === 'detail') setSelected(null)
          else if (top === 'goal') goals.lock(null)
          return
        }
        // No panel open: climb one level from the box currently framed.
        if (target?.closest?.('input,textarea,select')) return
        e.preventDefault()
        const next = climbTarget(root, diveBox)
        setDiveBox(next.box)
        if (next.wholeMap) fitAll(false, 0)
        else frameDive(next.box!)
        return
      }
      if (target?.closest?.('input,textarea,select,dialog')) return
      const el = viewport.current
      if (!el) return
      // Plain shortcuts must not fire while Ctrl / Cmd / Alt is held.
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'f' || e.key === 'F') {
        setDiveBox(null)
        fitAll(false, panelSpace ? PANEL_SPACE : 0)
      }
      if (e.key === '=' || e.key === '+') zoomAt(1.4, el.clientWidth / 2, el.clientHeight / 2, true)
      if (e.key === '-') zoomAt(1 / 1.4, el.clientWidth / 2, el.clientHeight / 2, true)
      if (e.key === '?') setHelpOpen((v) => !v)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeBehaviors, fitAll, zoomAt, panelSpace, diveBox, root, frameDive, goals.lock])

  // Breadcrumbs follow the open detail panel, or the dived box when no panel is open.
  const path = useMemo(() => {
    const out: MapNode[] = []
    const at = selected ?? diveBox
    let cur = at ? laid.get(at) : undefined
    while (cur) {
      out.unshift(cur.node)
      cur = cur.parentId ? laid.get(cur.parentId) : undefined
    }
    return out.length ? out : [root]
  }, [diveBox, laid, root, selected])

  // ---- Team: everyone sees the same claims and the whole Needs attention list ----
  const busy = useMemo(() => workers(root), [root])
  const stale = useMemo(() => (busy.get(root.id) ?? []).filter((w) => w.stale), [busy, root.id])
  const openForMe = quietBoxes.length + myPings.length
  const attentionCount = needs.length + stale.length + openForMe

  // Browser tab count: quiet claims and pings addressed to me; returns to the plain title at 0.
  useEffect(() => {
    document.title = openForMe > 0 ? `(${openForMe}) HackathonOS` : 'HackathonOS'
    return () => {
      document.title = 'HackathonOS'
    }
  }, [openForMe])

  const addBox = (parent: string | null) => {
    closeBehaviors()
    const p = parent === 'root' ? null : parent
    const count = p ? (byId.get(p)?.children?.length ?? 0) : (root.children?.length ?? 0)
    const x = 40 + (count % 4) * 210
    const y = 40 + Math.floor(count / 4) * 130
    const before = new Set(byId.keys())
    setExpanded((prev) => new Set(prev).add(p ?? 'root'))
    void sendOp({ op: 'add', parent: p, x, y }).then((next) => {
      if (!next) return
      const fresh = next.boxes.find((b) => !before.has(b.id))
      if (!fresh) return
      // Open its ancestors, then fly to the new box once layout has caught up.
      const chain: string[] = []
      let up = fresh.parent
      while (up) {
        chain.push(up)
        const at = next.boxes.find((b) => b.id === up)
        up = at?.parent ?? null
      }
      setNeedsOpen(false)
      setTracing(false)
      setLinking(false)
      setExpanded((prev) => new Set([...prev, ...chain]))
      pending.current = fresh.id
    })
  }
  const claimBox = (id: string) => {
    ring(id)
    void sendOp({ op: 'claim', id, who })
  }
  const releaseBox = (id: string) => void sendOp({ op: 'release', id })
  const doneBox = (id: string) => void sendOp({ op: 'done', id, who })
  const flagNeed = (id: string, text: string) => void sendOp({ op: 'flag', id: id === 'root' ? null : id, who, text })
  const resolveNeed = (id: string, built: boolean) => void sendOp({ op: 'resolve', id, solid: built })
  const editBox = (id: string, patch: { title?: string; note?: string; x?: number; y?: number; status?: ServerStatus }) =>
    void sendOp({ op: 'edit', id, ...patch })
  const setIdea = (text: string) => void sendOp({ op: 'idea', text })
  const deleteBox = (id: string) => {
    if (selected === id) setSelected(null)
    void sendOp({ op: 'delete', id })
  }
  const toggleTraceBox = (id: string) => void sendOp({ op: 'trace', id })
  const toggleOpen = () => {
    closeBehaviors()
    void sendOp({ op: 'open' })
  }
  const keepBox = (id: string) => void sendOp({ op: 'keep', id })
  const dismissPing = (id: string) => void sendOp({ op: 'pingdone', id })
  const clearHandoff = (id: string) => void sendOp({ op: 'handoffclear', id })

  /** Undo the last change: restore the revision just before the newest history entry. */
  const undoLastChange = async () => {
    if (undoBusy || !api.history || !server) return
    setUndoBusy(true)
    try {
      const entries = await api.history()
      if (currentApi.current !== api) return
      const currentRev = typeof server.revision === 'number' ? server.revision : entries[0]?.revision
      const sorted = [...entries].sort((a, b) => b.revision - a.revision)
      const latest = sorted.find((e) => e.revision === currentRev) ?? sorted[0]
      const prev = sorted.find((e) => e.revision < (latest?.revision ?? -1))
      if (!latest || !prev) {
        showUndoToast({ message: 'Nothing to undo yet.', redoRevision: null })
        return
      }
      const before = server
      const next = await sendOp({ op: 'restore', revision: prev.revision })
      if (currentApi.current !== api) return
      if (!next) {
        showUndoToast({ message: 'Could not undo the last change.', redoRevision: null })
        return
      }
      const actor = latest.by || latest.who
      const changePhrase = actor
        ? actor.toLowerCase() === who.toLowerCase()
          ? 'your change'
          : `${actor}’s change`
        : 'the last change'
      showUndoToast({ message: `Undid ${changePhrase}: ${describeRestore(next, before)}`, redoRevision: latest.revision })
    } catch (e) {
      showUndoToast({
        message: e instanceof Error && e.message ? `Could not undo: ${e.message}` : 'Could not undo the last change.',
        redoRevision: null,
      })
    } finally {
      setUndoBusy(false)
    }
  }

  const redoLastChange = async () => {
    const revision = undoToast?.redoRevision
    if (undoBusy || revision === null || revision === undefined) return
    setUndoBusy(true)
    try {
      const before = server
      const next = await sendOp({ op: 'restore', revision })
      if (currentApi.current !== api) return
      if (!next) {
        showUndoToast({ message: 'Could not redo that change.', redoRevision: null })
        return
      }
      showUndoToast({
        message: `Redid the change: ${before ? describeRestore(before, next) : 'restored it'}`,
        redoRevision: null,
      })
    } catch (e) {
      showUndoToast({
        message: e instanceof Error && e.message ? `Could not redo: ${e.message}` : 'Could not redo that change.',
        redoRevision: null,
      })
    } finally {
      setUndoBusy(false)
    }
  }
  /** Boxes and links as the prompt sees them: titles, notes and the 210/130 grid. */
  const promptBoxes = useMemo(() => {
    const out: { title: string; note?: string; parent: string | null; x?: number; y?: number }[] = []
    const walk = (n: MapNode, parent: string | null) => {
      for (const c of n.children ?? []) {
        out.push({ title: c.title, note: c.note, parent, x: c.x, y: c.y })
        walk(c, c.title)
      }
    }
    walk(root, null)
    return out
  }, [root])
  const promptLinks = useMemo<[string, string][]>(
    () => links.map(([a, b]) => [byId.get(a)?.title ?? a, byId.get(b)?.title ?? b]),
    [links, byId],
  )
  const drawMap = () => {
    closeBehaviors()
    void copyText(drawMapPrompt(root.note ?? '', promptBoxes, promptLinks), { title: 'Draw my map prompt' })
  }
  const buildSlice = () => {
    if (!slice.length) return
    closeBehaviors()
    void copyText(buildSlicePrompt(root, links, slice), { title: 'Build slice prompt' })
  }

  // Open whatever hides the box, then fly to it once it is laid out.
  const show = (id: string) => {
    closeBehaviors()
    setNeedsOpen(false)
    setTracing(false)
    setLinking(false)
    if (!byId.has(id)) return
    pending.current = id
    setExpanded((prev) => new Set([...prev, ...trail(root, id).slice(0, -1).map((n) => n.id)]))
  }
  useEffect(() => {
    const id = pending.current
    if (!id) return
    if (!laid.has(id)) {
      if (!byId.has(id)) pending.current = null
      return
    }
    pending.current = null
    focus(id)
  })

  // Director cues (Live Hackathon demo): each new nonce runs one camera or panel move.
  const cueSeen = useRef(0)
  useEffect(() => {
    if (!cue || cue.nonce === cueSeen.current) return
    cueSeen.current = cue.nonce
    closeBehaviors()
    if (cue.kind === 'fit') {
      setSelected(null)
      setNeedsOpen(false)
      setTracing(false)
      setLinking(false)
      setDiveBox(null)
      fitAll(false, 0)
    } else if (cue.kind === 'focus' && cue.box) {
      show(cue.box)
    } else if (cue.kind === 'dive' && cue.box) {
      dive(cue.box)
    } else if (cue.kind === 'needs') {
      // Frame the whole map in the space left of the Needs attention panel, so nothing hides behind it.
      setSelected(null)
      setTracing(false)
      setLinking(false)
      setDiveBox(null)
      setNeedsOpen(true)
      frame(bounds, { maxScale: 1, right: PANEL_SPACE })
    }
  })

  // Picking a box toggles trace / completes a link while those modes are on.
  const selectBox = useCallback(
    (id: string) => {
      if (tracing && id !== 'root') {
        void sendOp({ op: 'trace', id })
        return
      }
      if (linking && selected && id !== 'root' && id !== selected) {
        const a = selected
        setLinking(false)
        void sendOp({ op: 'link', a, b: id })
        return
      }
      if (linking && id === selected) {
        setLinking(false)
        return
      }
      if (tracing || linking) {
        setTracing(false)
        setLinking(false)
      }
      focus(id)
    },
    [tracing, linking, selected, sendOp, focus],
  )
  /** Second click of a double-click retracts the first click's selection; the dive follows. */
  const cancelSelect = useCallback(() => setSelected(null), [])
  /** Clicking a box cell's rule count opens its details and scrolls to its Behaviors section. */
  const openBoxRules = useCallback(
    (id: string) => {
      setNeedsOpen(false)
      focus(id)
      setRulesFocus((prev) => ({ id, nonce: prev && prev.id === id ? prev.nonce + 1 : 1 }))
    },
    [focus],
  )

  // ---- Effects: quiet by default, loud only when the whole demo path works ----
  const live = useRef({ root, laid })
  live.current = { root, laid }

  const [tick, setTick] = useState(0)
  const sections = root.children ?? []
  const colourOf = (n: MapNode) => settings.colours[n.id] ?? n.hue ?? '#3ba8ff'
  useMemo(() => applySettings(settings), [])
  useEffect(() => {
    audio.muted = !settings.sound
    for (const n of sections) {
      const b = laid.get(n.id)
      if (!b) continue
      const c = leafCount(n)
      const box = { minX: b.x - b.w / 2, minY: b.y, maxX: b.x + b.w / 2, maxY: b.y + b.h }
      grid.source(n.id, box, colourOf(n), c.built / c.all)
    }
  })
  useEffect(() => {
    const unlock = () => audio.unlock()
    window.addEventListener('pointerdown', unlock)
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])

  /** World point and screen point of the middle of a box (or of the map). */
  const spot = useCallback(
    (id?: string) => {
      const b = (id && live.current.laid.get(id)) || live.current.laid.get('root')!
      const wx = b.x
      const wy = b.y + b.h / 2
      const el = viewport.current!.getBoundingClientRect()
      return { wx, wy, sx: el.left + x.get() + wx * s.get(), sy: el.top + y.get() + wy * s.get() }
    },
    [s, x, y],
  )
  const burst = useCallback(
    (id: string | undefined, tone: Tone) => {
      if (!settings.effects) return
      // A folded part answers from the nearest box on screen.
      let at = id ?? 'root'
      while (!live.current.laid.has(at)) {
        const up = trail(live.current.root, at)
        if (up.length < 2) break
        at = up[up.length - 2].id
      }
      ring(at)
      if (tone === 'built') audio.chime()
      else audio.tick()
    },
    [ring],
  )
  const celebrate = useCallback(() => {
    if (!settings.effects || reduce) return
    const p = spot()
    grid.shockwave(p.wx, p.wy)
    fx.sparks(p.sx, p.sy, 40)
    audio.boom()
  }, [spot, reduce])
  const demoLeaves = useMemo(() => all.filter((n) => n.demo && !n.children?.length), [all])
  const demoDone = demoLeaves.length > 0 && demoLeaves.every((n) => n.state === 'built')
  const wasDone = useRef(false)
  const firstDemo = useRef(true)
  useEffect(() => {
    if (!server) return
    if (firstDemo.current) {
      firstDemo.current = false
      wasDone.current = demoDone
      return
    }
    if (demoDone && !wasDone.current) celebrate()
    wasDone.current = demoDone
  }, [demoDone, celebrate, server])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select,dialog') || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'd' || e.key === 'D') setDev((v) => !v)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  /** Moving keyboard focus onto a box should pan the camera if that box is off-screen. */
  const ensureVisible = useCallback(
    (id: string) => {
      const b = laid.get(id)
      if (!b) return
      const el = viewport.current
      const narrow = (el?.clientWidth ?? 1000) < 640
      reveal(
        { minX: b.x - b.w / 2, minY: b.y, maxX: b.x + b.w / 2, maxY: b.y + b.h },
        {
          top: Math.max(narrow ? 176 : 88, demoOn ? topBarH + 16 : 0),
          right: (panelSpace ? PANEL_SPACE : 0) + 24,
          bottom: narrow ? 72 : 24,
          left: (dev ? 304 : narrow ? 0 : railSpace) + 24,
        },
      )
    },
    [laid, panelSpace, dev, reveal, demoOn, topBarH, railSpace],
  )

  const foot = nodes.filter((b) => b.depth === 1)
  const sectionFoot = foot.length && nodes.some((b) => b.depth === 2) ? Math.max(...foot.map((b) => b.y + b.h)) + 60 : null
  const visible = (b: LaidNode) => shown[Math.min(b.depth, 3)]
  const sel = selected ? byId.get(selected) : undefined
  const counts = leafCount(root)

  // On phones the rail would cover whatever opens on the right, so it folds; the lock stays.
  const panelOpen = !!selected || needsOpen || helpOpen || behaviorsOpen || sessionsOpen
  const foldRail = goals.fold
  useEffect(() => {
    if (panelOpen && window.matchMedia(PHONE).matches) foldRail()
  }, [panelOpen, selected, needsOpen, helpOpen, behaviorsOpen, sessionsOpen, foldRail])
  const showFromRail = (id: string) => {
    if (window.matchMedia(PHONE).matches) foldRail()
    show(id)
  }

  // Prize tags per box. The goals hook keeps the same answer object across quiet polls,
  // so untagged boxes keep getting undefined and a tagged box keeps the same tag list.
  const bounties = goals.data?.bounties
  const bountyTagsByBoxId = useMemo(() => bountyTagsByBox(bounties ?? []), [bounties])

  // A folded or hidden box is marked on its nearest parent that is on screen.
  const goalMarks = useMemo(() => {
    if (!goals.shown) return []
    const parents = new Map<string, string | null>([['root', null]])
    for (const n of all) for (const c of n.children ?? []) parents.set(c.id, n.id)
    return boxMarks(touchEntries(goals.shown.touch, serverBoxes), parents, (id) => {
      const b = laid.get(id)
      return !!b && shown[Math.min(b.depth, 3)]
    })
  }, [goals.shown, all, serverBoxes, laid, shown])
  const goalKinds = useMemo(() => (railAvailable && goalMarks.length ? new Map(goalMarks.map((m) => [m.id, m.kind])) : null), [railAvailable, goalMarks])

  return (
    <div
      ref={viewport}
      data-demo-moment={demoOn ? 'true' : undefined}
      style={
        topBarH > 0
          ? ({
              ['--map-top' as string]: `${topBarH}px`,
              ...(demoOn ? { ['--demo-top' as string]: `${topBarH}px` } : {}),
            } as React.CSSProperties)
          : undefined
      }
      className="canvas relative h-full w-full touch-none overflow-hidden select-none data-[panning]:cursor-grabbing"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSelected(null)
      }}
    >
      <motion.div className="absolute top-0 left-0 origin-top-left" style={{ x, y, scale: s, ['--inv' as string]: inv }}>
        <Backdrop host={viewport} bounds={bounds} x={x} y={y} s={s} />
        <svg className="pointer-events-none absolute overflow-visible" style={{ left: 0, top: 0 }} width={1} height={1}>
          <AnimatePresence>
            {edges.map((e) => {
              const to = laid.get(e.to)!
              if (!visible(to)) return null
              const demo = !!to.node.demo && !!laid.get(e.from)?.node.demo
              const t = reduce ? { duration: 0.15 } : { ...BOX_SPRING, delay: intro.current ? to.depth * 0.14 : 0 }
              return (
                <motion.g key={e.id} style={{ opacity: to.depth >= 3 ? leafShape : 1 }}>
                  <motion.path
                    initial={{ d: e.dFrom, opacity: 0 }}
                    animate={{ d: e.d, opacity: 1 }}
                    exit={{ d: e.dFrom, opacity: 0 }}
                    transition={t}
                    fill="none"
                    stroke={demo ? 'var(--foreground)' : (to.node.hue ?? 'var(--line)')}
                    strokeOpacity={demo ? 0.9 : to.depth >= 3 ? 0.3 : 0.45}
                    strokeWidth={demo ? 2.25 : 1.5}
                    vectorEffect="non-scaling-stroke"
                    strokeLinecap="round"
                  />
                  {demo && (
                    <motion.path
                      initial={{ d: e.dFrom, opacity: 0 }}
                      animate={{ d: e.d, opacity: 1 }}
                      exit={{ d: e.dFrom, opacity: 0 }}
                      transition={t}
                      className="demo-flow"
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={2.25}
                      strokeDasharray="2 14"
                      vectorEffect="non-scaling-stroke"
                      strokeLinecap="round"
                    />
                  )}
                </motion.g>
              )
            })}
          </AnimatePresence>
          {/* The section line: the app and its sections above, claimable parts below. */}
          {sectionFoot !== null && (
            <line x1={bounds.minX} x2={bounds.maxX} y1={sectionFoot} y2={sectionFoot} stroke="var(--foreground)" strokeOpacity={0.35} strokeDasharray="10 8" vectorEffect="non-scaling-stroke" />
          )}
          {/* Connections between boxes, separate from the tree. Stronger when either end is picked. */}
          {links.map(([a, b]) => {
            const p = laid.get(a)
            const q = laid.get(b)
            if (!p || !q || !visible(p) || !visible(q)) return null
            const hot = selected === a || selected === b
            const low = Math.max(p.y + p.h, q.y + q.h) + 56
            return (
              <path
                key={`${a}-${b}`}
                d={`M ${p.x} ${p.y + p.h} C ${p.x} ${low} ${q.x} ${low} ${q.x} ${q.y + q.h}`}
                fill="none"
                stroke="var(--foreground)"
                strokeOpacity={hot ? 0.9 : 0.22}
                strokeWidth={hot ? 2.5 : 1.25}
                strokeDasharray="1 6"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            )
          })}
          {/* Work under way climbs slowly to the top. */}
          {edges.map((e) => {
            const at = busy.get(e.to)
            const to = laid.get(e.to)!
            if (!at || !visible(to)) return null
            return (
              <path
                key={`busy-${e.id}`}
                d={e.d}
                className="work-flow"
                fill="none"
                stroke={at.every((w) => w.stale) ? 'var(--warning)' : 'var(--hue-ink)'}
                strokeWidth={2.5}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            )
          })}
        </svg>

        <AnimatePresence custom={parentPos.current}>
          {nodes.map((b) =>
            visible(b) ? (
              <Box
                key={b.id}
                b={b}
                lod={lod}
                expanded={expanded.has(b.id)}
                selected={selected === b.id}
                onSelect={selectBox}
                onCancelSelect={cancelSelect}
                onDive={dive}
                onFocusBox={ensureVisible}
                onToggle={toggle}
                reduce={!!reduce}
                pos={parentPos.current}
                delay={intro.current ? b.depth * 0.14 : 0}
                ping={pings.get(b.id) ?? 0}
                near={b.depth < 3 && near[b.depth]}
                busy={cursorBoxIds.has(b.id) ? undefined : busy.get(b.id)}
                liveBox={serverBoxes.get(b.id)}
                level={server?.levels?.[b.id] ?? 0}
                lock={claims.get(b.id)?.tape}
                dimmed={claims.get(b.id)?.dimmed}
                behind={behind}
                behindQuiet={laptopQuiet}
                ruleCount={ruleCountsByBox.get(b.id) ?? 0}
                onOpenRules={openBoxRules}
                bountyTags={bountyTagsByBoxId.get(b.id)}
                goal={goalKinds?.get(b.id)}
                goalFaded={!!goalKinds && !goalKinds.has(b.id)}
              />
            ) : null,
          )}
        </AnimatePresence>
        <AgentCursors cursors={cursors} reduce={!!reduce} />
      </motion.div>

      {dev && (
        <Dev
          key="dev"
          sections={sections.map((n) => ({ id: n.id, title: n.title, colour: colourOf(n) }))}
          onChange={() => setTick(tick + 1)}
          onClose={() => setDev(false)}
          tests={[
            ['Ripple', () => burst('root', 'stale')],
            ['Built', () => burst(root.children?.[0]?.id ?? 'root', 'built')],
            ['Demo done', celebrate],
          ]}
        />
      )}

      {/* Floating top bar: where am I, how do I get out. */}
      <div ref={topBar} data-no-pan className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-2 p-2 sm:p-4">
        {demoOn && (
          <div
            data-testid="demo-banner"
            role="status"
            className="pointer-events-auto order-first flex min-w-0 basis-full items-center gap-2 rounded-[6px] bg-foreground px-2.5 py-1.5 font-mono text-[10px] leading-tight tracking-[0.06em] text-white uppercase sm:gap-3 sm:px-3 sm:py-2 sm:text-[11px]"
          >
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-[var(--spec-5)]" />
            <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 sm:gap-x-3">
              <span className="font-dot text-sm leading-none font-black tracking-[0.08em] whitespace-nowrap sm:text-base">Demo moment</span>
              <span className="font-bold whitespace-nowrap text-[var(--spec-7)] tabular-nums">{PEAK_META.clock}</span>
              <span className="hidden min-w-0 text-white/75 sm:inline">{PEAK_META.scene}</span>
              <span className="min-w-0 text-white/90">{PEAK_META.notice}</span>
            </p>
            <button
              type="button"
              data-testid="demo-exit"
              onClick={exitDemo}
              className="press inline-flex h-9 shrink-0 items-center gap-1 rounded-[6px] border border-white/25 bg-white/5 px-2.5 text-[10px] font-bold tracking-[0.06em] whitespace-nowrap text-white hover:bg-white/15 sm:h-10 sm:gap-1.5 sm:px-3 sm:text-[11px]"
            >
              <X className="size-3.5 shrink-0" aria-hidden />
              Exit demo
            </button>
          </div>
        )}
        <div className="pointer-events-auto flex min-w-0 max-w-full items-center gap-2">
          <nav aria-label="Map path" className="material flex h-12 min-w-0 items-center gap-1 overflow-x-auto rounded-[6px] px-1.5 text-sm">
            <span className="hidden shrink-0 px-2 font-dot text-base font-black tracking-[0.14em] uppercase md:inline">HackathonOS</span>
            <span className="mx-1 hidden h-4 w-px shrink-0 bg-border md:inline-block" />
            {path.map((n, i) => (
              <span key={n.id} className="flex shrink-0 items-center">
                {i > 0 && <span className="px-0.5 text-muted-foreground/60">/</span>}
                <button
                  className={`press flex h-11 items-center rounded-md px-2.5 ${i === path.length - 1 ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                  onClick={() => (n.id === 'root' ? (closeBehaviors(), setSelected(null), setNeedsOpen(false), setLinking(false), setTracing(false), setDiveBox(null), fitAll(false, 0)) : focus(n.id))}
                >
                  {n.title}
                </button>
              </span>
            ))}
          </nav>
          <button
            type="button"
            aria-label="Help (?)"
            title="Help (?)"
            aria-expanded={helpOpen}
            onClick={() => setHelpOpen((v) => !v)}
            className="press material grid size-12 shrink-0 place-items-center rounded-[6px] font-dot text-base leading-none font-black text-foreground"
          >
            ?
          </button>
          {canBehaviors && identityReady && !authError && (
            <button
              type="button"
              aria-label="Behaviors"
              aria-expanded={behaviorsOpen}
              title="Read the app's rules with clickable @ pills"
              onClick={() => (behaviorsOpen ? closeBehaviors() : openBehaviors())}
              className="press material flex h-12 shrink-0 items-center gap-1.5 rounded-[6px] px-2.5 text-sm font-medium text-foreground"
              style={behaviorsOpen ? { backgroundColor: 'var(--ink)', color: 'var(--flash)' } : undefined}
            >
              <BookOpen className="size-4 shrink-0" aria-hidden />
              <span>Behaviors</span>
            </button>
          )}
          {canDemo && (
            <button
              type="button"
              data-testid="demo-toggle"
              aria-pressed={demoOn}
              title={demoOn ? 'Leave the Demo moment and return to the real map' : 'Show a frozen, busy hour on fake data'}
              onClick={demoOn ? exitDemo : enterDemo}
              className="press material flex h-12 shrink-0 items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium text-foreground sm:text-sm"
              style={demoOn ? { backgroundColor: 'var(--ink)', color: 'var(--flash)' } : undefined}
            >
              <Sparkles className="size-4 shrink-0" aria-hidden />
              <span>{demoOn ? 'Exit demo' : 'Demo moment'}</span>
            </button>
          )}
        </div>
        {identityReady && !authError && (
          <Roulette
            key={demoOn ? 'demo' : 'real'}
            load={canDemo && !demoOn ? undefined : () => api.load()}
            rubric={goals.data?.rubric}
            bountyTags={bountyTagsByBoxId}
            goals={goals.data?.goals}
            behaviorsFor={(id) => [...(rulesByBox.get(id)?.rules ?? []), ...(rulesByBox.get(id)?.mentioned ?? [])]}
            onShow={show}
            catchUp={canDemo && !demoOn ? undefined : async () => ({ minutes: 30, events: feedEvents.map((e) => ({ ...e })), commits: [] })}
          />
        )}
        <div className="material pointer-events-auto flex min-h-12 max-w-full flex-wrap items-center gap-0.5 rounded-[6px] px-1.5 py-0.5 text-sm">
          <IconButton label="Zoom out (−)" onClick={() => zoomAt(1 / 1.4, viewport.current!.clientWidth / 2, viewport.current!.clientHeight / 2, true)}>
            <Minus />
          </IconButton>
          <span className="hidden sm:inline">
            <ZoomReadout s={s} />
          </span>
          <IconButton label="Zoom in (+)" onClick={() => zoomAt(1.4, viewport.current!.clientWidth / 2, viewport.current!.clientHeight / 2, true)}>
            <Plus />
          </IconButton>
          <span className="mx-1 hidden h-4 w-px bg-border sm:inline-block" />
          {identityReady && !authError && (
            <>
              <button type="button" className={BAR_BUTTON} title="Add a top-level box" onClick={() => addBox(null)}>
                Add box
              </button>
              <button type="button" className={BAR_BUTTON} aria-label="Edit the idea" onClick={() => (setNeedsOpen(false), focus('root'))}>
                Idea
              </button>
              <button
                type="button"
                className={`${BAR_BUTTON} ${tracing ? 'bg-foreground text-white hover:bg-foreground' : ''}`}
                aria-pressed={tracing}
                title="Click boxes to add or remove them from the slice"
                onClick={() => (closeBehaviors(), setLinking(false), setTracing((v) => !v))}
              >
                Trace
              </button>
              <button
                type="button"
                className={BAR_BUTTON}
                title="Copy a prompt that draws this map from the idea"
                onClick={drawMap}
              >
                Draw my map
              </button>
              <button
                type="button"
                className={BAR_BUTTON}
                disabled={!slice.length}
                title={slice.length ? 'Copy a prompt that builds the traced slice' : 'Trace a slice first'}
                onClick={buildSlice}
              >
                Build slice
              </button>
              <button
                type="button"
                className={`${BAR_BUTTON} ${open ? 'bg-foreground text-white hover:bg-foreground' : ''}`}
                aria-label="Open to team"
                aria-pressed={open}
                title="Open the map so teammates can claim boxes"
                onClick={toggleOpen}
              >
                {open ? 'Open ✓' : 'Open'}
              </button>
              {keyed && !demoOn && (
                <button
                  type="button"
                  className={BAR_BUTTON}
                  title="Show one QR code and the team link"
                  onClick={() => (closeBehaviors(), setSelected(null), setNeedsOpen(false), setShareOpen(true))}
                >
                  <QrCode className="size-3.5" aria-hidden />
                  Share
                </button>
              )}
              {api.history && (
                <button
                  type="button"
                  className={BAR_BUTTON}
                  disabled={undoBusy || !server}
                  title="Undo the last change"
                  onClick={() => {
                    closeBehaviors()
                    void undoLastChange()
                  }}
                >
                  <Undo2 className="size-3.5" aria-hidden />
                  Undo last change
                </button>
              )}
              <span className="mx-1 hidden h-4 w-px bg-border sm:inline-block" />
            </>
          )}
          <button
            className={`press flex h-11 items-center gap-1.5 rounded-[6px] px-2.5 font-medium whitespace-nowrap sm:px-3 ${attentionCount ? 'bg-foreground text-white' : 'hover:bg-secondary'}`}
            aria-expanded={needsOpen}
            onClick={toggleNeeds}
          >
            Needs attention ({attentionCount})
          </button>
          {loadSessions && (
            <button
              type="button"
              className={`press flex h-11 items-center rounded-[6px] px-2.5 font-medium sm:px-3 ${sessionsOpen ? 'bg-foreground text-white' : 'hover:bg-secondary'}`}
              aria-expanded={sessionsOpen}
              title="Every agent session, live and past"
              onClick={() => {
                closeBehaviors()
                setSelected(null)
                setNeedsOpen(false)
                setSessionsOpen((v) => !v)
              }}
            >
              Agents
            </button>
          )}
          {identityReady && !authError && <WhoHere who={who} people={people} onRename={applyName} />}
          <button className="press flex h-11 items-center gap-1.5 rounded-lg px-2.5 font-medium hover:bg-secondary sm:px-3" onClick={() => (closeBehaviors(), setSelected(null), setNeedsOpen(false), setDiveBox(null), fitAll(false, 0))}>
            <Maximize className="size-3.5" /> Fit
          </button>
        </div>
      </div>

      {(tracing || linking) && (
        <div role="status" aria-live="polite" className="map-status material pointer-events-none absolute top-[132px] left-1/2 z-20 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-[8px] px-3 py-2 text-center text-xs font-medium">
          {tracing ? 'Trace mode: click boxes to add or remove them from the slice.' : 'Link mode: click another box to connect or disconnect it.'}
        </div>
      )}

      {authError && (
        <div className="pointer-events-none absolute inset-0 z-40 grid place-items-center p-4">
          <div role="alert" data-testid="wrong-key" className="material pointer-events-auto max-w-sm rounded-[14px] p-5 text-center text-sm">
            <h2 className="font-dot text-xl font-black tracking-[0.02em] uppercase">Wrong key</h2>
            <p className="mt-2 text-muted-foreground">This link's key is wrong or missing. Ask for your team link.</p>
          </div>
        </div>
      )}

      {server && !reachable && !authError && (
        <div role="status" aria-live="polite" data-testid="reconnecting" className="material pointer-events-none absolute right-4 bottom-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-[8px] px-3 py-2 text-xs font-medium">
          <WifiOff className="size-4 shrink-0" aria-hidden />
          <span>Server unreachable. Reconnecting…</span>
        </div>
      )}

      {!server && !reachable && !authError && (
        <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center p-4">
          <div role="status" aria-live="polite" data-testid="reconnecting" className="material pointer-events-auto max-w-sm rounded-[14px] p-5 text-center text-sm">
            <h2 className="font-dot text-xl font-black tracking-[0.02em] uppercase">Server unreachable</h2>
            <p className="mt-2 text-muted-foreground">Reconnecting automatically…</p>
          </div>
        </div>
      )}

      {server && !authError && !root.children?.length && (
        <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center p-4">
          <div role="status" className="material pointer-events-auto max-w-sm rounded-[14px] p-5 text-center text-sm">
            <h2 className="font-dot text-xl font-black tracking-[0.02em] uppercase">This map is empty</h2>
            <p className="mt-2 text-muted-foreground">No boxes yet. Add a box or draw a map to start.</p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button type="button" className="press key" onClick={() => addBox(null)}>
                Add first box
                <span className="cap">
                  <Plus className="size-4" />
                </span>
              </button>
              <button type="button" className="press key" onClick={drawMap}>
                Draw my map
              </button>
            </div>
          </div>
        </div>
      )}

      {railAvailable && (
        <GoalsRail
          goals={goals}
          boxes={serverBoxes}
          total={serverBoxList.filter((b) => b.id !== 'root').length}
          onBox={showFromRail}
          covered={panelOpen}
          top={topBarH || 132}
          bottom={legendH ? legendH + 28 : 16}
        />
      )}

      {/* Legend: what the marks mean, out of the way. */}
      <div ref={legend} data-no-pan className="map-legend material absolute bottom-4 left-4 hidden max-w-[min(920px,calc(100vw-2rem))] flex-wrap items-center gap-x-4 gap-y-1.5 rounded-[6px] px-3.5 py-2.5 font-mono text-[11px] text-muted-foreground md:flex">
        <span className="tabular-nums">
          <b className="font-semibold text-foreground">{counts.built}</b> of {counts.all} parts built
        </span>
        <Legend swatch={<span className="size-2.5 rounded-full bg-success" />}>Built</Legend>
        <Legend swatch={<span className="size-2.5 rounded-sm" style={{ background: 'linear-gradient(90deg, var(--spec-8), var(--spec-4), var(--spec-2))' }} />}>Section colour</Legend>
        <Legend swatch={
          <span className="flex w-5 gap-[2px]" aria-hidden>
            <span className="h-2.5 flex-1" style={{ background: 'var(--spec-1)' }} />
            <span className="h-2.5 flex-1" style={{ background: 'color-mix(in oklab, var(--spec-1) 42%, white)' }} />
            <span className="h-2.5 flex-1 bg-[var(--grid-line-major)]" />
          </span>
        }>Part strip: solid built, half building, grey planned</Legend>
        <Legend swatch={<span className="h-[3px] w-5 rounded bg-foreground" />}>Demo path</Legend>
        <Legend swatch={<span className="size-2.5 rounded-sm bg-destructive" />}>Claimed</Legend>
        <Legend swatch={<span className="size-2.5 rounded-sm bg-[repeating-linear-gradient(135deg,var(--warning)_0_3px,#ffb65c_3px_6px)]" />}>No report</Legend>
        <Legend swatch={<span className="size-2.5 rounded-sm border border-dashed border-muted-foreground" />}>Planned</Legend>
        <Legend swatch={<span className="size-2.5 rounded-full bg-foreground shadow-[0_0_0_3px_rgb(18_38_58/0.18)]" />}>Working</Legend>
        <Legend swatch={<span className="w-5 border-t-2 border-dotted border-foreground" />}>Connects</Legend>
        <Legend swatch={<span className="w-5 border-t border-dashed border-foreground" />}>Section line</Legend>
      </div>

      <AnimatePresence>
        {/* Right-hand column: the open box or needs list on top, Activity below it. */}
        {sessionsOpen && loadSessions && !behaviorsOpen && (
          <SessionsPanel
            key="sessions"
            load={loadSessions}
            boxTitle={(id) => find(root, id)?.title}
            onBox={(id) => {
              setSessionsOpen(false)
              show(id)
            }}
            onClose={() => setSessionsOpen(false)}
          />
        )}
        {!behaviorsOpen && !(sessionsOpen && loadSessions) && (
          <motion.div
            key="right-column"
            data-no-pan
            data-map-panel
            data-right-column
            {...panelMotion(reduce)}
            className="pointer-events-none absolute top-[132px] right-4 z-20 flex max-h-[calc(100%-148px)] w-80 max-w-[calc(100vw-2rem)] flex-col items-stretch gap-3"
          >
            <AnimatePresence>
              {sel && !needsOpen && (
                <DetailPanel
                  key="panel"
                  node={sel}
                  path={path}
                  sbox={serverBoxes.get(sel.id)}
                  hosPath={boxPaths.get(sel.id)}
                  rubric={goals.data?.rubric ?? []}
                  level={server?.levels?.[sel.id] ?? 0}
                  onTraits={demoOn ? undefined : async (patch) => (await sendOp({ op: 'traits', id: sel.id, ...patch })) !== null}
                  behaviorsSlot={
                    sel.id !== 'root' && canBehaviors ? (
                      <BoxBehaviorsSection
                        key={sel.id}
                        boxId={sel.id}
                        boxTitle={sel.title}
                        rules={rulesByBox.get(sel.id)?.rules ?? []}
                        mentioned={rulesByBox.get(sel.id)?.mentioned ?? []}
                        boxes={behaviorBoxRefs}
                        removedBoxes={server?.removedBoxes}
                        allNames={allBehaviorNames}
                        canEdit={canSaveBehavior}
                        onSave={saveBehavior}
                        onOpenBox={show}
                        onCreateGhost={createBehaviorGhost}
                        onOpenInPanel={() => openBehaviors(null, sel.id)}
                        revealKey={rulesFocus?.id === sel.id ? rulesFocus.nonce : 0}
                      />
                    ) : undefined
                  }
                  onClose={() => setSelected(null)}
                  onHandoffClear={clearHandoff}
                >
                  <BoxEditor key={`edit-${sel.id}`} root={root} node={sel} onEdit={editBox} onIdea={setIdea} onDelete={deleteBox} onAdd={addBox} />
                  <BoxActions
                    key={sel.id}
                    root={root}
                    node={sel}
                    who={who}
                    behind={laptopBehind(server?.laptops, who)}
                    links={links}
                    slice={slice}
                    open={open}
                    linking={linking}
                    onClaim={claimBox}
                    onRelease={releaseBox}
                    onDone={doneBox}
                    onFlag={flagNeed}
                    onShow={show}
                    onLinkStart={() => setLinking((v) => !v)}
                    onTrace={() => sel.id !== 'root' && toggleTraceBox(sel.id)}
                    lock={serverBoxes.get(sel.id)?.lock}
                    owner={serverBoxes.get(sel.id)?.owner}
                    branch={serverBoxes.get(sel.id)?.branch}
                  />
                </DetailPanel>
              )}
              {needsOpen && (
                <NeedsPanel
                  key="needs"
                  stacked
                  needs={needs}
                  stale={stale}
                  title={(id) => find(root, id)?.title ?? 'a box'}
                  reviewBox={(id) => ({ box: serverBoxes.get(id), path: boxPaths.get(id) })}
                  onShow={show}
                  onResolve={resolveNeed}
                  onClose={() => setNeedsOpen(false)}
                  onOpenBehavior={(name) => openBehaviors(name)}
                  extraCount={openForMe}
                  extra={
                    <>
                      <PingCards
                        pings={myPings}
                        boxTitleOf={(id) => find(root, id)?.title}
                        paths={boxPaths}
                        onShow={show}
                        onDismiss={dismissPing}
                      />
                      <QuietCards
                        boxes={quietBoxes}
                        titleOf={(box) => find(root, box.id)?.title ?? box.title ?? box.id}
                        paths={boxPaths}
                        onKeep={keepBox}
                      />
                    </>
                  }
                />
              )}
            </AnimatePresence>
            {/* Gives its room to an open box or the needs list. */}
            {!sel && !needsOpen && <HygieneCard laptops={server?.laptops} viewer={who} />}
            <ActivityFeed
              events={feedEvents}
              titleOf={(id) => find(root, id)?.title ?? serverBoxes.get(id)?.title}
              onPick={show}
              className="max-h-[min(288px,36vh)]"
            />
          </motion.div>
        )}
        {behaviorsOpen && canBehaviors && (
          <BehaviorsPanel
            key="behaviors"
            behaviors={behaviors}
            boxes={behaviorBoxRefs}
            removedBoxes={server?.removedBoxes}
            loading={behaviorsLoading}
            error={behaviorsError}
            onRefresh={() => void loadBehaviors()}
            onOpenBox={(boxId) => {
              closeBehaviors()
              show(boxId)
            }}
            onCreateGhost={createBehaviorGhost}
            onClose={closeBehaviors}
            focusName={behaviorFocus}
            filterBoxId={behaviorFilter}
            onFilterChange={setBehaviorFilter}
          />
        )}
      </AnimatePresence>

      {helpOpen && <HelpPanel onClose={() => setHelpOpen(false)} canDemo={canDemo} demoOn={demoOn} onToggleDemo={toggleDemo} />}
      {copyDialog && (
        <CopyDialog text={copyDialog.text} title={copyDialog.title} warning={copyDialog.warning} onClose={() => setCopyDialog(null)} />
      )}
      {shareOpen && <ShareDialog url={teamLink()} onClose={() => setShareOpen(false)} />}
      {undoToast && (
        <UndoToast
          message={undoToast.message}
          onRedo={undoToast.redoRevision !== null ? () => void redoLastChange() : undefined}
          onClose={() => showUndoToast(null)}
          busy={undoBusy}
        />
      )}
      {needsName && !authError && <JoinCard initialName={name} onJoin={applyName} />}
    </div>
  )
}

/** STUDIO/0's living grid. It lives inside the map's transformed layer, under the boxes. */
function Backdrop({ host, bounds, x, y, s }: { host: React.RefObject<HTMLDivElement | null>; bounds: Bounds; x: MotionValue<number>; y: MotionValue<number>; s: MotionValue<number> }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const first = useRef(bounds)
  useEffect(() => {
    // Wide enough to fill the screen at the furthest zoom out.
    const b = first.current
    const world = { minX: b.minX - 6000, minY: b.minY - 3000, maxX: b.maxX + 6000, maxY: b.maxY + 3000 }
    return mountGrid(ref.current!, host.current!, world, () => ({ x: x.get(), y: y.get(), k: s.get() }))
  }, [host, x, y, s])
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute max-w-none [image-rendering:pixelated]" />
}

/** Its own component: the number changes on every zoom step, and the map must not re-render with it. */
function ZoomReadout({ s }: { s: MotionValue<number> }) {
  const text = useTransform(s, (k) => `${Math.round(k * 100)}%`)
  return <motion.span className="w-12 text-center text-muted-foreground tabular-nums">{text}</motion.span>
}

function Legend({ swatch, children }: { swatch: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      {swatch}
      {children}
    </span>
  )
}

function IconButton({ label, onClick, children, expanded }: { label: string; onClick: () => void; children: React.ReactNode; expanded?: boolean }) {
  return (
    <button aria-label={label} title={label} aria-expanded={expanded} onClick={onClick} className="press grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground [&_svg]:size-4">
      {children}
    </button>
  )
}

const TITLE = [
  'font-dot text-[66px] leading-[0.95] font-black tracking-[0.01em] uppercase',
  'font-dot text-[48px] leading-[0.95] font-black tracking-[0.02em] uppercase',
  'font-dot text-[24px] leading-[1.05] font-black tracking-[0.02em] uppercase',
  'font-mono text-[14px] leading-[1.2] font-bold',
]
/** Compact titles keep a readable size on screen while the box is small. */
const COMPACT_MAX = [96, 72, 44, 16]

const Box = memo(function Box({
  b,
  lod,
  expanded,
  selected,
  onSelect,
  onCancelSelect,
  onDive,
  onFocusBox,
  onToggle,
  reduce,
  pos,
  delay,
  ping,
  near,
  busy,
  liveBox,
  level = 0,
  lock,
  dimmed,
  behind,
  behindQuiet,
  ruleCount = 0,
  onOpenRules,
  bountyTags,
  goal,
  goalFaded,
}: {
  busy?: Worker[]
  near: boolean
  ping: number
  delay: number
  pos: Map<string, { x: number; y: number; w: number; h: number }>
  b: LaidNode
  lod: Lod
  expanded: boolean
  selected: boolean
  onSelect: (id: string) => void
  onCancelSelect: () => void
  onDive: (id: string) => void
  onFocusBox: (id: string) => void
  onToggle: (id: string) => void
  reduce: boolean
  liveBox?: ServerBox
  /** Counted levels for this box (0 when never leveled). */
  level?: number
  lock?: LockState
  dimmed?: boolean
  behind?: number
  behindQuiet?: boolean
  /** Behaviors whose home is this box. */
  ruleCount?: number
  onOpenRules?: (id: string) => void
  /** Prize tags on this box, in bounty order; undefined when it has none. */
  bountyTags?: BoxBounty[]
  /** How the goal being shown touches this box. */
  goal?: TouchKind
  /** A goal is being shown and leaves this box alone. */
  goalFaded?: boolean
}) {
  const n = b.node
  const d = Math.min(b.depth, 3)
  const leaf = b.depth >= 3
  const left = b.x - b.w / 2
  const variants = {
    hidden: (p: Map<string, { x: number; y: number; w: number; h: number }>) => {
      const par = b.parentId ? p.get(b.parentId) : undefined
      return { x: par ? par.x - b.w / 2 : left, y: par ? par.y + par.h - b.h : b.y, opacity: 0, scale: 0.92 }
    },
    shown: { x: left, y: b.y, opacity: 1, scale: 1 },
  }
  const claim = n.claim
  const quiet = liveBox?.quiet === true
  const live = liveBox?.live
  const traitText = boxFaceText(liveBox, level)
  const hasTrait = !!traitText.level || traitText.sealed
  const showLive = hasLiveStatus(liveBox)
  const stale = !!claim?.silentFor || quiet
  const planned = n.state === 'planned'
  const counts = !leaf && n.children?.length ? leafCount(n) : null
  const stateLabel = { built: 'Built', building: 'Being built', planned: 'Planned' }[n.state]
  const claimLabel = claim
    ? quiet
      ? `Claimed by ${claim.who}, quiet`
      : claim.silentFor
        ? `Claimed by ${claim.who}, no report for ${claim.silentFor} minutes`
        : claim.agent
          ? `Claimed by ${claim.who} with ${claim.agent}`
          : `Claimed by ${claim.who}`
    : n.owner
      ? `Claimed by ${n.owner}`
      : 'Unclaimed'
  const busyLabel = busy?.map((w) => `${w.who} ${w.stale ? `has not reported for ${w.silentFor} minutes` : 'is working here'}`).join(', ')
  const label = [
    `${n.title}, ${stateLabel}`,
    claimLabel,
    liveAriaLabel(liveBox),
    counts ? `${counts.built} of ${counts.all} parts built` : '',
    traitText.level ?? (traitText.sealed ? 'Sealed' : ''),
    ruleCount ? `${ruleCount} ${ruleCount === 1 ? 'rule' : 'rules'}` : '',
    bountyTags?.length ? `${bountyTags.length} ${bountyTags.length === 1 ? 'prize' : 'prizes'}` : '',
    busyLabel,
    goal ? GOAL_TAG[goal].says : '',
  ]
    .filter(Boolean)
    .join('. ')

  const face = (on: boolean): React.CSSProperties => ({
    opacity: on ? 1 : 0,
    transition: `opacity ${reduce ? 120 : 240}ms cubic-bezier(0.2, 0.8, 0.2, 1)`,
  })
  const titleO = leaf ? lod.leafLabel : lod.title[Math.min(d, 2)]
  const skeletonO = useTransform(titleO, (v) => 1 - v)

  const radius = leaf ? 'rounded-[6px]' : 'rounded-[14px]'
  const shell = `group relative block h-full w-full cursor-pointer text-left focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-foreground ${radius} ${
    leaf ? `bg-card ${planned ? 'border border-dashed border-[var(--line)]' : 'border border-border shadow-[0_2px_0_var(--plastic-edge)]'}` : `folder ${planned ? 'folder-planned' : ''}`
  } ${selected ? 'outline-[3px] outline-offset-4 outline-foreground' : ''}`

  // A label-length grey bar that reads as "text lives here" before the text is legible.
  const skeletonW = `${Math.min(78, 18 + n.title.length * 4.2)}%`

  return (
    <motion.div
      custom={pos}
      variants={variants}
      initial="hidden"
      animate="shown"
      exit="hidden"
      transition={reduce ? { duration: 0.15 } : { ...BOX_SPRING, delay }}
      className={`absolute top-0 left-0 transition-[filter] duration-150 hover:z-30 focus-within:z-30 ${goal ? 'z-20' : ''} ${goalFaded ? 'opacity-filter-faded' : ''}`}
      style={{ width: b.w, height: b.h, ['--hue' as string]: settings.colours[n.id] ?? n.hue ?? '#5d7487' }}
      data-box={b.id}
    >
      <div className={`${leaf || planned ? 'h-full' : 'fbreath h-full'}${dimmed ? ' box-dimmed' : ''}`} style={{ animationDelay: `${-(b.x % 5200) / 1000}s` }}>
      <motion.div
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={(e) => {
          // The second click of a double-click cancels the first click's selection;
          // the double-click handler then dives. Single clicks still act at once.
          if (e.detail >= 2) onCancelSelect()
          else onSelect(b.id)
        }}
        onDoubleClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          onDive(b.id)
        }}
        onFocus={() => onFocusBox(b.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            onDive(b.id)
          } else if (e.key === ' ' || e.key === 'Spacebar') {
            e.preventDefault()
            onSelect(b.id)
          }
        }}
        className={shell}
        style={leaf ? { opacity: lod.leafShape } : undefined}
      >
        {leaf ? (
          <div
            className="relative flex h-full items-center gap-2 px-3"
            style={
              ruleCount > 0 && onOpenRules
                ? { paddingRight: 'calc(40px * min(var(--inv, 1), 4) + 4px)' }
                : undefined
            }
          >
            <motion.span
              key={n.state}
              className="grid"
              initial={reduce || n.state !== 'built' ? false : { scale: 0.2 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', bounce: 0.35, visualDuration: 0.4 }}
            >
              <StateMark state={n.state} />
            </motion.span>
            {bountyTags?.length ? (
              <motion.span
                style={{ opacity: lod.leafLabel, width: 'calc(17px * min(var(--inv, 1), 4))' }}
                className="flex shrink-0 items-center"
              >
                <span className="inline-block" style={{ transform: 'scale(min(var(--inv, 1), 4))', transformOrigin: '0% 50%' }}>
                  <BountyBadge tags={bountyTags} boxTitle={n.title} />
                </span>
              </motion.span>
            ) : null}
            <motion.span style={{ opacity: titleO }} className={`truncate ${TITLE[3]} ${planned ? 'text-muted-foreground' : ''}`}>
              {n.title}
            </motion.span>
            {hasTrait && (
              <motion.span style={{ opacity: titleO }} className="shrink-0">
                <BoxTraitTag box={liveBox} level={level} />
              </motion.span>
            )}
            <motion.span style={{ opacity: skeletonO, width: skeletonW }} className="absolute left-[30px] h-[9px] rounded-full bg-[var(--grid-line-major)]" />
            {showLive && <LeafLive live={live} quiet={quiet} opacity={lod.liveLeaf} />}
            {showLive && (live || quiet) && (
              <LeafClose title={n.title} live={live} quiet={quiet} lastSignal={liveBox?.lastSignal} opacity={lod.liveLeafClose} />
            )}
          </div>
        ) : (
          <div className={`folder-front ${claim && !lock ? `ring-[3px] ring-inset ${stale ? 'ring-[var(--warning)]' : 'ring-destructive'}` : ''}`}>
            {/* Near: the full face with notes and claim. */}
            <div style={face(near)} className="absolute inset-0 flex flex-col">
              {claim && <ClaimStrip claim={claim} quiet={quiet} />}
              <FullFace
                n={b.node}
                depth={b.depth}
                counts={counts}
                liveBox={liveBox}
                bounty={!!bountyTags?.length}
                traits={hasTrait ? <BoxTraitTag box={liveBox} level={level} /> : undefined}
              />
            </div>

            {/* Far: just the name, held at a readable size, then a skeleton bar. */}
            <div style={face(!near)} className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              {claim && !lock && <span className={`absolute inset-x-0 top-0 h-[7%] min-h-1.5 ${stale ? `stripes ${claim.silentFor! >= 20 ? 'breathe' : ''}` : 'bg-destructive'}`} />}
              <motion.span
                style={{ opacity: titleO, fontSize: `min(calc(14px * var(--inv)), ${COMPACT_MAX[d]}px)`, lineHeight: 1.08 }}
                className={`line-clamp-2 font-dot font-black tracking-[0.02em] uppercase ${planned ? 'text-muted-foreground' : ''}`}
              >
                {n.title}
              </motion.span>
              {hasTrait && (
                <motion.span style={{ opacity: titleO }} className="mt-1.5">
                  <BoxTraitTag
                    box={liveBox}
                    level={level}
                    style={{ fontSize: `min(calc(10px * var(--inv, 1)), ${d === 2 ? 22 : 26}px)` }}
                  />
                </motion.span>
              )}
              <motion.span
                style={{ opacity: skeletonO, width: skeletonW }}
                className="absolute top-1/2 left-1/2 h-[11%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--grid-line-major)]"
              />
              {counts && (
                <span
                  className={`absolute right-5 bottom-4 ${bountyTags?.length ? '' : 'left-5'}`}
                  style={bountyTags?.length ? { left: 'calc(22px * min(var(--inv, 1), 4) + 8px)' } : undefined}
                >
                  <PartsStrip n={n} height={d === 2 ? 8 : 16} gap={3} />
                </span>
              )}
              {showLive && (
                <>
                  <span
                    aria-hidden
                    className="pointer-events-none absolute z-[1]"
                    style={{ top: 24, right: 10, transformOrigin: '100% 0', transform: 'scale(min(var(--inv, 1), 5))' }}
                  >
                    <ActivityDot quiet={quiet} />
                  </span>
                  {live && <FarBar live={live} quiet={quiet} opacity={lod.liveBar[Math.min(d, 2)]} />}
                </>
              )}
            </div>
          </div>
        )}
      </motion.div>
      {!leaf && !planned && <span aria-hidden className="folder-tab" />}
      </div>

      {lock && (
        <>
          <LockTape lock={lock} radius={leaf ? '6px' : '14px'} base={leaf ? 3.5 : 5} />
          {behind !== undefined && behind > 0 && (
            <span
              aria-hidden
              className="pointer-events-none absolute bottom-0 left-0 z-30 origin-bottom-left"
              style={{ transform: 'translateY(52%) scale(min(var(--inv, 1), 12))' }}
            >
              <BehindMainTag behind={behind} quiet={behindQuiet} />
            </span>
          )}
        </>
      )}

      {busy && <Beacon busy={busy} radius={radius} leaf={leaf} />}

      {!leaf && bountyTags?.length ? (
        <span
          className="pointer-events-none absolute bottom-0 left-0 z-10"
          style={{
            transform:
              'translate(calc(4px * min(var(--inv, 1), 4)), calc(-4px * min(var(--inv, 1), 4))) scale(min(var(--inv, 1), 4))',
            transformOrigin: '0% 100%',
          }}
        >
          <BountyBadge tags={bountyTags} boxTitle={n.title} />
        </span>
      ) : null}

      {ruleCount > 0 && onOpenRules && (
        <motion.span
          style={leaf ? { opacity: lod.leafLabel } : undefined}
          className={
            leaf
              ? 'pointer-events-none absolute inset-y-0 right-[3px] z-10 flex items-center'
              : 'pointer-events-none absolute top-0 right-0 z-10 origin-top-right'
          }
        >
          <span
            className="pointer-events-none inline-block"
            style={
              leaf
                ? { transform: 'scale(min(var(--inv, 1), 4))', transformOrigin: '100% 50%' }
                : { transform: 'translate(6px, -6px) scale(min(var(--inv, 1), 4))', transformOrigin: '100% 0%' }
            }
          >
            <RuleCountBadge count={ruleCount} boxTitle={n.title} onOpen={() => onOpenRules(b.id)} />
          </span>
        </motion.span>
      )}

      {goal && (
        <span
          aria-hidden
          data-goal-tag={goal}
          className={`pointer-events-none absolute top-0 left-1/2 z-30 rounded-[7px] px-2 py-[5px] font-dot text-[11px] leading-none font-black tracking-[0.08em] whitespace-nowrap uppercase shadow-[inset_0_-3px_0_rgb(18_38_58/0.22)] ${GOAL_TAG[goal].colour}`}
          style={{ transform: 'translate(-50%, -50%) scale(min(var(--inv, 1), 12))' }}
        >
          {GOAL_TAG[goal].text}
        </span>
      )}

      {ping > 0 && !reduce && (
        <motion.span
          key={ping}
          aria-hidden
          className={`pointer-events-none absolute inset-0 ${radius}`}
          style={{ boxShadow: '0 0 0 calc(2px * min(var(--inv), 6)) var(--hue)' }}
          initial={{ opacity: 0.9, scale: 1 }}
          animate={{ opacity: 0, scale: 1.04 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        />
      )}

      {b.hasChildren && !leaf && (
        <button
          data-no-pan
          aria-label={expanded ? `Collapse ${n.title}` : `Expand ${n.title}`}
          aria-expanded={expanded}
          title={expanded ? 'Collapse' : 'Expand'}
          onClick={() => {
            audio.click()
            onToggle(b.id)
          }}
          className="absolute -bottom-3 left-1/2 z-10 origin-top before:absolute before:-inset-2 before:content-['']"
          style={{ transform: 'translateX(-50%) scale(min(var(--inv), 4))' }}
        >
          <span className="press flex h-7 items-center gap-1 rounded-[6px] border border-border bg-card pr-1 pl-2 text-[11px] font-bold shadow-[0_2px_0_var(--plastic-edge)]">
            {!expanded && <span className="tabular-nums">{n.children!.length}</span>}
            <span className="grid size-5 place-items-center rounded-[5px] bg-[var(--hue)] shadow-[inset_0_-2px_0_rgb(18_38_58/0.22)]">
              <ChevronDown className={`size-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
            </span>
          </span>
        </button>
      )}
    </motion.div>
  )
})

const GOAL_TAG = {
  direct: { text: 'Changes', says: 'This goal changes it', colour: 'bg-primary text-primary-foreground' },
  ripple: { text: 'At risk', says: 'This goal could break it', colour: 'bg-[var(--warning)] text-[#3a2600]' },
}

/**
 * Someone is working here or below. Held at a readable screen size at any zoom:
 * a slow halo while the agent reports, a still amber clock when it has gone quiet.
 */
function Beacon({ busy, radius, leaf }: { busy: Worker[]; radius: string; leaf: boolean }) {
  const live = busy.some((w) => !w.stale)
  const people = [...new Map(busy.map((w) => [w.who, w])).values()]
  return (
    <>
      {live && <span aria-hidden className={`work-halo pointer-events-none absolute inset-0 ${radius}`} />}
      <span
        aria-hidden
        className="pointer-events-none absolute z-10 flex items-center gap-1 rounded-full border border-border bg-card p-0.5 shadow-[0_2px_0_var(--plastic-edge)]"
        style={{ right: 0, top: 0, transformOrigin: '100% 0', transform: `translate(${leaf ? '0, 0' : '6px, -6px'}) scale(min(var(--inv), 4))` }}
      >
        {people.map((w) => (
          <span key={w.who} className={`flex items-center gap-0.5 rounded-full ${w.stale ? 'bg-[var(--warning)] pr-1 text-[#3a2600]' : ''}`}>
            <Avatar who={w.who} size={leaf ? 12 : 18} />
            {w.stale && <Clock className="size-3" />}
          </span>
        ))}
      </span>
    </>
  )
}

const FIELD =
  'min-h-11 w-full rounded-[6px] border border-border bg-card px-2.5 text-xs select-text'

/** Edit a box (or the map's idea on the root), add a child, or delete a box. Everyone has the same rights. */
function BoxEditor({
  root,
  node,
  onEdit,
  onIdea,
  onDelete,
  onAdd,
}: {
  root: MapNode
  node: MapNode
  onEdit: (id: string, patch: { title?: string; note?: string; x?: number; y?: number; status?: ServerStatus }) => void
  onIdea: (text: string) => void
  onDelete: (id: string) => void
  onAdd: (parent: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const isRoot = node.id === 'root'
  const key = 'press inline-flex min-h-11 items-center rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary'

  if (isRoot) {
    return (
      <form
        className="mt-4 border-t border-border pt-3"
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          onIdea(String(fd.get('idea') ?? '').trim())
        }}
      >
        <label htmlFor="map-idea" className="text-xs font-medium text-muted-foreground">
          Idea
        </label>
        <textarea
          id="map-idea"
          name="idea"
          rows={4}
          defaultValue={root.note ?? ''}
          placeholder="Say the whole app, as messy as you like."
          className={`mt-1 ${FIELD} py-2`}
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button className={key}>Save idea</button>
        </div>
      </form>
    )
  }

  return (
    <div className="mt-4 border-t border-border pt-3">
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={key} onClick={() => onAdd(node.id)}>
          Add inside
        </button>
        <button type="button" className={key} aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
          Edit
        </button>
        <button
          type="button"
          className={key}
          onClick={() => {
            if (window.confirm(`Delete "${node.title}" and everything inside it?`)) onDelete(node.id)
          }}
        >
          Delete
        </button>
      </div>
      {editing && (
        <form
          className="mt-2 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            const title = String(fd.get('title') ?? '').trim()
            const x = Number(fd.get('x'))
            const y = Number(fd.get('y'))
            onEdit(node.id, {
              title: title || node.title,
              note: String(fd.get('note') ?? ''),
              status: String(fd.get('status') ?? statusFromState(node.state)) as ServerStatus,
              ...(Number.isFinite(x) ? { x } : {}),
              ...(Number.isFinite(y) ? { y } : {}),
            })
          }}
        >
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Title
            <input name="title" defaultValue={node.title} aria-label="Box title" className={FIELD} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Note
            <textarea name="note" rows={3} defaultValue={node.note ?? ''} placeholder="How it should work." aria-label="Box note" className={`${FIELD} py-2`} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            State
            <select name="status" defaultValue={statusFromState(node.state)} aria-label="Box state" className={FIELD}>
              <option value="ghost">Planned</option>
              <option value="building">Being built</option>
              <option value="solid">Built</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              X
              <input name="x" type="number" defaultValue={node.x ?? 0} aria-label="Box X position" className={FIELD} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Y
              <input name="y" type="number" defaultValue={node.y ?? 0} aria-label="Box Y position" className={FIELD} />
            </label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button className={key}>Save</button>
          </div>
        </form>
      )}
    </div>
  )
}

/** What anyone looking can do with this box: same rights for everyone. */
function BoxActions({
  root,
  node,
  who,
  behind,
  links,
  slice,
  open,
  linking,
  onClaim,
  onRelease,
  onDone,
  onFlag,
  onShow,
  onLinkStart,
  onTrace,
  lock,
  owner,
  branch,
}: {
  root: MapNode
  node: MapNode
  who: string
  behind: number
  links: [string, string][]
  slice: string[]
  open: boolean
  linking: boolean
  onClaim: (id: string) => void
  onRelease: (id: string) => void
  onDone: (id: string) => void
  onFlag: (id: string, text: string) => void
  onShow: (id: string) => void
  onLinkStart: () => void
  onTrace: () => void
  lock?: LockState
  owner?: string
  branch?: string
}) {
  const [copied, setCopied] = useState(false)
  const [flag, setFlag] = useState<string | null>(null)
  const copy = async () => {
    const warning = copyWarningFor(lockOf(lock), node.title, owner, branch)
    const ok = await copyText(boxPrompt(root, links, node.id, { behind }), {
      title: 'Copy box prompt',
      ...(warning ? { warning } : {}),
    })
    if (!ok) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }
  const connected = links
    .filter((l) => l.includes(node.id))
    .map(([a, b]) => (a === node.id ? b : a))
    .filter((id) => !!find(root, id))
  const mine = node.claim?.who === who
  const key = 'press inline-flex min-h-11 items-center rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary'
  return (
    <div className="mt-4 border-t border-border pt-3">
      <div className="flex flex-wrap gap-1.5">
        <button className="press flex min-h-11 items-center gap-1.5 rounded-[6px] bg-foreground px-3.5 py-2 text-xs font-medium text-white" onClick={copy}>
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy prompt'}</span>
        </button>
        {open && !node.owner && canClaim(root, node.id) && (
          <button className={key} onClick={() => onClaim(node.id)}>
            Claim
          </button>
        )}
        {mine && (
          <button className={key} onClick={() => onDone(node.id)}>
            Done
          </button>
        )}
        {node.claim && (
          <button className={key} onClick={() => onRelease(node.id)}>
            Release
          </button>
        )}
        <button className={key} aria-expanded={flag !== null} onClick={() => setFlag(flag === null ? '' : null)}>
          Flag
        </button>
        {node.id !== 'root' && (
          <>
            <button className={key} aria-pressed={linking} onClick={onLinkStart}>
              {linking ? 'Cancel link' : 'Link'}
            </button>
            <button className={key} aria-pressed={!!node.demo} onClick={onTrace}>
              {node.demo ? 'Untrace' : 'Trace'}
            </button>
          </>
        )}
      </div>
      {slice.includes(node.id) && (
        <p className="mt-2 text-xs text-muted-foreground">
          Slice step {slice.indexOf(node.id) + 1} of {slice.length}
        </p>
      )}
      {flag !== null && (
        <form
          className="mt-2 flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault()
            if (!flag.trim()) return
            onFlag(node.id, flag.trim())
            setFlag(null)
          }}
        >
          <input autoFocus aria-label="What needs attention?" placeholder="What needs attention?" value={flag} onChange={(e) => setFlag(e.target.value)} className="min-h-11 min-w-0 flex-1 rounded-[6px] border border-border px-3 text-xs select-text" />
          <button className={key}>Send</button>
        </form>
      )}
      {connected.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Connects to{' '}
          {connected.map((id) => (
            <button key={id} className="press mr-1 inline-flex min-h-11 items-center underline underline-offset-2 hover:text-foreground" onClick={() => onShow(id)}>
              {find(root, id)?.title}
            </button>
          ))}
        </p>
      )}
    </div>
  )
}

function IconTile({ name, size, root }: { name?: string; size: number; root?: boolean }) {
  const Icon = name ? ICONS[name] : undefined
  if (!Icon) return null
  return (
    <span
      className={`grid shrink-0 place-items-center ${root ? 'bg-foreground text-white' : 'text-foreground'}`}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        background: root ? undefined : 'var(--hue)',
        boxShadow: 'inset 0 -3px 0 rgb(18 38 58 / 0.22)',
      }}
    >
      <Icon style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={2} />
    </span>
  )
}

function Avatar({ who, size }: { who?: string; size: number }) {
  const p = who ? personOf(who) : undefined
  return (
    <span
      title={who ?? 'Unclaimed'}
      className={`grid shrink-0 place-items-center rounded-full font-semibold ${p ? '' : 'border border-dashed border-[var(--line)]'}`}
      style={{ width: size, height: size, fontSize: size * 0.46, color: p?.text, background: p?.color, boxShadow: p ? '0 0 0 2px white' : undefined }}
    >
      {p ? p.initial : ''}
    </span>
  )
}

/** One segment per part: built solid, being built half-tone, planned grey. Real data, not decoration. */
function PartsStrip({ n, height, gap }: { n: MapNode; height: number; gap: number }) {
  const parts: MapNode[] = []
  const walk = (m: MapNode) => (m.children?.length ? m.children.forEach(walk) : parts.push(m))
  walk(n)
  return (
    <span className="flex w-full" style={{ gap }}>
      {parts.map((p) => (
        <span
          key={p.id}
          className="flex-1 transition-[background] duration-500 ease-out"
          style={{
            height,
            background:
              p.state === 'built'
                ? 'var(--hue)'
                : p.state === 'building'
                  ? 'color-mix(in oklab, var(--hue) 42%, white)'
                  : 'var(--grid-line-major)',
          }}
        />
      ))}
    </span>
  )
}

function FullFace({
  n,
  depth,
  counts,
  liveBox,
  bounty,
  traits,
}: {
  n: MapNode
  depth: number
  counts: { all: number; built: number } | null
  liveBox?: ServerBox
  /** Leave room in the bottom-left corner for the prize badge. */
  bounty?: boolean
  /** Plain level or Sealed tag, shown in the footer. */
  traits?: React.ReactNode
}) {
  const planned = n.state === 'planned'
  const hasLiveCard = !!liveBox && (!!liveBox.live || liveBox.quiet === true)
  if (depth === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col p-11">
        <div className="flex items-center gap-6">
          <IconTile name={n.icon} size={84} root />
          <span className={TITLE[0]}>{n.title}</span>
        </div>
        <span className="mt-6 line-clamp-3 max-w-[44ch] text-[26px] leading-[1.42] tracking-[-0.008em] text-muted-foreground">{n.note}</span>
        <div className="mt-auto flex items-center gap-6 pt-6">
          <span className="flex-1" style={{ ['--hue' as string]: 'var(--foreground)' }}>
            <PartsStrip n={n} height={10} gap={3} />
          </span>
          {counts && (
            <span className="text-[22px] text-muted-foreground tabular-nums">
              {counts.built} of {counts.all} parts built
            </span>
          )}
        </div>
      </div>
    )
  }
  if (depth === 1) {
    return (
      <div className="flex min-h-0 flex-1 flex-col p-9">
        <div className="flex items-center gap-5">
          <IconTile name={n.icon} size={64} />
          <span className={`${TITLE[1]} ${planned ? 'text-muted-foreground' : ''}`}>{n.title}</span>
        </div>
        <span className="mt-5 line-clamp-3 text-[22px] leading-[1.42] tracking-[-0.006em] text-muted-foreground">{n.note}</span>
        <div className="mt-auto flex items-center gap-4 pt-5 text-[19px] text-muted-foreground">
          <Avatar who={n.owner} size={32} />
          <span className="truncate">{n.owner ?? 'Unclaimed'}</span>
          {traits && <span className="shrink-0">{traits}</span>}
          <span className="ml-auto w-[38%]">
            <PartsStrip n={n} height={8} gap={3} />
          </span>
          {counts && (
            <span className="tabular-nums">
              {counts.built}/{counts.all}
            </span>
          )}
        </div>
      </div>
    )
  }
  return (
    <div
      className="flex min-h-0 flex-1 flex-col px-3.5 pt-3 pb-3"
      style={bounty ? { paddingLeft: 'calc(22px * min(var(--inv, 1), 4) + 8px)' } : undefined}
    >
      <div className="flex items-center gap-2">
        <IconTile name={n.icon} size={24} />
        <span className={`${TITLE[2]} truncate ${planned ? 'text-muted-foreground' : ''}`}>{n.title}</span>
      </div>
      {hasLiveCard && liveBox && (
        <NearLiveCard
          live={liveBox.live}
          quiet={liveBox.quiet === true}
          who={liveBox.live?.who || liveBox.owner || liveBox.by}
          lastSignal={liveBox.lastSignal}
        />
      )}
      {/* While an agent is reporting, the two status lines own the face; showing the note too would clip it. */}
      {!hasLiveCard && (
        <span className="mt-1.5 line-clamp-3 text-[12px] leading-[1.42] text-muted-foreground">{n.note}</span>
      )}
      <div className="mt-auto flex items-center gap-2 pt-2 text-[11px] text-muted-foreground">
        <Avatar who={n.owner} size={16} />
        <span className="truncate">{n.owner ?? 'Unclaimed'}</span>
        {traits && <span className="shrink-0">{traits}</span>}
        <span className="ml-auto w-[42%]">
          <PartsStrip n={n} height={4} gap={2} />
        </span>
      </div>
    </div>
  )
}

function StateMark({ state }: { state: MapNode['state'] }) {
  if (state === 'built') return <span className="mark size-2 shrink-0 rounded-full bg-success" title="Built" />
  if (state === 'building') return <span className="mark size-2 shrink-0 rounded-full border-[1.5px] border-primary" title="Being built" />
  return <span className="mark size-2 shrink-0 rounded-full border border-dashed border-muted-foreground" title="Planned" />
}

function ClaimStrip({ claim, quiet }: { claim: NonNullable<MapNode['claim']>; quiet?: boolean }) {
  const stale = !!claim.silentFor || !!quiet
  const text = quiet
    ? `Quiet · ${claim.who}`
    : claim.silentFor
      ? `No report ${claim.silentFor}m · ${claim.who}`
      : `${claim.who}${claim.agent ? ` · ${claim.agent}` : ''}`
  return (
    <div className={`flex shrink-0 items-center justify-between gap-2 px-3 py-1 text-[11px] font-medium ${stale ? `stripes text-[#3a2600] ${!quiet && claim.silentFor! >= 20 ? 'breathe' : ''}` : 'bg-destructive text-white'}`}>
      <span className="flex items-center gap-1.5 truncate">
        {stale ? <Clock className="size-3" /> : <User className="size-3" />}
        {text}
      </span>
      {claim.minutes !== undefined && <span className="tabular-nums">{claim.minutes}m</span>}
    </div>
  )
}

function DetailPanel({
  node,
  path,
  sbox,
  hosPath,
  rubric,
  level,
  onTraits,
  behaviorsSlot,
  onClose,
  onHandoffClear,
  children,
}: {
  node: MapNode
  path: MapNode[]
  sbox?: ServerBox
  /** The box path `hos` expects (parent/child slugs). */
  hosPath?: string
  /** Categories from the rubric for the category picker. */
  rubric?: readonly { name: string; weight: number }[]
  /** Counted level for this box (0 when never leveled). */
  level?: number
  /** Send one traits change from the detail panel. */
  onTraits?: (patch: TraitPatch) => Promise<boolean>
  /** The box's owned and mentioned behaviors section. */
  behaviorsSlot?: React.ReactNode
  onClose: () => void
  onHandoffClear: (id: string) => void
  children: React.ReactNode
}) {
  const panelRef = useRef<HTMLElement>(null)
  // Opening (or switching) the detail panel should move focus into it.
  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true })
  }, [node.id])
  const reduce = useReducedMotion()
  const counts = node.children?.length ? leafCount(node) : null
  const traitText = sbox ? boxFaceText(sbox, level) : null
  return (
    <motion.aside
      ref={panelRef}
      data-no-pan
      tabIndex={-1}
      aria-label={`${node.title} details`}
      {...panelMotion(reduce)}
      className="material pointer-events-auto min-h-0 w-full overflow-auto rounded-[14px] p-5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">{path.slice(0, -1).map((p) => p.title).join(' / ') || 'Top level'}</p>
          <h2 className="mt-1 font-dot text-[24px] leading-tight font-black tracking-[0.02em] uppercase">{node.title}</h2>
        </div>
        <button aria-label="Close details" onClick={onClose} className="press -mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
      {node.note && <p className="mt-3 leading-relaxed text-muted-foreground">{node.note}</p>}
      {node.claim && (
        <div className={`mt-4 overflow-hidden rounded-lg ${node.claim.silentFor ? 'border border-[var(--warning)]' : 'border border-destructive'}`}>
          <ClaimStrip claim={node.claim} />
          <p className="px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            {node.claim.silentFor
              ? `Claimed by ${node.claim.who}; their agent hasn't reported for ${node.claim.silentFor} minutes. The claim is released at 30, ${30 - node.claim.silentFor} minutes from now.`
              : `Claimed by ${node.claim.who}. Their agent is working on this box. Others should stay out until it's done.`}
          </p>
        </div>
      )}
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
        <dt className="text-muted-foreground">Person</dt>
        <dd>{node.owner ?? 'Unclaimed'}</dd>
        <dt className="text-muted-foreground">State</dt>
        <dd className="flex items-center gap-1.5">
          <StateMark state={node.state} />
          {{ built: 'Built', building: 'Being built', planned: 'Planned' }[node.state]}
        </dd>
        {counts && (
          <>
            <dt className="text-muted-foreground">Parts</dt>
            <dd className="tabular-nums">
              {counts.built} of {counts.all} built
            </dd>
          </>
        )}
        {node.demo && (
          <>
            <dt className="text-muted-foreground">Demo</dt>
            <dd>On the demo path</dd>
          </>
        )}
        {traitText?.level && (
          <>
            <dt className="text-muted-foreground">Level</dt>
            <dd>{traitText.level}</dd>
          </>
        )}
        {traitText?.sealed && (
          <>
            <dt className="text-muted-foreground">Sealed</dt>
            <dd>Behaviors passed</dd>
          </>
        )}
      </dl>
      {sbox && node.id !== 'root' && onTraits && (
        <TraitsSection key={`traits-${node.id}`} box={sbox} rubric={rubric} onTraits={onTraits} />
      )}
      <LiveDetail box={sbox} />
      <HandoffSection box={sbox} hosPath={hosPath} claimed={!!node.claim} onClear={onHandoffClear} />
      {behaviorsSlot}
      {children}
    </motion.aside>
  )
}

const HELP_ROWS: [string, string][] = [
  ['Drag', 'Pan the map'],
  ['Two-finger scroll', 'Pan the map'],
  ['Wheel or pinch', 'Zoom at the pointer'],
  ['Shift + wheel', 'Pan sideways'],
  ['Click a box', 'Open its details'],
  ['Double-click a box', 'Dive into it and its children'],
  ['Enter', 'Dive into the focused box'],
  ['Space', 'Open the focused box'],
  ['+ / −', 'Zoom in / out'],
  ['F', 'Fit the whole map'],
  ['Esc', 'Close the top panel, then climb one level'],
  ['D', 'Dev and demo tools'],
  ['?', 'Open this help'],
]

function HelpPanel({
  onClose,
  canDemo,
  demoOn,
  onToggleDemo,
}: {
  onClose: () => void
  canDemo: boolean
  demoOn: boolean
  onToggleDemo: () => void
}) {
  const reduce = useReducedMotion()
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeRef.current?.focus()
  }, [])
  return (
    <div data-no-pan className="pointer-events-none absolute inset-0 z-30 grid place-items-center p-4">
      <motion.section
        role="dialog"
        aria-modal="false"
        aria-labelledby="help-title"
        {...panelMotion(reduce)}
        className="material pointer-events-auto max-h-[calc(100%-2rem)] w-[min(380px,100%)] overflow-auto rounded-[14px] p-5 text-sm"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="help-title" className="font-dot text-lg font-black tracking-[0.02em] uppercase">Shortcuts and gestures</h2>
          <button ref={closeRef} aria-label="Close help" onClick={onClose} className="press grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground">
            <X className="size-4" />
          </button>
        </div>
        <dl className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-xs">
          {HELP_ROWS.map(([key, text]) => (
            <div key={key} className="contents">
              <dt>
                <kbd className="inline-block rounded-[5px] border border-border bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-foreground">{key}</kbd>
              </dt>
              <dd className="text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
          <span className="font-medium text-foreground">Behaviors</span> in the top bar opens the app's rules as notes: hover a pill to peek, click it to fly to the box, click a dashed pill to create a missing box, or select lines and press Copy prompt.
        </p>
        {canDemo && (
          <div className="mt-4 border-t border-border pt-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">Demo moment</span> shows this same map frozen at a busy hour on fake data, so every feature is in use at once. Nothing there is saved; Exit demo returns to your real map.
            </p>
            <div className="mt-2">
              <button
                type="button"
                data-testid="help-demo"
                onClick={onToggleDemo}
                className="press inline-flex min-h-11 items-center gap-1.5 rounded-[6px] bg-foreground px-3 py-2 text-xs font-medium text-white hover:bg-foreground/90"
              >
                <Sparkles className="size-3.5 shrink-0" aria-hidden />
                {demoOn ? 'Exit demo' : 'Try the Demo moment'}
              </button>
            </div>
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <a href="#/demo" className="press inline-flex min-h-11 items-center rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary">
            Open the demo guide
          </a>
          <a href="#/playgrounds/behaviors-pills" className="press inline-flex min-h-11 items-center rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary">
            Try the Behaviors playground
          </a>
          <a href="#/live" className="press inline-flex min-h-11 items-center rounded-[6px] bg-foreground px-3 py-2 text-xs font-medium text-white hover:bg-foreground/90">
            Play the live hackathon
          </a>
        </div>
      </motion.section>
    </div>
  )
}
