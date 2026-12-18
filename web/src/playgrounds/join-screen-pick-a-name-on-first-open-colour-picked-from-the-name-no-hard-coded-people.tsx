import { useState, type CSSProperties } from 'react'
import { RotateCcw } from 'lucide-react'
import { JoinCard } from '@/map/PeopleUI'
import { cleanName, PERSON_PALETTE, personOf } from '@/map/person'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Join by name',
  blurb:
    'First open in share mode asks for a name, remembers it, and picks the colour and initial from the name with a stable hash into ten accessible colours.',
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const CAPS = 'text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase'
const BTN =
  'press inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

const SAMPLE_NAMES = ['Sam', 'Priya', 'Lee', 'Alex', 'Noor', 'Mateo']

export default function Playground() {
  const [joined, setJoined] = useState<string | null>(null)
  const [round, setRound] = useState(0)

  const reset = () => {
    setJoined(null)
    setRound((n) => n + 1)
  }

  return (
    <div className="relative min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={CAPS}>Fake data · first open in share mode</p>
            <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">
              Pick a name
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Type a name (up to 40 characters) and press Enter to join. In the real app it is saved in localStorage, sent as the
              <code className="mx-1 rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">x-hos-name</code>
              header on every request, and added as <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">?name=</code> on
              the live stream. Local mode skips this card and starts as You.
            </p>
          </div>
          <button type="button" className={BTN} onClick={reset}>
            <RotateCcw className="size-3.5" aria-hidden /> Try again
          </button>
        </div>

        <div className="mt-8 grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_300px]">
          <div className="relative min-h-[340px] overflow-hidden rounded-[14px] border border-border bg-[var(--paper)] p-4">
            <p className={CAPS}>Preview · 360px card over the map</p>
            <div className="pointer-events-none absolute inset-0 opacity-40">
              <div className="absolute top-8 left-6 h-16 w-40 rounded-[14px] border border-border bg-card" />
              <div className="absolute top-16 right-8 h-14 w-36 rounded-[14px] border border-border bg-card" />
              <div className="absolute bottom-8 left-16 h-14 w-44 rounded-[14px] border border-border bg-card" />
            </div>
            {joined === null ? (
              <div className="absolute inset-0 grid place-items-center p-4">
                <JoinCard key={round} onJoin={(next) => setJoined(cleanName(next))} />
              </div>
            ) : (
              <div className="relative grid min-h-[300px] place-items-center p-4">
                <div className="material w-[min(360px,100%)] rounded-[14px] p-5 text-sm" data-testid="joined-summary">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className="grid size-12 shrink-0 place-items-center rounded-full text-base font-bold ring-2 ring-white"
                      style={{ background: personOf(joined).color, color: personOf(joined).text }}
                    >
                      {personOf(joined).initial}
                    </span>
                    <div className="min-w-0">
                      <p className={CAPS}>Joined</p>
                      <h2 className="truncate font-dot text-2xl leading-none font-black tracking-[0.02em] uppercase">{joined}</h2>
                    </div>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                    Name saved in localStorage, colour and initial picked from the name with a stable hash. The join card is gone; rename
                    yourself later from the Who’s here list.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {['Sam', 'Priya', 'Lee', 'Alex'].map((name) => (
                      <span
                        key={name}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-bold ${
                          name.toLowerCase() === joined.toLowerCase()
                            ? 'border-foreground bg-secondary text-foreground'
                            : 'border-border text-muted-foreground'
                        }`}
                      >
                        <span
                          aria-hidden
                          className="grid size-4 place-items-center rounded-full text-[8px] font-bold"
                          style={{ background: personOf(name).color, color: personOf(name).text }}
                        >
                          {personOf(name).initial}
                        </span>
                        {name}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="press mt-4 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[6px] border border-border bg-card px-3.5 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    onClick={reset}
                  >
                    <RotateCcw className="size-3.5" aria-hidden /> Change name
                  </button>
                </div>
              </div>
            )}
          </div>

          <aside className="flex flex-col gap-4">
            <section className="material rounded-[14px] p-4">
              <p className={CAPS}>Colour from the name</p>
              <h2 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">Ten accessible colours</h2>
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                A deterministic hash of the name picks one of ten saturated backgrounds; white text clears WCAG AA on every one. Same name,
                same colour, every time.
              </p>
              <ul className="mt-3 flex list-none flex-wrap gap-1.5">
                {SAMPLE_NAMES.map((name) => {
                  const p = personOf(name)
                  return (
                    <li
                      key={name}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card py-1 pr-2.5 pl-1 text-[11px] font-medium"
                    >
                      <span
                        aria-hidden
                        className="grid size-6 place-items-center rounded-full text-[10px] font-bold"
                        style={{ background: p.color, color: p.text }}
                      >
                        {p.initial}
                      </span>
                      {name}
                    </li>
                  )
                })}
              </ul>
              <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Palette swatches">
                {PERSON_PALETTE.map((colour) => (
                  <span key={colour} className="size-5 rounded-[5px] border border-black/10" style={{ background: colour }} title={colour} />
                ))}
              </div>
            </section>

            <section className="material rounded-[14px] p-4">
              <p className={CAPS}>No hard-coded people</p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                The old hard-coded people table is gone. Any name works, and the team size is unlimited. Local mode starts as
                “You” and skips the join card.
              </p>
            </section>
          </aside>
        </div>
      </div>
    </div>
  )
}
