import { motion, useReducedMotion } from 'motion/react'
import { ChevronDown } from 'lucide-react'
import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { describeEvent, fullTime, relativeTime, type ActivityBoxRef } from './activity'
import type { FeedEvent } from './api'
import { useNow } from './claimCopy'

const ROW_ENTER = { duration: 0.22, ease: [0.16, 1, 0.3, 1] as const }

const isBoxRef = (part: string | ActivityBoxRef): part is ActivityBoxRef => typeof part !== 'string'

/**
 * Activity: a small, calm list in the right-hand column under Needs attention.
 * One terse line per `hos` event (actor, verb, box as a link) with a tiny relative
 * time on the right. Clicking a line flies the map to its box. Collapsible; newest
 * on top; new lines settle in without a jump unless the viewer prefers reduced motion.
 */
export default function ActivityFeed({
  events,
  titleOf,
  onPick,
  className = '',
}: {
  events: FeedEvent[]
  /** Current map title for a box id, so renames keep the link label right. */
  titleOf?: (boxId: string) => string | undefined
  /** Fly the map to a box. */
  onPick: (boxId: string) => void
  className?: string
}) {
  const [collapsed, setCollapsed] = useState(false)
  const [unread, setUnread] = useState(false)
  const listId = useId()
  const reduce = useReducedMotion()
  const now = useNow(20_000)

  // Remember ids already on screen so the first batch never animates and only new lines do.
  const seen = useRef<{ primed: boolean; ids: Set<string> }>({ primed: false, ids: new Set() })
  const fresh = seen.current.primed
    ? new Set(events.filter((e) => !seen.current.ids.has(e.id)).map((e) => e.id))
    : new Set<string>()
  useEffect(() => {
    const state = seen.current
    if (!state.primed) {
      if (events.length) {
        state.primed = true
        state.ids = new Set(events.map((e) => e.id))
      }
      return
    }
    for (const e of events) state.ids.add(e.id)
  }, [events])

  // A quiet "New" note only while collapsed: it clears the moment the list opens.
  const newestId = events[0]?.id ?? ''
  const prevNewest = useRef(newestId)
  useEffect(() => {
    const changed = newestId !== prevNewest.current
    prevNewest.current = newestId
    if (!collapsed) {
      setUnread(false)
      return
    }
    if (changed && newestId) setUnread(true)
  }, [newestId, collapsed])

  const count = events.length

  return (
    <section
      data-testid="activity-feed"
      aria-label="Activity"
      className={`material pointer-events-auto flex w-full shrink-0 flex-col overflow-hidden rounded-[14px] text-sm ${className}`}
    >
      <h2 className="m-0 shrink-0">
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-controls={listId}
          title={collapsed ? 'Show activity' : 'Hide activity'}
          onClick={() => setCollapsed((v) => !v)}
          className="press flex min-h-11 w-full items-center gap-2 px-3 text-left hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
        >
          <span className="font-dot text-base leading-none font-black tracking-[0.04em] uppercase">Activity</span>
          {count > 0 && (
            <span className="rounded-full border border-border bg-secondary px-1.5 py-px font-mono text-[10px] leading-[1.35] font-bold text-muted-foreground tabular-nums">
              {count}
            </span>
          )}
          {collapsed && unread && (
            <span className="inline-flex items-center gap-1 text-[10px] leading-none font-bold tracking-[0.06em] text-[var(--spec-1)] uppercase">
              <span aria-hidden className="size-1.5 rounded-full bg-[var(--spec-1)]" />
              New
            </span>
          )}
          <ChevronDown
            aria-hidden
            className={`ml-auto size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none ${
              collapsed ? '-rotate-90' : ''
            }`}
          />
        </button>
      </h2>

      {!collapsed && (
        <div id={listId} className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-border px-1.5 py-1.5">
          {count === 0 ? (
            <p className="px-1.5 py-2 text-[12px] leading-snug text-muted-foreground">No activity yet.</p>
          ) : (
            <ol aria-label="Activity events, newest first" className="flex flex-col gap-0.5">
              {events.map((event) => {
                const desc = describeEvent(event, event.box && titleOf ? titleOf(event.box) : undefined)
                const boxPart = desc.parts.find(isBoxRef)
                const isFresh = fresh.has(event.id)
                const animateIn = isFresh && !reduce
                const rel = relativeTime(event.at, now)
                const toneBg =
                  desc.tone === 'fail'
                    ? 'bg-[color-mix(in_srgb,var(--destructive)_6%,transparent)]'
                    : desc.tone === 'need'
                      ? 'bg-[color-mix(in_srgb,var(--warning)_11%,transparent)]'
                      : ''
                const verbTone =
                  desc.tone === 'fail'
                    ? 'font-semibold text-[color-mix(in_srgb,var(--destructive)_82%,var(--ink))]'
                    : desc.tone === 'need'
                      ? 'font-semibold text-[color-mix(in_srgb,var(--spec-8)_38%,var(--ink))]'
                      : 'text-[color-mix(in_srgb,var(--ink-soft)_88%,var(--ink))]'
                const flyTitle = boxPart
                  ? `Fly to ${boxPart.title}${desc.detail ? ` — ${desc.detail}` : ''}`
                  : desc.detail || undefined
                const line = (
                  <>
                    <span className="min-w-0 flex-1 break-words">
                      <span className="font-bold text-foreground">{desc.who}</span>{' '}
                      {desc.parts.map((part, i) => (
                        <Fragment key={i}>
                          {i > 0 ? ' ' : null}
                          {isBoxRef(part) ? (
                            <span className="font-semibold text-foreground underline decoration-[color-mix(in_srgb,var(--ink-soft)_55%,transparent)] decoration-1 underline-offset-[3px] group-hover:text-[var(--spec-1)] group-hover:decoration-[var(--spec-1)]">
                              {part.title}
                            </span>
                          ) : (
                            <span className={verbTone}>{part}</span>
                          )}
                        </Fragment>
                      ))}
                    </span>
                    {rel && (
                      <time
                        dateTime={event.at || undefined}
                        title={fullTime(event.at)}
                        className="mt-px shrink-0 font-mono text-[10px] leading-[1.75] whitespace-nowrap text-muted-foreground tabular-nums"
                      >
                        {rel}
                      </time>
                    )}
                  </>
                )
                return (
                  <motion.li
                    key={event.id}
                    data-event-kind={event.kind}
                    initial={animateIn ? { opacity: 0, height: 0 } : false}
                    animate={{ opacity: 1, height: 'auto' }}
                    transition={animateIn ? ROW_ENTER : { duration: 0 }}
                    className="overflow-hidden"
                  >
                    {boxPart ? (
                      <button
                        type="button"
                        data-box-id={boxPart.box}
                        title={flyTitle}
                        onClick={() => onPick(boxPart.box)}
                        className={`press group flex w-full items-start gap-2 rounded-[6px] px-1.5 py-1.5 text-left text-[12px] leading-[1.45] hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring ${toneBg}`}
                      >
                        {line}
                      </button>
                    ) : (
                      <div
                        title={flyTitle}
                        className={`flex w-full items-start gap-2 rounded-[6px] px-1.5 py-1.5 text-left text-[12px] leading-[1.45] ${toneBg}`}
                      >
                        {line}
                      </div>
                    )}
                  </motion.li>
                )
              })}
            </ol>
          )}
        </div>
      )}
    </section>
  )
}
