/**
 * Playground: fake laptop hygiene rows with faded quiet row and Sweep/Triage prompts.
 * Fake data only; no network, no disk.
 */
import { useState } from 'react'
import type { LaptopSnapshot } from '@/map/api'
import { hygieneRows, sweepPrompt, triagePrompt } from '@/map/hygiene'
import HygieneCard from '@/map/HygieneCard'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Hygiene list',
  blurb: 'One plain text row per laptop with zombie worktrees, stale branches, trash and drift, plus Sweep and Triage prompts.',
}

const NOW = Date.now()

function fake(
  minutesAgo: number,
  fields: Pick<LaptopSnapshot, 'branch' | 'behind' | 'worktrees' | 'merged' | 'stray' | 'zombieWorktrees' | 'staleBranches' | 'trash'>,
): LaptopSnapshot {
  return { ...fields, at: new Date(NOW - minutesAgo * 60_000).toISOString() }
}

const LAPTOPS: Record<string, LaptopSnapshot> = {
  Maya: fake(1, {
    branch: 'feat/voice',
    behind: 2,
    worktrees: 4,
    merged: ['main', 'fix/timer', 'feat/old-slider'],
    stray: 4,
    zombieWorktrees: 2,
    staleBranches: 2,
    trash: 3,
  }),
  Jon: fake(4, {
    branch: 'main',
    behind: 0,
    worktrees: 1,
    merged: ['main'],
    stray: 0,
    zombieWorktrees: 0,
    staleBranches: 0,
    trash: 0,
  }),
  Ada: fake(42, {
    branch: 'feat/quiz',
    behind: 0,
    worktrees: 2,
    merged: ['main'],
    stray: 1,
    zombieWorktrees: 0,
    staleBranches: 0,
    trash: 1,
  }),
}

export default function Playground() {
  const [picked, setPicked] = useState('Maya')
  const rows = hygieneRows(LAPTOPS, NOW)
  const row = rows.find((r) => r.name === picked) ?? rows[0]
  const sweep = row ? sweepPrompt(row) : ''
  const triage = row ? triagePrompt(row) : ''

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-2">
        <div className="grid gap-4">
          <section className="material rounded-[14px] p-5">
            <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake laptops · repo leftovers</p>
            <h2 className="mt-1 font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">Hygiene in the sidebar</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Counts come from the git snapshot every <code className="rounded-[4px] bg-secondary px-1 py-0.5 font-mono text-[11px] font-bold">hos</code> command
              already sends. Ada has not reported for 42 minutes, so her row is faded. Nothing here blocks a claim.
            </p>
          </section>
          <div className="pointer-events-auto w-full max-w-80 justify-self-center lg:justify-self-start">
            <HygieneCard laptops={LAPTOPS} viewer={picked} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {rows.map((r) => (
              <button
                key={r.name}
                type="button"
                onClick={() => setPicked(r.name)}
                aria-pressed={r.name === picked}
                className={`press min-h-9 rounded-[6px] border px-2.5 text-xs font-bold ${
                  r.name === picked ? 'border-foreground bg-foreground text-white' : 'border-border bg-card text-foreground hover:bg-secondary'
                }`}
              >
                Preview {r.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid content-start gap-4">
          <section className="material min-w-0 rounded-[14px] p-5">
            <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Copied by Sweep · {row?.name}</p>
            <h3 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">Safe items only</h3>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Merged branches and clean merged worktrees only. Untracked files, dirty worktrees and unmerged branches are left alone.
            </p>
            <pre className="mt-3 max-h-56 overflow-auto rounded-[6px] border border-border bg-[var(--paper)] p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap select-text">
              {sweep}
            </pre>
          </section>
          <section className="material min-w-0 rounded-[14px] p-5">
            <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Copied by Triage · {row?.name}</p>
            <h3 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">Ask before deleting</h3>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Investigates mystery leftovers and deletes nothing without asking first.
            </p>
            <pre className="mt-3 max-h-56 overflow-auto rounded-[6px] border border-border bg-[var(--paper)] p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap select-text">
              {triage}
            </pre>
          </section>
        </div>
      </div>
    </div>
  )
}
