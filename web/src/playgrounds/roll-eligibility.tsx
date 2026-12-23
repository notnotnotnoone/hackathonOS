import { useState, type CSSProperties } from 'react'
import { isEligible, rankPicks, type RollBox } from '@/map/roll/score'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Roll eligibility',
  blurb: 'Only leaf boxes that are not sealed, claimed or taste-locked frontend work can be rolled. See each box and why it is in or out.',
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

type View = 'normal' | 'blocked' | 'empty'

const BOXES: RollBox[] = [
  { id: 'app', title: 'Study app' },
  { id: 'voice', parent: 'app', title: 'Voice' },
  { id: 'mic', parent: 'voice', title: 'Microphone', importance: 'hero', category: 'Works in a live demo' },
  { id: 'ticker', parent: 'voice', title: 'Word ticker', importance: 'core', category: 'Useful after the hackathon' },
  { id: 'quiz', parent: 'app', title: 'Quiz' },
  { id: 'marking', parent: 'quiz', title: 'Marking', importance: 'sidequest', kind: 'backend', category: 'Design' },
  { id: 'home', parent: 'app', title: 'Home screen', importance: 'hero', category: 'Design', tasteLocked: true },
]

const BLOCKED: RollBox[] = [
  { id: 'app', title: 'Study app' },
  { id: 'voice', parent: 'app', title: 'Voice' },
  { id: 'mic', parent: 'voice', title: 'Microphone', sealed: true },
  { id: 'ticker', parent: 'voice', title: 'Word ticker', owner: 'Gretzky' },
  { id: 'quiz', parent: 'app', title: 'Quiz' },
  { id: 'marking', parent: 'quiz', title: 'Marking', kind: 'backend', sealed: true },
  { id: 'home', parent: 'app', title: 'Home screen', tasteLocked: true },
]

const RUBRIC = [
  { name: 'Works in a live demo', weight: 40 },
  { name: 'Useful after the hackathon', weight: 30 },
  { name: 'Design', weight: 30 },
]
const LEVELS: Record<string, number> = { mic: 0, ticker: 2, marking: 1, home: 0 }

const VIEWS: { id: View; label: string; boxes: RollBox[] }[] = [
  { id: 'normal', label: 'Study app', boxes: BOXES },
  { id: 'blocked', label: 'Everything blocked', boxes: BLOCKED },
  { id: 'empty', label: 'Empty map', boxes: [] },
]

/** Plain reason a box is skipped, mirroring the eligibility rule order. */
function skipReason(box: RollBox, boxes: readonly RollBox[]): string {
  const hasChildren =
    (Array.isArray(box.children) && box.children.length > 0) ||
    boxes.some((other) => other.id !== box.id && other.parent === box.id)
  if (hasChildren) return 'Not a leaf box, so it is never rolled.'
  if (box.sealed === true) return 'Sealed after its behaviors passed.'
  if (typeof box.owner === 'string' && box.owner.trim()) return `Being worked on by ${box.owner.trim()}.`
  if (box.tasteLocked === true && box.kind !== 'backend') return 'Taste-locked visual work.'
  return ''
}

export default function Playground() {
  const [view, setView] = useState<View>('normal')
  const active = VIEWS.find((v) => v.id === view) ?? VIEWS[0]
  const boxes = active.boxes
  const picks = rankPicks(boxes, { rubric: RUBRIC, levels: LEVELS })
  const rank = new Map(picks.map((pick, index) => [pick.id, index + 1]))

  let summary: string
  if (boxes.length === 0) summary = 'Nothing to roll: the map is empty.'
  else if (picks.length === 0) summary = 'Nothing to roll: everything is sealed, being worked on or taste-locked.'
  else summary = `${picks.length} ${picks.length === 1 ? 'box can' : 'boxes can'} be rolled. Top pick: ${picks[0].title}.`

  return (
    <div className="min-h-full p-4 sm:p-8" style={PAPER}>
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Spin · eligibility</p>
          <h2 className="mt-1 font-dot text-2xl font-black tracking-[0.02em] uppercase">What can be rolled</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            A box is offered only when it is a leaf, not sealed, not claimed by anyone, and not taste-locked frontend work.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setView(v.id)}
                aria-pressed={view === v.id}
                className={`press min-h-9 rounded-[6px] border px-3 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  view === v.id
                    ? 'border-[var(--plastic-edge)] bg-foreground text-white'
                    : 'border-border bg-card hover:bg-secondary'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </section>

        <p className="rounded-[10px] border border-border bg-card px-4 py-3 text-sm font-bold" role="status">
          {summary}
        </p>

        {boxes.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {boxes.map((box) => {
              const ok = isEligible(box, boxes)
              const reason = ok ? '' : skipReason(box, boxes)
              const place = rank.get(box.id)
              return (
                <li key={box.id} className="material flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[10px] px-3 py-2.5">
                  <span className="font-dot text-sm font-black tracking-[0.02em] uppercase">{box.title || 'Untitled'}</span>
                  <span
                    className={`ml-auto rounded-[4px] border px-1.5 py-0.5 font-dot text-[10px] font-black tracking-[0.08em] uppercase ${
                      ok
                        ? 'border-[color-mix(in_srgb,var(--spec-1)_45%,var(--border))] bg-[color-mix(in_srgb,var(--spec-1)_12%,var(--card))] text-foreground'
                        : 'border-border bg-secondary text-muted-foreground'
                    }`}
                  >
                    {ok ? (place ? `Can roll · #${place}` : 'Can roll') : 'Skipped'}
                  </span>
                  {reason ? <p className="w-full text-xs leading-relaxed text-muted-foreground">{reason}</p> : null}
                </li>
              )
            })}
          </ul>
        ) : null}
      </div>
    </div>
  )
}
