import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useTransform, type MotionValue } from 'motion/react'
import { Check, ChevronDown, Clock, Copy, Lock, Maximize, Minus, Pause, Play, Plus, RotateCcw, X } from 'lucide-react'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { audio } from '@/theme/audio'
import { fx } from '@/theme/fx'
import { grid, mountGrid } from '@/theme/live'
import { settings } from '@/theme/settings'
import { Dev, applySettings } from './Dev'
import { useCamera } from './camera'
import { LINKS, PEOPLE, type MapNode } from './data'
import { ICONS } from './icons'
import { layoutTree, type Bounds, type LaidNode } from './layout'
import { SIM_LENGTH, SIM_SPEED, edit, find, reversePath, step, type Happening } from './sim'
import { boxPrompt, canClaim, loadWho, ownerHeld, saveWho, trail, workers, type Need, type Worker } from './team'
import { CopyDialog, NeedsPanel, WhoSelect, panelMotion } from './TeamUI'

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
  const [expanded, setExpanded] = useState(
    // Parts start folded under their component so the boxes above read large.
    () => new Set(all.filter((n) => n.children?.some((c) => c.children?.length)).map((n) => n.id)),
  )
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
  useMotionValueEvent(s, 'change', (k) => {
    const b = bucket(k)
    if (b !== zoomKey) setZoomKey(b)
  })
  const shown = useMemo(() => zoomKey.split(',').map((v) => v === '1'), [zoomKey])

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
      if ((e.target as HTMLElement).closest('input,textarea,select,dialog')) return
      const el = viewport.current
      if (!el) return
      if (e.key === 'Escape') {
        setSelected(null)
        setNeedsOpen(false)
      }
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

  // ---- Team: who I am, claims, and what needs the owner ----------------------
  const [who, setWho] = useState(loadWho)
  const [needs, setNeeds] = useState<Need[]>([])
  const [needsOpen, setNeedsOpen] = useState(false)
  const needId = useRef(0)
  const busy = useMemo(() => workers(root), [root])
  const stale = useMemo(
    () => (busy.get(root.id) ?? []).filter((w) => w.stale && (who === 'Owner' || w.who === who)),
    [busy, root.id, who],
  )
  const mineNeeds = who === 'Owner' ? needs : needs.filter((n) => n.from === who)
  const addNeed = (box: string, text: string) => setNeeds((all) => [...all, { id: ++needId.current, from: who, box, text }])
  const claimBox = (id: string) => {
    const agent = { Owner: 'opencode', Jeremy: 'claude', Gretzky: 'antigravity' }[who] ?? 'agent'
    setRoot((r) => edit(r, id, (n) => ({ ...n, owner: who, state: 'building', claim: { who, agent, minutes: 0 } })))
    ring(id)
  }
  const releaseBox = (id: string) => setRoot((r) => edit(r, id, (n) => ({ ...n, owner: undefined, claim: undefined })))
  const doneBox = (id: string) => {
    addNeed(id, `finished "${byId.get(id)?.title}". Check it.`)
    setRoot((r) => edit(r, id, (n) => ({ ...n, claim: undefined })))
  }
  const resolveNeed = (id: number, built: boolean) => {
    const need = needs.find((n) => n.id === id)
    const finish = (n: MapNode): MapNode => ({ ...n, state: 'built', children: n.children?.map(finish) })
    if (need && built) setRoot((r) => edit(r, need.box, finish))
    setNeeds((all) => all.filter((n) => n.id !== id))
  }
  // Open whatever hides the box, then fly to it once it is laid out.
  const pending = useRef<string | null>(null)
  const show = (id: string) => {
    setNeedsOpen(false)
    pending.current = id
    setExpanded((prev) => new Set([...prev, ...trail(root, id).slice(0, -1).map((n) => n.id)]))
  }
  useEffect(() => {
    const id = pending.current
    if (!id || !laid.has(id)) return
    pending.current = null
    focus(id)
  })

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
  const ring = useCallback((id: string) => setPings((m) => new Map(m).set(id, ++serial.current)), [])

  const sendPulse = useCallback((partId: string) => {
    const { laid, root } = live.current
    const chain: string[] = []
    // A folded part pulses from the nearest box that is on screen.
    const up = new Map(collect(root).flatMap((n) => (n.children ?? []).map((c) => [c.id, n.id] as const)))
    let from = partId
    while (!laid.has(from) && up.has(from)) from = up.get(from)!
    let cur = laid.get(from)
    while (cur?.parentId) {
      chain.push(`${cur.parentId}>${cur.id}`)
      cur = laid.get(cur.parentId)
    }
    if (!chain.length) return
    const key = ++serial.current
    const hue = laid.get(from)?.node.hue ?? '#12263a'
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
    audio.click()
    setRunning(false)
    timers.current.forEach(clearTimeout)
    timers.current = []
    setRoot(initial)
    setMinute(0)
    setFeed([])
    setPulses([])
    setPings(new Map())
  }
  // ---- Effects: quiet by default, loud only when the whole demo path works ----
  const [dev, setDev] = useState(false)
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
    (id: string | undefined, tone: Happening['tone']) => {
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
  const demoDone = useMemo(() => all.filter((n) => n.demo && !n.children?.length).every((n) => n.state === 'built'), [all])
  const wasDone = useRef(demoDone)
  useEffect(() => {
    if (demoDone && !wasDone.current) celebrate()
    wasDone.current = demoDone
  }, [demoDone, celebrate])
  const seen = useRef(0)
  useEffect(() => {
    const fresh = feed.filter((h) => h.id > seen.current)
    if (!fresh.length) return
    seen.current = Math.max(...fresh.map((h) => h.id))
    for (const h of fresh) burst(h.box, h.tone)
  }, [feed, burst])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea') || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'd' || e.key === 'D') setDev((v) => !v)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const edgeById = useMemo(() => new Map(edges.map((e) => [e.id, e])), [edges])

  const foot = nodes.filter((b) => b.depth === 1)
  const sectionFoot = foot.length && nodes.some((b) => b.depth === 2) ? Math.max(...foot.map((b) => b.y + b.h)) + 60 : null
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
          {/* The owner's line: the app and its sections above, claimable parts below. */}
          {sectionFoot !== null && (
            <line x1={bounds.minX} x2={bounds.maxX} y1={sectionFoot} y2={sectionFoot} stroke="var(--foreground)" strokeOpacity={0.35} strokeDasharray="10 8" vectorEffect="non-scaling-stroke" />
          )}
          {/* Connections between boxes, separate from the tree. Stronger when either end is picked. */}
          {LINKS.map(([a, b]) => {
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
                busy={busy.get(b.id)}
              />
            ) : null,
          )}
        </AnimatePresence>
      </motion.div>

      {dev && (
        <Dev
          key="dev"
          sections={sections.map((n) => ({ id: n.id, title: n.title, colour: colourOf(n) }))}
          onChange={() => setTick(tick + 1)}
          onClose={() => setDev(false)}
          tests={[
            ['Ripple', () => burst('root', 'stale')],
            ['Built', () => burst('tasks', 'built')],
            ['Claim', () => burst('calendar', 'claim')],
            ['Demo done', celebrate],
          ]}
        />
      )}

      {/* Floating top bar: where am I, how do I get out. */}
      <div data-no-pan className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-4">
        <nav className="material pointer-events-auto flex h-11 items-center gap-1 rounded-[6px] px-2 text-sm">
          <span className="px-2 font-dot text-base font-black tracking-[0.14em] uppercase">HackathonOS</span>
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
        <div className="material pointer-events-auto flex h-11 items-center gap-0.5 rounded-[6px] px-1.5 text-sm">
          <IconButton label="Zoom out (−)" onClick={() => zoomAt(1 / 1.4, viewport.current!.clientWidth / 2, viewport.current!.clientHeight / 2, true)}>
            <Minus />
          </IconButton>
          <ZoomReadout s={s} />
          <IconButton label="Zoom in (+)" onClick={() => zoomAt(1.4, viewport.current!.clientWidth / 2, viewport.current!.clientHeight / 2, true)}>
            <Plus />
          </IconButton>
          <span className="mx-1 h-4 w-px bg-border" />
          <button
            className={`press flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 font-medium ${mineNeeds.length + stale.length ? 'bg-foreground text-white' : 'hover:bg-secondary'}`}
            aria-expanded={needsOpen}
            onClick={() => (setSelected(null), setNeedsOpen((v) => !v))}
          >
            Needs you ({mineNeeds.length + stale.length})
          </button>
          <WhoSelect who={who} onChange={(v) => (saveWho(v), setWho(v))} />
          <span className="mx-1 h-4 w-px bg-border" />
          <button className="press flex h-8 items-center rounded-[6px] px-2.5 font-medium hover:bg-secondary" title="Dev panel (D)" onClick={() => setDev((v) => !v)}>
            Tune
          </button>
          <button className="press flex h-8 items-center gap-1.5 rounded-lg px-2.5 font-medium hover:bg-secondary" onClick={() => (setSelected(null), fitAll())}>
            <Maximize className="size-3.5" /> Fit
          </button>
        </div>
        <div className="material pointer-events-auto absolute top-[68px] right-4 flex h-11 items-center gap-2 rounded-[6px] pr-1.5 pl-3 text-sm">
          <span className="relative h-1 w-24 overflow-hidden rounded-full bg-[var(--grid-line-major)]" aria-hidden>
            <span className="absolute inset-y-0 left-0 rounded-full bg-foreground transition-[width] duration-300 ease-out" style={{ width: `${(minute / SIM_LENGTH) * 100}%` }} />
          </span>
          <span className="w-16 whitespace-nowrap text-muted-foreground tabular-nums">
            {minute === 0 ? 'An hour' : `${minute} min`}
          </span>
          {minute >= SIM_LENGTH ? (
            <button className="press flex h-8 items-center gap-1.5 rounded-lg px-2.5 font-medium hover:bg-secondary" onClick={resetSim}>
              <RotateCcw className="size-3.5" /> Reset
            </button>
          ) : (
            <button
              className="press key"
              onClick={() => (audio.click(), setRunning((r) => !r))}
            >
              {running ? 'Pause' : minute ? 'Resume' : 'Simulate'}
              <span className="cap">{running ? <Pause className="size-3.5 fill-current" /> : <Play className="size-3.5 fill-current" />}</span>
            </button>
          )}
        </div>
      </div>

      {/* Legend: what the marks mean, out of the way. */}
      <div data-no-pan className="material absolute bottom-4 left-4 flex items-center gap-4 rounded-[6px] px-3.5 py-2.5 font-mono text-[11px] text-muted-foreground">
        <span className="tabular-nums">
          <b className="font-semibold text-foreground">{counts.built}</b> of {counts.all} parts built
        </span>
        <Legend swatch={<span className="h-[3px] w-5 rounded bg-foreground" />}>Demo path</Legend>
        <Legend swatch={<span className="size-2.5 rounded-sm bg-destructive" />}>Locked</Legend>
        <Legend swatch={<span className="size-2.5 rounded-sm bg-[repeating-linear-gradient(135deg,var(--warning)_0_3px,#ffb65c_3px_6px)]" />}>No report</Legend>
        <Legend swatch={<span className="size-2.5 rounded-sm border border-dashed border-muted-foreground" />}>Planned</Legend>
        <Legend swatch={<span className="size-2.5 rounded-full bg-foreground shadow-[0_0_0_3px_rgb(18_38_58/0.18)]" />}>Working</Legend>
        <Legend swatch={<span className="w-5 border-t-2 border-dotted border-foreground" />}>Connects</Legend>
        <Legend swatch={<span className="w-5 border-t border-dashed border-foreground" />}>Owner's line</Legend>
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
              className="material flex items-center gap-2.5 rounded-[6px] px-3 py-2.5 text-[13px] leading-snug"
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

      <AnimatePresence>
        {sel && !needsOpen && (
          <DetailPanel key="panel" node={sel} path={path} onClose={() => setSelected(null)}>
            <BoxActions
              key={sel.id}
              root={root}
              node={sel}
              who={who}
              onClaim={claimBox}
              onRelease={releaseBox}
              onDone={doneBox}
              onFlag={addNeed}
              onShow={show}
            />
          </DetailPanel>
        )}
        {needsOpen && (
          <NeedsPanel
            key="needs"
            who={who}
            needs={mineNeeds}
            stale={stale}
            title={(id) => find(root, id)?.title ?? 'a box'}
            onShow={show}
            onResolve={resolveNeed}
            onClose={() => setNeedsOpen(false)}
          />
        )}
      </AnimatePresence>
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

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} className="press grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground [&_svg]:size-4">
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
  onToggle,
  reduce,
  pos,
  delay,
  ping,
  near,
  busy,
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
      className="absolute top-0 left-0"
      style={{ width: b.w, height: b.h, ['--hue' as string]: settings.colours[n.id] ?? n.hue ?? '#5d7487' }}
      data-box={b.id}
    >
      <div className={leaf || planned ? 'h-full' : 'fbreath h-full'} style={{ animationDelay: `${-(b.x % 5200) / 1000}s` }}>
      <motion.div
        role="button"
        tabIndex={0}
        aria-label={[n.title, busy?.map((w) => `${w.who} ${w.stale ? `not reporting for ${w.silentFor} minutes` : 'working'}`).join(', ')].filter(Boolean).join(', ')}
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
            <motion.span style={{ opacity: skeletonO, width: skeletonW }} className="absolute left-[30px] h-[9px] rounded-full bg-[var(--grid-line-major)]" />
          </div>
        ) : (
          <div className={`folder-front ${claim ? `ring-[3px] ring-inset ${stale ? 'ring-[var(--warning)]' : 'ring-destructive'}` : ''}`}>
            {/* Near: the full face with notes and claim. */}
            <div style={face(near)} className="absolute inset-0 flex flex-col">
              {claim && <ClaimStrip claim={claim} />}
              <FullFace n={b.node} depth={b.depth} counts={counts} />
            </div>

            {/* Far: just the name, held at a readable size, then a skeleton bar. */}
            <div style={face(!near)} className="absolute inset-0 grid place-items-center px-4 text-center">
              {claim && <span className={`absolute inset-x-0 top-0 h-[7%] min-h-1.5 ${stale ? `stripes ${claim.silentFor! >= 20 ? 'breathe' : ''}` : 'bg-destructive'}`} />}
              <motion.span
                style={{ opacity: titleO, fontSize: `min(calc(14px * var(--inv)), ${COMPACT_MAX[d]}px)`, lineHeight: 1.08 }}
                className={`line-clamp-2 font-dot font-black tracking-[0.02em] uppercase ${planned ? 'text-muted-foreground' : ''}`}
              >
                {n.title}
              </motion.span>
              <motion.span style={{ opacity: skeletonO, width: skeletonW }} className="absolute h-[11%] rounded-full bg-[var(--grid-line-major)]" />
              {counts && (
                <span className="absolute inset-x-5 bottom-4">
                  <PartsStrip n={n} height={d === 2 ? 8 : 16} gap={3} />
                </span>
              )}
            </div>
          </div>
        )}
      </motion.div>
      {!leaf && !planned && <span aria-hidden className="folder-tab" />}
      </div>

      {busy && <Beacon busy={busy} radius={radius} leaf={leaf} />}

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
          onClick={() => {
            audio.click()
            onToggle(b.id)
          }}
          className="absolute -bottom-3 left-1/2 z-10 origin-top"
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

/** What the person looking can do with this box. */
function BoxActions({
  root,
  node,
  who,
  onClaim,
  onRelease,
  onDone,
  onFlag,
  onShow,
}: {
  root: MapNode
  node: MapNode
  who: string
  onClaim: (id: string) => void
  onRelease: (id: string) => void
  onDone: (id: string) => void
  onFlag: (id: string, text: string) => void
  onShow: (id: string) => void
}) {
  const [copied, setCopied] = useState(false)
  const [fallback, setFallback] = useState<string | null>(null)
  const [flag, setFlag] = useState<string | null>(null)
  const copy = async () => {
    const text = boxPrompt(root, LINKS, node.id)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setFallback(text)
    }
  }
  const links = LINKS.filter((l) => l.includes(node.id)).map(([a, b]) => (a === node.id ? b : a))
  const mine = node.claim?.who === who
  const key = 'press rounded-[6px] border border-border bg-card px-2.5 py-1.5 text-xs font-medium hover:bg-secondary'
  return (
    <div className="mt-4 border-t border-border pt-3">
      <div className="flex flex-wrap gap-1.5">
        <button className="press flex items-center gap-1.5 rounded-[6px] bg-foreground px-3 py-1.5 text-xs font-medium text-white" onClick={copy}>
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy prompt'}</span>
        </button>
        {canClaim(root, node.id) && (
          <button className={key} onClick={() => onClaim(node.id)}>
            Claim
          </button>
        )}
        {mine && (
          <button className={key} onClick={() => onDone(node.id)}>
            Done
          </button>
        )}
        {node.claim && (mine || who === 'Owner') && (
          <button className={key} onClick={() => onRelease(node.id)}>
            Release
          </button>
        )}
        <button className={key} aria-expanded={flag !== null} onClick={() => setFlag(flag === null ? '' : null)}>
          Flag
        </button>
      </div>
      {ownerHeld(root, node.id) && <p className="mt-2 text-xs text-muted-foreground">Above the owner's line. Flag it to ask for a change.</p>}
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
          <input autoFocus aria-label="What needs the owner?" placeholder="What needs the owner?" value={flag} onChange={(e) => setFlag(e.target.value)} className="min-w-0 flex-1 rounded-[6px] border border-border px-2 text-xs select-text" />
          <button className={key}>Send</button>
        </form>
      )}
      {links.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Connects to{' '}
          {links.map((id) => (
            <button key={id} className="press mr-1 underline underline-offset-2 hover:text-foreground" onClick={() => onShow(id)}>
              {find(root, id)?.title}
            </button>
          ))}
        </p>
      )}
      {fallback && <CopyDialog text={fallback} onClose={() => setFallback(null)} />}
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
  const p = who ? PEOPLE[who] : undefined
  return (
    <span
      title={who ?? 'Unclaimed'}
      className={`grid shrink-0 place-items-center rounded-full font-semibold ${p ? 'text-white' : 'border border-dashed border-[var(--line)]'}`}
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

function DetailPanel({ node, path, onClose, children }: { node: MapNode; path: MapNode[]; onClose: () => void; children: React.ReactNode }) {
  // Once per box picked: a ref callback would run again on every re-render, and zooming re-renders.
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    void fx.scramble(titleRef.current, node.title, 450)
  }, [node.id, node.title])
  const reduce = useReducedMotion()
  const counts = node.children?.length ? leafCount(node) : null
  return (
    <motion.aside
      data-no-pan
      {...panelMotion(reduce)}
      className="material absolute top-[124px] right-4 z-20 max-h-[calc(100%-140px)] w-80 overflow-auto rounded-[14px] p-5 text-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">{path.slice(0, -1).map((p) => p.title).join(' / ') || 'Top level'}</p>
          <h2 className="mt-1 font-dot text-[24px] leading-tight font-black tracking-[0.02em] uppercase" ref={titleRef} key={node.id}>{node.title}</h2>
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
      {children}
    </motion.aside>
  )
}
