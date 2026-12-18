import { motion, useTransform, type MotionValue } from 'motion/react'
import { Maximize, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useCamera } from '@/map/camera'
import { boundsOfSubtree, climbTarget, diveMaxScale, needsExpandForDive, useDoubleClickDive } from '@/map/dive'
import { productivityApp, type MapNode } from '@/map/data'
import { layoutTree, type LaidNode } from '@/map/layout'
import { find } from '@/map/sim'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Dive into a box and climb back out',
  blurb: 'Double-click any box on the sample tree to frame it and its children, then press Escape to climb one level back out.',
}

const ROOT = productivityApp
/** Room reserved for the small detail card when framing a single-clicked box. */
const PANEL_SPACE = 236
/** Compact title size on screen, and the largest world size it grows to. */
const TITLE_SCREEN = [22, 17, 14, 12]
const TITLE_WORLD = [72, 48, 24, 14]

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const smooth = (v: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function initialExpanded(root: MapNode) {
  const open = new Set<string>()
  if (root.children?.length) open.add(root.id)
  for (const c of root.children ?? []) if (c.children?.length) open.add(c.id)
  return open
}

function StateDot({ state }: { state: MapNode['state'] }) {
  if (state === 'built') return <span className="size-2 shrink-0 rounded-full bg-success" />
  if (state === 'building') return <span className="size-2 shrink-0 rounded-full border-[1.5px] border-primary" />
  return <span className="size-2 shrink-0 rounded-full border border-dashed border-muted-foreground" />
}

function BoxShape({
  b,
  selected,
  leafLabel,
  leafShape,
  onSelect,
  onCancelSelect,
  onDive,
  onFocusBox,
}: {
  b: LaidNode
  selected: boolean
  leafLabel: MotionValue<number>
  leafShape: MotionValue<number>
  onSelect: (id: string) => void
  onCancelSelect: () => void
  onDive: (id: string) => void
  onFocusBox: (id: string) => void
}) {
  const n = b.node
  const d = Math.min(b.depth, 3)
  const leaf = b.depth >= 3
  const planned = n.state === 'planned'
  const label = `${n.title}, ${{ built: 'Built', building: 'Being built', planned: 'Planned' }[n.state]}${n.children?.length ? `, ${n.children.length} parts` : ''}`
  const shell = `group relative block h-full w-full cursor-pointer text-left focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-foreground ${
    leaf
      ? `rounded-[6px] bg-card ${planned ? 'border border-dashed border-[var(--line)]' : 'border border-border shadow-[0_2px_0_var(--plastic-edge)]'}`
      : `folder rounded-[14px] ${planned ? 'folder-planned' : ''}`
  } ${selected ? 'outline-[3px] outline-offset-4 outline-foreground' : ''}`
  const barO = useTransform(leafLabel, (v) => 1 - v)

  return (
    <>
      <motion.div
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={(e) => {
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
        style={leaf ? { opacity: leafShape } : undefined}
      >
        {leaf ? (
          <div className="relative flex h-full items-center gap-2 px-3">
            <StateDot state={n.state} />
            <motion.span style={{ opacity: leafLabel }} className={`truncate font-mono text-[14px] leading-[1.2] font-bold ${planned ? 'text-muted-foreground' : ''}`}>
              {n.title}
            </motion.span>
            <motion.span style={{ opacity: barO }} className="absolute left-[30px] h-[9px] w-3/5 rounded-full bg-[var(--grid-line-major)]" />
          </div>
        ) : (
          <div className={`folder-front flex flex-col items-center justify-center gap-1.5 px-4 text-center ${planned ? 'text-muted-foreground' : ''}`}>
            <span
              className="line-clamp-2 font-dot leading-[1.05] font-black tracking-[0.02em] uppercase"
              style={{ fontSize: `min(calc(${TITLE_SCREEN[d]}px * var(--inv)), ${TITLE_WORLD[d]}px)` }}
            >
              {n.title}
            </span>
            {b.hasChildren && (
              <span className="font-mono text-muted-foreground" style={{ fontSize: 'calc(10px * var(--inv))' }}>
                {n.children!.length} {n.children!.length === 1 ? 'part' : 'parts'}
              </span>
            )}
          </div>
        )}
      </motion.div>
      {!leaf && !planned && <span aria-hidden className="folder-tab" />}
    </>
  )
}

export default function Playground() {
  const [expanded, setExpanded] = useState(() => initialExpanded(ROOT))
  const [selected, setSelected] = useState<string | null>(null)
  const [diveBox, setDiveBox] = useState<string | null>(null)
  const [note, setNote] = useState('Double-click a box to dive in. Single-click opens its details.')
  const { nodes, edges, bounds } = useMemo(() => layoutTree(ROOT, expanded), [expanded])
  const laid = useMemo(() => new Map(nodes.map((b) => [b.id, b])), [nodes])
  const viewport = useRef<HTMLDivElement>(null)
  const { x, y, s, frame, reveal } = useCamera(viewport, bounds)
  const inv = useTransform(s, (k) => 1 / k)
  const leafLabel = useTransform(s, (k) => smooth(270 * k, 82, 116))
  const leafShape = useTransform(s, (k) => smooth(270 * k, 10, 26))

  const fitAll = useCallback(
    (instant = false, right = 0) => {
      frame(bounds, { maxScale: 1, instant, right })
    },
    [bounds, frame],
  )
  const first = useRef(true)
  useLayoutEffect(() => {
    if (!first.current) return
    first.current = false
    fitAll(true, 0)
  }, [fitAll])

  const frameDive = useCallback(
    (id: string) => {
      const r = boundsOfSubtree(nodes, id)
      if (!r) return
      frame(r, { maxScale: diveMaxScale(find(ROOT, id)), right: 0 })
    },
    [frame, nodes],
  )

  const pendingDive = useRef<string | null>(null)
  const dive = useCallback(
    (id: string) => {
      const node = find(ROOT, id)
      if (!node) return
      setSelected(null)
      setDiveBox(id)
      setNote(`Dived into ${node.title}. Press Escape with no panel open to climb.`)
      if (needsExpandForDive(node, expanded)) {
        pendingDive.current = id
        setExpanded((prev) => new Set(prev).add(id))
        return
      }
      frameDive(id)
    },
    [expanded, frameDive],
  )
  useEffect(() => {
    const id = pendingDive.current
    if (!id || !laid.has(id)) return
    pendingDive.current = null
    frameDive(id)
  }, [laid, nodes, frameDive])
  useDoubleClickDive(viewport, dive)

  const selectBox = useCallback(
    (id: string) => {
      const node = find(ROOT, id)
      if (!node) return
      setSelected(id)
      setDiveBox(id)
      setNote(`Opened ${node.title}. Escape closes the panel first, then climbs.`)
      const r = boundsOfSubtree(nodes, id)
      if (r) frame(r, { maxScale: 1, right: PANEL_SPACE })
    },
    [frame, nodes],
  )
  const cancelSelect = useCallback(() => setSelected(null), [])

  const climb = useCallback(() => {
    const next = climbTarget(ROOT, diveBox)
    setDiveBox(next.box)
    if (next.wholeMap) {
      setNote('Climbed back to the whole map.')
      fitAll(false, 0)
      return
    }
    setNote(`Climbed to ${find(ROOT, next.box!)?.title ?? next.box}.`)
    frameDive(next.box!)
  }, [diveBox, fitAll, frameDive])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target?.closest?.('input,textarea,select,dialog')) return
      e.preventDefault()
      if (selected) {
        setSelected(null)
        return
      }
      climb()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [selected, climb])

  const path = useMemo(() => {
    const out: MapNode[] = []
    const at = selected ?? diveBox
    let cur = at ? laid.get(at) : undefined
    while (cur) {
      out.unshift(cur.node)
      cur = cur.parentId ? laid.get(cur.parentId) : undefined
    }
    return out.length ? out : [ROOT]
  }, [diveBox, laid, selected])

  const sel = selected ? find(ROOT, selected) : undefined
  const framed = diveBox ? find(ROOT, diveBox) : undefined

  const ensureVisible = useCallback(
    (id: string) => {
      const b = laid.get(id)
      if (!b) return
      reveal(
        { minX: b.x - b.w / 2, minY: b.y, maxX: b.x + b.w / 2, maxY: b.y + b.h },
        { top: 64, left: 24, bottom: 64, right: (selected ? PANEL_SPACE : 0) + 24 },
      )
    },
    [laid, reveal, selected],
  )

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6 sm:px-6">
        <header>
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Sandbox preview · sample tree</p>
          <h2 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">Dive and climb</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Double-click a box to fly into it and its children. Press Escape with no panel open to climb one level back out.
            Single-click still opens details, and Enter dives on the focused box.
          </p>
        </header>

        <section className="material overflow-hidden rounded-[14px] p-1.5">
          <div
            ref={viewport}
            className="canvas relative h-[min(68vh,600px)] min-h-[420px] w-full touch-none overflow-hidden rounded-[10px] select-none data-[panning]:cursor-grabbing"
            style={PAPER}
          >
            <motion.div className="absolute top-0 left-0 origin-top-left" style={{ x, y, scale: s, ['--inv' as string]: inv }}>
              <svg className="pointer-events-none absolute overflow-visible" style={{ left: 0, top: 0 }} width={1} height={1}>
                {edges.map((e) => (
                  <path
                    key={e.id}
                    d={e.d}
                    fill="none"
                    stroke={laid.get(e.to)?.node.hue ?? 'var(--line)'}
                    strokeOpacity={0.45}
                    strokeWidth={1.5}
                    vectorEffect="non-scaling-stroke"
                    strokeLinecap="round"
                  />
                ))}
              </svg>
              {nodes.map((b) => (
                <div
                  key={b.id}
                  data-box={b.id}
                  className="absolute"
                  style={{ left: b.x - b.w / 2, top: b.y, width: b.w, height: b.h, ['--hue' as string]: b.node.hue ?? '#5d7487' }}
                >
                  <BoxShape
                    b={b}
                    selected={selected === b.id}
                    leafLabel={leafLabel}
                    leafShape={leafShape}
                    onSelect={selectBox}
                    onCancelSelect={cancelSelect}
                    onDive={dive}
                    onFocusBox={ensureVisible}
                  />
                </div>
              ))}
            </motion.div>

            <div data-no-pan className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3">
              <nav aria-label="Map path" className="material pointer-events-auto flex h-10 min-w-0 items-center gap-1 overflow-x-auto rounded-[6px] px-1.5 text-xs">
                {path.map((n, i) => (
                  <span key={n.id} className="flex shrink-0 items-center">
                    {i > 0 && <span className="px-0.5 text-muted-foreground/60">/</span>}
                    <button
                      type="button"
                      className={`press flex h-9 items-center rounded-md px-2 ${i === path.length - 1 ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                      onClick={() => {
                        if (n.id === ROOT.id) {
                          setSelected(null)
                          setDiveBox(null)
                          setNote('Back to the whole map.')
                          fitAll(false, 0)
                        } else selectBox(n.id)
                      }}
                    >
                      {n.title}
                    </button>
                  </span>
                ))}
              </nav>
              <button
                type="button"
                className="material press pointer-events-auto flex h-10 shrink-0 items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium hover:bg-secondary"
                onClick={() => {
                  setSelected(null)
                  setDiveBox(null)
                  setNote('Fit the whole map.')
                  fitAll(false, 0)
                }}
              >
                <Maximize className="size-3.5" aria-hidden /> Fit
              </button>
            </div>

            {sel && (
              <aside
                data-no-pan
                aria-label={`${sel.title} details`}
                className="material absolute top-16 right-3 z-20 w-56 max-w-[calc(100%-1.5rem)] rounded-[14px] p-4 text-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[11px] text-muted-foreground">
                      {path.slice(0, -1).map((p) => p.title).join(' / ') || 'Top level'}
                    </p>
                    <h3 className="mt-1 font-dot text-lg leading-tight font-black tracking-[0.02em] uppercase">{sel.title}</h3>
                  </div>
                  <button
                    type="button"
                    aria-label="Close details"
                    onClick={() => setSelected(null)}
                    className="press -mt-2 -mr-2 grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <StateDot state={sel.state} />
                  {{ built: 'Built', building: 'Being built', planned: 'Planned' }[sel.state]}
                </div>
                {sel.note && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{sel.note}</p>}
                <p className="mt-3 border-t border-border pt-2 text-[11px] leading-relaxed text-muted-foreground">
                  Close this panel with Escape, then press Escape again to climb.
                </p>
              </aside>
            )}

            <div data-no-pan className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-end justify-between gap-2">
              <p className="material pointer-events-auto max-w-md rounded-[8px] px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                <span className="font-semibold text-foreground">Framed: {framed?.title ?? 'Whole map'}.</span> {note}
              </p>
              <p className="material pointer-events-auto hidden rounded-[8px] px-3 py-2 font-mono text-[11px] text-muted-foreground sm:block">
                double-click dive · Enter dive · click details · Esc climb
              </p>
            </div>
          </div>
        </section>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Runs on the sample productivity app from the map code, with no server and no saved changes. Dives frame a box with its children;
          a box with no children stops at a close-up. Climbing frames the parent box, and from the top level it fits the whole map.
        </p>
      </div>
    </div>
  )
}
