import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Compass, Crosshair, Ghost, Layers, MapPin, TriangleAlert } from 'lucide-react'
import { BehaviorView } from '@/behaviors/BehaviorView'
import { renderBehavior } from '@/behaviors/parse'
import type { BehaviorRecord, BoxRef, GhostTarget, RemovedBoxRef, ResolvedRef } from '@/behaviors/types'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: '@ reference parser',
  blurb:
    'A small deterministic parser resolves @Box.member references by title or path: ambiguous names pick the nearest box from the behavior home, unknown names become ghosts, and removed boxes warn.',
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const CAPS = 'text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase'

const FAKE_BOXES: BoxRef[] = [
  {
    id: 'box-voice',
    parent: null,
    title: 'Voice',
    path: 'voice',
    note: 'Hold to talk, release to send.',
    status: 'solid',
  },
  {
    id: 'box-waveform',
    parent: 'box-voice',
    title: 'Waveform',
    path: 'voice/waveform',
    note: 'Live audio waveform while the student talks.',
    status: 'building',
  },
  {
    id: 'box-studio',
    parent: null,
    title: 'Studio',
    path: 'studio',
    note: 'A second area with its own Waveform box.',
    status: 'building',
  },
  {
    id: 'box-studio-waveform',
    parent: 'box-studio',
    title: 'Waveform',
    path: 'studio/waveform',
    note: 'Waveform used by the studio preview.',
    status: 'ghost',
  },
  {
    id: 'box-quiz',
    parent: null,
    title: 'Quiz',
    path: 'quiz',
    note: 'Questions, drafts and the next-question picker.',
    status: 'solid',
  },
  {
    id: 'box-screen',
    parent: null,
    title: 'Screen',
    path: 'screen',
    note: 'What the student sees while the quiz runs.',
    status: 'solid',
  },
]

const FAKE_REMOVED: RemovedBoxRef[] = [{ title: 'Playback', path: 'voice/playback' }]

const FAKE_BEHAVIORS: BehaviorRecord[] = [
  {
    name: 'voice-submit',
    title: 'Voice submit',
    home: 'voice',
    text: `ON @Voice.release(audio):
  IF audio.duration < @Voice.minDuration:
    @Waveform.mute()
    @Network.offline
    @Playback.stop()
    RETURN
  @Quiz.saveDraft(audio)`,
  },
  {
    name: 'studio-clip',
    title: 'Studio clip',
    home: 'studio',
    text: `ON @Waveform.record():
  @Playback.resume()
  @Screen.show(@Quiz.current())`,
  },
]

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

type BoxNode = { box: BoxRef; children: BoxNode[] }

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

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function MapBoxCard({
  box,
  focused,
  onFocus,
  registerRef,
}: {
  box: BoxRef
  focused: boolean
  onFocus: (box: BoxRef) => void
  registerRef: (id: string, el: HTMLButtonElement | null) => void
}) {
  const status = box.status === 'solid' || box.status === 'building' || box.status === 'ghost' ? box.status : 'ghost'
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
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-dot text-[17px] leading-none font-black tracking-[0.02em] uppercase">
          {box.title}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {focused ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--spec-1)] px-1.5 py-0.5 text-[9px] leading-none font-bold tracking-[0.06em] text-white uppercase">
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
      </span>
      {box.note ? <span className="mt-1.5 block text-[11px] leading-relaxed font-normal text-muted-foreground">{box.note}</span> : null}
    </button>
  )
}

function MapTreeNode({
  node,
  focusedBoxId,
  onFocus,
  registerRef,
}: {
  node: BoxNode
  focusedBoxId: string | null
  onFocus: (box: BoxRef) => void
  registerRef: (id: string, el: HTMLButtonElement | null) => void
}) {
  return (
    <div>
      <MapBoxCard box={node.box} focused={focusedBoxId === node.box.id} onFocus={onFocus} registerRef={registerRef} />
      {node.children.length > 0 ? (
        <div className="mt-2 ml-3 space-y-2 border-l-2 border-dashed border-border pl-3">
          {node.children.map((child) => (
            <MapTreeNode
              key={child.box.id}
              node={child}
              focusedBoxId={focusedBoxId}
              onFocus={onFocus}
              registerRef={registerRef}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

function PillSample({
  children,
  kind,
  ambiguous,
  warning,
}: {
  children: string
  kind: 'box' | 'ghost'
  ambiguous?: number
  warning?: boolean
}) {
  const parts = children.split('.')
  return (
    <span
      className="bv-pill shrink-0 text-[11px] leading-none font-mono whitespace-nowrap"
      data-pill-kind={kind}
      data-ambiguous={ambiguous ? 'true' : undefined}
      data-ambiguous-count={ambiguous ? String(ambiguous) : undefined}
      data-warning={warning ? 'true' : undefined}
      style={{ cursor: 'default' }}
    >
      <span className="bv-pill-at">@</span>
      <span className="bv-pill-name font-bold">{parts[0]}</span>
      {parts.length > 1 ? (
        <>
          <span className="bv-pill-dot">.</span>
          <span className="bv-pill-member">{parts.slice(1).join('.')}</span>
        </>
      ) : null}
    </span>
  )
}

export default function Playground() {
  const [boxes, setBoxes] = useState<BoxRef[]>(() => [...FAKE_BOXES])
  const [focusedBoxId, setFocusedBoxId] = useState<string | null>(null)
  const [status, setStatus] = useState('Hover a pill to peek, or click a resolved pill to fly the fake map to its box.')
  const boxRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  const parsedBehaviors = useMemo(
    () => FAKE_BEHAVIORS.map((behavior) => renderBehavior(behavior, boxes, { removedBoxes: FAKE_REMOVED })),
    [boxes],
  )
  const tree = useMemo(() => buildTree(boxes), [boxes])

  const registerBoxRef = useCallback((id: string, el: HTMLButtonElement | null) => {
    if (el) boxRefs.current[id] = el
    else delete boxRefs.current[id]
  }, [])

  useEffect(() => {
    if (!focusedBoxId) return
    const el = boxRefs.current[focusedBoxId]
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [focusedBoxId])

  const flyToBox = (box: BoxRef) => {
    setFocusedBoxId(box.id)
    setStatus(`Flew to ${box.title} (${box.path})`)
  }

  const openBox = (boxId: string, ref: ResolvedRef) => {
    const box = boxes.find((item) => item.id === boxId)
    if (box) {
      flyToBox(box)
      return
    }
    setStatus(`Flew to ${ref.boxName} (${ref.boxPath ?? boxId})`)
  }

  const createGhost = (ghost: GhostTarget) => {
    const titleSlug = slugify(ghost.title) || 'ghost'
    const id = `box-${slugify(ghost.label) || titleSlug}`
    if (!boxes.some((box) => box.id === id)) {
      setBoxes((prev) => {
        if (prev.some((box) => box.id === id)) return prev
        const parent = ghost.parent ? prev.find((box) => box.id === ghost.parent) : undefined
        const next: BoxRef = {
          id,
          parent: parent ? parent.id : ghost.parent,
          title: ghost.title,
          path: parent ? `${parent.path}/${titleSlug}` : titleSlug,
          note: 'Created from a dashed pill in this fake playground.',
          status: 'ghost',
        }
        return [...prev, next]
      })
    }
    setFocusedBoxId(id)
    setStatus(`Created ghost box ${ghost.title}`)
  }

  const ambiguousCount = parsedBehaviors.reduce((sum, parsed) => sum + parsed.refs.filter((ref) => ref.ambiguous).length, 0)
  const ghostCount = parsedBehaviors.reduce((sum, parsed) => sum + parsed.refs.filter((ref) => ref.kind === 'ghost' && !ref.warning).length, 0)
  const removedCount = parsedBehaviors.reduce((sum, parsed) => sum + parsed.refs.filter((ref) => ref.warning).length, 0)

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
        <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <p className={CAPS}>Fake data · interactive preview</p>
            <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">
              @ reference parser
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Behaviors refer to parts of the app with <span className="font-bold text-foreground">@Box.member</span>. The parser resolves a name
              by box title or path ignoring case, picks the nearest box when more than one matches, and turns unknown or removed names into ghosts.
            </p>
          </div>
          <span className="material hidden shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-[11px] leading-none font-bold tracking-[0.06em] uppercase sm:inline-flex">
            <Layers className="size-3.5 text-[var(--spec-1)]" aria-hidden />
            {FAKE_BEHAVIORS.length} notes · {boxes.length} boxes
          </span>
        </header>

        <section className="material mt-5 rounded-[14px] p-3.5 sm:p-4" aria-label="Pill states">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <span className={CAPS}>Pill states</span>
            <span className="inline-flex items-center gap-2 text-[11px] leading-none text-muted-foreground">
              <PillSample kind="box">Voice.release</PillSample>
              resolved box
            </span>
            <span className="inline-flex items-center gap-2 text-[11px] leading-none text-muted-foreground">
              <PillSample kind="box" ambiguous={2}>
                Waveform.mute
              </PillSample>
              ambiguous · dotted name + match count
            </span>
            <span className="inline-flex items-center gap-2 text-[11px] leading-none text-muted-foreground">
              <PillSample kind="ghost">Network.offline</PillSample>
              unknown ghost
            </span>
            <span className="inline-flex items-center gap-2 text-[11px] leading-none text-muted-foreground">
              <PillSample kind="ghost" warning>
                Playback.stop
              </PillSample>
              removed box warning
            </span>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            The ambiguous marker stays visible without hovering. Hover or focus any pill for the full pick, like{' '}
            <span className="font-mono text-foreground">Picked voice/waveform, 2 matches</span>.
          </p>
        </section>

        <div className="mt-5 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-start">
          <div className="grid min-w-0 gap-2.5" aria-label="Behavior notes">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1">
              <span className={CAPS}>Behavior notes</span>
              <span className="text-[11px] text-muted-foreground">same name, nearest home wins</span>
            </p>
            {FAKE_BEHAVIORS.map((behavior, index) => {
              const parsed = parsedBehaviors[index]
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
                      style={{ backgroundColor: index === 0 ? 'var(--spec-1)' : 'var(--spec-4)' }}
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <h2 className="min-w-0 font-dot text-xl leading-none font-black tracking-[0.02em] uppercase">{behavior.title}</h2>
                    <code className="ml-auto inline-block max-w-full truncate rounded-[5px] border border-border bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--ink-soft)]">
                      home {behavior.home}
                    </code>
                  </header>
                  <div className="min-w-0 px-4 py-4 sm:px-5">
                    <BehaviorView
                      parsed={parsed}
                      onOpenBox={openBox}
                      onCreateGhost={createGhost}
                      label={`${behavior.title} behavior`}
                    />
                  </div>
                  <footer className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border px-4 py-2 font-mono text-[10px] leading-none text-muted-foreground sm:px-5">
                    <span className={CAPS}>{parsed.lines.length} lines · {parsed.parts.length} parts</span>
                    <span className="text-[var(--spec-1)]">{parsed.refs.filter((ref) => ref.kind === 'box').length} resolved</span>
                    {parsed.refs.some((ref) => ref.ambiguous) ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-[var(--paper)] px-1.5 py-0.5 font-bold text-foreground">
                        picked {parsed.refs.find((ref) => ref.ambiguous)?.ambiguous?.pickedPath}
                      </span>
                    ) : null}
                    {parsed.refs.some((ref) => ref.kind === 'ghost') ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-1.5 py-0.5 font-bold">
                        <Ghost className="size-2.5" aria-hidden />
                        {parsed.refs.filter((ref) => ref.kind === 'ghost').length} ghost
                      </span>
                    ) : null}
                    {parsed.refs.some((ref) => ref.warning) ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--warning)] px-1.5 py-0.5 font-bold text-[color-mix(in_srgb,var(--warning)_62%,var(--ink))]">
                        <TriangleAlert className="size-2.5" aria-hidden />
                        {parsed.refs.filter((ref) => ref.warning).length} removed
                      </span>
                    ) : null}
                  </footer>
                </article>
              )
            })}
            <div className="material grid min-w-0 grid-cols-3 gap-2 rounded-[14px] p-3 text-center" aria-label="Parse summary">
              {[
                { label: 'Ambiguous refs', value: ambiguousCount, tone: 'var(--spec-1)' },
                { label: 'Unknown ghosts', value: ghostCount, tone: 'var(--ink-soft)' },
                { label: 'Removed ghosts', value: removedCount, tone: 'var(--warning)' },
              ].map((item) => (
                <div key={item.label} className="min-w-0 rounded-[8px] border border-border bg-[var(--paper)] px-2 py-2">
                  <p className="font-num text-2xl leading-none font-extrabold" style={{ color: item.tone }}>
                    {item.value}
                  </p>
                  <p className="mt-1 text-[10px] leading-tight font-bold text-muted-foreground">{item.label}</p>
                </div>
              ))}
            </div>
          </div>

          <section className="material min-w-0 overflow-hidden rounded-[14px]" aria-label="Fake map" data-testid="fake-map">
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-3.5 py-2.5">
              <span className="grid size-6 shrink-0 place-items-center rounded-[6px] bg-[var(--ink)] text-white">
                <Compass className="size-3.5" aria-hidden />
              </span>
              <span className={CAPS}>Fake map</span>
              <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2 py-1 font-mono text-[10px] leading-none font-bold text-[var(--ink-soft)]">
                {boxes.length} boxes
              </span>
            </div>
            <div
              role="status"
              aria-live="polite"
              data-testid="map-status"
              className="flex items-start gap-1.5 border-b border-border px-3.5 py-2 text-[11px] leading-snug font-bold text-foreground"
              style={{ backgroundColor: 'var(--plastic)', boxShadow: 'inset 3px 0 0 var(--spec-1)' }}
            >
              <MapPin className="mt-px size-3.5 shrink-0 text-[var(--spec-1)]" aria-hidden />
              <span className="min-w-0 break-words">{status}</span>
            </div>
            <div className="relative p-3.5" style={PAPER}>
              <div className="grid gap-2.5">
                {tree.map((node) => (
                  <MapTreeNode
                    key={node.box.id}
                    node={node}
                    focusedBoxId={focusedBoxId}
                    onFocus={flyToBox}
                    registerRef={registerBoxRef}
                  />
                ))}
              </div>
              <div className="mt-3 rounded-[8px] border border-dashed border-border bg-[var(--paper)] px-2.5 py-2">
                <p className="flex flex-wrap items-center gap-1.5 text-[10px] leading-none font-bold text-muted-foreground">
                  <TriangleAlert className="size-3 shrink-0 text-[var(--warning)]" aria-hidden />
                  Removed boxes remembered
                </p>
                <p className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-foreground">
                  {FAKE_REMOVED.map((item) => (
                    <span key={`${item.title}-${item.path}`} className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--warning)] bg-[color-mix(in_srgb,var(--warning)_10%,var(--card))] px-1.5 py-0.5">
                      {item.title}
                      <span className="text-muted-foreground">{item.path}</span>
                    </span>
                  ))}
                </p>
                <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground">
                  Each deleted box name gets one needs-you item on the real map, not one per mention.
                </p>
              </div>
            </div>
          </section>
        </div>

        <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
          Fake data only: two sample notes, six small boxes and one remembered removed box. Nothing here is saved, shared or sent to the server;
          press Reset in the top bar to start over.
        </p>
      </div>
    </div>
  )
}
