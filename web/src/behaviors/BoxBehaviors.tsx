// Box-owned behaviors (0.4.0 box-behaviors): each box's detail panel lists
// the behaviors whose home is this box (Rules) first, then behaviors that only
// mention it (Mentioned in), renders the read-only pill view, and opens the
// plain-text editor for New / Edit. Also exports the quiet map cell count.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from 'motion/react'
import { Check, Pencil, Plus, TriangleAlert } from 'lucide-react'
import { renderBehavior } from './parse.ts'
import { BehaviorEditor } from './BehaviorEditor.tsx'
import { BehaviorView } from './BehaviorView.tsx'
import type { BehaviorRecord, BoxRef, GhostTarget, RemovedBoxRef } from './types.ts'

/** Tiny ruled-lines glyph: a notebook margin with three lines. Matches the map's status marks. */
export function RuleGlyph({ className = '' }: { className?: string }): ReactNode {
  return (
    <svg
      viewBox="0 0 14 14"
      aria-hidden
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
    >
      <path d="M3 2v10" opacity="0.65" />
      <path d="M5.5 3.5H12M5.5 7H12M5.5 10.5H9.5" />
    </svg>
  )
}

/** Quiet rule count shown on a box cell only when the box owns rules. */
export function RuleCountBadge({
  count,
  boxTitle,
  onOpen,
  className = '',
}: {
  count: number
  boxTitle: string
  onOpen: () => void
  className?: string
}): ReactNode {
  const noun = count === 1 ? 'rule' : 'rules'
  return (
    <button
      type="button"
      data-no-pan
      data-rule-count={count}
      aria-label={`${boxTitle}: ${count} ${noun}. Open Behaviors.`}
      title={`${count} ${noun} for ${boxTitle}`}
      onClick={(e) => {
        e.stopPropagation()
        onOpen()
      }}
      className={`press pointer-events-auto inline-flex items-center gap-1 rounded-[5px] border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold text-[var(--ink-soft)] shadow-[0_1px_0_var(--plastic-edge)] hover:border-[color-mix(in_srgb,var(--ink-soft)_45%,var(--border))] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--spec-1)] ${className}`}
    >
      <RuleGlyph className="size-3 shrink-0" />
      <span className="tabular-nums">{count}</span>
    </button>
  )
}

type Editing = { mode: 'new' } | { mode: 'edit'; name: string }

export interface BoxBehaviorsSectionProps {
  boxId: string
  boxTitle: string
  /** Behaviors whose home is this box. */
  rules?: readonly BehaviorRecord[]
  /** Behaviors owned by another box (or none) that mention this box. */
  mentioned?: readonly BehaviorRecord[]
  boxes: readonly BoxRef[]
  removedBoxes?: readonly RemovedBoxRef[]
  /** Names of every behavior on the map, so a new name slug never collides. */
  allNames?: readonly string[]
  /** True when this map API can save through PUT /api/behaviors/:name. */
  canEdit?: boolean
  onSave?: (name: string, raw: string) => Promise<BehaviorRecord | void>
  onOpenBox: (boxId: string) => void
  onCreateGhost: (ghost: GhostTarget) => void | Promise<void>
  /** Open the Behaviors panel filtered to this box. */
  onOpenInPanel?: () => void
  /** Changing nonce scrolls here and moves focus (clicking the box's rule count). */
  revealKey?: number
  /** Open the New behavior editor on mount (used by the playground). */
  defaultEditorOpen?: boolean
  /** Prefilled body for a new behavior; defaults to a heading with the box name. */
  newBehaviorTemplate?: string
  className?: string
}

/**
 * Behaviors section for one box: Rules (owned) first, Mentioned in second,
 * New behavior and per-rule Edit with the plain-text editor and live preview.
 */
export function BoxBehaviorsSection({
  boxId,
  boxTitle,
  rules = [],
  mentioned = [],
  boxes,
  removedBoxes,
  allNames,
  canEdit = false,
  onSave,
  onOpenBox,
  onCreateGhost,
  onOpenInPanel,
  revealKey = 0,
  defaultEditorOpen = false,
  newBehaviorTemplate,
  className,
}: BoxBehaviorsSectionProps): ReactNode {
  const reduce = useReducedMotion()
  const rootRef = useRef<HTMLElement>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const savedTimer = useRef<number | undefined>(undefined)
  const [editing, setEditing] = useState<Editing | null>(() => (defaultEditorOpen && canEdit && onSave ? { mode: 'new' } : null))
  const [saved, setSaved] = useState<string | null>(null)
  const [ghostBusy, setGhostBusy] = useState(false)
  const [ghostError, setGhostError] = useState<string | null>(null)

  const existingNames = useMemo<readonly string[]>(() => {
    if (allNames && allNames.length) return allNames
    return [...rules, ...mentioned].map((b) => b.name)
  }, [allNames, rules, mentioned])

  useEffect(
    () => () => {
      if (savedTimer.current !== undefined) window.clearTimeout(savedTimer.current)
    },
    [],
  )

  // Clicking a box cell's rule count reveals this section inside the open panel.
  useEffect(() => {
    if (!revealKey) return
    const el = rootRef.current
    if (!el) return
    el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
    const frame = window.requestAnimationFrame(() => {
      if (el.isConnected) el.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [revealKey, reduce])

  const rememberTrigger = () => {
    const active = typeof document !== 'undefined' ? document.activeElement : null
    triggerRef.current = active instanceof HTMLElement ? active : null
  }

  const openEditor = (next: Editing) => {
    rememberTrigger()
    setSaved(null)
    setGhostError(null)
    setEditing(next)
  }

  const closeEditor = useCallback(() => {
    setEditing(null)
    const target = triggerRef.current
    triggerRef.current = null
    window.requestAnimationFrame(() => {
      if (target && target.isConnected) target.focus({ preventScroll: true })
    })
  }, [])

  const handleSave = async (name: string, raw: string) => {
    if (!onSave) throw new Error('Saving is not available here.')
    await onSave(name, raw)
    triggerRef.current = null
    setEditing(null)
    setSaved(name)
    if (savedTimer.current !== undefined) window.clearTimeout(savedTimer.current)
    savedTimer.current = window.setTimeout(() => {
      savedTimer.current = undefined
      setSaved((cur) => (cur === name ? null : cur))
    }, 2600)
  }

  const handleGhost = useCallback(
    async (ghost: GhostTarget) => {
      if (ghostBusy) return
      setGhostBusy(true)
      setGhostError(null)
      try {
        await onCreateGhost(ghost)
      } catch (e) {
        setGhostError(e instanceof Error && e.message ? e.message : 'Could not create the ghost box.')
      } finally {
        setGhostBusy(false)
      }
    },
    [ghostBusy, onCreateGhost],
  )

  const canWrite = !!(canEdit && onSave)
  const editingRuleName = editing?.mode === 'edit' ? editing.name : null
  const showNewEditor = editing?.mode === 'new' && canWrite
  const editRecord = editingRuleName ? rules.find((r) => r.name === editingRuleName) : undefined

  return (
    <section
      ref={rootRef}
      tabIndex={-1}
      data-testid="box-behaviors"
      aria-label={`Behaviors for ${boxTitle}`}
      className={`mt-4 border-t border-border pt-3 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${className ?? ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <h3 className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
          <RuleGlyph className="size-3.5 shrink-0" />
          Behaviors
        </h3>
        <div className="flex flex-wrap items-center gap-1">
          {onOpenInPanel && (
            <button
              type="button"
              onClick={onOpenInPanel}
              title="Open the Behaviors panel for this box"
              className="press inline-flex min-h-9 items-center rounded-[6px] px-2 text-[11px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Open panel
            </button>
          )}
          {canWrite && !editing && (
            <button
              type="button"
              data-action="new-behavior"
              onClick={() => openEditor({ mode: 'new' })}
              className="press inline-flex min-h-9 items-center gap-1 rounded-[6px] border border-border bg-card px-2.5 text-[11px] font-medium text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Plus className="size-3.5 shrink-0" aria-hidden />
              New behavior
            </button>
          )}
        </div>
      </div>

      {saved && (
        <p
          role="status"
          aria-live="polite"
          data-saved-behavior
          className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[var(--success)]"
        >
          <Check className="size-3.5 shrink-0" aria-hidden />
          Saved
        </p>
      )}

      {ghostError && (
        <p
          role="alert"
          className="mt-2 flex items-start gap-1.5 rounded-[7px] border border-[color-mix(in_srgb,var(--warning)_45%,var(--border))] bg-[color-mix(in_srgb,var(--warning)_9%,var(--card))] px-2.5 py-1.5 text-[11px] leading-relaxed text-foreground"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-[var(--warning)]" aria-hidden />
          <span className="min-w-0 break-words">{ghostError}</span>
        </p>
      )}

      {showNewEditor && (
        <BehaviorEditor
          key="new"
          mode="new"
          boxId={boxId}
          boxTitle={boxTitle}
          initialText={newBehaviorTemplate}
          initialName=""
          existingNames={existingNames}
          boxes={boxes}
          removedBoxes={removedBoxes}
          onSave={handleSave}
          onCancel={closeEditor}
          onOpenBox={onOpenBox}
          onCreateGhost={handleGhost}
        />
      )}

      {rules.length > 0 && (
        <div className="mt-3" data-rules-list>
          <h4 className="text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Rules</h4>
          <div className="mt-1.5 flex flex-col gap-3">
            {rules.map((rule) =>
              editing?.mode === 'edit' && editing.name === rule.name && canWrite ? (
                <BehaviorEditor
                  key={`edit-${rule.name}`}
                  mode="edit"
                  boxId={boxId}
                  boxTitle={boxTitle}
                  initialName={rule.name}
                  initialText={rule.text}
                  existingNames={existingNames}
                  boxes={boxes}
                  removedBoxes={removedBoxes}
                  onSave={handleSave}
                  onCancel={closeEditor}
                  onOpenBox={onOpenBox}
                  onCreateGhost={handleGhost}
                />
              ) : (
                <BehaviorBlock
                  key={rule.name}
                  behavior={rule}
                  boxes={boxes}
                  removedBoxes={removedBoxes}
                  ghostBusy={ghostBusy}
                  onOpenBox={onOpenBox}
                  onCreateGhost={handleGhost}
                  editable={canWrite && !editing}
                  onEdit={() => openEditor({ mode: 'edit', name: rule.name })}
                />
              ),
            )}
          </div>
        </div>
      )}

      {mentioned.length > 0 && (
        <div className="mt-3" data-mentioned-list>
          <h4 className="text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Mentioned in</h4>
          <div className="mt-1.5 flex flex-col gap-3">
            {mentioned.map((behavior) => (
              <BehaviorBlock
                key={behavior.name}
                behavior={behavior}
                boxes={boxes}
                removedBoxes={removedBoxes}
                ghostBusy={ghostBusy}
                onOpenBox={onOpenBox}
                onCreateGhost={handleGhost}
              />
            ))}
          </div>
        </div>
      )}

      {!rules.length && !mentioned.length && !editing && (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          No rules for this box yet.{canWrite ? ' Press New behavior to add one.' : ''}
        </p>
      )}

      {editing?.mode === 'edit' && !editRecord && !rules.length && (
        <p className="mt-2 text-xs text-muted-foreground">That behavior is no longer here.</p>
      )}
    </section>
  )
}

function BehaviorBlock({
  behavior,
  boxes,
  removedBoxes,
  ghostBusy,
  onOpenBox,
  onCreateGhost,
  editable = false,
  onEdit,
}: {
  behavior: BehaviorRecord
  boxes: readonly BoxRef[]
  removedBoxes?: readonly RemovedBoxRef[]
  ghostBusy: boolean
  onOpenBox: (boxId: string) => void
  onCreateGhost: (ghost: GhostTarget) => void | Promise<void>
  editable?: boolean
  onEdit?: () => void
}): ReactNode {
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

  return (
    <div data-behavior-name={behavior.name} className="min-w-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h5 className="font-mono text-[12px] leading-snug font-bold break-words text-foreground">{behavior.title}</h5>
          <p className="font-mono text-[10px] break-all text-muted-foreground">{behavior.name}</p>
        </div>
        {editable && onEdit && (
          <button
            type="button"
            data-action="edit-behavior"
            aria-label={`Edit ${behavior.title}`}
            title={`Edit ${behavior.name}`}
            onClick={onEdit}
            className="press inline-flex min-h-9 shrink-0 items-center gap-1 rounded-[6px] border border-border bg-card px-2 text-[11px] font-medium text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Pencil className="size-3 shrink-0" aria-hidden />
            Edit
          </button>
        )}
      </div>
      <div className="mt-1.5 min-w-0 rounded-[8px] border border-border bg-[var(--paper)] px-3 py-2.5">
        {result.parsed ? (
          <BehaviorView
            parsed={result.parsed}
            label={`${behavior.title} behavior`}
            busy={ghostBusy}
            onOpenBox={(boxId) => onOpenBox(boxId)}
            onCreateGhost={(ghost) => {
              void onCreateGhost(ghost)
            }}
          />
        ) : (
          <p className="text-xs leading-relaxed text-muted-foreground">Could not read this behavior: {result.error}</p>
        )}
      </div>
    </div>
  )
}

export default BoxBehaviorsSection
