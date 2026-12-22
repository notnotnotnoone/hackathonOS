// The locked goal's touch list: every box it would change or knock into, and one
// prompt fenced to exactly those boxes. Also the rail's copy button.

import { Check, ChevronRight, Copy } from 'lucide-react'
import { useState } from 'react'
import { copyText } from '../copy'
import { fencedGoalPrompt } from '../goalPrompts'
import type { Goal } from '../goalTypes'
import type { ServerBox } from '../api'
import type { TouchEntry, TouchKind } from './goalsView'

export const RAIL_KEY =
  'press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary disabled:pointer-events-none disabled:opacity-40'
const RAIL_KEY_STRONG =
  'press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[6px] bg-foreground px-3 py-2 text-xs font-medium text-white hover:bg-foreground/90 disabled:pointer-events-none disabled:opacity-40'

const QUIET_KEY =
  'press inline-flex min-h-9 items-center gap-1 rounded-[6px] px-1.5 text-[11px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground disabled:pointer-events-none disabled:opacity-40'

export function CopyButton({
  text,
  title,
  label,
  strong,
  quiet,
  hint,
  disabled,
  className = '',
}: {
  /** Built on click, so the prompt carries what is on screen now. */
  text: () => string
  title: string
  label: string
  strong?: boolean
  /** A plain text action, for the rail's footer. */
  quiet?: boolean
  /** Shown on hover. */
  hint?: string
  disabled?: boolean
  className?: string
}) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      disabled={disabled}
      title={hint}
      className={`${quiet ? QUIET_KEY : strong ? RAIL_KEY_STRONG : RAIL_KEY} ${className}`}
      onClick={async () => {
        // False means the copy dialog opened instead (plain-HTTP laptops).
        if (!(await copyText(text(), { title }))) return
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
      }}
    >
      {copied ? <Check className="size-3.5 shrink-0" aria-hidden /> : <Copy className="size-3.5 shrink-0" aria-hidden />}
      <span aria-live="polite">{copied ? 'Copied' : label}</span>
    </button>
  )
}

/** The same two marks as on the map: solid blue for direct, dashed amber for ripple. */
export function KindMark({ kind }: { kind: TouchKind }) {
  return (
    <span
      aria-hidden
      className={`size-2.5 shrink-0 rounded-[3px] border-2 ${kind === 'direct' ? 'border-[var(--spec-1)] bg-[var(--spec-1)]' : 'border-dashed border-[var(--warning)]'}`}
    />
  )
}

const STATUS = { ghost: 'Planned', building: 'Being built', solid: 'Built' } as const

export default function TouchList({
  goal,
  entries,
  boxes,
  stale,
  onBox,
}: {
  goal: Goal
  entries: TouchEntry[]
  boxes: Map<string, ServerBox>
  stale: boolean
  onBox: (id: string) => void
}) {
  if (!entries.length) return null
  const titleOf = (id: string) => boxes.get(id)?.title || 'Untitled'
  return (
    <div className="mt-3">
      <CopyButton
        strong
        disabled={stale}
        className="w-full"
        title="Fenced goal prompt"
        label={`Copy prompt for ${entries.length === 1 ? 'this box' : `these ${entries.length} boxes`}`}
        text={() => fencedGoalPrompt(goal, entries.map((e) => ({ ...e, title: titleOf(e.id) })))}
      />
      <ul aria-label="Boxes this goal touches" className="mt-2 flex flex-col">
        {entries.map((e) => {
          const box = boxes.get(e.id)!
          return (
            <li key={e.id} className="border-t border-border first:border-t-0">
              <button
                type="button"
                title="Show on the map"
                onClick={() => onBox(e.id)}
                className="press block min-h-11 w-full rounded-[6px] px-1.5 py-2 text-left hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
              >
                <span className="flex items-center gap-2">
                  <KindMark kind={e.kind} />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-bold">{titleOf(e.id)}</span>
                  <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                </span>
                <span className="mt-0.5 block pl-[18px] text-[11px] leading-relaxed text-muted-foreground">
                  {e.kind === 'direct' ? 'Direct' : 'Ripple'} · {STATUS[box.status]} · {box.status === 'building' && box.owner ? `Held by ${box.owner}` : 'Nobody holds it'}
                </span>
                {e.why && <span className="mt-0.5 block pl-[18px] text-xs leading-relaxed">{e.why}</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
