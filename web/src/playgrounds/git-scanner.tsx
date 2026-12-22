import { useState } from 'react'
import type { MapNode } from '@/map/data'
import { laptopBehind } from '@/map/claimCopy'
import { boxPrompt } from '@/map/team'
import type { LaptopSnapshot } from '@/map/api'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Git Snapshot',
  blurb:
    'Fake laptop snapshots from hos commands: edit the behind, worktree and stray numbers, see behind tags, a faded quiet row after 15 minutes, and the Copy prompt with and without git pull.',
}

const NOW = Date.now()

interface FakeLaptop extends LaptopSnapshot {
  name: string
  minutesAgo: number
}

const SEED_LAPTOPS: FakeLaptop[] = [
  {
    name: 'Sam',
    branch: 'main',
    behind: 0,
    worktrees: 1,
    merged: ['main', 'fix/timer'],
    stray: 0,
    zombieWorktrees: 0,
    staleBranches: 1,
    trash: 0,
    minutesAgo: 1,
    at: new Date(NOW - 1 * 60_000).toISOString(),
  },
  {
    name: 'Priya',
    branch: 'feat/waveform-bars',
    behind: 3,
    worktrees: 2,
    merged: ['main', 'feat/old-slider'],
    stray: 2,
    zombieWorktrees: 1,
    staleBranches: 1,
    trash: 2,
    minutesAgo: 5,
    at: new Date(NOW - 5 * 60_000).toISOString(),
  },
  {
    name: 'Lee',
    branch: 'feat/quiz-brain',
    behind: 0,
    worktrees: 1,
    merged: ['main'],
    stray: 1,
    zombieWorktrees: 0,
    staleBranches: 0,
    trash: 1,
    minutesAgo: 22,
    at: new Date(NOW - 22 * 60_000).toISOString(),
  },
]

const FAKE_ROOT: MapNode = {
  id: 'root',
  title: 'Our app',
  note: 'Talk to it and it quizzes you back.',
  state: 'planned',
  children: [
    {
      id: 'voice',
      title: 'Voice',
      note: 'Student talks out loud and the app hears the question.',
      state: 'planned',
      children: [
        {
          id: 'waveform',
          title: 'Waveform',
          note: 'Shows the microphone level while the student talks.',
          state: 'planned',
        },
      ],
    },
    {
      id: 'quiz-brain',
      title: 'Quiz brain',
      note: 'Turns your notes into questions and asks follow-ups.',
      state: 'planned',
    },
  ],
}

const FAKE_LINKS: [string, string][] = [
  ['voice', 'quiz-brain'],
  ['waveform', 'quiz-brain'],
]

const QUIET_MINUTES = 15

function NumberField({
  label,
  value,
  min = 0,
  onChange,
}: {
  label: string
  value: number
  min?: number
  onChange: (next: number) => void
}) {
  return (
    <label className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.04em] text-muted-foreground uppercase">
      {label}
      <input
        type="number"
        min={min}
        value={value}
        aria-label={label}
        onChange={(e) => {
          const n = Number(e.target.value)
          onChange(Number.isFinite(n) ? Math.max(min, Math.floor(n)) : min)
        }}
        className="font-num w-16 rounded-[5px] border border-border bg-[var(--paper)] px-2 py-1 text-right text-xs font-bold text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
      />
    </label>
  )
}

function PromptPanel({
  eyebrow,
  title,
  prompt,
  pullLine,
}: {
  eyebrow: string
  title: string
  prompt: string
  pullLine: string | null
}) {
  const rest = pullLine && prompt.startsWith(pullLine) ? prompt.slice(pullLine.length).replace(/^\n+/, '') : prompt
  return (
    <section className="material flex min-w-0 flex-col rounded-[14px] p-5">
      <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">{eyebrow}</p>
      <h2 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">{title}</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {pullLine ? 'First line tells the agent to run git pull before anything else.' : 'No pull line: the laptop is level with origin/main.'}
      </p>
      <pre className="mt-3 max-h-[24rem] overflow-auto rounded-[6px] border border-border bg-[var(--paper)] p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap select-text">
        {pullLine ? (
          <>
            <mark className="mb-2 block rounded-[5px] border border-[var(--spec-8)] bg-[color-mix(in_srgb,var(--spec-7)_24%,var(--paper))] px-2 py-1.5 font-bold whitespace-pre-wrap text-foreground">
              {pullLine}
            </mark>
            <span className="text-muted-foreground">{rest}</span>
          </>
        ) : (
          <span className="text-muted-foreground">{prompt}</span>
        )}
      </pre>
    </section>
  )
}

export default function Playground() {
  const [laptops, setLaptops] = useState<FakeLaptop[]>(() => SEED_LAPTOPS.map((l) => ({ ...l, merged: [...l.merged] })))
  const [viewing, setViewing] = useState('Priya')

  const edit = (name: string, patch: Partial<FakeLaptop>) => {
    setLaptops((list) =>
      list.map((l) => {
        if (l.name !== name) return l
        const next = { ...l, ...patch }
        next.at = new Date(NOW - next.minutesAgo * 60_000).toISOString()
        return next
      }),
    )
  }

  const viewer = laptops.find((l) => l.name === viewing) ?? laptops[0]
  const behind = viewer ? laptopBehind(Object.fromEntries(laptops.map((l) => [l.name, l])), viewer.name) : 0
  const promptPlain = boxPrompt(FAKE_ROOT, FAKE_LINKS, 'waveform', { behind: 0 })
  const promptBehind = boxPrompt(FAKE_ROOT, FAKE_LINKS, 'waveform', { behind })
  const behindCount = behind > 0 ? behind : viewer?.behind ?? 0
  const promptShown =
    behindCount > 0 ? boxPrompt(FAKE_ROOT, FAKE_LINKS, 'waveform', { behind: behindCount }) : promptBehind
  const firstLine = promptShown.split('\n')[0] ?? ''
  const pullLine = /git pull/.test(firstLine) ? firstLine : null

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-6xl gap-4">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Snapshot board · fake laptops</p>
          <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">Who is behind</h2>
            <span className="text-xs text-muted-foreground">Rows fade after {QUIET_MINUTES} minutes without a hos command.</span>
          </div>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Every <code className="rounded-[4px] bg-secondary px-1 py-0.5 font-mono text-[11px] font-bold">hos claim</code>,{' '}
            <code className="rounded-[4px] bg-secondary px-1 py-0.5 font-mono text-[11px] font-bold">hos update</code> and{' '}
            <code className="rounded-[4px] bg-secondary px-1 py-0.5 font-mono text-[11px] font-bold">hos done</code> sends a quick
            read-only git snapshot. Edit the numbers to see the tags and the Copy prompt change.
          </p>

          <div className="mt-4 grid gap-2">
            {laptops.map((l) => {
              const quiet = l.minutesAgo >= QUIET_MINUTES
              const selected = l.name === viewing
              return (
                <div
                  key={l.name}
                  className={`rounded-[10px] border p-3 transition-opacity sm:p-4 ${
                    selected ? 'border-foreground bg-[color-mix(in_srgb,var(--secondary)_45%,var(--paper))]' : 'border-border bg-[var(--paper)]'
                  } ${quiet ? 'opacity-45' : ''}`}
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <button
                      type="button"
                      onClick={() => setViewing(l.name)}
                      aria-pressed={selected}
                      className="press inline-flex min-h-9 items-center gap-2 rounded-[6px] px-1.5 font-dot text-lg leading-none font-black tracking-[0.02em] uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {l.name}
                      {selected && <span className="text-[10px] font-bold tracking-[0.08em] text-muted-foreground">viewing</span>}
                    </button>
                    <code className="rounded-[5px] border border-border bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--ink-soft)]">
                      {l.branch}
                    </code>
                    {l.behind > 0 ? (
                      <span className="rounded-full border border-[var(--warning)] bg-[color-mix(in_srgb,var(--warning)_18%,var(--paper))] px-2 py-0.5 text-[11px] font-bold text-foreground">
                        {l.behind} behind
                      </span>
                    ) : (
                      <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
                        up to date
                      </span>
                    )}
                    {quiet && (
                      <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
                        quiet · {l.minutesAgo} min ago
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-2">
                    <NumberField label="Behind" value={l.behind} onChange={(n) => edit(l.name, { behind: n })} />
                    <NumberField label="Worktrees" value={l.worktrees} min={1} onChange={(n) => edit(l.name, { worktrees: n })} />
                    <NumberField label="Stray" value={l.stray} onChange={(n) => edit(l.name, { stray: n })} />
                    <NumberField label="Minutes ago" value={l.minutesAgo} onChange={(n) => edit(l.name, { minutesAgo: n })} />
                    <span className="text-[11px] text-muted-foreground">
                      merged: {l.merged.length ? l.merged.join(', ') : 'none'}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <PromptPanel
            eyebrow="Copy prompt · laptop up to date"
            title="Without git pull"
            prompt={promptPlain}
            pullLine={null}
          />
          <PromptPanel
            eyebrow={`Copy prompt · viewing ${viewer?.name ?? 'a laptop'}`}
            title={pullLine ? 'With git pull first' : 'No pull needed'}
            prompt={promptShown}
            pullLine={pullLine}
          />
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          The right card follows the row you pick above. Set its Behind number above 0 to see the first line tell the agent to run{' '}
          <code className="font-mono font-bold">git pull</code> before it starts. Set it to 0 and the first line disappears.
        </p>
      </div>
    </div>
  )
}
