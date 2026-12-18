import { useState, type CSSProperties } from 'react'
import { RotateCcw } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Map store with history',
  blurb: 'Every saved change bumps the revision and keeps up to 50 snapshots. Restore an older version as a brand-new revision — all on fake in-memory data.',
}

type Snapshot = {
  revision: number
  at: string
  who: string
  summary: string
  idea: string
  boxes: string[]
}

const FAKE_HISTORY: Snapshot[] = [
  {
    revision: 7,
    at: '2026-12-18T10:21:00.000Z',
    who: 'Owner',
    summary: 'Linked Screen to Saved progress',
    idea: 'Study app: you talk to it and it quizzes you back.',
    boxes: ['Voice', 'Quiz brain', 'Screen', 'Saved progress'],
  },
  {
    revision: 6,
    at: '2026-12-18T10:14:00.000Z',
    who: 'Jeremy-Claude-2',
    summary: 'Claimed Quiz brain',
    idea: 'Study app: you talk to it and it quizzes you back.',
    boxes: ['Voice', 'Quiz brain', 'Screen', 'Saved progress'],
  },
  {
    revision: 5,
    at: '2026-12-18T10:03:00.000Z',
    who: 'Owner',
    summary: 'Added Saved progress',
    idea: 'Study app: you talk to it and it quizzes you back.',
    boxes: ['Voice', 'Quiz brain', 'Screen', 'Saved progress'],
  },
  {
    revision: 4,
    at: '2026-12-18T09:55:00.000Z',
    who: 'Owner',
    summary: 'Added Screen',
    idea: 'Study app: you talk to it and it quizzes you back.',
    boxes: ['Voice', 'Quiz brain', 'Screen'],
  },
  {
    revision: 3,
    at: '2026-12-18T09:48:00.000Z',
    who: 'Owner',
    summary: 'Added Quiz brain',
    idea: 'Study app: you talk to it and it quizzes you back.',
    boxes: ['Voice', 'Quiz brain'],
  },
  {
    revision: 2,
    at: '2026-12-18T09:44:00.000Z',
    who: 'Owner',
    summary: 'Added Voice',
    idea: 'Study app: you talk to it and it quizzes you back.',
    boxes: ['Voice'],
  },
  {
    revision: 1,
    at: '2026-12-18T09:40:00.000Z',
    who: 'Owner',
    summary: 'Wrote the idea',
    idea: 'Study app: you talk to it and it quizzes you back.',
    boxes: [],
  },
]

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const stamp = (iso: string) => iso.replace('T', ' ').replace('.000Z', ' UTC')

export default function Playground() {
  const [history, setHistory] = useState<Snapshot[]>(FAKE_HISTORY)
  const [restoredFrom, setRestoredFrom] = useState<number | null>(null)
  const [clock, setClock] = useState(0)
  const current = history[0]

  function restore(snapshot: Snapshot) {
    const next: Snapshot = {
      revision: current.revision + 1,
      at: new Date(Date.parse('2026-12-18T10:30:00.000Z') + clock * 60_000).toISOString(),
      who: 'Owner',
      summary: `Restored revision ${snapshot.revision}`,
      idea: snapshot.idea,
      boxes: [...snapshot.boxes],
    }
    setHistory((list) => [next, ...list].slice(0, 50))
    setRestoredFrom(snapshot.revision)
    setClock((n) => n + 1)
  }

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake data · in-memory store</p>
        <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">One map, with history</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Every saved change increments the revision and keeps a snapshot (the last 50 survive). Restoring an old version writes it back as a brand-new
          revision. Everything below is fake and lives only in this preview.
        </p>

        <div className="mt-6 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <section className="material rounded-[14px] p-5" aria-labelledby="current-map-title">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Current map.json</p>
                <h2 id="current-map-title" className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">
                  Revision {current.revision}
                </h2>
              </div>
              <span
                aria-hidden
                className="grid size-9 place-items-center rounded-[8px] font-dot text-sm leading-none font-black text-white shadow-[inset_0_-2px_0_rgb(18_38_58/0.22)]"
                style={{ backgroundColor: 'var(--spec-4)' }}
              >
                {String(current.revision).padStart(2, '0')}
              </span>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-foreground">{current.idea}</p>

            <div className="mt-4">
              <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Boxes ({current.boxes.length})</p>
              {current.boxes.length === 0 ? (
                <p className="mt-2 text-[13px] text-muted-foreground">No boxes yet.</p>
              ) : (
                <ul className="mt-2 flex list-none flex-wrap gap-2">
                  {current.boxes.map((box) => (
                    <li key={box} className="rounded-[6px] border border-border bg-secondary px-2.5 py-1 text-xs font-bold">
                      {box}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <p role="status" aria-live="polite" className="mt-5 rounded-[8px] border border-border bg-secondary px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              {restoredFrom === null
                ? `Latest save by ${current.who} at ${stamp(current.at)}.`
                : `Restored revision ${restoredFrom} as revision ${current.revision}. A new snapshot was added; nothing was lost.`}
            </p>
          </section>

          <section className="material rounded-[14px] p-5" aria-labelledby="history-title">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">GET /api/history</p>
                <h2 id="history-title" className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">
                  Version list
                </h2>
              </div>
              <span className="rounded-full border border-border bg-secondary px-2.5 py-1 text-[11px] font-bold tracking-[0.06em] uppercase">
                {history.length} {history.length === 1 ? 'snapshot' : 'snapshots'} · kept up to 50
              </span>
            </div>

            <ol className="mt-4 max-h-[26rem] list-none space-y-2 overflow-auto pr-1">
              {history.map((snap) => {
                const isCurrent = snap.revision === current.revision
                return (
                  <li
                    key={snap.revision}
                    className={`flex flex-wrap items-center gap-3 rounded-[10px] border px-3 py-2.5 ${
                      isCurrent ? 'border-foreground/25 bg-[color-mix(in_srgb,var(--secondary)_65%,var(--plastic))]' : 'border-border bg-card'
                    }`}
                  >
                    <span className="font-num text-xl leading-none font-extrabold tabular-nums">#{snap.revision}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-bold">{snap.summary}</span>
                      <span className="block text-[11px] text-muted-foreground">
                        {stamp(snap.at)} · {snap.who}
                      </span>
                    </span>
                    {isCurrent && (
                      <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] uppercase">Latest</span>
                    )}
                    <button
                      type="button"
                      onClick={() => restore(snap)}
                      aria-label={`Restore revision ${snap.revision}`}
                      className="press inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 text-xs font-bold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <RotateCcw className="size-3.5" aria-hidden />
                      Restore
                    </button>
                  </li>
                )
              })}
            </ol>
          </section>
        </div>
      </div>
    </div>
  )
}
