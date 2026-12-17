import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useTransform, type MotionValue } from 'motion/react'
import { ChevronDown, Clock, Lock, Maximize, Minus, Pause, Play, Plus, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useCamera } from './camera'
import { PEOPLE, type MapNode } from './data'
import { ICONS } from './icons'
import { layoutTree, type LaidNode } from './layout'
import { SIM_LENGTH, SIM_SPEED, reversePath, step, type Happening } from './sim'

/** World width of a box at each depth (matches layout SIZE). */
const W = [900, 600, 224, 200]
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

/** Seconds a pulse takes to climb one line. */
const HOP = 0.38

interface Pulse {
  key: number
  /** Edge ids from the part up to the app, child first. */
  chain: string[]
  hue: string
}

export function TreeMap({ root: initial }: { root: MapNode }) {
  // The tree is live: the simulation (later, real reports) rewrites it.
  const [root, setRoot] = useState(initial)
  const all = useMemo(() => collect(root), [root])
  const byId = useMemo(() => new Map(all.map((n) => [n.id, n])), [all])
  const [expanded, setExpanded] = useState(() => new Set(all.filter((n) => n.children?.length).map((n) => n.id)))
  const [selected, setSelected] = useState<string | null>(null)
  const { nodes, edges, bounds } = useMemo(() => layoutTree(root, expanded), [root, expanded])
  const laid = useMemo(() => new Map(nodes.map((b) => [b.id, b])), [nodes])

  const viewport = useRef<HTMLDivElement>(null)
  const { x, y, s, frame, zoomAt } = useCamera(viewport, bounds)
  const inv = useTransform(s, (k) => 1 / k)
  const reduce = useReducedMotion()

  const title0 = useTransform(s, (k) => smooth(W[0] * k, 30, 58))
  const title1 = useTransform(s, (k) => smooth(W[1] * k, 30, 58))
  const title2 = useTransform(s, (k) => smooth(W[2] * k, 30, 58))
  const leafLabel = useTransform(s, (k) => smooth(W[3] * k, 82, 116))
  const leafShape = useTransform(s, (k) => smooth(W[3] * k, 10, 26))
  const lod = useMemo<Lod>(
    () => ({ title: [title0, title1, title2], leafLabel, leafShape }),
    [title0, title1, title2, leafLabel, leafShape],
  )

  // Re-render only when a box mounts or unmounts, not every frame.
  const bucket = (k: number) => [0, 1, 2, 3].map((d) => (shownAt(d, k) ? 1 : 0)).join()
  const [zoomKey, setZoomKey] = useState(() => bucket(s.get()))
  const [pct, setPct] = useState(50)
  useMotionValueEvent(s, 'change', (k) => {
    const b = bucket(k)
    if (b !== zoomKey) setZoomKey(b)
    const p = Math.round(k * 100)
    if (p !== pct) setPct(p)
  })
  const shown = useMemo(() => zoomKey.split(',').map((v) => v === '1'), [zoomKey])

  // Near/far face per depth. Switching is a short timed fade, not tied to the
  // zoom, so a card can never rest half-way between faces. Hysteresis stops flicker.
  const NEAR_IN = [185, 185, 195]
  const NEAR_OUT = [160, 160, 170]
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
    setPct(Math.round(k * 100))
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

  const fitAll = useCallback((instant = false) => frame(bounds, { maxScale: 1, instant }), [bounds, frame])
  const first = useRef(true)
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false
      fitAll(true)
    }
  }, [fitAll])

  const focus = useCallback(
    (id: string) => {
      setSelected(id)
      frame(subtreeBounds(id), { maxScale: 1 })
    },
    [frame, subtreeBounds],
  )

  const toggle = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea')) return
      const el = viewport.current
      if (!el) return
      if (e.key === 'Escape') setSelected(null)
      if (e.key === 'f' || e.key === 'F') fitAll()
      if (e.key === '=' || e.key === '+') zoomAt(1.4, el.clientWidth / 2, el.clientHeight / 2, true)
      if (e.key === '-') zoomAt(1 / 1.4, el.clientWidth / 2, el.clientHeight / 2, true)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [fitAll, zoomAt])

  const path = useMemo(() => {
    const out: MapNode[] = []
    let cur = selected ? laid.get(selected) : undefined
    while (cur) {
      out.unshift(cur.node)
      cur = cur.parentId ? laid.get(cur.parentId) : undefined
    }
    return out.length ? out : [root]
  }, [laid, root, selected])

  // ---- Living map: a scripted hour of team activity -------------------------
  const [running, setRunning] = useState(false)
  const [minute, setMinute] = useState(0)
  const [feed, setFeed] = useState<Happening[]>([])
  const [pulses, setPulses] = useState<Pulse[]>([])
  const [pings, setPings] = useState<Map<string, number>>(() => new Map())
  const live = useRef({ root, minute, laid })
  live.current = { root, minute, laid }
  const serial = useRef(0)
  const timers = useRef<number[]>([])

  const sendPulse = useCallback((partId: string) => {
    const { laid } = live.current
    const chain: string[] = []
    let cur = laid.get(partId)
    while (cur?.parentId) {
      chain.push(`${cur.parentId}>${cur.id}`)
      cur = laid.get(cur.parentId)
    }
    if (!chain.length) return
    const key = ++serial.current
    const hue = laid.get(partId)?.node.hue ?? '#15171c'
    setPulses((p) => [...p, { key, chain, hue }])
    // Each card the pulse reaches answers with a brief ring.
    chain.forEach((edge, i) => {
      const parent = edge.split('>')[0]
      timers.current.push(
        window.setTimeout(() => setPings((m) => new Map(m).set(parent, ++serial.current)), (i + 1) * HOP * 1000),
      )
    })
    timers.current.push(window.setTimeout(() => setPulses((p) => p.filter((x) => x.key !== key)), (chain.length * HOP + 0.4) * 1000))
  }, [])

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      const m = live.current.minute + 1
      if (m > SIM_LENGTH) {
        setRunning(false)
        return
      }
      const res = step(live.current.root, m)
      live.current.root = res.tree
      live.current.minute = m
      setRoot(res.tree)
      setMinute(m)
      if (res.said.length) setFeed((f) => [...res.said.map((h) => ({ ...h, id: ++serial.current })).reverse(), ...f].slice(0, 4))
      res.built.forEach((id) => (reduce ? null : sendPulse(id)))
    }, 1000 / SIM_SPEED)
    return () => window.clearInterval(id)
  }, [running, reduce, sendPulse])

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const resetSim = () => {
    setRunning(false)
    timers.current.forEach(clearTimeout)
    timers.current = []
    setRoot(initial)
    setMinute(0)
    setFeed([])
    setPulses([])
    setPings(new Map())
  }
  const edgeById = useMemo(() => new Map(edges.map((e) => [e.id, e])), [edges])

  const visible = (b: LaidNode) => shown[Math.min(b.depth, 3)]
  const sel = selected ? byId.get(selected) : undefined
  const counts = leafCount(root)

  return (
    <div
      ref={viewport}
      className="canvas relative h-full w-full touch-none overflow-hidden select-none data-[panning]:cursor-grabbing"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSelected(null)
      }}
    >
      <motion.div className="absolute top-0 left-0 origin-top-left" style={{ x, y, scale: s, ['--inv' as string]: inv }}>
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
          {pulses.map((p) =>
            p.chain.map((id, i) => {
              const e = edgeById.get(id)
              if (!e) return null
              return (
                <motion.path
                  key={`${p.key}-${id}`}
                  d={reversePath(e.d)}
                  pathLength={1}
                  fill="none"
                  stroke={p.hue}
                  strokeLinecap="round"
                  strokeDasharray="0.32 1.4"
                  style={{ strokeWidth: 'calc(3.5px * var(--inv))' }}
                  initial={{ strokeDashoffset: 0.32, opacity: 1 }}
                  animate={{ strokeDashoffset: -1 }}
                  transition={{ duration: HOP, delay: i * HOP, ease: [0.45, 0, 0.55, 1] }}
                />
              )
            }),
          )}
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
                onSelect={focus}
                onToggle={toggle}
                reduce={!!reduce}
                pos={parentPos.current}
                delay={intro.current ? b.depth * 0.14 : 0}
                ping={pings.get(b.id) ?? 0}
                near={b.depth < 3 && near[b.depth]}
              />
            ) : null,
          )}
        </AnimatePresence>
      </motion.div>

      {/* Floating top bar: where am I, how do I get out. */}
      <div data-no-pan className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-4">
        <nav className="material pointer-events-auto flex h-11 items-center gap-1 rounded-xl px-2 text-sm">
          <span className="px-2 font-semibold tracking-[-0.01em]">HackathonOS</span>
          <span className="mx-1 h-4 w-px bg-border" />
          {path.map((n, i) => (
            <span key={n.id} className="flex items-center">
              {i > 0 && <span className="px-0.5 text-muted-foreground/60">/</span>}
              <button
                className={`press rounded-md px-2 py-1 ${i === path.length - 1 ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                onClick={() => (n.id === 'root' ? (setSelected(null), fitAll()) : focus(n.id))}
              >
                {n.title}
              </button>
            </span>
          ))}
        </nav>
        <div className="material pointer-events-auto flex h-11 items-center gap-0.5 rounded-xl px-1.5 text-sm">
          <IconButton label="Zoom out (−)" onClick={() => zoomAt(1 / 1.4, viewport.current!.clientWidth / 2, viewport.current!.clientHeight / 2, true)}>
            <Minus />
          </IconButton>
          <span className="w-12 text-center text-muted-foreground tabular-nums">{pct}%</span>
          <IconButton label="Zoom in (+)" onClick={() => zoomAt(1.4, viewport.current!.clientWidth / 2, viewport.current!.clientHeight / 2, true)}>
            <Plus />
          </IconButton>
          <span className="mx-1 h-4 w-px bg-border" />
          <button className="press flex h-8 items-center gap-1.5 rounded-lg px-2.5 font-medium hover:bg-secondary" onClick={() => (setSelected(null), fitAll())}>
            <Maximize className="size-3.5" /> Fit
          </button>
        </div>
        <div className="material pointer-events-auto absolute top-[68px] right-4 flex h-11 items-center gap-2 rounded-xl pr-1.5 pl-3 text-sm">
          <span className="relative h-1 w-24 overflow-hidden rounded-full bg-[#e4e7ec]" aria-hidden>
            <span className="absolute inset-y-0 left-0 rounded-full bg-foreground transition-[width] duration-300 ease-out" style={{ width: `${(minute / SIM_LENGTH) * 100}%` }} />
          </span>
          <span className="w-14 text-muted-foreground tabular-nums">
            {minute === 0 ? 'An hour' : `${minute} min`}
          </span>
          {minute >= SIM_LENGTH ? (
            <button className="press flex h-8 items-center gap-1.5 rounded-lg px-2.5 font-medium hover:bg-secondary" onClick={resetSim}>
              <RotateCcw className="size-3.5" /> Reset
            </button>
          ) : (
            <button
              className="press flex h-8 items-center gap-1.5 rounded-lg bg-foreground px-3 font-medium text-background hover:bg-foreground/85"
              onClick={() => setRunning((r) => !r)}
            >
              {running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
              {running ? 'Pause' : minute ? 'Resume' : 'Simulate'}
            </button>
          )}
        </div>
      </div>

      {/* Legend: what the marks mean, out of the way. */}
      <div data-no-pan className="material absolute bottom-4 left-4 flex items-center gap-4 rounded-xl px-3.5 py-2.5 text-xs text-muted-foreground">
        <span className="tabular-nums">
          <b className="font-semibold text-foreground">{counts.built}</b> of {counts.all} parts built
        </span>
        <Legend swatch={<span className="h-[3px] w-5 rounded bg-foreground" />}>Demo path</Legend>
        <Legend swatch={<span className="size-2.5 rounded-sm bg-destructive" />}>Locked</Legend>
        <Legend swatch={<span className="size-2.5 rounded-sm bg-[repeating-linear-gradient(135deg,var(--warning)_0_3px,#c97c0c_3px_6px)]" />}>No report</Legend>
        <Legend swatch={<span className="size-2.5 rounded-sm border border-dashed border-muted-foreground" />}>Planned</Legend>
      </div>

      {/* What just happened, newest at the bottom. */}
      <div data-no-pan className="pointer-events-none absolute right-4 bottom-4 flex w-[360px] flex-col-reverse gap-2">
        <AnimatePresence initial={false} mode="popLayout">
          {feed.map((h, i) => (
            <motion.div
              key={h.id}
              layout
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: i === 0 ? 1 : i === 1 ? 0.7 : 0.4, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ type: 'spring', bounce: 0, visualDuration: 0.32 }}
              className="material flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] leading-snug"
            >
              <Avatar who={h.who} size={22} />
              <span className="min-w-0 flex-1">{h.text}</span>
              <span
                className={`size-2 shrink-0 rounded-full ${h.tone === 'built' ? 'bg-success' : h.tone === 'claim' ? 'bg-destructive' : h.tone === 'stale' ? 'bg-[var(--warning)]' : 'border border-muted-foreground'}`}
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <AnimatePresence>{sel && <DetailPanel key="panel" node={sel} path={path} onClose={() => setSelected(null)} />}</AnimatePresence>
    </div>
  )
}

function Legend({ swatch, children }: { swatch: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      {swatch}
      {children}
    </span>
  )
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} className="press grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground [&_svg]:size-4">
      {children}
    </button>
  )
}

const TITLE = [
  'text-[60px] leading-[1.02] font-semibold tracking-[-0.034em]',
  'text-[42px] leading-[1.05] font-semibold tracking-[-0.028em]',
  'text-[15px] leading-[1.25] font-semibold tracking-[-0.006em]',
  'text-[13px] leading-[1.2] font-medium',
]
/** Compact titles keep a readable size on screen while the box is small. */
const COMPACT_MAX = [96, 72, 44, 16]

function Box({
  b,
  lod,
  expanded,
  selected,
  onSelect,
  onToggle,
  reduce,
  pos,
  delay,
  ping,
  near,
}: {
  near: boolean
  ping: number
  delay: number
  pos: Map<string, { x: number; y: number; w: number; h: number }>
  b: LaidNode
  lod: Lod
  expanded: boolean
  selected: boolean
  onSelect: (id: string) => void
  onToggle: (id: string) => void
  reduce: boolean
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
  const stale = !!claim?.silentFor
  const planned = n.state === 'planned'
  const counts = !leaf && n.children?.length ? leafCount(n) : null

  const face = (on: boolean): React.CSSProperties => ({
    opacity: on ? 1 : 0,
    transition: `opacity ${reduce ? 120 : 240}ms cubic-bezier(0.2, 0.8, 0.2, 1)`,
  })
  const titleO = leaf ? lod.leafLabel : lod.title[Math.min(d, 2)]
  const skeletonO = useTransform(titleO, (v) => 1 - v)

  const radius = leaf ? 'rounded-lg' : b.depth === 0 ? 'rounded-[34px]' : b.depth === 1 ? 'rounded-[26px]' : 'rounded-[14px]'
  const shell = `group relative block h-full w-full cursor-pointer overflow-hidden text-left transition-[box-shadow,border-color] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring ${
    leaf ? 'rounded-lg' : b.depth === 0 ? 'rounded-[34px]' : b.depth === 1 ? 'rounded-[26px]' : 'rounded-[14px]'
  } ${planned ? 'border border-dashed border-[#b9bfc8] bg-white/70' : 'lift border border-border bg-card'} ${!leaf && !planned ? 'hue-wash' : ''} ${
    claim ? (stale ? 'border-[var(--warning)]' : 'border-destructive') : ''
  } ${selected ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : 'hover:border-[#c3c9d2]'}`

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
      className="absolute top-0 left-0"
      style={{ width: b.w, height: b.h, ['--hue' as string]: n.hue ?? '#5f6673' }}
    >
      <motion.div
        role="button"
        tabIndex={0}
        aria-label={n.title}
        onClick={() => onSelect(b.id)}
        onKeyDown={(e) => e.key === 'Enter' && onSelect(b.id)}
        className={shell}
        style={leaf ? { opacity: lod.leafShape } : undefined}
      >
        {leaf ? (
          <div className="relative flex h-full items-center gap-2 px-3">
            <motion.span
              key={n.state}
              className="grid"
              initial={reduce || n.state !== 'built' ? false : { scale: 0.2 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', bounce: 0.35, visualDuration: 0.4 }}
            >
              <StateMark state={n.state} />
            </motion.span>
            <motion.span style={{ opacity: titleO }} className={`truncate ${TITLE[3]} ${planned ? 'text-muted-foreground' : ''}`}>
              {n.title}
            </motion.span>
            <motion.span style={{ opacity: skeletonO, width: skeletonW }} className="absolute left-[30px] h-[9px] rounded-full bg-[#e4e7ec]" />
          </div>
        ) : (
          <>
            {/* Near: the full face with notes and claim. */}
            <div style={face(near)} className="absolute inset-0 flex flex-col">
              {claim && <ClaimStrip claim={claim} />}
              <FullFace n={b.node} depth={b.depth} counts={counts} />
            </div>

            {/* Far: just the name, held at a readable size, then a skeleton bar. */}
            <div style={face(!near)} className="absolute inset-0 grid place-items-center px-4 text-center">
              {claim && <span className={`absolute inset-x-0 top-0 h-[7%] min-h-1.5 ${stale ? `stripes ${claim.silentFor! >= 20 ? 'breathe' : ''}` : 'bg-destructive'}`} />}
              <motion.span
                style={{ opacity: titleO, fontSize: `min(calc(14px * var(--inv)), ${COMPACT_MAX[d]}px)`, lineHeight: 1.08, color: planned ? undefined : 'color-mix(in oklab, var(--hue) 35%, var(--foreground))' }}
                className={`line-clamp-2 font-semibold tracking-[-0.02em] ${planned ? 'text-muted-foreground' : ''}`}
              >
                {n.title}
              </motion.span>
              <motion.span style={{ opacity: skeletonO, width: skeletonW }} className="absolute h-[11%] rounded-full bg-[#e4e7ec]" />
            </div>
          </>
        )}
      </motion.div>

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
          title={expanded ? 'Collapse' : 'Expand'}
          onClick={() => onToggle(b.id)}
          className="absolute -bottom-3 left-1/2 z-10 origin-top"
          style={{ transform: 'translateX(-50%) scale(min(var(--inv), 4))' }}
        >
          <span className="press flex h-6 items-center gap-1 rounded-full border border-border bg-card px-2 text-[11px] font-medium text-muted-foreground shadow-sm hover:text-foreground">
            {!expanded && <span className="tabular-nums">{n.children!.length}</span>}
            <ChevronDown className={`size-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
          </span>
        </button>
      )}
    </motion.div>
  )
}

function IconTile({ name, size, root }: { name?: string; size: number; root?: boolean }) {
  const Icon = name ? ICONS[name] : undefined
  if (!Icon) return null
  return (
    <span
      className={`grid shrink-0 place-items-center ${root ? 'app-tile text-white' : 'text-[var(--hue)]'}`}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        background: root ? undefined : 'color-mix(in oklab, var(--hue) 13%, white)',
        boxShadow: root ? undefined : 'inset 0 0 0 1px color-mix(in oklab, var(--hue) 22%, transparent)',
      }}
    >
      <Icon style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={2} />
    </span>
  )
}

function Avatar({ who, size }: { who?: string; size: number }) {
  const p = who ? PEOPLE[who] : undefined
  return (
    <span
      title={who ?? 'Unclaimed'}
      className={`grid shrink-0 place-items-center rounded-full font-semibold ${p ? 'text-white' : 'border border-dashed border-[#b9bfc8]'}`}
      style={{ width: size, height: size, fontSize: size * 0.46, background: p?.color, boxShadow: p ? '0 0 0 2px white' : undefined }}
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
          className="flex-1 rounded-full transition-[background] duration-500 ease-out"
          style={{
            height,
            background:
              p.state === 'built'
                ? 'var(--hue)'
                : p.state === 'building'
                  ? 'color-mix(in oklab, var(--hue) 42%, white)'
                  : '#e6e9ee',
          }}
        />
      ))}
    </span>
  )
}

function FullFace({ n, depth, counts }: { n: MapNode; depth: number; counts: { all: number; built: number } | null }) {
  const planned = n.state === 'planned'
  if (depth === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col p-11">
        <div className="flex items-center gap-6">
          <IconTile name={n.icon} size={84} root />
          <span className={TITLE[0]}>{n.title}</span>
        </div>
        <span className="mt-6 line-clamp-3 max-w-[44ch] text-[26px] leading-[1.42] tracking-[-0.008em] text-muted-foreground">{n.note}</span>
        <div className="mt-auto flex items-center gap-6 pt-6">
          <span className="flex -space-x-2">
            {Object.keys(PEOPLE).map((p) => (
              <Avatar key={p} who={p} size={40} />
            ))}
          </span>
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
    <div className="flex min-h-0 flex-1 flex-col px-3.5 pt-3 pb-3">
      <div className="flex items-center gap-2">
        <IconTile name={n.icon} size={24} />
        <span className={`${TITLE[2]} truncate ${planned ? 'text-muted-foreground' : ''}`}>{n.title}</span>
      </div>
      <span className="mt-1.5 line-clamp-3 text-[12px] leading-[1.42] text-muted-foreground">{n.note}</span>
      <div className="mt-auto flex items-center gap-2 pt-2 text-[11px] text-muted-foreground">
        <Avatar who={n.owner} size={16} />
        <span className="truncate">{n.owner ?? 'Unclaimed'}</span>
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

function ClaimStrip({ claim }: { claim: NonNullable<MapNode['claim']> }) {
  const stale = !!claim.silentFor
  return (
    <div className={`flex shrink-0 items-center justify-between gap-2 px-3 py-1 text-[11px] font-medium ${stale ? `stripes text-[#3a2600] ${claim.silentFor! >= 20 ? 'breathe' : ''}` : 'bg-destructive text-white'}`}>
      <span className="flex items-center gap-1.5 truncate">
        {stale ? <Clock className="size-3" /> : <Lock className="size-3" />}
        {stale ? `No report ${claim.silentFor}m · ${claim.who}` : `${claim.who} · ${claim.agent}`}
      </span>
      <span className="tabular-nums">{claim.minutes}m</span>
    </div>
  )
}

function DetailPanel({ node, path, onClose }: { node: MapNode; path: MapNode[]; onClose: () => void }) {
  const reduce = useReducedMotion()
  const counts = node.children?.length ? leafCount(node) : null
  return (
    <motion.aside
      data-no-pan
      initial={{ x: 24, opacity: 0, filter: 'blur(6px)' }}
      animate={{ x: 0, opacity: 1, filter: 'blur(0px)' }}
      exit={{ x: 24, opacity: 0, filter: 'blur(6px)' }}
      transition={reduce ? { duration: 0.15 } : { type: 'spring', bounce: 0, visualDuration: 0.3 }}
      className="material absolute top-[124px] right-4 w-80 rounded-2xl p-5 text-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">{path.slice(0, -1).map((p) => p.title).join(' / ') || 'Top level'}</p>
          <h2 className="mt-1 text-[19px] leading-tight font-semibold tracking-[-0.016em]">{node.title}</h2>
        </div>
        <button aria-label="Close" onClick={onClose} className="press -mt-1 -mr-1 grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
      {node.note && <p className="mt-3 leading-relaxed text-muted-foreground">{node.note}</p>}
      {node.claim && (
        <div className={`mt-4 overflow-hidden rounded-lg ${node.claim.silentFor ? 'border border-[var(--warning)]' : 'border border-destructive'}`}>
          <ClaimStrip claim={node.claim} />
          <p className="px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            {node.claim.silentFor
              ? `${node.claim.who}'s agent hasn't reported for ${node.claim.silentFor} minutes. The claim is released at 30, ${30 - node.claim.silentFor} minutes from now.`
              : `${node.claim.who}'s agent is editing this box. Others should stay out until it's done.`}
          </p>
        </div>
      )}
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
        <dt className="text-muted-foreground">Owner</dt>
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
      </dl>
    </motion.aside>
  )
}
