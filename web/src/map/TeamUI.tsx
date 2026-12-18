import { motion, useReducedMotion } from 'motion/react'
import { Clock, X } from 'lucide-react'
import { PEOPLE } from './data'
import type { Need, Worker } from './team'

export const panelMotion = (reduce: boolean | null) => ({
  initial: { x: 24, opacity: 0 },
  animate: { x: 0, opacity: 1 },
  exit: { x: 24, opacity: 0 },
  transition: reduce ? { duration: 0.15 } : ({ type: 'spring', bounce: 0, visualDuration: 0.3 } as const),
})

export function WhoSelect({ who, onChange }: { who: string; onChange: (who: string) => void }) {
  return (
    <label className="flex h-11 items-center gap-1.5 px-1">
      <span className="hidden text-muted-foreground sm:inline">I am</span>
      <select aria-label="I am" value={who} onChange={(e) => onChange(e.target.value)} className="h-11 rounded-[6px] border border-border bg-card px-1.5 font-medium">
        {Object.keys(PEOPLE).map((p) => (
          <option key={p}>{p}</option>
        ))}
      </select>
    </label>
  )
}

/** Shared mode: the team link already says who you are, so show the person instead of a selector. */
export function PersonBadge({ who }: { who: string }) {
  const p = PEOPLE[who]
  return (
    <span
      className="flex h-11 items-center gap-1.5 px-2 font-medium"
      title="You are signed in by your team link"
      aria-label={`You are ${who}`}
      data-testid="who-am-i"
    >
      <span className="hidden text-muted-foreground sm:inline">You are</span>
      <span
        aria-hidden
        className="grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold"
        style={{
          color: p?.text ?? 'white',
          background: p?.color ?? 'var(--foreground)',
          boxShadow: '0 0 0 2px white',
        }}
      >
        {p?.initial ?? who.slice(0, 1).toUpperCase()}
      </span>
      <span>{who}</span>
    </span>
  )
}

export function NeedsPanel({
  owner,
  needs,
  stale,
  title,
  onShow,
  onResolve,
  onClose,
  canRemove,
}: {
  owner: boolean
  needs: Need[]
  stale: Worker[]
  title: (box: string) => string
  onShow: (box: string) => void
  onResolve: (id: string, built: boolean) => void
  onClose: () => void
  canRemove: (n: Need) => boolean
}) {
  const reduce = useReducedMotion()
  const key = 'press inline-flex min-h-11 items-center rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary'
  return (
    <motion.aside data-no-pan aria-label="Needs you" {...panelMotion(reduce)} className="material absolute top-[132px] right-4 z-20 flex max-h-[calc(100%-220px)] w-80 max-w-[calc(100vw-2rem)] flex-col rounded-[14px] p-4 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-dot text-lg font-black tracking-[0.02em] uppercase">Needs you</h2>
        <button aria-label="Close Needs you" onClick={onClose} className="press grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
      <ul className="mt-2 flex flex-col gap-2 overflow-auto">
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
        {needs.map((n) => (
          <li key={n.id} className="rounded-lg border border-border p-3">
            <p>{n.text.startsWith(`${n.from} `) ? n.text : <><b>{n.from}</b>: {n.text}</>}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {n.box && (
                <button className={key} onClick={() => onShow(n.box!)}>
                  Show
                </button>
              )}
              {owner && (
                <>
                  <button className={key} onClick={() => onResolve(n.id, true)}>
                    Mark built
                  </button>
                  <button className={key} onClick={() => onResolve(n.id, false)}>
                    Dismiss
                  </button>
                </>
              )}
              {!owner && canRemove(n) && (
                <button className={key} onClick={() => onResolve(n.id, false)}>
                  Remove
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {!needs.length && !stale.length && <p className="mt-2 text-muted-foreground">Nothing waiting.</p>}
    </motion.aside>
  )
}
