// Behaviors read-only note view (0.4.0 Laws, the Taste Boss).
// Renders one parsed behavior as a note with inline @ pills.

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy } from 'lucide-react'
import type { BehaviorPart, BehaviorSelection, GhostTarget, ParsedBehavior, ParsedLine, ResolvedRef } from './types.ts'
import { buildPrompt, partsForSelection } from './prompt.ts'
import { copyText } from '@/map/copy'

export interface BehaviorViewProps {
  /** Parsed behavior from renderBehavior(). */
  parsed: ParsedBehavior
  /** Fly the map to a resolved pill's box (click / Enter / Space). */
  onOpenBox: (boxId: string, ref: ResolvedRef) => void
  /** Create a ghost box for a dashed pill (click / Enter / Space). */
  onCreateGhost: (ghost: GhostTarget, ref: ResolvedRef) => void
  /**
   * Called after the user highlights text and presses the floating Copy prompt button.
   * When omitted, copies the prompt with copyText(prompt, { title: 'Copy behavior prompt' }).
   */
  onCopyPrompt?: (prompt: string, selection: BehaviorSelection) => void | Promise<void>
  /** Disable pill actions while a ghost create is in flight. */
  busy?: boolean
  /** Optional accessible label override for the behavior note. */
  label?: string
}

interface Rect {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

interface PeekState {
  ref: ResolvedRef
  rect: Rect
}

interface SelectionState {
  behavior: BehaviorSelection
  rect: Rect
}

type CopyState = 'idle' | 'busy' | 'copied' | 'failed'

const toRect = (r: DOMRect): Rect => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height })

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi))

/** False when the selection rect has been scrolled completely outside a clipping ancestor (the panel body). */
function visibleInsideScroll(rect: Rect, el: HTMLElement): boolean {
  let left = rect.left
  let top = rect.top
  let right = rect.right
  let bottom = rect.bottom
  let node = el.parentElement
  while (node) {
    const style = window.getComputedStyle(node)
    if (/(auto|scroll|hidden|clip)/.test(`${style.overflowX} ${style.overflowY}`)) {
      const box = node.getBoundingClientRect()
      left = Math.max(left, box.left)
      top = Math.max(top, box.top)
      right = Math.min(right, box.right)
      bottom = Math.min(bottom, box.bottom)
    }
    node = node.parentElement
  }
  return right > left && bottom > top
}

function statusOf(status: BehaviorPart['status'] | undefined): { label: string; dot: string } {
  if (status === 'solid') return { label: 'Built', dot: 'size-2 shrink-0 rounded-full bg-success' }
  if (status === 'building') return { label: 'Being built', dot: 'size-2 shrink-0 rounded-full border-[1.5px] border-primary' }
  return { label: 'Planned', dot: 'size-2 shrink-0 rounded-full border border-dashed border-muted-foreground' }
}

function keywordClass(role: ParsedLine['role']): string {
  if (role === 'on') return 'bv-kw bv-kw-on'
  if (role === 'if') return 'bv-kw bv-kw-if'
  return 'bv-kw bv-kw-muted'
}

/** One inline @ reference. A span with role=button, never a native button, so text selection can cross it. */
function Pill({
  refItem,
  part,
  busy,
  peekOpen,
  describedBy,
  register,
  onHoverStart,
  onHoverEnd,
  onFocusStart,
  onFocusEnd,
  onActivate,
  selectionInside,
}: {
  refItem: ResolvedRef
  part?: BehaviorPart
  busy: boolean
  peekOpen: boolean
  describedBy?: string
  register: (id: string, el: HTMLSpanElement | null) => void
  onHoverStart: (ref: ResolvedRef) => void
  onHoverEnd: (id: string) => void
  onFocusStart: (ref: ResolvedRef) => void
  onFocusEnd: (id: string) => void
  onActivate: (ref: ResolvedRef) => void
  selectionInside: () => boolean
}) {
  const skipClick = useRef(false)
  const ghost = refItem.kind === 'ghost'
  const disabled = ghost && (busy || !refItem.ghost)
  const boxTitle = part?.title ?? refItem.boxName
  const ghostTitle = refItem.ghost?.title ?? refItem.boxName
  const aria = ghost
    ? refItem.warning
      ? `${refItem.raw}: box was removed. Create ghost box ${ghostTitle}`
      : `${refItem.raw}: not on the map yet. Create ghost box ${ghostTitle}`
    : `${refItem.raw}: open box ${boxTitle}${refItem.ambiguous ? ` (picked ${refItem.ambiguous.pickedPath}, ${refItem.ambiguous.count} matches)` : ''}`
  const tip = ghost
    ? refItem.warning
      ? `${refItem.raw} - removed box; click to create ${ghostTitle} as a ghost`
      : `${refItem.raw} - click to create ${ghostTitle} as a ghost`
    : `${refItem.raw} - click to fly to ${boxTitle}${refItem.ambiguous ? ` (picked ${refItem.ambiguous.pickedPath}, ${refItem.ambiguous.count} matches)` : ''}`

  const tryActivate = () => {
    if (disabled) return
    onActivate(refItem)
  }

  return (
    <span
      ref={(el) => {
        register(refItem.id, el)
      }}
      role="button"
      tabIndex={0}
      className="bv-pill"
      data-pill-kind={ghost ? 'ghost' : 'box'}
      data-pill-name={refItem.boxName}
      data-pill-raw={refItem.raw}
      data-ref-id={refItem.id}
      data-warning={refItem.warning ? 'true' : undefined}
      data-ambiguous={refItem.ambiguous ? 'true' : undefined}
      data-ambiguous-count={refItem.ambiguous ? String(refItem.ambiguous.count) : undefined}
      data-peek-open={peekOpen ? 'true' : undefined}
      aria-label={aria}
      aria-disabled={disabled ? true : undefined}
      aria-describedby={describedBy}
      title={tip}
      onMouseDown={(e) => {
        if (selectionInside()) {
          // Keep the selection instead of collapsing it on mousedown, and swallow the click.
          e.preventDefault()
          skipClick.current = true
        }
        e.stopPropagation()
      }}
      onClick={(e) => {
        e.stopPropagation()
        if (skipClick.current) {
          skipClick.current = false
          return
        }
        if (selectionInside()) return
        tryActivate()
      }}
      onMouseEnter={() => onHoverStart(refItem)}
      onMouseLeave={() => {
        skipClick.current = false
        onHoverEnd(refItem.id)
      }}
      onFocus={() => onFocusStart(refItem)}
      onBlur={() => onFocusEnd(refItem.id)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return
        e.preventDefault()
        e.stopPropagation()
        tryActivate()
      }}
    >
      <span className="bv-pill-at">@</span>
      <span className="bv-pill-name font-bold">{refItem.boxName}</span>
      {refItem.member !== undefined && (
        <>
          <span className="bv-pill-dot">.</span>
          <span className="bv-pill-member">{refItem.member}</span>
        </>
      )}
      {refItem.args !== undefined && <span className="bv-pill-args">({refItem.args})</span>}
    </span>
  )
}

/** Compact peek card: rendered in a body portal so panel overflow and transforms never clip it. */
function PeekCard({
  peek,
  part,
  parentLabel,
  busy,
  id,
}: {
  peek: PeekState
  part?: BehaviorPart
  parentLabel: string | null
  busy: boolean
  id: string
}) {
  const elRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number }>(() => ({
    left: clamp(peek.rect.left, 8, window.innerWidth - 296),
    top: Math.min(peek.rect.bottom + 8, window.innerHeight - 160),
  }))

  useLayoutEffect(() => {
    const el = elRef.current
    if (!el) return
    const gap = 8
    const w = el.offsetWidth
    const h = el.offsetHeight
    const vw = window.innerWidth
    const vh = window.innerHeight
    const r = peek.rect
    const left = clamp(r.left + r.width / 2 - w / 2, gap, vw - gap - w)
    let top = r.bottom + gap
    if (top + h > vh - gap) {
      const above = r.top - gap - h
      top = above >= gap ? above : Math.max(gap, vh - gap - h)
    }
    setPos((prev) => (prev.left === left && prev.top === top ? prev : { left, top }))
  }, [peek])

  const refItem = peek.ref
  const ghost = refItem.kind === 'ghost'
  const status = statusOf(part?.status)
  const note = part?.note?.trim()
  const files = part?.files ?? []

  return createPortal(
    <div
      ref={elRef}
      id={id}
      role="tooltip"
      data-behavior-peek
      data-peek-kind={ghost ? 'ghost' : 'box'}
      className="bv-peek pointer-events-none fixed z-[90] w-[min(288px,calc(100vw-1rem))] rounded-[10px] border border-border bg-card p-3 text-left font-mono text-[11px] leading-relaxed text-foreground shadow-[0_2px_0_var(--plastic-edge),0_14px_26px_-14px_var(--shadow-soft)] select-none"
      style={{ left: pos.left, top: pos.top }}
    >
      {ghost ? (
        <>
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 font-sans text-[13px] leading-snug font-bold break-words">{refItem.ghost?.label ?? refItem.boxName}</p>
            <span
              className={`shrink-0 rounded-[5px] border border-dashed px-1.5 py-0.5 text-[10px] font-medium ${
                refItem.warning
                  ? 'border-[var(--warning)] text-[color-mix(in_srgb,var(--warning)_58%,var(--ink))]'
                  : 'border-border text-muted-foreground'
              }`}
            >
              {refItem.warning ? 'Removed' : 'Ghost'}
            </span>
          </div>
          <p className="mt-1.5 text-muted-foreground">
            Not on the map yet{refItem.warning ? ' — this box was removed.' : '.'}
          </p>
          {parentLabel && (
            <p className="mt-1 text-muted-foreground">
              Under <span className="font-medium text-foreground">{parentLabel}</span>
            </p>
          )}
          <p className="mt-2 border-t border-border pt-2 font-medium text-[color-mix(in_srgb,var(--spec-1)_72%,var(--ink))]">
            {busy ? 'Creating this ghost box…' : 'Click to create this box as a ghost'}
          </p>
        </>
      ) : (
        <>
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 font-sans text-[13px] leading-snug font-bold break-words">{part?.title ?? refItem.boxName}</p>
            <span className="inline-flex shrink-0 items-center gap-1.5 pt-0.5 text-[10.5px] font-medium text-muted-foreground">
              <span aria-hidden className={status.dot} />
              {status.label}
            </span>
          </div>
          <p className="mt-0.5 text-[10.5px] break-all text-muted-foreground">{part?.path ?? refItem.boxPath ?? refItem.boxName}</p>
          {refItem.ambiguous && (
            <p
              data-peek-ambiguous
              className="mt-2 inline-block rounded-[5px] bg-[color-mix(in_srgb,var(--spec-1)_9%,var(--card))] px-1.5 py-0.5 text-[10.5px] font-medium text-foreground"
            >
              Picked {refItem.ambiguous.pickedPath}, {refItem.ambiguous.count} matches
            </p>
          )}
          {note && <p className="mt-2 font-sans text-[11.5px] leading-relaxed text-muted-foreground">{note}</p>}
          {files.length > 0 && (
            <div className="mt-2 border-t border-border pt-2">
              <p className="text-[9.5px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Files</p>
              <ul className="mt-1 space-y-0.5">
                {files.slice(0, 4).map((f) => (
                  <li key={f} className="text-[10.5px] break-all text-foreground/80" title={f}>
                    {f}
                  </li>
                ))}
              </ul>
              {files.length > 4 && <p className="mt-0.5 text-[10px] text-muted-foreground">+{files.length - 4} more</p>}
            </div>
          )}
          <p className="mt-2 border-t border-border pt-2 text-[10.5px] text-muted-foreground">Click to fly to this box</p>
        </>
      )}
    </div>,
    document.body,
  )
}

/**
 * Read-only note rendering of one behavior with inline @ pills:
 * - resolved pills peek the box on hover/focus and call onOpenBox on activation;
 * - ghost pills render dashed and call onCreateGhost on activation;
 * - text stays selectable across pills; selecting lines shows a floating "Copy prompt"
 *   button that builds the prompt with buildPrompt() and calls onCopyPrompt (or copyText).
 */
export function BehaviorView({
  parsed,
  onOpenBox,
  onCreateGhost,
  onCopyPrompt,
  busy = false,
  label,
}: BehaviorViewProps): ReactNode {
  const rootRef = useRef<HTMLDivElement>(null)
  const peekId = useId()
  const pillEls = useRef(new Map<string, HTMLSpanElement>())
  const peekTimer = useRef<number | undefined>(undefined)
  const hideTimer = useRef<number | undefined>(undefined)
  const copyTimer = useRef<number | undefined>(undefined)
  const pressRef = useRef(false)
  const selectionSigRef = useRef('')
  const [peek, setPeek] = useState<PeekState | null>(null)
  const [selection, setSelection] = useState<SelectionState | null>(null)
  const [copyState, setCopyState] = useState<CopyState>('idle')

  const partsByBox = useMemo(() => {
    const map = new Map<string, BehaviorPart>()
    for (const p of parsed.parts) {
      if (p.kind === 'box' && p.boxId) map.set(p.boxId, p)
    }
    return map
  }, [parsed.parts])

  const cancelPeekTimers = useCallback(() => {
    if (peekTimer.current !== undefined) {
      window.clearTimeout(peekTimer.current)
      peekTimer.current = undefined
    }
    if (hideTimer.current !== undefined) {
      window.clearTimeout(hideTimer.current)
      hideTimer.current = undefined
    }
  }, [])

  const hidePeekNow = useCallback(() => {
    cancelPeekTimers()
    setPeek(null)
  }, [cancelPeekTimers])

  const schedulePeek = useCallback((refItem: ResolvedRef, delay = 200) => {
    if (hideTimer.current !== undefined) {
      window.clearTimeout(hideTimer.current)
      hideTimer.current = undefined
    }
    setPeek((cur) => (cur && cur.ref.id !== refItem.id ? null : cur))
    if (peekTimer.current !== undefined) window.clearTimeout(peekTimer.current)
    peekTimer.current = window.setTimeout(() => {
      peekTimer.current = undefined
      const el = pillEls.current.get(refItem.id)
      if (!el || !el.isConnected) return
      const r = el.getBoundingClientRect()
      if ((r.width === 0 && r.height === 0) || r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return
      setPeek({ ref: refItem, rect: toRect(r) })
    }, delay)
  }, [])

  const scheduleHidePeek = useCallback((id: string, delay = 100) => {
    if (peekTimer.current !== undefined) {
      window.clearTimeout(peekTimer.current)
      peekTimer.current = undefined
    }
    if (hideTimer.current !== undefined) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => {
      hideTimer.current = undefined
      setPeek((cur) => (cur && cur.ref.id === id ? null : cur))
    }, delay)
  }, [])

  useEffect(() => {
    if (!peek) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      hidePeekNow()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [peek, hidePeekNow])

  useEffect(
    () => () => {
      if (peekTimer.current !== undefined) window.clearTimeout(peekTimer.current)
      if (hideTimer.current !== undefined) window.clearTimeout(hideTimer.current)
      if (copyTimer.current !== undefined) window.clearTimeout(copyTimer.current)
    },
    [],
  )

  const registerPill = useCallback((id: string, el: HTMLSpanElement | null) => {
    if (el) pillEls.current.set(id, el)
    else pillEls.current.delete(id)
  }, [])

  const selectionInside = useCallback(() => {
    const root = rootRef.current
    const sel = window.getSelection()
    if (!root || !sel || sel.isCollapsed || sel.rangeCount === 0) return false
    if (!sel.toString().trim()) return false
    const range = sel.getRangeAt(0)
    return root.contains(range.startContainer) && root.contains(range.endContainer) && root.contains(range.commonAncestorContainer)
  }, [])

  const updateSelection = useCallback(() => {
    const root = rootRef.current
    if (!root) return
    const win = window
    const sel = win.getSelection()
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      setSelection(null)
      return
    }
    const range = sel.getRangeAt(0)
    if (!root.contains(range.startContainer) || !root.contains(range.endContainer) || !root.contains(range.commonAncestorContainer)) {
      setSelection(null)
      return
    }
    const text = sel.toString().replace(/\s+$/, '')
    if (!text) {
      setSelection(null)
      return
    }
    const rows = Array.from(root.querySelectorAll<HTMLElement>('[data-behavior-line]'))
    const lineSet = new Set<number>()
    for (const el of rows) {
      const idx = Number(el.dataset.behaviorLine)
      if (Number.isFinite(idx) && range.intersectsNode(el)) lineSet.add(idx)
    }
    const lineIndexes = Array.from(lineSet).sort((a, b) => a - b)

    let parts: BehaviorPart[] = []
    try {
      parts = partsForSelection({ behavior: parsed.behavior, parsed, selectedText: text, lineIndexes })
    } catch {
      parts = []
    }
    // Refs inside the selected lines whose token text is actually part of the highlight.
    const lineRefs = parsed.lines.filter((l) => lineSet.has(l.index)).flatMap((l) => l.refs)
    const refs = lineRefs.filter((r) => text.includes(r.raw))
    if (!parts.length && refs.length) {
      const seen = new Set<string>()
      for (const r of refs) {
        const key = r.kind === 'box' && r.boxId ? `box:${r.boxId}` : `ghost:${r.boxName.toLowerCase()}`
        if (seen.has(key)) continue
        seen.add(key)
        const part = parsed.parts.find((p) => p.key === key)
        if (part) parts.push(part)
      }
    }

    const rect = toRect(range.getBoundingClientRect())
    const vw = win.innerWidth
    const vh = win.innerHeight
    const offscreen = (rect.width === 0 && rect.height === 0) || rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw
    if (offscreen || !visibleInsideScroll(rect, root)) {
      setSelection(null)
      return
    }
    const sig = `${text}\u0000${lineIndexes.join(',')}`
    if (sig !== selectionSigRef.current) {
      selectionSigRef.current = sig
      setCopyState('idle')
      if (copyTimer.current !== undefined) {
        window.clearTimeout(copyTimer.current)
        copyTimer.current = undefined
      }
    }
    setSelection({ behavior: { text, lineIndexes, parts, refs }, rect })
  }, [parsed])

  // Close the peek on scroll, resize or blur; move the copy chip when the selection scrolls.
  useEffect(() => {
    const onScrollOrResize = () => {
      hidePeekNow()
      if (!pressRef.current) updateSelection()
    }
    const onBlur = () => hidePeekNow()
    window.addEventListener('scroll', onScrollOrResize, true)
    window.addEventListener('resize', onScrollOrResize)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true)
      window.removeEventListener('resize', onScrollOrResize)
      window.removeEventListener('blur', onBlur)
    }
  }, [hidePeekNow, updateSelection])

  useEffect(() => {
    const onSelection = () => {
      if (pressRef.current) return
      updateSelection()
    }
    const onPointerUp = () => {
      // Let the chip's click run before selection changes from a touch tap can hide it.
      window.setTimeout(() => {
        pressRef.current = false
      }, 0)
    }
    const onPointerCancel = () => {
      pressRef.current = false
    }
    document.addEventListener('selectionchange', onSelection)
    document.addEventListener('mouseup', onSelection)
    document.addEventListener('keyup', onSelection)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    updateSelection()
    return () => {
      document.removeEventListener('selectionchange', onSelection)
      document.removeEventListener('mouseup', onSelection)
      document.removeEventListener('keyup', onSelection)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
    }
  }, [updateSelection])

  const activateRef = useCallback(
    (refItem: ResolvedRef) => {
      hidePeekNow()
      if (refItem.kind === 'box') {
        if (refItem.boxId) onOpenBox(refItem.boxId, refItem)
        return
      }
      if (busy || !refItem.ghost) return
      onCreateGhost(refItem.ghost, refItem)
    },
    [busy, hidePeekNow, onOpenBox, onCreateGhost],
  )

  const startCopy = async () => {
    if (!selection || copyState === 'busy') return
    const picked = selection.behavior
    setCopyState('busy')
    try {
      const prompt = buildPrompt({
        behavior: parsed.behavior,
        parsed,
        selectedText: picked.text,
        lineIndexes: picked.lineIndexes,
      })
      if (onCopyPrompt) {
        await onCopyPrompt(prompt, picked)
        setCopyState('copied')
      } else {
        const ok = await copyText(prompt, { title: 'Copy behavior prompt' })
        // false means the CopyDialog fallback opened, so do not claim it was copied.
        setCopyState(ok ? 'copied' : 'idle')
      }
    } catch {
      setCopyState('failed')
    }
    if (copyTimer.current !== undefined) window.clearTimeout(copyTimer.current)
    copyTimer.current = window.setTimeout(() => {
      copyTimer.current = undefined
      setCopyState('idle')
    }, 2000)
  }

  const peekPart = peek && peek.ref.boxId ? partsByBox.get(peek.ref.boxId) : undefined
  const peekParent =
    peek && peek.ref.kind === 'ghost' && peek.ref.ghost?.parent
      ? (partsByBox.get(peek.ref.ghost.parent)?.title ?? (peek.ref.ghost.parent === 'root' ? 'the top level' : peek.ref.ghost.parent))
      : null

  const rows = parsed.lines.map((line) => {
    const blank = line.role === 'blank' || line.text.trim().length === 0
    if (blank) {
      return <div key={line.index} data-behavior-line={line.index} data-role="blank" className="h-[0.8em]" />
    }
    const indentCols = Math.max(line.depth * 2, line.indent.replace(/\t/g, '  ').length)
    const rowStyle: CSSProperties = indentCols > 0 ? { paddingLeft: `${indentCols}ch`, textIndent: `-${indentCols}ch` } : {}
    const kwRole = line.role === 'on' || line.role === 'if' || line.role === 'branch' || line.role === 'return' ? line.role : null
    let keywordDone = kwRole === null
    const content: ReactNode[] = []
    line.spans.forEach((span, i) => {
      if (span.kind === 'text') {
        let text = span.text
        if (!keywordDone) {
          keywordDone = true
          const m = /^(\s*)(ELSE\s+IF|ELSE|ON|IF|RETURN)(?=\b|$)/.exec(text)
          if (m) {
            if (m[1]) content.push(<span key={`t${i}a`}>{m[1]}</span>)
            content.push(
              <span key={`t${i}b`} className={keywordClass(kwRole!)}>
                {m[2]}
              </span>,
            )
            text = text.slice(m[0].length)
          }
        }
        if (text) content.push(<span key={`t${i}`}>{text}</span>)
      } else {
        keywordDone = true
        const refItem = span.ref
        content.push(
          <Pill
            key={`r${i}`}
            refItem={refItem}
            part={refItem.boxId ? partsByBox.get(refItem.boxId) : undefined}
            busy={busy}
            peekOpen={peek?.ref.id === refItem.id}
            describedBy={peek?.ref.id === refItem.id ? peekId : undefined}
            register={registerPill}
            onHoverStart={(r) => schedulePeek(r, 200)}
            onHoverEnd={(id) => scheduleHidePeek(id, 100)}
            onFocusStart={(r) => schedulePeek(r, 160)}
            onFocusEnd={(id) => scheduleHidePeek(id, 80)}
            onActivate={activateRef}
            selectionInside={selectionInside}
          />,
        )
      }
    })
    return (
      <div
        key={line.index}
        data-behavior-line={line.index}
        data-role={line.role}
        data-depth={line.depth}
        style={rowStyle}
        className={`min-h-[1.2em] ${line.role === 'comment' ? 'text-muted-foreground' : ''}`}
      >
        {content}
      </div>
    )
  })

  const chipStyle: CSSProperties | null = selection
    ? {
        position: 'fixed',
        left: clamp(selection.rect.left + selection.rect.width / 2 - 66, 8, window.innerWidth - 140),
        top:
          selection.rect.bottom + 10 + 44 <= window.innerHeight - 8
            ? selection.rect.bottom + 10
            : Math.max(8, selection.rect.top - 10 - 44),
      }
    : null

  return (
    <div
      ref={rootRef}
      data-behavior-view
      role="group"
      aria-label={label ?? `Behavior ${parsed.behavior.title}`}
      className="font-mono text-[13px] leading-[1.7] tracking-normal text-foreground [overflow-wrap:anywhere] [tab-size:2] select-text"
    >
      {rows.length ? rows : <p className="text-muted-foreground">No lines yet.</p>}
      {peek && typeof document !== 'undefined' && (
        <PeekCard peek={peek} part={peekPart} parentLabel={peekParent} busy={busy} id={peekId} />
      )}
      {selection &&
        chipStyle &&
        typeof document !== 'undefined' &&
        createPortal(
          <button
            type="button"
            data-copy-selection
            disabled={copyState === 'busy'}
            onPointerDown={(e) => {
              pressRef.current = true
              e.stopPropagation()
            }}
            onMouseDown={(e) => {
              // Pressing the chip must not clear the text selection.
              e.preventDefault()
              e.stopPropagation()
            }}
            onClick={(e) => {
              e.stopPropagation()
              void startCopy()
            }}
            style={chipStyle}
            className="bv-copy-chip press fixed z-[95] inline-flex min-h-11 items-center gap-1.5 rounded-[6px] border border-foreground bg-foreground px-3.5 text-xs font-bold whitespace-nowrap text-white shadow-[0_2px_0_var(--plastic-edge),0_10px_20px_-10px_var(--shadow-soft)] hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--spec-2)] disabled:opacity-70"
          >
            {copyState === 'copied' ? <Check className="size-3.5 shrink-0" aria-hidden /> : <Copy className="size-3.5 shrink-0" aria-hidden />}
            <span aria-live="polite">{copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Could not copy' : 'Copy prompt'}</span>
          </button>,
          document.body,
        )}
    </div>
  )
}

export default BehaviorView
