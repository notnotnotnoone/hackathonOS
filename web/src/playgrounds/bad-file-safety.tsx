import { useState, type CSSProperties } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Bad file safety',
  blurb: 'Break map.json by hand and the server keeps serving the last good map, adding exactly one needs attention notice. Fix the file and it is adopted again.',
}

type FakeBox = {
  id: string
  title: string
  status: 'ghost' | 'building' | 'solid'
}

type FakeNeed = {
  id: string
  from: string
  box: string | null
  text: string
}

type FakeMap = {
  revision: number
  idea: string
  open: boolean
  boxes: FakeBox[]
  needs: FakeNeed[]
}

const FAKE_MAP: FakeMap = {
  revision: 12,
  idea: 'Study app: you talk to it and it quizzes you back.',
  open: true,
  boxes: [
    { id: 'voice', title: 'Voice', status: 'solid' },
    { id: 'quiz', title: 'Quiz brain', status: 'building' },
    { id: 'screen', title: 'Screen', status: 'ghost' },
  ],
  needs: [{ id: 'need-1', from: 'Priya-Claude-2', box: 'quiz', text: 'Need to settle the transcript shape going into Quiz brain. OK?' }],
}

const BROKEN_NOTICE_ID = 'broken-map-notice'

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const STATUS_LABEL: Record<FakeBox['status'], string> = {
  ghost: 'Ghost',
  building: 'Building',
  solid: 'Solid',
}

export default function Playground() {
  const [map, setMap] = useState<FakeMap>(FAKE_MAP)
  const [broken, setBroken] = useState(false)
  const [status, setStatus] = useState('map.json is valid. The server is serving revision 12.')

  function corruptFile() {
    if (broken) return
    setBroken(true)
    setMap((prev) => {
      if (prev.needs.some((n) => n.id === BROKEN_NOTICE_ID)) return prev
      return {
        ...prev,
        needs: [
          ...prev.needs,
          {
            id: BROKEN_NOTICE_ID,
            from: 'server',
            box: null,
            text: `map.json was broken; serving last good version (rev ${prev.revision})`,
          },
        ],
      }
    })
    setStatus(`Broken file ignored. Last good version (rev ${map.revision}) is still being served; one needs attention notice was added.`)
  }

  function fixFile() {
    if (!broken) return
    setBroken(false)
    setMap((prev) => ({
      ...prev,
      needs: prev.needs.filter((n) => n.id !== BROKEN_NOTICE_ID),
    }))
    setStatus(`Valid JSON again. The server adopted the hand-fixed file at revision ${map.revision}.`)
  }

  const filePreview = broken
    ? '{\n  "revision": 12,\n  "idea": "Study app...",\n  "boxes": "oops",\n  "needs": [   <-- missing close\n'
    : JSON.stringify(
        {
          revision: map.revision,
          idea: map.idea,
          open: map.open,
          boxes: map.boxes.map((b) => ({ id: b.id, title: b.title, status: b.status })),
          needs: map.needs,
        },
        null,
        2,
      )

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake data · no disk, no network</p>
        <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">A broken file never takes the page down</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Corrupt the fake map.json and watch the server keep serving the last good map, warn once, and add one needs attention entry. Fix the file and the
          valid version is adopted again.
        </p>

        <div className="mt-6 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="material rounded-[14px] p-5" aria-labelledby="served-map-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">What the page sees</p>
                <h2 id="served-map-title" className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">
                  Last good map · rev {map.revision}
                </h2>
              </div>
              <span
                className={`rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-[0.06em] uppercase ${
                  broken ? 'border-[var(--spec-8)] bg-[color-mix(in_srgb,var(--spec-8)_18%,var(--plastic))]' : 'border-border bg-secondary'
                }`}
              >
                {broken ? 'Serving cached copy' : 'Healthy'}
              </span>
            </div>

            <p className="mt-3 text-sm leading-relaxed">{map.idea}</p>
            <ul className="mt-4 flex list-none flex-wrap gap-2">
              {map.boxes.map((box) => (
                <li key={box.id} className="rounded-[6px] border border-border bg-secondary px-2.5 py-1 text-xs font-bold">
                  {box.title} <span className="font-normal text-muted-foreground">· {STATUS_LABEL[box.status]}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5">
              <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Needs attention ({map.needs.length})</p>
              <ul className="mt-2 list-none space-y-2">
                {map.needs.map((need) => {
                  const isBrokenNotice = need.id === BROKEN_NOTICE_ID
                  return (
                    <li
                      key={need.id}
                      className={`flex items-start gap-2.5 rounded-[10px] border px-3 py-2.5 ${
                        isBrokenNotice
                          ? 'border-[var(--spec-8)] bg-[color-mix(in_srgb,var(--spec-8)_12%,var(--plastic))]'
                          : 'border-border bg-card'
                      }`}
                    >
                      {isBrokenNotice ? (
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[var(--spec-8)]" aria-hidden />
                      ) : (
                        <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full" style={{ backgroundColor: 'var(--spec-1)' }} />
                      )}
                      <span className="min-w-0">
                        <span className="block text-[13px] leading-relaxed font-bold">{need.text}</span>
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">from {need.from}</span>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          </section>

          <div className="flex flex-col gap-4">
            <section className="material rounded-[14px] p-5" aria-labelledby="file-title">
              <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">On the server laptop</p>
              <h2 id="file-title" className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">
                .canvas/data/map.json
              </h2>

              <pre className="mt-3 max-h-56 overflow-auto rounded-[8px] border border-border bg-secondary p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-foreground">
                {filePreview}
              </pre>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={corruptFile}
                  disabled={broken}
                  className="press inline-flex min-h-11 items-center gap-2 rounded-[6px] bg-foreground px-3.5 text-sm font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <AlertTriangle className="size-4" aria-hidden />
                  Corrupt the file
                </button>
                <button
                  type="button"
                  onClick={fixFile}
                  disabled={!broken}
                  className="press inline-flex min-h-11 items-center gap-2 rounded-[6px] border border-border bg-card px-3.5 text-sm font-bold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <RotateCcw className="size-4" aria-hidden />
                  Fix the file
                </button>
              </div>

              <p
                role="status"
                aria-live="polite"
                className="mt-4 rounded-[8px] border border-border bg-secondary px-3 py-2 text-xs leading-relaxed text-muted-foreground"
              >
                {status}
              </p>
            </section>

            <section className="material rounded-[14px] p-5">
              <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">What the server does</p>
              <ul className="mt-2 list-none space-y-1.5 text-[13px] leading-relaxed text-muted-foreground">
                <li>• Keeps the last good map in memory and serves it with HTTP 200.</li>
                <li>• Logs one warning line and adds one needs attention notice per broken episode.</li>
                <li>• Drops unknown links, slice ids and needs, breaks parent cycles and clamps strings on read.</li>
                <li>• Adopts the file again as soon as it parses cleanly.</li>
              </ul>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
