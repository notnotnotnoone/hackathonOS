// Behaviors side-module panel (0.4.0 Laws, the Taste Boss).
// Lists every behavior as a note with pills; hover peeks, click flies, ghost pills create
// boxes, and highlight-to-copy produces the prompt with the files behind each part.

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { BookOpen, Check, MousePointer2, RefreshCw, TriangleAlert, X } from 'lucide-react'
import { panelMotion } from '@/map/TeamUI'
import { renderBehavior } from './parse.ts'
import { BehaviorView } from './BehaviorView.tsx'
import type { BehaviorRecord, BoxRef, GhostTarget, RemovedBoxRef } from './types.ts'

export interface BehaviorsPanelProps {
  behaviors: BehaviorRecord[]
  boxes: BoxRef[]
  removedBoxes?: RemovedBoxRef[]
  loading?: boolean
  error?: string | null
  /** Reload behavior files from the server. */
  onRefresh?: () => void
  /** Called when a resolved pill is activated; the map closes this panel, selects and flies to the box. */
  onOpenBox: (boxId: string) => void
  /** Called when a dashed ghost pill is activated; create the ghost box on the map (add op). */
  onCreateGhost: (ghost: GhostTarget) => void | Promise<void>
  onClose: () => void
  /** Behavior name to scroll to and mark when opened from a box's Rules list. */
  focusName?: string | null
  /** Optional override for copying a behavior prompt; defaults to copyText. */
  onCopyPrompt?: (prompt: string) => void | Promise<void>
  className?: string
}

const FLASH_MS = 1800

/**
 * Positioned material panel (consistent with Needs attention / DetailPanel: absolute on
 * the right, top-[132px], data-no-pan, data-map-panel, aria-label="Behaviors").
 * Shows loading, error and empty states, a Refresh action, and one BehaviorView per behavior.
 */
export function BehaviorsPanel({
  behaviors,
  boxes,
  removedBoxes,
  loading = false,
  error = null,
  onRefresh,
  onOpenBox,
  onCreateGhost,
  onClose,
  focusName = null,
  onCopyPrompt,
  className,
}: BehaviorsPanelProps): ReactNode {
  const reduce = useReducedMotion()
  const bodyRef = useRef<HTMLDivElement>(null)
  const sectionRefs = useRef(new Map<string, HTMLElement>())
  const flashTimer = useRef<number | undefined>(undefined)
  const [flashName, setFlashName] = useState<string | null>(null)

  const registerSection = useCallback((name: string, el: HTMLElement | null) => {
    if (el) sectionRefs.current.set(name, el)
    else sectionRefs.current.delete(name)
  }, [])

  useEffect(
    () => () => {
      if (flashTimer.current !== undefined) window.clearTimeout(flashTimer.current)
    },
    [],
  )

  // Scroll the focused behavior to the top of the panel and highlight it for a moment.
  useEffect(() => {
    if (!focusName) {
      setFlashName(null)
      return
    }
    if (flashTimer.current !== undefined) {
      window.clearTimeout(flashTimer.current)
      flashTimer.current = undefined
    }
    setFlashName(focusName)
    let frame = 0
    frame = window.requestAnimationFrame(() => {
      const body = bodyRef.current
      const section = sectionRefs.current.get(focusName)
      if (!body || !section) return
      const bodyRect = body.getBoundingClientRect()
      const secRect = section.getBoundingClientRect()
      const top = body.scrollTop + (secRect.top - bodyRect.top) - 12
      body.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' })
    })
    flashTimer.current = window.setTimeout(() => {
      flashTimer.current = undefined
      setFlashName((cur) => (cur === focusName ? null : cur))
    }, FLASH_MS)
    return () => window.cancelAnimationFrame(frame)
  }, [focusName, behaviors.length, loading, reduce])

  const count = behaviors.length
  const showEmpty = !count && !loading && !error
  const showSkeleton = !count && loading

  return (
    <motion.aside
      data-no-pan
      data-map-panel
      data-testid="behaviors-panel"
      aria-label="Behaviors"
      {...panelMotion(reduce)}
      className={`material absolute top-[132px] right-4 z-20 flex max-h-[calc(100%-220px)] w-[min(540px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[14px] text-sm ${className ?? ''}`}
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="font-dot text-lg leading-none font-black tracking-[0.02em] text-foreground uppercase">Behaviors</h2>
          <span
            data-behaviors-count
            className="inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-border bg-[var(--paper)] px-1.5 font-mono text-[10.5px] font-bold text-muted-foreground tabular-nums"
            title={`${count} ${count === 1 ? 'behavior' : 'behaviors'}`}
          >
            {count}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="Refresh behaviors"
            title="Refresh behaviors"
            disabled={loading || !onRefresh}
            onClick={onRefresh}
            className="press inline-flex min-h-11 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 shrink-0 ${loading ? 'motion-safe:animate-spin' : ''}`} aria-hidden />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            aria-label="Close Behaviors"
            title="Close Behaviors"
            onClick={onClose}
            className="press grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </header>

      <div ref={bodyRef} className="min-h-0 flex-1 overflow-auto overscroll-contain px-4 py-4 sm:px-5">
        {error && (
          <div
            role="alert"
            data-behaviors-error
            className="mb-4 flex flex-wrap items-start gap-2.5 rounded-[8px] border border-[color-mix(in_srgb,var(--warning)_45%,var(--border))] bg-[color-mix(in_srgb,var(--warning)_9%,var(--card))] px-3 py-2.5 text-xs leading-relaxed"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-[var(--warning)]" aria-hidden />
            <p className="min-w-0 flex-1 basis-40 font-medium break-words text-foreground">{error}</p>
            {onRefresh && (
              <button
                type="button"
                disabled={loading}
                onClick={onRefresh}
                className="press inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 py-1.5 text-[11px] font-bold text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className={`size-3.5 ${loading ? 'motion-safe:animate-spin' : ''}`} aria-hidden />
                Refresh
              </button>
            )}
          </div>
        )}

        {showSkeleton && (
          <div role="status" aria-live="polite" aria-busy="true" data-behaviors-loading className="flex flex-col gap-3">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <RefreshCw className="size-3.5 motion-safe:animate-spin" aria-hidden />
              Loading behaviors…
            </p>
            {[0, 1].map((i) => (
              <div key={i} aria-hidden className="rounded-[10px] border border-border bg-[var(--paper)] p-3.5">
                <div className="h-3.5 w-28 rounded-full bg-[var(--grid-line-major)] motion-safe:animate-pulse" />
                <div className="mt-3 space-y-2">
                  <div className="h-2.5 w-11/12 rounded-full bg-[var(--grid-line)] motion-safe:animate-pulse" />
                  <div className="h-2.5 w-8/12 rounded-full bg-[var(--grid-line)] motion-safe:animate-pulse" />
                  <div className="h-2.5 w-10/12 rounded-full bg-[var(--grid-line)] motion-safe:animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        )}

        {showEmpty && (
          <div className="grid place-items-center px-2 py-8 text-center" data-behaviors-empty>
            <span className="grid size-12 place-items-center rounded-[12px] border border-border bg-[var(--paper)] text-muted-foreground">
              <BookOpen className="size-5" aria-hidden />
            </span>
            <h3 className="mt-3 font-dot text-base leading-tight font-black tracking-[0.02em] uppercase">No behaviors yet.</h3>
            <p className="mt-1.5 max-w-[40ch] text-xs leading-relaxed text-muted-foreground">
              Behaviors are one Markdown file each in{' '}
              <code className="rounded-[4px] border border-border bg-[var(--paper)] px-1 py-0.5 font-mono text-[11px] break-all text-foreground">
                .canvas/data/behaviors/
              </code>
              . Add one, then press Refresh.
            </p>
          </div>
        )}

        {count > 0 && (
          <>
            <p className="flex items-center gap-1.5 pb-1 text-[11px] leading-relaxed text-muted-foreground">
              <MousePointer2 className="size-3.5 shrink-0" aria-hidden />
              Select lines, then Copy prompt
            </p>
            <div className="flex flex-col">
              {behaviors.map((behavior) => (
                <div key={behavior.name} className="py-4 first:pt-2 last:pb-1 [&+&]:border-t [&+&]:border-border">
                  <BehaviorSection
                    behavior={behavior}
                    boxes={boxes}
                    removedBoxes={removedBoxes}
                    focused={flashName === behavior.name}
                    register={registerSection}
                    onOpenBox={onOpenBox}
                    onCreateGhost={onCreateGhost}
                    onCopyPrompt={onCopyPrompt}
                  />
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </motion.aside>
  )
}

function BehaviorSection({
  behavior,
  boxes,
  removedBoxes,
  focused,
  register,
  onOpenBox,
  onCreateGhost,
  onCopyPrompt,
}: {
  behavior: BehaviorRecord
  boxes: BoxRef[]
  removedBoxes?: RemovedBoxRef[]
  focused: boolean
  register: (name: string, el: HTMLElement | null) => void
  onOpenBox: (boxId: string) => void
  onCreateGhost: (ghost: GhostTarget) => void | Promise<void>
  onCopyPrompt?: (prompt: string) => void | Promise<void>
}) {
  const headingId = useId()
  const aliveRef = useRef(true)
  const [pendingGhost, setPendingGhost] = useState(false)
  const [status, setStatus] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  const result = useMemo(() => {
    try {
      return {
        parsed: renderBehavior(behavior, boxes, removedBoxes && removedBoxes.length ? { removedBoxes } : undefined),
        error: null as string | null,
      }
    } catch (e) {
      return { parsed: null, error: e instanceof Error && e.message ? e.message : 'Could not read this behavior.' }
    }
  }, [behavior, boxes, removedBoxes])

  const handleGhost = useCallback(
    async (ghost: GhostTarget) => {
      if (pendingGhost) return
      setPendingGhost(true)
      setStatus(null)
      try {
        await onCreateGhost(ghost)
        if (aliveRef.current) setStatus({ tone: 'ok', text: `Created ghost box ${ghost.title} — the pill is now a real box.` })
      } catch (e) {
        if (aliveRef.current) {
          setStatus({ tone: 'error', text: e instanceof Error && e.message ? e.message : 'Could not create the ghost box.' })
        }
      } finally {
        if (aliveRef.current) setPendingGhost(false)
      }
    },
    [onCreateGhost, pendingGhost],
  )

  const sectionClass = `-mx-2 rounded-[10px] px-2 py-1.5 transition-[background-color,box-shadow] duration-300 ${
    focused
      ? 'bg-[color-mix(in_srgb,var(--spec-1)_7%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--spec-1)_45%,transparent)]'
      : ''
  }`

  if (!result.parsed) {
    return (
      <section
        ref={(el) => {
          register(behavior.name, el)
        }}
        data-behavior-name={behavior.name}
        aria-labelledby={headingId}
        className={sectionClass}
      >
        <h3 id={headingId} className="font-dot text-[17px] leading-tight font-black tracking-[0.02em] uppercase">
          {behavior.title}
        </h3>
        <p className="mt-2 rounded-[8px] border border-border bg-[var(--paper)] px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          Could not read this behavior: {result.error}
        </p>
      </section>
    )
  }

  const parsed = result.parsed
  const refs = parsed.refs
  const ghostCount = refs.filter((r) => r.kind === 'ghost').length

  return (
    <section
      ref={(el) => {
        register(behavior.name, el)
      }}
      data-behavior-name={behavior.name}
      aria-labelledby={headingId}
      className={sectionClass}
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <h3 id={headingId} className="font-dot text-[17px] leading-tight font-black tracking-[0.02em] text-foreground uppercase">
          {behavior.title}
        </h3>
        <p className="flex flex-wrap items-center gap-x-1.5 font-mono text-[10.5px] text-muted-foreground">
          <span data-behavior-slug>{behavior.name}</span>
          <span aria-hidden>·</span>
          <span>
            {refs.length} {refs.length === 1 ? 'ref' : 'refs'}
          </span>
          {ghostCount > 0 && (
            <>
              <span aria-hidden>·</span>
              <span className="text-[color-mix(in_srgb,var(--warning)_55%,var(--ink-soft))]">
                {ghostCount} ghost{ghostCount === 1 ? '' : 's'}
              </span>
            </>
          )}
        </p>
      </div>

      <div className="mt-2.5 rounded-[10px] border border-border bg-[var(--paper)] px-3.5 py-3">
        <BehaviorView
          parsed={parsed}
          label={`${behavior.title} behavior`}
          busy={pendingGhost}
          onOpenBox={(boxId) => onOpenBox(boxId)}
          onCreateGhost={(ghost) => {
            void handleGhost(ghost)
          }}
          onCopyPrompt={onCopyPrompt ? (prompt) => onCopyPrompt(prompt) : undefined}
        />
      </div>

      {status && (
        <p
          role={status.tone === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          data-ghost-status={status.tone}
          className={`mt-2 flex items-start gap-1.5 rounded-[7px] border px-2.5 py-1.5 text-[11px] leading-relaxed text-foreground ${
            status.tone === 'ok'
              ? 'border-[color-mix(in_srgb,var(--spec-4)_45%,var(--border))] bg-[color-mix(in_srgb,var(--spec-4)_8%,var(--card))]'
              : 'border-[color-mix(in_srgb,var(--warning)_45%,var(--border))] bg-[color-mix(in_srgb,var(--warning)_9%,var(--card))]'
          }`}
        >
          {status.tone === 'ok' ? (
            <Check className="mt-0.5 size-3.5 shrink-0 text-[var(--success)]" aria-hidden />
          ) : (
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-[var(--warning)]" aria-hidden />
          )}
          <span className="min-w-0 break-words">{status.text}</span>
        </p>
      )}
    </section>
  )
}

export default BehaviorsPanel
