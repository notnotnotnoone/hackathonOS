import { motion, useReducedMotion } from 'motion/react'
import { Clock, X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ServerBox } from './api'
import { ReviewPromptButton } from './ReviewPromptSection'
import type { Need, Worker } from './team'

export const panelMotion = (reduce: boolean | null) => ({
  initial: { x: 24, opacity: 0 },
  animate: { x: 0, opacity: 1 },
  exit: { x: 24, opacity: 0 },
  transition: reduce ? { duration: 0.15 } : ({ type: 'spring', bounce: 0, visualDuration: 0.3 } as const),
})

/** The whole team's list: anyone can show, mark built or dismiss any item. */
export function NeedsPanel({
  needs,
  stale,
  title,
  onShow,
  onResolve,
  onClose,
  extra,
  extraCount = 0,
  reviewBox,
  onOpenBehavior,
  stacked = false,
}: {
  needs: Need[]
  stale: Worker[]
  title: (box: string) => string
  onShow: (box: string) => void
  onResolve: (id: string, built: boolean) => void
  onClose: () => void
  /** Finds a box and its hos path, so a held or twice-failed review can offer the copy-review-prompt fallback. */
  reviewBox?: (box: string) => { box?: ServerBox; path?: string }
  /** Extra cards at the top of the list, such as quiet claims and pings for you. */
  extra?: ReactNode
  extraCount?: number
  /** Open a behavior note linked from an auto needs-you item. */
  onOpenBehavior?: (name: string) => void
  /** Sits inside the right-hand column above the activity feed instead of floating on its own. */
  stacked?: boolean
}) {
  const reduce = useReducedMotion()
  const key = 'press inline-flex min-h-11 items-center rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary'
  return (
    <motion.aside
      data-no-pan
      data-map-panel={stacked ? undefined : ''}
      aria-label="Needs attention"
      {...panelMotion(reduce)}
      className={
        stacked
          ? 'material pointer-events-auto flex min-h-0 w-full flex-col rounded-[14px] p-4 text-sm'
          : 'material absolute top-[132px] right-4 z-20 flex max-h-[calc(100%-220px)] w-80 max-w-[calc(100vw-2rem)] flex-col rounded-[14px] p-4 text-sm'
      }
    >
      <div className="flex items-center justify-between">
        <h2 className="font-dot text-lg font-black tracking-[0.02em] uppercase">Needs attention</h2>
        <button aria-label="Close Needs attention" onClick={onClose} className="press grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
      <ul className="mt-2 flex min-h-0 flex-col gap-2 overflow-auto">
        {extra}
        {stale.map((w) => (
          <li key={w.box} className="rounded-lg border border-[var(--warning)] p-3">
            <p className="flex items-start gap-2">
              <Clock className="mt-0.5 size-3.5 shrink-0" />
              <span>
                {w.who} has not reported on {title(w.box)} for {w.silentFor} minutes.
              </span>
            </p>
            <button className={`${key} mt-2`} onClick={() => onShow(w.box)}>
              Show
            </button>
          </li>
        ))}
        {needs.map((n) => {
          const autoWarning = n.kind === 'behavior-removed-box'
          return (
            <li key={n.id} className="rounded-lg border border-border p-3" data-need-kind={n.kind}>
              <p>{autoWarning || n.text.startsWith(`${n.from} `) ? n.text : <><b>{n.from}</b>: {n.text}</>}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {n.box && (
                  <button className={key} onClick={() => onShow(n.box!)}>
                    Show
                  </button>
                )}
                {n.box && reviewBox && n.text.startsWith('Review ') && (
                  <ReviewPromptButton box={reviewBox(n.box).box} hosPath={reviewBox(n.box).path} />
                )}
                {!autoWarning && (
                  <>
                    <button className={key} onClick={() => onResolve(n.id, true)}>
                      Mark built
                    </button>
                    <button className={key} onClick={() => onResolve(n.id, false)}>
                      Dismiss
                    </button>
                  </>
                )}
                {n.behavior && (
                  <button className={key} onClick={() => onOpenBehavior?.(n.behavior!)}>
                    Open behavior
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {!needs.length && !stale.length && !extraCount && <p className="mt-2 text-muted-foreground">Nothing needs attention.</p>}
    </motion.aside>
  )
}
