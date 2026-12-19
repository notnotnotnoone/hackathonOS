import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Check, Compass, Copy, Crosshair, Eye, Ghost, Layers, MapPin, Sparkles, X } from 'lucide-react'
import { BehaviorView } from '@/behaviors/BehaviorView'
import { renderBehavior } from '@/behaviors/parse'
import { SAMPLE_BEHAVIORS, SAMPLE_BOXES } from '@/behaviors/samples'
import type { BehaviorRecord, BehaviorSelection, BoxRef, GhostTarget, ResolvedRef } from '@/behaviors/types'
import { copyText } from '@/map/copy'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Behaviors with @ pills',
  blurb:
    'Clickable @ pills in plain-note behaviors: hover peeks the box, click flies to it, dashed pills create a ghost box, and selecting lines copies a prompt with the files behind each part.',
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const CAPS = 'text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase'
const ACCENTS = ['var(--spec-1)', 'var(--spec-4)', 'var(--spec-3)', 'var(--spec-2)']

const HINTS = [
  { Icon: Eye, text: 'Hover a pill -> peek', color: 'var(--spec-2)' },
  { Icon: MapPin, text: 'Click a pill -> fly to its box', color: 'var(--spec-1)' },
  { Icon: Ghost, text: 'Click a dashed pill -> create the ghost box', color: 'var(--ink-soft)' },
  { Icon: Copy, text: 'Select lines -> Copy prompt', color: 'var(--spec-4)' },
] as const

const STATUS = {
  solid: {
    label: 'Built',
    badge:
      'border-[color-mix(in_srgb,var(--success)_38%,var(--plastic-edge))] bg-[color-mix(in_srgb,var(--success)_12%,var(--plastic))] text-[var(--success)]',
    dot: 'bg-[var(--success)]',
  },
  building: {
    label: 'Building',
    badge:
      'border-[color-mix(in_srgb,var(--warning)_55%,var(--plastic-edge))] bg-[color-mix(in_srgb,var(--warning)_16%,var(--plastic))] text-foreground',
    dot: 'bg-[var(--spec-8)]',
  },
  ghost: {
    label: 'Ghost',
    badge:
      'border-dashed border-[color-mix(in_srgb,var(--ink-soft)_45%,var(--plastic-edge))] bg-[var(--paper)] text-muted-foreground',
    dot: 'border border-dashed border-[var(--ink-soft)] bg-transparent',
  },
} as const

const TOOLTIP_STYLE = `
  @keyframes bp-fly-pulse {
    0% { box-shadow: 0 0 0 2px var(--spec-1), 0 0 0 3px color-mix(in srgb, var(--spec-1) 55%, transparent); opacity: 1; }
    100% { box-shadow: 0 0 0 2px var(--spec-1), 0 0 0 13px color-mix(in srgb, var(--spec-1) 0%, transparent); opacity: 0; }
  }
  @keyframes bp-card-in {
    from { opacity: 0; transform: translateY(5px); }
    to { opacity: 1; transform: none; }
  }
  .bp-fly-ring { box-shadow: 0 0 0 2px var(--spec-1); animation: bp-fly-pulse 720ms var(--ease-out) 1; }
  .bp-in { animation: bp-card-in 220ms var(--ease-out) 1 both; }
  @media (prefers-reduced-motion: reduce) {
    .bp-fly-ring { animation: none; opacity: 0; }
    .bp-in { animation: none; }
  }
`

type StatusTone = 'idle' | 'fly' | 'ghost'
type CopyState = 'idle' | 'copied' | 'failed'

type PromptState = {
  prompt: string
  selection: BehaviorSelection
  behaviorName: string
  behaviorTitle: string
}

type BoxNode = { box: BoxRef; children: BoxNode[] }

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function scrollBehavior(): ScrollBehavior {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return 'auto'
  }
  return 'smooth'
}

function buildTree(boxes: readonly BoxRef[]): BoxNode[] {
  const nodes = new Map<string, BoxNode>()
  for (const box of boxes) nodes.set(box.id, { box, children: [] })
  const roots: BoxNode[] = []
  for (const node of nodes.values()) {
    const parent = node.box.parent ? nodes.get(node.box.parent) : undefined
    if (parent && parent !== node) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}

function MapBoxCard({
  box,
  focused,
  pulseKey,
  onFocus,
  registerRef,
}: {
  box: BoxRef
  focused: boolean
  pulseKey: number
  onFocus: (box: BoxRef) => void
  registerRef: (id: string, el: HTMLButtonElement | null) => void
}) {
  const status = box.status === 'solid' || box.status === 'building' || box.status === 'ghost' ? box.status : 'building'
  const meta = STATUS[status]
  const ghost = status === 'ghost'

  return (
    <button
      type="button"
      ref={(el) => {
        registerRef(box.id, el)
      }}
      onClick={() => onFocus(box)}
      aria-pressed={focused}
      data-testid={`fake-box-${box.id}`}
      data-status={status}
      data-focused={focused ? 'true' : undefined}
      className={`press relative block w-full min-w-0 rounded-[10px] border px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
        ghost ? 'border-dashed' : ''
      } ${focused ? '' : 'hover:bg-[color-mix(in_srgb,var(--secondary)_45%,var(--plastic))]'}`}
      style={{
        backgroundColor: focused
          ? 'color-mix(in srgb, var(--spec-1) 6%, var(--plastic))'
          : ghost
            ? 'color-mix(in srgb, var(--paper) 70%, var(--plastic))'
            : 'var(--plastic)',
        borderColor: focused
          ? 'var(--spec-1)'
          : ghost
            ? 'color-mix(in srgb, var(--ink-soft) 42%, var(--plastic-edge))'
            : 'var(--plastic-edge)',
        boxShadow: focused
          ? '0 0 0 2px var(--spec-1), 0 0 0 5px color-mix(in srgb, var(--spec-1) 18%, transparent), 0 2px 0 var(--plastic-edge)'
          : '0 2px 0 var(--plastic-edge)',
      }}
    >
      {focused ? <span key={pulseKey} aria-hidden className="bp-fly-ring pointer-events-none absolute -inset-[2px] rounded-[11px]" /> : null}
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-dot text-[17px] leading-none font-black tracking-[0.02em] uppercase">{box.title}</span>
        <span className="flex shrink-0 items-center gap-1">
          {focused ? (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-[var(--spec-1)] px-1.5 py-0.5 text-[9px] leading-none font-bold tracking-[0.06em] text-white uppercase"
              data-testid="focused-chip"
            >
              <Crosshair className="size-2.5" aria-hidden />
              Focused
            </span>
          ) : null}
          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] leading-none font-bold tracking-[0.02em] ${meta.badge}`}>
            <span className={`size-1.5 shrink-0 rounded-full ${meta.dot}`} aria-hidden />
            {meta.label}
          </span>
        </span>
      </span>
      <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] leading-none text-muted-foreground">
        <code className="rounded-[4px] border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--ink-soft)]">
          {box.path}
        </code>
        {box.owner ? <span className="font-bold tracking-[0.04em] uppercase">owner {box.owner}</span> : null}
      </span>
      {box.note ? <span className="mt-1.5 block text-[11px] leading-relaxed font-normal text-muted-foreground">{box.note}</span> : null}
    </button>
  )
}

function MapTreeNode({
  node,
  focusedBoxId,
  focusTick,
  onFocus,
  registerRef,
}: {
  node: BoxNode
  focusedBoxId: string | null
  focusTick: number
  onFocus: (box: BoxRef) => void
  registerRef: (id: string, el: HTMLButtonElement | null) => void
}) {
  return (
    <div>
      <MapBoxCard
        box={node.box}
        focused={focusedBoxId === node.box.id}
        pulseKey={focusTick}
        onFocus={onFocus}
        registerRef={registerRef}
      />
      {node.children.length > 0 ? (
        <div className="mt-2 ml-3 space-y-2 border-l-2 border-dashed border-border pl-3">
          {node.children.map((child) => (
            <MapTreeNode
              key={child.box.id}
              node={child}
              focusedBoxId={focusedBoxId}
              focusTick={focusTick}
              onFocus={onFocus}
              registerRef={registerRef}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

export default function Playground() {
  const [behaviors] = useState<BehaviorRecord[]>(SAMPLE_BEHAVIORS)
  const [boxes, setBoxes] = useState<BoxRef[]>(() => [...SAMPLE_BOXES])
  const [focusedBoxId, setFocusedBoxId] = useState<string | null>(null)
  const [focusTick, setFocusTick] = useState(0)
  const [status, setStatus] = useState<{ tone: StatusTone; text: string }>({
    tone: 'idle',
    text: 'Pick any @ pill in a note to fly the fake camera to its box.',
  })
  const [promptState, setPromptState] = useState<PromptState | null>(null)
  const [copyState, setCopyState] = useState<CopyState>('idle')
  const boxRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const promptRef = useRef<HTMLElement | null>(null)

  const parsedBehaviors = useMemo(() => behaviors.map((behavior) => renderBehavior(behavior, boxes)), [behaviors, boxes])
  const tree = useMemo(() => buildTree(boxes), [boxes])
  const ghostCount = boxes.filter((box) => box.status === 'ghost').length

  const registerBoxRef = useCallback((id: string, el: HTMLButtonElement | null) => {
    if (el) boxRefs.current[id] = el
    else delete boxRefs.current[id]
  }, [])

  useEffect(() => {
    if (!focusedBoxId) return
    const el = boxRefs.current[focusedBoxId]
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: scrollBehavior() })
    }
  }, [focusedBoxId, focusTick])

  useEffect(() => {
    if (!promptState) return
    const el = promptRef.current
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: scrollBehavior() })
    }
  }, [promptState])

  const flyToBox = (box: BoxRef) => {
    setFocusedBoxId(box.id)
    setFocusTick((n) => n + 1)
    setStatus({ tone: 'fly', text: `Flew to ${box.title} (${box.path})` })
  }

  const openBox = (boxId: string, ref: ResolvedRef) => {
    const box = boxes.find((item) => item.id === boxId)
    if (box) {
      flyToBox(box)
      return
    }
    setFocusedBoxId(boxId)
    setFocusTick((n) => n + 1)
    setStatus({ tone: 'fly', text: `Flew to ${ref.boxName} (${ref.boxPath ?? boxId})` })
  }

  const createGhost = (ghost: GhostTarget, _ref: ResolvedRef) => {
    const titleSlug = slugify(ghost.title) || 'ghost'
    const id = `box-${slugify(ghost.label) || titleSlug}`
    const existing = boxes.some((box) => box.id === id)
    if (!existing) {
      setBoxes((prev) => {
        if (prev.some((box) => box.id === id)) return prev
        const parent = ghost.parent ? prev.find((box) => box.id === ghost.parent) : undefined
        const path = parent ? `${parent.path}/${titleSlug}` : titleSlug
        const next: BoxRef = {
          id,
          parent: parent ? parent.id : ghost.parent,
          title: ghost.title,
          path,
          note: 'Created from a dashed pill in the playground.',
          status: 'ghost',
        }
        return [...prev, next]
      })
      setStatus({ tone: 'ghost', text: `Created ghost box ${ghost.title}` })
    } else {
      setStatus({ tone: 'ghost', text: `Ghost box ${ghost.title} is already on the map` })
    }
    setFocusedBoxId(id)
    setFocusTick((n) => n + 1)
  }

  const showPrompt = (behavior: BehaviorRecord, prompt: string, selection: BehaviorSelection) => {
    setPromptState({ prompt, selection, behaviorName: behavior.name, behaviorTitle: behavior.title })
    setCopyState('idle')
  }

  const closePrompt = () => {
    setPromptState(null)
    setCopyState('idle')
  }

  const copyShownPrompt = async () => {
    if (!promptState) return
    const ok = await copyText(promptState.prompt, { title: 'Copy prompt' })
    setCopyState(ok ? 'copied' : 'failed')
  }

  const statusAccent = status.tone === 'fly' ? 'var(--spec-1)' : status.tone === 'ghost' ? 'var(--ink-soft)' : 'var(--border)'
  const StatusIcon = status.tone === 'fly' ? MapPin : status.tone === 'ghost' ? Ghost : Crosshair
  const promptLineCount = promptState
    ? promptState.selection.lineIndexes.length || promptState.selection.text.split('\n').length
    : 0

  return (
    <div className="min-h-full" style={PAPER}>
      <style>{TOOLTIP_STYLE}</style>
      <div className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
        <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <p className={CAPS}>Fake data · interactive preview</p>
            <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">
              Behaviors with @ pills
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Behavior notes describe how the app should act in plain words, and every <span className="font-bold text-foreground">@</span> name
              is a live pill tied to a box on the map. Highlight lines in a note and press Copy prompt to hand an agent exactly those rules plus
              the files behind every part they mention.
            </p>
          </div>
          <span className="material hidden shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-[11px] leading-none font-bold tracking-[0.06em] uppercase sm:inline-flex">
            <Layers className="size-3.5 text-[var(--spec-1)]" aria-hidden />
            {behaviors.length} notes · {boxes.length} boxes
          </span>
        </header>

        <ul className="mt-4 flex list-none flex-wrap gap-1.5" aria-label="How to use this preview">
          {HINTS.map(({ Icon, text, color }) => (
            <li
              key={text}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-[var(--plastic)] px-2.5 py-1.5 text-[11px] leading-none font-bold text-foreground shadow-[0_1px_0_var(--plastic-edge)]"
            >
              <Icon className="size-3.5 shrink-0" aria-hidden style={{ color }} />
              {text}
            </li>
          ))}
        </ul>

        <div className="mt-6 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-start">
          <div className="grid min-w-0 gap-2.5" aria-label="Behavior notes">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1">
              <span className={CAPS}>Behavior notes</span>
              <span className="text-[11px] text-muted-foreground">plain words, live parts</span>
            </p>
            {behaviors.map((behavior, index) => {
              const parsed = parsedBehaviors[index]
              const accent = ACCENTS[index % ACCENTS.length]
              const ghostParts = parsed ? parsed.parts.filter((part) => part.kind === 'ghost').length : 0
              return (
                <article
                  key={behavior.name}
                  className="material min-w-0 rounded-[14px]"
                  aria-label={`${behavior.title} behavior`}
                  data-testid={`behavior-card-${behavior.name}`}
                >
                  <header className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-border px-4 py-3">
                    <span
                      aria-hidden
                      className="grid size-7 shrink-0 place-items-center rounded-[6px] font-dot text-xs leading-none font-black text-white shadow-[inset_0_-2px_0_rgb(18_38_58/0.22)]"
                      style={{ backgroundColor: accent }}
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <h2 className="min-w-0 font-dot text-xl leading-none font-black tracking-[0.02em] uppercase">{behavior.title}</h2>
                    <code className="ml-auto inline-block max-w-full truncate rounded-[5px] border border-border bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--ink-soft)]">
                      behaviors/{behavior.name}.md
                    </code>
                  </header>
                  <div className="min-w-0 px-4 py-4 sm:px-5">
                    <BehaviorView
                      parsed={parsed}
                      onOpenBox={openBox}
                      onCreateGhost={createGhost}
                      onCopyPrompt={(prompt, selection) => showPrompt(behavior, prompt, selection)}
                      label={`${behavior.title} behavior`}
                    />
                  </div>
                  <footer className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border px-4 py-2 text-[10px] leading-none text-muted-foreground sm:px-5">
                    <span className={CAPS}>
                      {parsed ? `${parsed.lines.length} lines · ${parsed.parts.length} parts` : 'No parts'}
                    </span>
                    {ghostParts > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-[color-mix(in_srgb,var(--ink-soft)_45%,var(--plastic-edge))] bg-[var(--paper)] px-1.5 py-0.5 text-[10px] leading-none font-bold text-muted-foreground">
                        <Ghost className="size-2.5" aria-hidden />
                        {ghostParts} dashed {ghostParts === 1 ? 'pill makes a ghost' : 'pills make ghosts'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] leading-none font-bold text-muted-foreground">
                        <Sparkles className="size-2.5 text-[var(--spec-4)]" aria-hidden />
                        all parts exist on the map
                      </span>
                    )}
                  </footer>
                </article>
              )
            })}
          </div>

          <section className="material min-w-0 overflow-hidden rounded-[14px]" aria-label="Fake map" data-testid="fake-map">
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-3.5 py-2.5">
              <span className="grid size-6 shrink-0 place-items-center rounded-[6px] bg-[var(--ink)] text-white">
                <Compass className="size-3.5" aria-hidden />
              </span>
              <span className={CAPS}>Fake map</span>
              <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2 py-1 font-mono text-[10px] leading-none font-bold text-[var(--ink-soft)]">
                {boxes.length} boxes{ghostCount > 0 ? ` · ${ghostCount} ghost${ghostCount === 1 ? '' : 's'}` : ''}
              </span>
            </div>
            <div
              role="status"
              aria-live="polite"
              data-testid="map-status"
              data-tone={status.tone}
              className="border-b border-border px-3.5 py-2"
              style={{
                backgroundColor:
                  status.tone === 'fly'
                    ? 'color-mix(in srgb, var(--spec-1) 8%, var(--plastic))'
                    : status.tone === 'ghost'
                      ? 'var(--paper)'
                      : 'var(--plastic)',
                boxShadow: `inset 3px 0 0 ${statusAccent}`,
              }}
            >
              <p className="flex items-start gap-1.5 text-[11px] leading-snug font-bold text-foreground">
                <StatusIcon className="mt-px size-3.5 shrink-0" aria-hidden style={{ color: status.tone === 'idle' ? 'var(--ink-soft)' : statusAccent }} />
                <span className="min-w-0 break-words">{status.text}</span>
              </p>
            </div>
            <div className="relative p-3.5" style={PAPER}>
              <div className="grid gap-2.5">
                {tree.map((node) => (
                  <MapTreeNode
                    key={node.box.id}
                    node={node}
                    focusedBoxId={focusedBoxId}
                    focusTick={focusTick}
                    onFocus={flyToBox}
                    registerRef={registerBoxRef}
                  />
                ))}
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">
                A tiny fake tree: Voice has Waveform inside it, and new ghost boxes drop in beside their parent. Click any card to re-fly the
                camera.
              </p>
            </div>
          </section>
        </div>

        {promptState ? (
          <section
            ref={promptRef}
            className="material bp-in relative mt-4 min-w-0 overflow-hidden rounded-[14px]"
            aria-label="Prompt for the agent"
            data-testid="prompt-card"
          >
            <div className="flex h-1.5 w-full" aria-hidden>
              <span className="flex-1 bg-[var(--spec-1)]" />
              <span className="flex-1 bg-[var(--spec-3)]" />
              <span className="flex-1 bg-[var(--spec-4)]" />
              <span className="flex-1 bg-[var(--spec-5)]" />
              <span className="flex-1 bg-[var(--spec-7)]" />
              <span className="flex-1 bg-[var(--spec-8)]" />
            </div>
            <div className="min-w-0 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                <div className="min-w-0">
                  <p className={CAPS}>Highlight-to-copy · ready to paste</p>
                  <h2 className="mt-1.5 font-dot text-2xl leading-none font-black tracking-[0.02em] uppercase sm:text-[28px]">
                    Prompt for the agent
                  </h2>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] leading-none text-muted-foreground">
                    <span className="rounded-full border border-border bg-secondary px-2 py-1 font-bold text-foreground">
                      {promptLineCount} {promptLineCount === 1 ? 'line' : 'lines'}
                    </span>
                    <span className="rounded-full border border-border bg-secondary px-2 py-1 font-bold text-foreground">
                      {promptState.selection.parts.length} {promptState.selection.parts.length === 1 ? 'part' : 'parts'}
                    </span>
                    <span className="truncate rounded-full border border-border bg-[var(--paper)] px-2 py-1 font-mono font-bold text-[var(--ink-soft)]">
                      from {promptState.behaviorTitle}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      void copyShownPrompt()
                    }}
                    data-testid="prompt-copy"
                    className="press inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-foreground px-3.5 py-2 text-xs font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {copyState === 'copied' ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                    {copyState === 'copied' ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={closePrompt}
                    data-testid="prompt-close"
                    className="press inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-bold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <X className="size-3.5" aria-hidden />
                    Close
                  </button>
                </div>
              </div>

              {promptState.selection.parts.length > 0 ? (
                <ul className="mt-3 flex list-none flex-wrap gap-1.5" aria-label="Parts mentioned in the selection">
                  {promptState.selection.parts.map((part) => (
                    <li
                      key={part.key}
                      className={`inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] leading-none font-bold ${
                        part.kind === 'ghost'
                          ? 'border-dashed border-[color-mix(in_srgb,var(--ink-soft)_45%,var(--plastic-edge))] bg-[var(--paper)] text-muted-foreground'
                          : 'border-border bg-secondary text-foreground'
                      }`}
                    >
                      <span className="shrink-0">@{part.label}</span>
                      <span className="truncate font-mono font-normal text-muted-foreground" title={part.files.join(', ')}>
                        {part.kind === 'ghost' ? 'ghost · no files yet' : part.files.join(', ')}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}

              <pre
                tabIndex={0}
                aria-label="Prompt text"
                data-testid="prompt-text"
                className="mt-3 max-h-[22rem] overflow-auto rounded-[10px] border border-border bg-[var(--paper)] p-3 font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap text-foreground select-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-3.5 sm:text-[12px]"
              >
                {promptState.prompt}
              </pre>

              <div aria-live="polite" className="mt-2 min-h-4 text-xs leading-relaxed">
                {copyState === 'copied' ? (
                  <p className="inline-flex items-center gap-1.5 font-bold text-[var(--success)]">
                    <Check className="size-3.5 shrink-0" aria-hidden />
                    Copied to clipboard. Paste it into any agent chat.
                  </p>
                ) : copyState === 'failed' ? (
                  <p className="text-muted-foreground">
                    Your browser blocked the clipboard here. Select the text above and copy it manually.
                  </p>
                ) : (
                  <p className="text-muted-foreground">
                    Copy sends the selected lines and the files behind each part, plus the request to stay inside those parts.
                  </p>
                )}
              </div>
            </div>
          </section>
        ) : null}

        <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
          Fake data only: two sample behavior notes, five small boxes and a pretend camera. Nothing here is saved, shared, or sent to the server;
          press Reset in the top bar to start over.
        </p>
      </div>
    </div>
  )
}
