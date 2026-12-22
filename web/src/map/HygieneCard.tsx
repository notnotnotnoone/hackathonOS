// Hygiene rows in the right-hand column: one plain text row per person, counts
// of zombie worktrees, stale branches, floor trash and drift (behind main).
// Visual only: nothing here blocks a claim or changes the map.
import { Check, Copy } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { LaptopSnapshot } from './api'
import { useNow } from './claimCopy'
import { copyText } from './copy'
import { countsText, hygieneRows, isOwnRow, sweepPrompt, triagePrompt, type HygieneRow } from './hygiene'

const ACTION =
  'press inline-flex min-h-8 shrink-0 items-center gap-1 rounded-[5px] border border-border bg-card px-2 py-1 text-[10.5px] leading-none font-bold text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring'

export default function HygieneCard({
  laptops,
  viewer,
  className = '',
}: {
  laptops: Record<string, LaptopSnapshot> | null | undefined
  /** Who is looking at the board; Sweep/Triage are offered only on this person's own row. */
  viewer?: string | null
  className?: string
}) {
  const now = useNow(20_000)
  const rows = useMemo(() => hygieneRows(laptops, now), [laptops, now])
  const [copied, setCopied] = useState<string | null>(null)
  const timer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    },
    [],
  )

  if (!rows.length) return null

  const copy = async (row: HygieneRow, kind: 'sweep' | 'triage') => {
    const prompt = kind === 'sweep' ? sweepPrompt(row) : triagePrompt(row)
    const title = kind === 'sweep' ? `Copy Sweep prompt for ${row.name}` : `Copy Triage prompt for ${row.name}`
    const ok = await copyText(prompt, { title })
    if (!ok) return
    setCopied(`${row.name}:${kind}`)
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(null), 2000)
  }

  return (
    <section
      data-testid="hygiene-list"
      aria-label="Repo hygiene"
      className={`material pointer-events-auto flex w-full shrink-0 flex-col overflow-hidden rounded-[14px] text-sm ${className}`}
    >
      <div className="flex min-h-11 shrink-0 items-center gap-2 px-3">
        <h2 className="font-dot text-base leading-none font-black tracking-[0.04em] uppercase">Hygiene</h2>
        <span className="ml-auto font-mono text-[10px] text-muted-foreground">leftovers per laptop</span>
      </div>
      <ul aria-label="Hygiene by person" className="flex max-h-44 flex-col gap-1 overflow-y-auto overscroll-contain border-t border-border px-2 py-1.5">
        {rows.map((row) => {
          const sweepKey = `${row.name}:sweep`
          const triageKey = `${row.name}:triage`
          const sweepDone = copied === sweepKey
          const triageDone = copied === triageKey
          const own = isOwnRow(row.name, viewer, rows.length)
          return (
            <li
              key={row.name}
              data-testid="hygiene-row"
              data-person={row.name}
              data-quiet={row.quiet ? 'true' : 'false'}
              data-own={own ? 'true' : 'false'}
              title={
                row.quiet
                  ? `${row.name} has not reported recently (over 15 minutes ago). The numbers may be stale.`
                  : `${row.name}'s last report. Zombie worktrees: merged worktrees · stale branches: merged branches · trash: untracked files · drift: commits behind origin/main`
              }
              className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[6px] px-1.5 py-1 transition-opacity ${row.quiet ? 'opacity-50' : ''}`}
            >
              <span className="text-[12px] leading-snug font-bold text-foreground">{row.name}</span>
              <span className="min-w-0 flex-1 text-[12px] leading-snug text-muted-foreground tabular-nums">{countsText(row)}</span>
              {own && (
                <span className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    className={ACTION}
                    data-testid="hygiene-sweep"
                    title="Copy a prompt that lists clean merged worktrees and branches, then asks before removing"
                    onClick={() => void copy(row, 'sweep')}
                  >
                    {sweepDone ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
                    <span aria-live="polite">{sweepDone ? 'Copied' : 'Sweep'}</span>
                  </button>
                  <button
                    type="button"
                    className={ACTION}
                    data-testid="hygiene-triage"
                    title="Copy a prompt that investigates leftovers and deletes nothing without asking"
                    onClick={() => void copy(row, 'triage')}
                  >
                    {triageDone ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
                    <span aria-live="polite">{triageDone ? 'Copied' : 'Triage'}</span>
                  </button>
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
