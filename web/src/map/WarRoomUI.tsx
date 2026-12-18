// War Room map UI (0.3.0): hazard-tape lock edges, the behind-main tag and
// agent cursors. Calm by default: nothing moves unless an agent changes box.

import { Component, type CSSProperties, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDown } from 'lucide-react'
import type { LockState } from './api'
import { personOf } from './person'
import type { AgentCursorModel } from './warRoom'

/** Screen-space pitch between stacked cursors on one box. */
const CURSOR_ROW = 26
/** Bounded glide: the motion can never run long or loop. */
const GLIDE = { duration: 0.55, ease: [0.16, 1, 0.3, 1] as const }

/**
 * Hazard-tape ring around a claimed box plus a faint colour wash inside it.
 * Thickness and stripe pitch follow `--inv` so the tape stays readable from
 * the whole-map fit down to a leaf dive. Place inside a positioned wrapper.
 */
export function LockTape({
  lock,
  radius = '14px',
  base,
}: {
  lock?: LockState
  radius?: string
  base?: number
}) {
  if (lock !== 'red' && lock !== 'amber') return null
  const vars = {
    '--tape-radius': radius,
    ...(base !== undefined ? { '--tape-base': `${base}px` } : {}),
  } as CSSProperties
  return (
    <>
      <span aria-hidden data-lock={lock} className="lock-wash" style={vars} />
      <span aria-hidden data-lock={lock} className="lock-tape" style={vars} />
    </>
  )
}

/** "Behind main" tag for the viewer's own laptop; fades when the snapshot is quiet. */
export function BehindMainTag({ behind, quiet = false }: { behind: number; quiet?: boolean }) {
  const count = Number.isFinite(behind) && behind > 0 ? Math.floor(behind) : 0
  if (!count) return null
  return (
    <span
      data-testid="behind-main"
      className={`pointer-events-none inline-flex h-[20px] items-center gap-1 rounded-[6px] border border-border bg-card px-1.5 text-[10px] leading-none font-bold whitespace-nowrap text-foreground shadow-[0_1px_0_var(--plastic-edge)] ${quiet ? 'opacity-55' : ''}`}
      title={
        quiet
          ? 'Your laptop snapshot is over 15 minutes old'
          : `Your laptop is ${count} ${count === 1 ? 'commit' : 'commits'} behind origin/main`
      }
    >
      <ArrowDown className="size-3 shrink-0 text-muted-foreground" strokeWidth={2.6} aria-hidden />
      {count} behind main
    </span>
  )
}

function CursorArrow({ color }: { color: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="pointer-events-none absolute top-[-2px] left-[-2px] h-[17px] w-[17px] drop-shadow-[0_1px_1px_rgba(18,38,58,0.3)]"
    >
      <path
        d="M4 2 L20 11.5 L13.1 13.1 L9.6 20 Z"
        fill={color}
        stroke="var(--card)"
        strokeWidth="2.2"
        strokeLinejoin="round"
        paintOrder="stroke"
      />
    </svg>
  )
}

function CursorPills({
  label,
  status,
  quiet,
  color,
  side,
}: {
  label: string
  status?: string
  quiet: boolean
  color: string
  side: boolean
}) {
  const statusText = status || (quiet ? 'Quiet claim' : '')
  return (
    <div className={`flex items-center gap-1 ${side ? 'ml-[11px] -mt-[11px]' : 'ml-[11px] -mt-[3px]'}`}>
      <span
        className="inline-flex h-[22px] max-w-[132px] shrink-0 items-center rounded-[6px] px-1.5 text-[10.5px] leading-none font-bold text-white shadow-[0_0_0_1.5px_var(--card),0_1px_0_1.5px_rgba(18,38,58,0.28)]"
        style={{ background: color }}
      >
        <span className="truncate">{label}</span>
      </span>
      {statusText && (
        <span className="inline-flex h-[22px] max-w-[176px] items-center gap-1 rounded-[6px] border border-border bg-card px-1.5 text-[10.5px] leading-none font-medium text-foreground shadow-[0_1px_0_var(--plastic-edge)]">
          {quiet && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[var(--warning)]" />}
          <span className="truncate">{statusText}</span>
        </span>
      )}
    </div>
  )
}

function CursorRow({ cursor }: { cursor: AgentCursorModel }) {
  const color = personOf(cursor.label).color
  return (
    <>
      <CursorArrow color={color} />
      <CursorPills label={cursor.label} status={cursor.status} quiet={cursor.quiet} color={color} side={cursor.anchor === 'side'} />
    </>
  )
}

function LiveCursors({ cursors, reduce }: { cursors: AgentCursorModel[]; reduce: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none absolute top-0 left-0 z-40">
      <AnimatePresence initial={false}>
        {cursors.map((c) => (
          <motion.div
            key={c.key}
            className="pointer-events-none absolute top-0 left-0"
            initial={false}
            animate={{ x: c.x, y: c.y, opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.15 } }}
            transition={reduce ? { duration: 0 } : GLIDE}
          >
            <div style={{ transform: 'scale(min(var(--inv, 1), 12))', transformOrigin: '0 0' }}>
              <div
                className="relative"
                style={{
                  transform: `translateY(${-c.stack * CURSOR_ROW}px)`,
                  transition: reduce ? 'none' : 'transform 240ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <CursorRow cursor={c} />
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

/** Static labels on the boxes: reduced motion and the fallback if motion fails. */
function StaticCursors({ cursors }: { cursors: AgentCursorModel[] }) {
  return (
    <div aria-hidden className="pointer-events-none absolute top-0 left-0 z-40">
      {cursors.map((c) => (
        <div key={c.key} className="absolute" style={{ left: c.x, top: c.y }}>
          <div style={{ transform: 'scale(min(var(--inv, 1), 12))', transformOrigin: '0 0' }}>
            <div className="relative" style={{ transform: `translateY(${-c.stack * CURSOR_ROW}px)` }}>
              <CursorRow cursor={c} />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

class CursorBoundary extends Component<{ cursors: AgentCursorModel[]; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    // Keep the map calm: static labels on the boxes take over.
  }
  render() {
    return this.state.failed ? <StaticCursors cursors={this.props.cursors} /> : this.props.children
  }
}

/**
 * Agent cursors on the map: one per active agent, anchored to the box it
 * claimed. Cursors glide only when an agent's box changes; reduced motion
 * and a motion error both fall back to static labels on the boxes.
 */
export function AgentCursors({ cursors, reduce = false }: { cursors: AgentCursorModel[]; reduce?: boolean }) {
  if (!cursors.length) return null
  if (reduce) return <StaticCursors cursors={cursors} />
  return (
    <CursorBoundary cursors={cursors}>
      <LiveCursors cursors={cursors} reduce={reduce} />
    </CursorBoundary>
  )
}
