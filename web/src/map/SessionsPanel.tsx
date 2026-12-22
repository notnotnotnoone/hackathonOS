// Command overview: every agent session, live and past, grouped by person then box.
import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ChevronRight, X } from 'lucide-react'
import { personOf } from './person'
import { panelMotion } from './TeamUI'
import { fuelText, groupSessions, harnessName, sessionState, silentFor } from './sessionsView'
import type { AgentSession, SessionState, SessionsPayload } from './sessionsView'

const POLL_MS = 3000
/** A list older than this is shown as stale, even if no request has failed yet (it may be hung). */
const STALE_MS = 10_000

const DOT: Record<SessionState, string> = {
  live: 'bg-[var(--spec-5)]',
  idle: 'bg-[var(--spec-2)]',
  quiet: 'border border-[var(--ink-soft)]',
  past: 'border border-[var(--ink-soft)]',
}

function Row({ session, now, showBox }: { session: AgentSession; now: number; showBox?: string }) {
  const state = sessionState(session.lastActivityAt, now)
  const age = silentFor(session.lastActivityAt, now)
  const faded = state === 'quiet' || state === 'past'
  const detail = [showBox, session.box ? null : session.branch, session.model].filter(Boolean).join(' · ')
  return (
    <li className="py-1.5" title={session.laptop || undefined}>
      <div className="flex items-baseline gap-2">
        <span aria-hidden className={`size-2 shrink-0 self-center rounded-full ${DOT[state]}`} />
        <span className="min-w-0 truncate font-medium">{harnessName(session.harness)}</span>
        <span className={`ml-auto shrink-0 text-xs ${faded ? 'text-muted-foreground' : 'font-medium'}`}>
          {state === 'live' ? (age === 'now' ? 'live' : `live · ${age}`) : state === 'past' ? `${age} ago` : `${state} · silent ${age}`}
        </span>
      </div>
      <div className={`pl-4 text-xs text-muted-foreground ${faded ? 'opacity-70' : ''}`}>
        {detail && <p className="truncate">{detail}</p>}
        <p className="tabular-nums">{fuelText(session.tokens)}</p>
      </div>
    </li>
  )
}

interface ListProps {
  payload: SessionsPayload
  /** The server's clock, advanced locally between polls. */
  now: number
  /** Title of a box that is on the map, or undefined when it is gone. */
  boxTitle: (id: string) => string | undefined
  onBox: (id: string) => void
}

export function SessionsList({ payload, now, boxTitle, onBox }: ListProps) {
  const [openPast, setOpenPast] = useState<Set<string>>(() => new Set())
  const groups = groupSessions(payload.sessions, now)
  if (!groups.length) {
    return <p className="mt-3 text-muted-foreground">No sessions yet. Ask your agent to start the hos watcher.</p>
  }
  const nameOf = (id: string | null) => (id ? (boxTitle(id) ?? 'Removed box') : 'No box')
  return (
    <ul className="mt-2 flex min-h-0 flex-col gap-3 overflow-y-auto overflow-x-hidden">
      {groups.map(({ person, boxes, past }) => {
        const who = personOf(person)
        const open = openPast.has(person)
        return (
          <li key={person}>
            <h3 className="flex items-center gap-2 font-bold">
              <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full text-[11px]" style={{ background: who.color, color: who.text }}>
                {who.initial}
              </span>
              <span className="min-w-0 truncate">{person}</span>
              {!boxes.length && <span className="ml-auto text-xs font-normal text-muted-foreground">nothing in 24h</span>}
            </h3>
            {boxes.map(({ box, sessions }) => (
              <div key={box ?? ''} className="mt-1 ml-3 border-l border-border pl-3">
                {box && boxTitle(box) !== undefined ? (
                  <button type="button" className="press flex min-h-11 w-full items-center gap-1 rounded-[6px] text-left font-medium hover:bg-secondary" title="Show on the map" onClick={() => onBox(box)}>
                    <span className="min-w-0 truncate">{boxTitle(box)}</span>
                    <ChevronRight className="size-3.5 shrink-0" aria-hidden />
                  </button>
                ) : (
                  <p className="py-1 font-medium text-muted-foreground">{nameOf(box)}</p>
                )}
                <ul>
                  {sessions.map((s) => (
                    <Row key={s.id} session={s} now={now} />
                  ))}
                </ul>
              </div>
            ))}
            {past.length > 0 && (
              <div className="ml-3 border-l border-border pl-3">
                <button
                  type="button"
                  className="press flex min-h-11 w-full items-center gap-1 rounded-[6px] text-left text-xs text-muted-foreground hover:bg-secondary"
                  aria-expanded={open}
                  onClick={() =>
                    setOpenPast((prev) => {
                      const next = new Set(prev)
                      if (!next.delete(person)) next.add(person)
                      return next
                    })
                  }
                >
                  <ChevronRight className={`size-3.5 ${open ? 'rotate-90' : ''}`} aria-hidden />
                  Past sessions ({past.length})
                </button>
                {open && (
                  <ul>
                    {past.map((s) => (
                      <Row key={s.id} session={s} now={now} showBox={nameOf(s.box)} />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export default function SessionsPanel({
  load,
  boxTitle,
  onBox,
  onClose,
}: Pick<ListProps, 'boxTitle' | 'onBox'> & { load: () => Promise<SessionsPayload>; onClose: () => void }) {
  const reduce = useReducedMotion()
  const [data, setData] = useState<{ payload: SessionsPayload; at: number } | null>(null)
  const [failed, setFailed] = useState(false)
  const [clock, setClock] = useState(() => Date.now())

  useEffect(() => {
    let alive = true
    let busy = false
    const poll = async () => {
      setClock(Date.now())
      if (busy) return
      busy = true
      try {
        const payload = await load()
        if (!alive) return
        setData({ payload, at: Date.now() })
        setClock(Date.now())
        setFailed(false)
      } catch {
        if (alive) setFailed(true)
      } finally {
        busy = false
      }
    }
    void poll()
    const timer = window.setInterval(() => void poll(), POLL_MS)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [load])

  const stale = failed || (data !== null && clock - data.at > STALE_MS)

  return (
    <motion.section
      data-no-pan
      data-map-panel
      data-sessions-panel
      data-right-column
      aria-label="Agent sessions"
      {...panelMotion(reduce)}
      className="material pointer-events-auto absolute top-[132px] right-4 z-20 flex max-h-[calc(100%-148px)] w-80 max-w-[calc(100vw-2rem)] flex-col rounded-[14px] p-4 text-sm"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-dot text-lg font-black tracking-[0.02em] uppercase">Agents</h2>
        <button type="button" aria-label="Close Agents" onClick={onClose} className="press grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
      {stale && (
        <p role="status" className="text-xs text-muted-foreground">
          {data ? 'Not updating. Showing the last list received.' : 'Could not load sessions. Trying again.'}
        </p>
      )}
      {data ? (
        <div className={`flex min-h-0 flex-col ${stale ? 'opacity-60' : ''}`}>
          <SessionsList payload={data.payload} now={Date.parse(data.payload.now) + (stale ? 0 : Math.max(0, clock - data.at))} boxTitle={boxTitle} onBox={onBox} />
        </div>
      ) : (
        !failed && <p className="mt-3 text-muted-foreground">Loading…</p>
      )}
    </motion.section>
  )
}
