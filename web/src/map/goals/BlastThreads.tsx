// Threads from the shown goal's card to its direct boxes, and a dashed amber ring on
// its ripple boxes. Rings are drawn over the map; threads run behind the boxes, so a
// thread never covers a box it is only passing.

import { useAnimationFrame, type MotionValue } from 'motion/react'
import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { LaidNode } from '../layout'
import { threadPath, type TouchKind } from './goalsView'

/** Space between a box and its ring, in screen pixels at any zoom. */
const PAD = 5

export default function BlastThreads({
  goalId,
  marks,
  laid,
  viewport,
  under,
  x,
  y,
  s,
}: {
  goalId: string
  marks: { id: string; kind: TouchKind }[]
  laid: Map<string, LaidNode>
  viewport: React.RefObject<HTMLDivElement | null>
  /** An element inside the moving map, before the boxes. */
  under: HTMLElement | null
  x: MotionValue<number>
  y: MotionValue<number>
  s: MotionValue<number>
}) {
  const svg = useRef<SVGSVGElement>(null)
  const lines = useRef<SVGGElement>(null)
  /** The bit of thread inside the rail, from the card to the rail's edge, drawn over it. */
  const tail = useRef<SVGPathElement>(null)
  /** What the last frame was drawn from; nothing is written while it stays the same. */
  const drawn = useRef('')

  // Pan, zoom, box springs and the rail's own scrolling all move an end of a thread,
  // so the few attributes are simply rewritten each frame while threads are showing.
  const draw = () => {
    const root = viewport.current
    const el = svg.current
    if (!root || !el) return
    const card = root.querySelector(`[data-goal-card="${CSS.escape(goalId)}"]`)
    const origin = root.getBoundingClientRect()
    // With the rail folded away there is no card: the rings stay, the threads go.
    let from: { x: number; y: number } | null = null
    let stub = ''
    if (card) {
      const c = card.getBoundingClientRect()
      // A card scrolled out of the rail keeps its thread at the rail's edge.
      const area = card.closest('[data-goals-scroll]')?.getBoundingClientRect()
      const mid = c.top + c.height / 2
      const edge = card.closest('[data-goals-rail]')?.getBoundingClientRect().right ?? c.right
      from = { x: edge - origin.left, y: (area ? Math.min(area.bottom, Math.max(area.top, mid)) : mid) - origin.top }
      stub = `M${Math.round(c.right - origin.left)} ${Math.round(from.y)}H${Math.round(from.x)}`
    }
    const k = s.get()
    const ox = x.get()
    const oy = y.get()
    const boxes = marks.map((m) => {
      const b = laid.get(m.id)
      return b ? [m.id, m.kind, b.x, b.y, b.w, b.h] : [m.id]
    })
    const state = JSON.stringify([stub, from, k, ox, oy, boxes])
    if (state === drawn.current) return
    drawn.current = state
    tail.current?.setAttribute('d', stub)
    // The threads sit inside the moving map but are worked out in screen pixels.
    lines.current?.setAttribute('transform', `scale(${1 / k}) translate(${-ox} ${-oy})`)
    const onScreen = (b: LaidNode) => ({
      left: ox + (b.x - b.w / 2) * k - PAD,
      top: oy + b.y * k - PAD,
      right: ox + (b.x + b.w / 2) * k + PAD,
      bottom: oy + (b.y + b.h) * k + PAD,
    })
    const all = [...laid].map(([id, b]) => [id, onScreen(b)] as const)
    for (const g of el.querySelectorAll<SVGGElement>('g[data-mark]')) {
      const b = laid.get(g.dataset.mark!)
      if (!b) continue
      const rect = onScreen(b)
      const radius = (b.depth >= 3 ? 6 : 14) * k + PAD
      for (const ring of g.querySelectorAll('rect')) {
        ring.setAttribute('x', String(rect.left))
        ring.setAttribute('y', String(rect.top))
        ring.setAttribute('width', String(rect.right - rect.left))
        ring.setAttribute('height', String(rect.bottom - rect.top))
        ring.setAttribute('rx', String(radius))
      }
    }
    for (const g of lines.current?.querySelectorAll<SVGGElement>('g[data-line]') ?? []) {
      const id = g.dataset.line!
      const b = laid.get(id)
      g.style.display = from && b ? '' : 'none'
      const hidden = svg.current?.querySelector<SVGElement>(`g[data-mark="${CSS.escape(id)}"] circle`)
      if (hidden && !(from && b)) hidden.style.display = 'none'
      if (!from || !b) continue
      const { d, end } = threadPath(from, onScreen(b), all.filter(([other]) => other !== id).map(([, o]) => o))
      for (const path of g.querySelectorAll('path')) path.setAttribute('d', d)
      const dot = svg.current?.querySelector<SVGElement>(`g[data-mark="${CSS.escape(id)}"] circle`)
      if (dot) dot.style.display = ''
      dot?.setAttribute('cx', String(end.x))
      dot?.setAttribute('cy', String(end.y))
    }
  }
  // A React render may have swapped elements, so it always redraws.
  useLayoutEffect(() => {
    drawn.current = ''
    draw()
  })
  useAnimationFrame(draw)

  // Each line sits on a wider white one, so it stays readable where it crosses a busy map.
  return (
    <>
      {marks.some((m) => m.kind === 'direct') && (
        <svg aria-hidden className="pointer-events-none absolute inset-0 z-[21] h-full w-full overflow-hidden">
          <path ref={tail} stroke="var(--spec-1)" strokeWidth={2.5} />
        </svg>
      )}
      {under &&
        createPortal(
          <svg aria-hidden data-testid="goal-lines" className="pointer-events-none absolute top-0 left-0 overflow-visible" width={1} height={1} fill="none">
            <g ref={lines}>
              {marks
                .filter((m) => m.kind === 'direct')
                .map((m) => (
                  // Keyed by goal too, so switching goals draws the line in again.
                  <g key={`${goalId}:${m.id}`} data-line={m.id} stroke="var(--spec-1)">
                    <path className="thread-in" pathLength={1} stroke="var(--flash)" strokeWidth={6} strokeLinecap="round" />
                    <path className="thread-in" pathLength={1} strokeWidth={2.5} strokeLinecap="round" />
                  </g>
                ))}
            </g>
          </svg>,
          under,
        )}
      <svg ref={svg} aria-hidden data-testid="goal-threads" className="pointer-events-none absolute inset-0 z-[5] h-full w-full overflow-hidden" fill="none">
        {marks.map((m) => (
          <g key={m.id} data-mark={m.id} data-kind={m.kind}>
            <rect stroke="var(--flash)" strokeWidth={5.5} />
            <rect stroke={m.kind === 'direct' ? 'var(--spec-1)' : 'var(--warning)'} strokeWidth={2.5} strokeDasharray={m.kind === 'direct' ? undefined : '7 5'} />
            {m.kind === 'direct' && <circle r={4.5} fill="var(--spec-1)" stroke="var(--flash)" strokeWidth={2} style={{ display: 'none' }} />}
          </g>
        ))}
      </svg>
    </>
  )
}
