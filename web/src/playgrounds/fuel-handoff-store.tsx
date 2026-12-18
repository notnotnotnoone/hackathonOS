import { useState, type CSSProperties } from 'react'
import { GitBranch, GitCommit, Hand } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Handoff note and a fuel placeholder',
  blurb:
    'A box released with a handoff note: what is done, what is next, gotchas, the branch and the last commit. Fuel is shown as a greyed placeholder for now — all on fake in-memory data.',
}

type Handoff = {
  done: string
  next: string
  gotchas: string
  branch: string
  commit: string
  who: string
  at: string
  takenBy?: string
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const FAKE_HANDOFF: Handoff = {
  done: 'Voice capture turns speech into text and saves each answer.',
  next: 'Hook the quiz brain to saved answers and return three follow-up questions.',
  gotchas: 'Microphone permission only sticks on localhost or HTTPS; test from the team link.',
  branch: 'agent/quiz-brain',
  commit: '9f3c2ab',
  who: 'Priya · OpenCode',
  at: '2026-12-18T10:42:00.000Z',
}

const FUEL_BARS = ['Full', 'Half', 'Low', 'Out'] as const

export default function Playground() {
  const [takenBy, setTakenBy] = useState<string | null>(FAKE_HANDOFF.takenBy ?? null)

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake data · released box</p>
        <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">Quiz brain</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          When an agent leaves a box, it saves a short note and lets the box go. The note stays on the box for whoever picks it up next.
        </p>

        <div className="mt-6 space-y-4">
          <section className="material rounded-[14px] p-5" aria-labelledby="handoff-note-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Handoff note</p>
                <h2 id="handoff-note-title" className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">
                  Left by {FAKE_HANDOFF.who}
                </h2>
              </div>
              <span className="rounded-full border border-border bg-secondary px-2.5 py-1 text-[11px] font-bold tracking-[0.06em] text-muted-foreground uppercase">
                Released · ghost
              </span>
            </div>

            <dl className="mt-4 space-y-3">
              <div className="rounded-[10px] border border-border bg-card p-3.5">
                <dt className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase">Done</dt>
                <dd className="mt-1 text-sm leading-relaxed text-foreground">{FAKE_HANDOFF.done}</dd>
              </div>
              <div className="rounded-[10px] border border-border bg-card p-3.5">
                <dt className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase">Next</dt>
                <dd className="mt-1 text-sm leading-relaxed text-foreground">{FAKE_HANDOFF.next}</dd>
              </div>
              <div className="rounded-[10px] border border-border bg-card p-3.5">
                <dt className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase">Gotchas</dt>
                <dd className="mt-1 text-sm leading-relaxed text-foreground">{FAKE_HANDOFF.gotchas}</dd>
              </div>
            </dl>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex min-h-8 items-center gap-1.5 rounded-[6px] border border-border bg-secondary px-2.5 font-mono text-[12px] font-bold text-foreground">
                <GitBranch className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                {FAKE_HANDOFF.branch}
              </span>
              <span className="inline-flex min-h-8 items-center gap-1.5 rounded-[6px] border border-border bg-secondary px-2.5 font-mono text-[12px] font-bold text-foreground">
                <GitCommit className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                last commit {FAKE_HANDOFF.commit}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4">
              <button
                type="button"
                onClick={() => setTakenBy('Sam')}
                disabled={takenBy === 'Sam'}
                className="press inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-foreground px-3 text-xs font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-45"
              >
                <Hand className="size-3.5" aria-hidden />
                Claim this box
              </button>
              <p role="status" aria-live="polite" className="text-xs leading-relaxed text-muted-foreground">
                {takenBy === 'Sam'
                  ? 'Sam picked this box up. The handoff note stays on it and shows who claimed it.'
                  : 'Nobody has picked this box up yet.'}
              </p>
            </div>
          </section>

          <section className="material rounded-[14px] p-5 opacity-70" aria-labelledby="fuel-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fuel</p>
                <h2 id="fuel-title" className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">
                  Placeholder
                </h2>
              </div>
              <span className="rounded-full border border-dashed border-border bg-secondary px-2.5 py-1 text-[11px] font-bold tracking-[0.06em] text-muted-foreground uppercase">
                Placeholder
              </span>
            </div>

            <div
              role="img"
              aria-label="Fuel bar placeholder: four greyed segments, not wired up"
              className="mt-4 grid grid-cols-4 gap-1.5 rounded-[8px] border border-dashed border-border bg-secondary/60 p-1.5"
            >
              {FUEL_BARS.map((label) => (
                <span key={label} className="flex h-5 items-center justify-center rounded-[4px] bg-muted-foreground/15 text-[10px] font-bold tracking-[0.06em] text-muted-foreground uppercase">
                  {label}
                </span>
              ))}
            </div>

            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Fuel is a placeholder for now. It does not read anything yet; the reserved shape is a level (full, half, low or out) plus an optional note and time set.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
