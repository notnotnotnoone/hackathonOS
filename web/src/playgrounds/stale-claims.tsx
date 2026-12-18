import { useState, type CSSProperties } from 'react'
import { BellRing, CircleCheck, Clock, Copy, Hand, MessageSquareWarning } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Stale claims',
  blurb: 'Move a fake clock forward: a claimed box goes quiet at 20 minutes, shows a release countdown from 40, and becomes free at 45.',
}

const QUIET_AT = 20
const WARN_AT = 40
const RELEASE_AT = 45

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
const BTN_DARK =
  'press inline-flex min-h-9 items-center gap-1.5 rounded-[6px] bg-foreground px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

type Phase = 'active' | 'quiet' | 'released'

function phaseAt(minutes: number): Phase {
  if (minutes >= RELEASE_AT) return 'released'
  if (minutes >= QUIET_AT) return 'quiet'
  return 'active'
}

export default function Playground() {
  const [minutes, setMinutes] = useState(0)
  const phase = phaseAt(minutes)
  const quiet = phase === 'quiet'
  const released = phase === 'released'
  const remaining = Math.max(0, RELEASE_AT - minutes)
  const showCountdown = quiet && minutes >= WARN_AT

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={CAPS}>Fake data · server sweeper preview</p>
            <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">
              Quiet claims, then free
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              A claimed box is quiet after {QUIET_AT} minutes with no signal. It stays claimed, and the team is nudged. At {RELEASE_AT}{' '}
              minutes silent the server releases it so someone else can pick it up.
            </p>
          </div>
          <span className="material shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold tracking-[0.06em] uppercase">
            {released ? 'Claim released' : quiet ? 'Quiet claim' : 'Claim active'}
          </span>
        </div>

        <div className="material mt-6 grid gap-4 rounded-[14px] p-4 sm:grid-cols-[1.3fr_0.7fr] sm:items-center">
          <div>
            <label htmlFor="fake-clock" className={CAPS}>
              Clock · {minutes} minutes since last signal
            </label>
            <input
              id="fake-clock"
              type="range"
              min={0}
              max={50}
              step={1}
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
              className="mt-2 h-9 w-full cursor-pointer"
              style={{ accentColor: 'var(--ink)' }}
            />
            <div className="mt-1 flex justify-between text-[10px] font-bold text-muted-foreground">
              <span>0 · active</span>
              <span className="text-[var(--spec-8)]">20 quiet</span>
              <span>40 warn</span>
              <span>45 released</span>
            </div>
          </div>
          <div className="rounded-[10px] border border-border bg-[var(--paper)] px-3 py-2">
            <p className={CAPS}>Estimated time left</p>
            <p className="mt-1 flex items-baseline gap-1.5" aria-live="polite">
              <span className="font-num text-4xl leading-none font-extrabold tabular-nums" data-testid="time-left">
                {released ? '0' : String(Math.round(remaining))}
              </span>
              <span className="text-xs font-bold tracking-[0.06em] text-muted-foreground uppercase">min</span>
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {released
                ? `Released after ${RELEASE_AT} minutes silent`
                : quiet
                  ? `Quiet since minute ${QUIET_AT}`
                  : 'Signals from work keep this clock at zero'}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-[1.15fr_0.85fr]">
          <section className="material overflow-hidden rounded-[14px]" aria-label="Fake map box">
            <div className="flex items-center gap-2 border-b border-border px-3.5 py-2.5">
              <span className={CAPS}>Fake map · one box</span>
              <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold text-muted-foreground">
                <Clock className="size-3" aria-hidden /> rev {released ? 9 : quiet ? 7 : 3}
              </span>
            </div>
            <div className="p-3.5">
              <div
                className={`rounded-[10px] border bg-card px-3 py-3 shadow-[0_2px_0_var(--plastic-edge)] ${
                  quiet
                    ? 'border-[var(--spec-8)]'
                    : released
                      ? 'border-dashed border-border'
                      : 'border-[color-mix(in_srgb,var(--success)_45%,white)]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`size-2.5 shrink-0 rounded-full ${
                      released ? 'border border-dashed border-muted-foreground' : quiet ? 'bg-[var(--spec-8)]' : 'bg-success'
                    }`}
                    aria-hidden
                  />
                  <span className="truncate font-dot text-lg leading-none font-black tracking-[0.02em] uppercase">Voice wave</span>
                  <span
                    className={`ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      released
                        ? 'border-border bg-secondary text-muted-foreground'
                        : quiet
                          ? 'border-[var(--spec-8)] bg-[color-mix(in_srgb,var(--spec-8)_12%,var(--card))] text-foreground'
                          : 'border-[color-mix(in_srgb,var(--success)_40%,white)] bg-[color-mix(in_srgb,var(--success)_8%,var(--card))] text-[var(--success)]'
                    }`}
                  >
                    {released ? (
                      <CircleCheck className="size-3" aria-hidden />
                    ) : quiet ? (
                      <MessageSquareWarning className="size-3" aria-hidden />
                    ) : null}
                    {released ? 'Free' : quiet ? 'Quiet' : 'Active'}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                  {released
                    ? 'No owner. The claim was released with no owner, so anyone can claim it again.'
                    : quiet
                      ? 'Owner: Wave agent · silent since minute 20. Still claimed, waiting for a nudge.'
                      : 'Owner: Wave agent · last signal just now. The progress bar and status appear here.'}
                </p>

                {showCountdown && (
                  <div
                    role="status"
                    className="mt-3 flex items-center gap-2 rounded-[8px] border border-[var(--spec-8)] bg-[color-mix(in_srgb,var(--spec-8)_10%,var(--card))] px-2.5 py-2 text-[11px] font-bold"
                  >
                    <BellRing className="size-3.5 shrink-0" aria-hidden />
                    Claim will be released in {Math.round(remaining)} minute{remaining === 1 ? '' : 's'} (minute {RELEASE_AT}).
                  </div>
                )}
              </div>

              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                {released
                  ? 'Sweeper release · history entry credited to system.'
                  : quiet
                    ? 'Quiet claims appear in the team needs-you list until a signal arrives.'
                    : 'Waiting for the quiet threshold. Move the clock past 20 minutes.'}
              </p>
            </div>
          </section>

          <section className="material rounded-[14px] p-3.5" aria-label="Needs you and history">
            <p className={CAPS}>{released ? 'History note' : 'Needs you'}</p>
            {released ? (
              <div className="mt-2 rounded-[10px] border border-border bg-[var(--paper)] px-3 py-2.5">
                <p className="text-[11px] leading-relaxed">
                  <span className="font-bold">system:</span> released: Voice wave after {RELEASE_AT} minutes silent
                </p>
                <p className="mt-1.5 text-[10px] text-muted-foreground">Why it shows: the team can see why the claim vanished.</p>
              </div>
            ) : quiet ? (
              <div className="mt-2 rounded-[10px] border border-[var(--spec-8)] bg-[var(--paper)] px-3 py-2.5">
                <p className="text-[11px] leading-relaxed">
                  <span className="font-bold">Voice wave</span> has been quiet since minute {QUIET_AT}. Give the agent a nudge or say
                  it is still working.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <button type="button" className={BTN_DARK} title="Demo button in this playground">
                    <Copy className="size-3.5" aria-hidden /> Copy nudge
                  </button>
                  <button type="button" className={BTN} title="Demo button in this playground">
                    <Hand className="size-3.5" aria-hidden /> Still working
                  </button>
                </div>
                <p className="mt-2 text-[10px] text-muted-foreground">
                  Demo buttons: in this preview they are not wired. On the real map, Still working sends keep and clears quiet.
                </p>
              </div>
            ) : (
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                Nothing needs you yet. At minute {QUIET_AT} this box shows up here with Copy nudge and Still working.
              </p>
            )}
          </section>
        </div>

        <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
          Fake data only: the clock slider drives one preview state. The real server sweeper runs every 30 seconds, flags a claim quiet at
          20 minutes, and releases it at 45 minutes in a normal history revision credited to system.
        </p>
      </div>
    </div>
  )
}
