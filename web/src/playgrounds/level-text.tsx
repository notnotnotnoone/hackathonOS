import { useState, type CSSProperties } from 'react'
import { BoxTraitTag } from '@/map/roll/BoxTraitTag'
import { TraitsSection } from '@/map/roll/TraitsControls'
import type { BoxTraits } from '@/map/roll/types'
import { traitsSignature, type TraitPatch } from '@/map/roll/traitsView'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Level text and traits',
  blurb: 'Frontend boxes show a plain level and sealed backend boxes show Sealed. The detail panel sets kind, importance, category, taste lock and seal.',
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const RUBRIC = [
  { name: 'Works in a live demo', weight: 40 },
  { name: 'Useful after the hackathon', weight: 30 },
  { name: 'Design', weight: 30 },
]

type FakeBox = { id: string; title: string; level: number; traits: BoxTraits }

const INITIAL: FakeBox[] = [
  { id: 'mic', title: 'Microphone', level: 4, traits: { kind: 'frontend', importance: 'hero', category: 'Works in a live demo' } },
  { id: 'ticker', title: 'Word ticker', level: 0, traits: { kind: 'frontend', importance: 'core', category: 'Design', tasteLocked: true } },
  { id: 'marking', title: 'Marking', level: 2, traits: { kind: 'backend', importance: 'core', category: 'Useful after the hackathon', sealed: true } },
  { id: 'sync', title: 'Sync', level: 1, traits: { kind: 'backend', importance: 'sidequest', category: 'Works in a live demo' } },
]

function applyPatch(traits: BoxTraits, patch: TraitPatch): BoxTraits {
  const next: BoxTraits = { ...traits }
  if (patch.kind !== undefined) next.kind = patch.kind
  if (patch.importance !== undefined) next.importance = patch.importance
  if (patch.category !== undefined) {
    if (patch.category === null || patch.category === '') delete next.category
    else next.category = patch.category
  }
  if (patch.tasteLocked !== undefined) {
    if (patch.tasteLocked) next.tasteLocked = true
    else delete next.tasteLocked
  }
  if (patch.sealed !== undefined) {
    if (patch.sealed) next.sealed = true
    else delete next.sealed
  }
  if (next.kind !== 'backend') delete next.sealed
  return next
}

export default function Playground() {
  const [boxes, setBoxes] = useState(INITIAL)
  const [selectedId, setSelectedId] = useState('mic')
  const selected = boxes.find((b) => b.id === selectedId) ?? boxes[0]

  const onTraits = async (patch: TraitPatch) => {
    setBoxes((prev) => prev.map((b) => (b.id === selected.id ? { ...b, traits: applyPatch(b.traits, patch) } : b)))
    return true
  }

  return (
    <div className="min-h-full p-4 sm:p-8" style={PAPER}>
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Spin · level text</p>
          <h2 className="mt-1 font-dot text-2xl font-black tracking-[0.02em] uppercase">Plain levels on boxes</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Frontend boxes show Lv. 4 and nothing at level 0. Sealed backend boxes show Sealed. Pick a box, then change
            its traits in the panel.
          </p>
        </section>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="flex flex-1 flex-col gap-2">
            {boxes.map((box) => (
              <button
                key={box.id}
                type="button"
                onClick={() => setSelectedId(box.id)}
                aria-pressed={selected.id === box.id}
                className={`press flex min-h-11 items-center gap-2 rounded-[8px] border bg-card px-3 text-left shadow-[0_2px_0_var(--plastic-edge)] ${
                  selected.id === box.id ? 'border-foreground' : 'border-border hover:bg-secondary'
                }`}
              >
                <span className="truncate font-mono text-sm font-bold">{box.title}</span>
                <BoxTraitTag box={box.traits} level={box.level} />
                <span className="ml-auto font-mono text-[11px] text-muted-foreground">{box.traits.kind ?? 'frontend'}</span>
              </button>
            ))}
          </div>

          <section className="material w-full rounded-[14px] p-5 sm:w-80" aria-label="Fake box details">
            <p className="text-xs text-muted-foreground">Top level</p>
            <h3 className="mt-1 font-dot text-[24px] leading-tight font-black tracking-[0.02em] uppercase">{selected.title}</h3>
            <TraitsSection
              key={traitsSignature(selected.traits)}
              box={selected.traits}
              rubric={RUBRIC}
              onTraits={onTraits}
            />
          </section>
        </div>
      </div>
    </div>
  )
}
