import { useState, type CSSProperties } from 'react'
import { ArrowUpRight } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Playgrounds index',
  blurb: 'Preview of the playground shelf with three fake entries. Pick a card to see its pressed state; nothing opens and nothing is saved.',
}

/** Fake shelf entries — deliberately not real playground files. */
const FAKE_ENTRIES = [
  {
    id: 'claim-a-box',
    title: 'Claim a box',
    blurb: 'Pick a card on the map, claim it as yours, and watch the lock ring turn red.',
    accent: 'var(--spec-8)',
  },
  {
    id: 'needs-attention-inbox',
    title: 'Needs attention inbox',
    blurb: 'Agent questions waiting on the team, with a jump back to the box that asked.',
    accent: 'var(--spec-1)',
  },
  {
    id: 'draw-my-map',
    title: 'Draw my map',
    blurb: 'Paste an idea, get a draft tree of boxes, then approve or repair each branch.',
    accent: 'var(--spec-4)',
  },
]

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

export default function Playground() {
  const [picked, setPicked] = useState<string | null>(null)
  const pickedEntry = FAKE_ENTRIES.find((e) => e.id === picked)

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Sandbox preview · three fake entries</p>
        <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">Playgrounds</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
          This is what the real shelf looks like. The three cards below are fake: clicking one only selects it in this preview.
        </p>

        <ul className="mt-8 grid list-none gap-4 sm:grid-cols-3">
          {FAKE_ENTRIES.map((item, i) => {
            const active = picked === item.id
            return (
              <li key={item.id} className="flex">
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPicked((cur) => (cur === item.id ? null : item.id))}
                  className="material press group flex w-full flex-col rounded-[14px] p-4 text-left hover:-translate-y-0.5 hover:bg-[color-mix(in_srgb,var(--secondary)_45%,var(--plastic))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span
                      aria-hidden
                      className="grid size-8 place-items-center rounded-[7px] font-dot text-sm leading-none font-black text-white shadow-[inset_0_-2px_0_rgb(18_38_58/0.22)]"
                      style={{ backgroundColor: item.accent }}
                    >
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-[0.06em] text-muted-foreground uppercase transition-colors group-hover:text-foreground">
                      {active ? 'Picked' : 'Open'}
                      <ArrowUpRight className="size-3.5" aria-hidden />
                    </span>
                  </div>
                  <span className="mt-4 block font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">{item.title}</span>
                  <span className="mt-2 flex-1 text-[13px] leading-relaxed text-muted-foreground">{item.blurb}</span>
                  <code className="mt-4 inline-block self-start rounded-[5px] border border-border bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--ink-soft)]">
                    {item.id}
                  </code>
                </button>
              </li>
            )
          })}
        </ul>

        <p role="status" aria-live="polite" className="mt-6 text-xs leading-relaxed text-muted-foreground">
          {pickedEntry
            ? `Fake entry "${pickedEntry.title}" selected. It links nowhere on purpose; the real cards open #/playgrounds/<task-id>.`
            : 'Three fake entries. Pick one to see its pressed state; nothing leaves this preview.'}
        </p>
      </div>
    </div>
  )
}
