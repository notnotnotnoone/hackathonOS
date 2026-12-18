import { useState } from 'react'
import { Plus } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Example playground',
  blurb: 'A tiny click counter that proves the sandbox works. Click a few times, then press Reset in the top bar to remount it.',
}

const FAKE_BOXES = ['Map canvas', 'Claim dialog', 'Needs attention list']

export default function Playground() {
  const [clicks, setClicks] = useState(0)
  const [boxes, setBoxes] = useState<string[]>([])

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-3xl gap-4 sm:grid-cols-[1.2fr_1fr]">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake counter</p>
          <h2 className="mt-1 font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">Click state lives here</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Nothing is saved, shared, or sent to the server. Press Reset in the top bar and this counter goes back to zero because the
            playground remounts from scratch.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setClicks((n) => n + 1)}
              className="press inline-flex min-h-11 items-center gap-2 rounded-[6px] bg-foreground px-4 text-sm font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Plus className="size-4" aria-hidden />
              Add a click
            </button>
            <p className="flex items-baseline gap-2" aria-live="polite">
              <span className="font-num text-4xl leading-none font-extrabold" data-testid="click-count">
                {clicks}
              </span>
              <span className="text-xs font-bold tracking-[0.06em] text-muted-foreground uppercase">{clicks === 1 ? 'click' : 'clicks'}</span>
            </p>
          </div>
        </section>

        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake boxes</p>
          <h2 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">Pick a part</h2>
          <ul className="mt-3 flex list-none flex-wrap gap-2">
            {FAKE_BOXES.map((box, i) => {
              const picked = boxes.includes(box)
              return (
                <li key={box}>
                  <button
                    type="button"
                    aria-pressed={picked}
                    onClick={() => setBoxes((list) => (list.includes(box) ? list.filter((b) => b !== box) : [...list, box]))}
                    className={`press inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border px-2.5 text-xs font-bold ${
                      picked ? 'border-transparent text-white' : 'border-border bg-card text-foreground hover:bg-secondary'
                    }`}
                    style={picked ? { backgroundColor: ['var(--spec-1)', 'var(--spec-4)', 'var(--spec-8)'][i % 3] } : undefined}
                  >
                    {box}
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
            {boxes.length === 0 ? 'Nothing picked yet.' : `${boxes.length} picked: ${boxes.join(', ')}.`}
          </p>
        </section>
      </div>
    </div>
  )
}
