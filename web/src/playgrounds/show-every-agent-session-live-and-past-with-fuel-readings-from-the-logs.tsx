/** Playground: the command overview on fake sessions with a clock you can move forward. */
import { useState } from 'react'
import { SessionsList } from '../map/SessionsPanel'
import type { AgentSession } from '../map/sessionsView'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Command overview',
  blurb: 'Every agent session by person and box. Skip ahead and watch them go quiet.',
}

const START = Date.parse('2026-12-22T12:00:00Z')

const fake = (id: string, person: string, box: string | null, minutes: number, input: number, output: number, model: string | null): AgentSession => ({
  id,
  harness: id.split(':')[0],
  person,
  laptop: `${person.toLowerCase()}-laptop`,
  box,
  branch: box ? null : 'spike-audio',
  lastActivityAt: new Date(START - minutes * 60_000).toISOString(),
  model,
  tokens: { input, output },
})

const SESSIONS = [
  fake('claude:1', 'Maya', 'waveform', 0, 412_000, 38_000, 'claude-sonnet'),
  fake('opencode:2', 'Maya', 'quiz', 14, 91_000, 7200, 'deepseek-flash'),
  fake('claude:3', 'Jon', 'signin', 55, 1_240_000, 96_000, 'claude-opus'),
  fake('antigravity:4', 'Jon', null, 6, 0, 0, null),
  fake('claude:5', 'Jon', 'quiz', 2900, 60_000, 4100, 'claude-sonnet'),
  fake('opencode:6', 'Ann', 'waveform', 4300, 22_000, 1500, 'deepseek-flash'),
]

const TITLES: Record<string, string> = { waveform: 'Voice waveform', quiz: 'Quiz loop', signin: 'Sign-in' }

export default function Playground() {
  const [skip, setSkip] = useState(0)
  const [flown, setFlown] = useState('')
  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <section className="material mx-auto w-full max-w-sm rounded-[14px] p-4 text-sm">
        <div className="flex flex-wrap gap-2">
          {[0, 25, 1500].map((m) => (
            <button key={m} type="button" aria-pressed={skip === m} onClick={() => setSkip(m)} className={`press min-h-11 rounded-[6px] px-3 font-medium ${skip === m ? 'bg-foreground text-white' : 'bg-secondary'}`}>
              {m === 0 ? 'Now' : m === 25 ? '25 min later' : 'Next day'}
            </button>
          ))}
        </div>
        {flown && <p role="status" className="mt-2 text-xs">The map would fly to {flown}.</p>}
        <div className="flex max-h-[70vh] min-h-0 flex-col">
          <SessionsList payload={{ now: new Date(START).toISOString(), sessions: SESSIONS }} now={START + skip * 60_000} boxTitle={(id) => TITLES[id]} onBox={(id) => setFlown(TITLES[id])} />
        </div>
      </section>
    </div>
  )
}
