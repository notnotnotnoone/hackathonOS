import { useState, type CSSProperties } from 'react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'hos update, ping and suggestions',
  blurb: 'Replay hos update, ping and a typo against a fake box: watch its two status lines, percent bar and ping card fill in.',
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

type Live = { lines: [string, string]; pct: number | null; who: string; at: string }
type Ping = { to: string; from: string; text: string; box: string | null }
type Step = {
  label: string
  cmd: string
  out: string
  tone: 'ok' | 'err'
  claimed?: boolean
  live?: Live | null
  ping?: Ping
}

const AGENT = 'Priya-k3f9'

const STEPS: Step[] = [
  {
    label: 'claim the box',
    cmd: 'hos claim voice/waveform',
    out: 'Claimed voice/waveform as Priya-k3f9.',
    tone: 'ok',
    claimed: true,
  },
  {
    label: 'update at 40%',
    cmd: 'hos update voice/waveform --pct 40 "built the scrub bar" "wiring range colors"',
    out: 'Updated voice/waveform (40%): built the scrub bar / wiring range colors',
    tone: 'ok',
    live: { lines: ['built the scrub bar', 'wiring range colors'], pct: 40, who: AGENT, at: '10:42' },
  },
  {
    label: 'update without pct keeps 40%',
    cmd: 'hos update voice/waveform "scrub bar works" "adding timestamps"',
    out: 'Updated voice/waveform: scrub bar works / adding timestamps',
    tone: 'ok',
    live: { lines: ['scrub bar works', 'adding timestamps'], pct: 40, who: AGENT, at: '10:48' },
  },
  {
    label: 'ping a person',
    cmd: 'hos ping jeremy "need your call on the login flow" --box voice/waveform',
    out: 'Pinged Jeremy about voice/waveform: need your call on the login flow',
    tone: 'ok',
    ping: { to: 'Jeremy', from: 'Priya', text: 'need your call on the login flow', box: 'voice/waveform' },
  },
  {
    label: 'typo is refused safely',
    cmd: 'hos update volce-wave "should not land"',
    out: 'No box named volce-wave. Did you mean: voice/waveform?',
    tone: 'err',
  },
  {
    label: '100% still does not finish it',
    cmd: 'hos update voice/waveform --pct 100 "all coded" "please check"',
    out: 'Updated voice/waveform (100%): all coded / please check',
    tone: 'ok',
    live: { lines: ['all coded', 'please check'], pct: 100, who: AGENT, at: '11:01' },
  },
]

export default function Playground() {
  const [index, setIndex] = useState(0)
  const step = STEPS[index]
  const upTo = STEPS.slice(0, index + 1)
  const claimed = upTo.some((s) => s.claimed)
  let live: Live | null | undefined
  for (const s of upTo) if (s.live !== undefined) live = s.live
  const pings = upTo.filter((s) => s.ping).map((s) => s.ping as Ping)

  return (
    <div className="min-h-full p-4 sm:p-8" style={PAPER}>
      <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="material rounded-[14px] p-4 sm:p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake replay</p>
          <h2 className="mt-1 font-dot text-2xl font-black tracking-[0.02em] uppercase">hos update, ping and suggestions</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Each button runs one sample command against the fake map below. Nothing is saved or sent.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {STEPS.map((s, i) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setIndex(i)}
                className={`press min-h-9 rounded-[6px] border px-2.5 text-xs font-bold ${
                  i === index
                    ? 'border-foreground bg-foreground text-white'
                    : 'border-border bg-card text-foreground hover:bg-secondary'
                }`}
              >
                {i + 1}. {s.label}
              </button>
            ))}
          </div>

          <div className="mt-5 rounded-[10px] border border-border bg-[var(--ink,#17150f)] p-3 font-mono text-[12px] leading-relaxed text-[#f5f1e6]">
            {upTo.map((s) => (
              <div key={s.cmd} className="mb-2 last:mb-0">
                <div className="break-all text-[#c9c2aa]">
                  <span className="mr-1 text-[#8fbf9f]">$</span>
                  {s.cmd}
                </div>
                <div className={s.tone === 'err' ? 'text-[#ff9c8a]' : 'text-[#f5f1e6]'}>{s.out}</div>
              </div>
            ))}
          </div>
        </section>

        <div className="grid content-start gap-4">
          <section className="material rounded-[14px] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Box on the map</p>
                <h3 className="mt-1 font-dot text-xl font-black tracking-[0.02em] uppercase">voice/waveform</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {claimed ? `Claimed by ${AGENT}` : 'Free to claim'}
                </p>
              </div>
              <span
                className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                  claimed
                    ? 'border-[var(--warning)] bg-[color-mix(in_srgb,var(--warning)_16%,var(--plastic))]'
                    : 'border-border bg-secondary text-muted-foreground'
                }`}
              >
                {claimed ? 'building' : 'ghost'}
              </span>
            </div>

            <div className="mt-4 rounded-[10px] border border-border bg-card p-3">
              {live ? (
                <>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground uppercase">Status</span>
                    <span className="font-num text-sm font-extrabold">{live.pct === null ? 'no percent yet' : `${live.pct}%`}</span>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
                    <div
                      className="h-full rounded-full bg-[var(--spec-4)] transition-[width] duration-300"
                      style={{ width: `${live.pct ?? 0}%` }}
                    />
                  </div>
                  <dl className="mt-3 grid gap-1.5 text-sm">
                    <div className="grid grid-cols-[52px_1fr] gap-2">
                      <dt className="text-xs font-bold text-muted-foreground">Done</dt>
                      <dd className="font-medium">{live.lines[0] || '—'}</dd>
                    </div>
                    <div className="grid grid-cols-[52px_1fr] gap-2">
                      <dt className="text-xs font-bold text-muted-foreground">Next</dt>
                      <dd className="font-medium">{live.lines[1] || '—'}</dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                    {live.pct === 100 ? '100% is still building: only hos done finishes a box. ' : 'The percent is the agent\'s own estimate. '}
                    {live.who} at {live.at}
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No status yet. Run the update sample to fill the two lines and bar.</p>
              )}
            </div>
            {step.tone === 'err' && (
              <p className="mt-3 rounded-[8px] border border-[var(--destructive)] bg-[color-mix(in_srgb,var(--destructive)_10%,var(--plastic))] px-3 py-2 text-xs font-bold text-foreground">
                The typo command changed nothing. It printed the near match and stopped.
              </p>
            )}
          </section>

          <section className="material rounded-[14px] p-4 sm:p-5">
            <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Pings sent</p>
            {pings.length ? (
              <ul className="mt-2 grid gap-2">
                {pings.map((p) => (
                  <li key={p.text} className="rounded-[10px] border border-border bg-card p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-sm font-bold">
                        {p.from} pinged {p.to}
                      </span>
                      <span className="text-[11px] font-bold text-muted-foreground">{p.box}</span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed">{p.text}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">No pings yet. The ping step adds a card for Jeremy.</p>
            )}
            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
              Real pings are saved on the map and shown in the team&apos;s needs-you list.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
