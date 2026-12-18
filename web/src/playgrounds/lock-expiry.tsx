import { useState, type CSSProperties } from 'react'
import { Check, Clock, GitBranch, GitMerge, Lock, MessageSquare, RefreshCw } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Lock colours and expiry',
  blurb:
    'Move a fake clock forward: a claimed box is red, a passed review turns it amber, a merged branch clears it, and a silent agent is released at 45 minutes.',
}

const QUIET_AT = 20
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
  'press inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-45'
const BTN_DARK =
  'press inline-flex min-h-9 items-center gap-1.5 rounded-[6px] bg-foreground px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-45'

const RED = 'var(--destructive)'
const AMBER = 'var(--warning)'

type LockColour = 'red' | 'amber' | null
type Verdict = 'pass' | 'skip' | 'hold'
type Claim = { owner: string; branch: string; claimedAt: number; lastSignal: number; active: boolean }
type Review = { verdict: Verdict; at: number }
type LogLine = { at: number; text: string }

const isVerdict = (v: Verdict) => v === 'pass' || v === 'skip' || v === 'hold'

function computeLock(claim: Claim | null, reviews: Review[], merged: boolean): LockColour {
  if (!claim || merged) return null
  const afterClaim = reviews.filter((r) => r.at >= claim.claimedAt)
  const reviewed = afterClaim.some((r) => isVerdict(r.verdict))
  if (!claim.active) return reviewed ? 'amber' : null
  if (!afterClaim.length) return 'red'
  return reviewed ? 'amber' : null
}

function lockLabel(lock: LockColour) {
  if (lock === 'red') return 'Red lock'
  if (lock === 'amber') return 'Amber lock'
  return 'No lock'
}

export default function Playground() {
  const [now, setNow] = useState(0)
  const [claim, setClaim] = useState<Claim | null>({
    owner: 'Wave agent',
    branch: 'agent/voice-wave',
    claimedAt: 0,
    lastSignal: 0,
    active: true,
  })
  const [reviews, setReviews] = useState<Review[]>([])
  const [merged, setMerged] = useState(false)
  const [releasedAt, setReleasedAt] = useState<number | null>(null)
  const [log, setLog] = useState<LogLine[]>([{ at: 0, text: 'Claim accepted: Wave agent on agent/voice-wave' }])

  const lock = computeLock(claim, reviews, merged)
  const active = !!claim && claim.active
  const silence = claim && claim.active ? now - claim.lastSignal : 0
  const quiet = active && silence >= QUIET_AT
  const left = active ? Math.max(0, RELEASE_AT - silence) : 0
  const latestReview = reviews.length ? reviews[reviews.length - 1] : null

  const addLog = (at: number, text: string) => setLog((prev) => [...prev, { at, text }])

  const advance = (minutes: number) => {
    const next = now + minutes
    setNow(next)
    if (claim && claim.active) {
      if (next - claim.lastSignal >= QUIET_AT && silence < QUIET_AT) {
        addLog(claim.lastSignal + QUIET_AT, 'Quiet: 20 minutes with no signal from the agent')
      }
      if (next - claim.lastSignal >= RELEASE_AT) {
        setClaim({ ...claim, active: false })
        setReleasedAt(next)
        addLog(next, `Sweeper released the silent claim after ${RELEASE_AT} minutes`)
      }
    }
  }

  const agentReports = () => {
    if (!claim || !claim.active) return
    setClaim({ ...claim, lastSignal: now })
    addLog(now, 'Agent reported (signal): silence clock reset to 0')
  }

  const reviewPasses = () => {
    if (!claim) return
    setReviews((prev) => [...prev, { verdict: 'pass', at: now }])
    addLog(now, merged ? 'Review recorded as pass, but the branch is already merged' : 'Review passed: verdict recorded after the claim')
  }

  const branchMerges = () => {
    if (merged || !claim) return
    setMerged(true)
    addLog(now, `Laptop snapshot: ${claim.branch} is in the merged list`)
  }

  const newClaim = () => {
    const branch = merged ? 'agent/voice-wave-2' : claim ? claim.branch : 'agent/voice-wave'
    setClaim({ owner: 'Wave agent', branch, claimedAt: now, lastSignal: now, active: true })
    setReviews([])
    setMerged(false)
    setReleasedAt(null)
    addLog(now, `New claim: Wave agent on ${branch}`)
  }

  const accent = lock === 'red' ? RED : lock === 'amber' ? AMBER : 'var(--border)'
  const lockReason =
    lock === 'red'
      ? 'Owned and no review recorded after claimedAt.'
      : lock === 'amber'
        ? 'A pass, skip or hold verdict exists and the branch is not merged.'
        : merged
          ? 'The branch appears in a laptop merged list, so the lock is cleared.'
          : claim && !claim.active
            ? 'Released with no verdict: the lock clears so the next teammate can take it.'
            : 'Nobody has claimed this box.'

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={CAPS}>Fake data · server-computed lock</p>
            <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">
              Red, amber, cleared
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              The server sets a lock colour from the box claim, recorded reviews and the merged branches on the team laptops. Move the fake
              clock forward and press the agent, review and merge buttons to watch it change.
            </p>
          </div>
          <span
            className="material shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold tracking-[0.06em] uppercase"
            style={{ borderColor: accent }}
            data-testid="lock-colour"
            data-lock={lock ?? 'none'}
          >
            {lockLabel(lock)}
          </span>
        </div>

        <div className="material mt-6 rounded-[14px] p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className={CAPS}>Fake clock</p>
              <p className="mt-1 flex items-baseline gap-1.5" aria-live="polite">
                <span className="font-num text-4xl leading-none font-extrabold tabular-nums">{now}</span>
                <span className="text-xs font-bold tracking-[0.06em] text-muted-foreground uppercase">min elapsed</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[5, 15, 30].map((step) => (
                <button key={step} type="button" className={BTN} onClick={() => advance(step)}>
                  <Clock className="size-3.5" aria-hidden /> +{step} min
                </button>
              ))}
            </div>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-secondary" aria-hidden>
            <div
              className="h-full rounded-full transition-[width] duration-300"
              style={{
                width: `${Math.min(100, (now / 90) * 100)}%`,
                backgroundColor: lock === 'red' ? RED : lock === 'amber' ? AMBER : 'var(--ink-soft)',
              }}
            />
          </div>
          <div className="mt-1 flex justify-between text-[10px] font-bold text-muted-foreground">
            <span>0 min</span>
            <span>quiet at {QUIET_AT}</span>
            <span>auto-release at {RELEASE_AT}</span>
            <span>90 min</span>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-[1.15fr_0.85fr]">
          <section className="material overflow-hidden rounded-[14px]" aria-label="Fake map box">
            <div className="flex items-center gap-2 border-b border-border px-3.5 py-2.5">
              <span className={CAPS}>Fake map · one box</span>
              <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold text-muted-foreground">
                <Clock className="size-3" aria-hidden /> minute {now}
              </span>
            </div>
            <div className="p-3.5">
              <div
                className="rounded-[10px] border-2 bg-card px-3 py-3 shadow-[0_2px_0_var(--plastic-edge)] transition-colors duration-300"
                style={{ borderColor: accent }}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: lock === 'red' ? RED : lock === 'amber' ? AMBER : 'var(--ink-soft)' }}
                    aria-hidden
                  />
                  <span className="truncate font-dot text-lg leading-none font-black tracking-[0.02em] uppercase">Voice wave</span>
                  <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] font-bold">
                    {claim?.active ? 'Owned' : 'No owner'}
                  </span>
                </div>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <GitBranch className="size-3" aria-hidden />
                    {claim ? claim.branch : 'no branch'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="size-3" aria-hidden />
                    {claim?.active
                      ? quiet
                        ? `Quiet for ${Math.round(silence)} min · released in ${Math.round(left)} min`
                        : `Signal ${Math.round(silence)} min ago · auto-release in ${Math.round(left)} min`
                      : releasedAt !== null
                        ? `Auto-released at minute ${releasedAt}`
                        : 'Released'}
                  </span>
                </p>

                <div
                  className="mt-3 flex items-center gap-2 rounded-[8px] border px-2.5 py-2 transition-colors duration-300"
                  style={{
                    borderColor: accent,
                    backgroundColor:
                      lock === 'red'
                        ? 'color-mix(in srgb, var(--destructive) 10%, var(--card))'
                        : lock === 'amber'
                          ? 'color-mix(in srgb, var(--warning) 14%, var(--card))'
                          : 'var(--paper)',
                  }}
                  role="status"
                >
                  <Lock className="size-3.5 shrink-0" aria-hidden style={{ color: lock ? accent : 'var(--ink-soft)' }} />
                  <div>
                    <p className="text-[11px] font-bold">{lockLabel(lock)}</p>
                    <p className="text-[10px] leading-relaxed text-muted-foreground">{lockReason}</p>
                  </div>
                </div>
              </div>

              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                {latestReview
                  ? `Latest review: ${latestReview.verdict} at minute ${latestReview.at}.`
                  : 'No review records yet for this claim.'}
                {merged ? ' Branch merged: cleared even while an owner or verdict exists.' : ''}
              </p>
            </div>
          </section>

          <div className="grid gap-4">
            <section className="material rounded-[14px] p-3.5" aria-label="Fake actions">
              <p className={CAPS}>Actions on fake data</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <button type="button" className={BTN_DARK} onClick={agentReports} disabled={!active}>
                  <RefreshCw className="size-3.5" aria-hidden /> Agent reports
                </button>
                <button type="button" className={BTN} onClick={reviewPasses} disabled={!claim}>
                  <Check className="size-3.5" aria-hidden /> Review passes
                </button>
                <button type="button" className={BTN} onClick={branchMerges} disabled={merged || !claim}>
                  <GitMerge className="size-3.5" aria-hidden /> Branch merged
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <button type="button" className={BTN} onClick={newClaim}>
                  <GitBranch className="size-3.5" aria-hidden /> New claim
                </button>
                <span className="text-[10px] text-muted-foreground">Starts a fresh claim at minute {now}.</span>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                &ldquo;Agent reports&rdquo; resets the silence clock (still red). &ldquo;Review passes&rdquo; records a pass at the current minute
                (amber). &ldquo;Branch merged&rdquo; puts the branch in a laptop&rsquo;s merged list (cleared).
              </p>
            </section>

            <section className="material rounded-[14px] p-3.5" aria-label="Fake event log">
              <p className={CAPS}>What happened</p>
              <ol className="mt-2 max-h-56 space-y-1.5 overflow-auto text-[11px]">
                {log.map((line, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="w-12 shrink-0 text-right font-num font-bold text-muted-foreground tabular-nums">{line.at} min</span>
                    <span className="leading-relaxed">{line.text}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </div>

        <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
          Rules shown: red while owned with no review record at or after the claim; amber when a pass, skip or hold record exists and the branch
          is unmerged (even after release); no lock when never claimed, when the branch appears in any laptop&rsquo;s merged list, or when a
          silent claim is auto-released with no verdict. Fake data only; no server is called.
        </p>
      </div>
    </div>
  )
}
