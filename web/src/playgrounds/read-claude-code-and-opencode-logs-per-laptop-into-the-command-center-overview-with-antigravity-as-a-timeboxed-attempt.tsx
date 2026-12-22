/**
 * Playground: two laptops' agent sessions replayed on a fake clock.
 * Fake data only; the state rules match the sessions contract (live, idle, quiet, past).
 */
import { useEffect, useState } from 'react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Agent session logs',
  blurb: 'Two laptops report what their agents are doing. Watch one go silent while the clock runs.',
}

type Fake = {
  laptop: string
  person: string
  harness: string
  model: string
  box: string
  start: number
  /** Minutes (on the fake clock) during which the log keeps growing. */
  busy: [number, number][]
  perMinute: number
}

const FAKE: Fake[] = [
  { laptop: 'maya-laptop', person: 'Maya', harness: 'Claude Code', model: 'claude-sonnet', box: 'voice/waveform', start: 0, busy: [[0, 200]], perMinute: 2100 },
  { laptop: 'maya-laptop', person: 'Maya', harness: 'OpenCode', model: 'deepseek-flash', box: 'quiz', start: -1600, busy: [[-1600, -1500]], perMinute: 900 },
  { laptop: 'jon-laptop', person: 'Jon', harness: 'OpenCode', model: 'deepseek-flash', box: 'settings', start: 2, busy: [[2, 18], [30, 36]], perMinute: 1300 },
  { laptop: 'jon-laptop', person: 'Jon', harness: 'Claude Code', model: 'claude-opus', box: 'sign-in', start: 8, busy: [[8, 24]], perMinute: 3400 },
]

const QUIET_AT = 20
const RELEASE_AT = 45
const END = 100

function lastActivity(s: Fake, now: number) {
  let last: number | null = null
  for (const [from, to] of s.busy) if (from <= now) last = Math.min(now, to)
  return last
}

const used = (s: Fake, now: number) =>
  s.busy.reduce((sum, [from, to]) => sum + Math.max(0, Math.min(now, to) - from), 0) * s.perMinute

function stateOf(silent: number) {
  if (silent < 2) return { label: 'live', dot: 'bg-[var(--spec-4)]', faded: false }
  if (silent < 20) return { label: 'idle', dot: 'bg-[var(--spec-2)]', faded: false }
  if (silent < 24 * 60) return { label: 'quiet', dot: 'bg-[var(--spec-1)]', faded: true }
  return { label: 'past', dot: 'bg-muted-foreground', faded: true }
}

const ago = (m: number) => (m < 1 ? 'now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`)

/** What the box clocks would do with this log: the same 20 and 45 minute rules as the server. */
function claimLine(silent: number, box: string) {
  if (silent >= RELEASE_AT) return `${box} released`
  if (silent >= QUIET_AT) return `${box} quiet, frees in ${RELEASE_AT - silent} min`
  return `${box} held`
}

export default function Playground() {
  const [now, setNow] = useState(10)
  const [running, setRunning] = useState(true)

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setNow((n) => (n >= END ? n : n + 1)), 500)
    return () => clearInterval(timer)
  }, [running])

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold" aria-live="off">
            Fake clock: <span className="font-num text-2xl font-extrabold tabular-nums">{now}</span> min in
          </p>
          <button
            type="button"
            onClick={() => {
              if (now >= END) setNow(0)
              setRunning(now >= END ? true : !running)
            }}
            className="press min-h-11 rounded-[6px] bg-foreground px-3.5 text-sm font-bold text-white"
          >
            {now >= END ? 'Replay' : running ? 'Pause' : 'Play'}
          </button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {['maya-laptop', 'jon-laptop'].map((laptop) => (
            <section key={laptop} className="material rounded-[14px] p-4">
              <h2 className="font-dot text-lg font-black tracking-[0.02em] uppercase">{laptop}</h2>
              <ul className="mt-2 divide-y divide-border">
                {FAKE.filter((s) => s.laptop === laptop).map((s) => {
                  const last = lastActivity(s, now)
                  if (last === null) return null
                  const silent = now - last
                  const state = stateOf(silent)
                  return (
                    <li key={s.box} className={`py-3 transition-opacity ${state.faded ? 'opacity-55' : ''}`}>
                      <p className="flex items-center gap-2 text-sm font-bold">
                        <span className={`size-2.5 shrink-0 rounded-full ${state.dot}`} aria-hidden />
                        {s.person} · {s.harness}
                        <span className="ml-auto text-xs uppercase">{state.label}</span>
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {s.model} · last activity {ago(silent)} · {Math.round(used(s, now) / 1000)}k tokens used
                      </p>
                      <p className="mt-0.5 text-xs">{state.label === 'past' ? `worked on ${s.box}` : claimLine(silent, s.box)}</p>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>

        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          Only times, branch, model and token counts leave a laptop. Prompts, replies and files never do.
        </p>
      </div>
    </div>
  )
}
