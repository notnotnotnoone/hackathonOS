// The Roll button and its one task card: the best eligible box, why it won,
// every term of its score and a prompt to copy. Catch me up sits beside it.

import { Check, Copy, Dices, LocateFixed, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { hashKey } from '../api'
import { copyText } from '../copy'
import type { BoxBounty } from '../goals/goalsView'
import type { Goal, RubricCategory } from '../goalTypes'
import { storedName } from '../person'
import { CatchUpButton, type CatchUpButtonProps } from './CatchUpButton'
import { rollPrompt } from './rollPrompts'
import { rankPicks, type RollBox } from './score'
import type { Appetite, BoxKind, Importance, Pick } from './types'

export interface RouletteProps {
  /**
   * Reads the map at roll time. Defaults to GET /api/map as sent, because it
   * carries the box traits and levels the page's own parser leaves out.
   */
  load?: () => Promise<unknown>
  rubric?: readonly RubricCategory[]
  bountyTags?: ReadonlyMap<string, readonly BoxBounty[]>
  goals?: readonly Goal[]
  behaviorsFor?: (boxId: string) => readonly { name: string; title: string }[]
  onShow?: (boxId: string) => void
  catchUp?: CatchUpButtonProps['fetcher']
}

type RollData = { boxes: RollBox[]; levels: Record<string, number> }
type Rolled = { pick: Pick; kind: BoxKind; position: number; count: number }
type State =
  | { at: 'closed' }
  | { at: 'loading' }
  | { at: 'error'; message: string }
  | { at: 'none'; message: string }
  | { at: 'rolled'; rolled: Rolled }

const NOTHING_ELIGIBLE = 'Nothing to roll: everything is sealed, being worked on or taste-locked.'
const EMPTY_MAP = 'The map is empty. Add a box or draw a map first, then roll.'

async function fetchMap(): Promise<unknown> {
  const headers: Record<string, string> = { 'x-hos': hashKey() }
  const name = storedName()
  if (name) headers['x-hos-name'] = name
  const res = await fetch('/api/map', { headers, cache: 'no-store', signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`Server error (${res.status})`)
  return res.json()
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Older servers send no traits or levels; the score then uses the defaults. */
function readRollData(raw: unknown): RollData {
  const map = isRecord(raw) ? raw : {}
  const boxes = (Array.isArray(map.boxes) ? map.boxes : []).filter(
    (b): b is RollBox => isRecord(b) && typeof b.id === 'string' && b.id !== 'root',
  )
  const levels: Record<string, number> = {}
  if (isRecord(map.levels)) {
    for (const [id, n] of Object.entries(map.levels)) if (typeof n === 'number') levels[id] = n
  }
  return { boxes, levels }
}

function touching(goals: readonly Goal[], boxId: string): string[] {
  return goals.flatMap((goal) => {
    const here = goal.touch?.direct.includes(boxId)
      ? [goal.title]
      : goal.touch?.ripple.includes(boxId)
        ? [`${goal.title} (this box could break it)`]
        : []
    return [...here, ...touching(goal.children ?? [], boxId)]
  })
}

const num = (n: number) => String(Math.round(n * 100) / 100)

const INSET = 'shadow-[inset_0_-3px_0_rgb(18_38_58/0.22)]'
const TAG = `rounded-[7px] px-2 py-[5px] font-dot text-[11px] leading-none font-black tracking-[0.08em] uppercase ${INSET}`
const IMPORTANCE: Record<number, { key: Importance; label: string; colour: string }> = {
  3: { key: 'hero', label: 'Hero', colour: 'bg-primary text-primary-foreground' },
  2: { key: 'core', label: 'Core', colour: 'bg-foreground text-white' },
  1: { key: 'sidequest', label: 'Sidequest', colour: 'bg-secondary text-foreground' },
}
const APPETITES: { value: Appetite; label: string; hint: string }[] = [
  { value: 'quick', label: 'Quick hit', hint: 'One small, scoped pass.' },
  { value: 'open', label: 'Open-ended', hint: 'Find the biggest weakness and fix that one thing.' },
]
const KEY_BUTTON =
  'press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[6px] border border-border bg-card px-3.5 py-2 text-xs font-medium shadow-[0_2px_0_var(--plastic-edge)] hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

export default function Roulette({ load = fetchMap, rubric, bountyTags, goals, behaviorsFor, onShow, catchUp }: RouletteProps) {
  const [state, setState] = useState<State>({ at: 'closed' })
  const [appetite, setAppetite] = useState<Appetite>('quick')
  const [copied, setCopied] = useState(false)
  const data = useRef<RollData | null>(null)
  /** Boxes already offered since the card was opened. */
  const seen = useRef(new Set<string>())
  const request = useRef(0)

  const draw = () => {
    const current = data.current
    if (!current) return
    const picks = rankPicks(current.boxes, { rubric, bountyTags, levels: current.levels })
    setCopied(false)
    if (!picks.length) {
      setState({ at: 'none', message: current.boxes.length ? NOTHING_ELIGIBLE : EMPTY_MAP })
      return
    }
    let next = picks.find((p) => !seen.current.has(p.id))
    if (!next) {
      seen.current.clear()
      next = picks[0]
    }
    seen.current.add(next.id)
    const kind: BoxKind = current.boxes.find((b) => b.id === next.id)?.kind === 'backend' ? 'backend' : 'frontend'
    setState({ at: 'rolled', rolled: { pick: next, kind, position: picks.indexOf(next) + 1, count: picks.length } })
  }
  // The answer to a slow read must be scored with the rubric and bounties of now.
  const latestDraw = useRef(draw)
  useLayoutEffect(() => {
    latestDraw.current = draw
  })

  // Every roll reads the map again, so a box claimed a moment ago is never offered.
  const roll = () => {
    const id = ++request.current
    load().then(
      (raw) => {
        if (id !== request.current) return
        data.current = readRollData(raw)
        latestDraw.current()
      },
      () => {
        if (id === request.current) setState({ at: 'error', message: 'Could not read the map. Check the server and try again.' })
      },
    )
  }

  const open = () => {
    seen.current.clear()
    setState({ at: 'loading' })
    roll()
  }

  const close = () => {
    request.current++
    setState({ at: 'closed' })
  }

  const copy = async ({ pick, kind }: Rolled) => {
    const prompt = rollPrompt({
      appetite,
      path: pick.path,
      level: pick.score.level,
      why: pick.why,
      kind,
      behaviors: (behaviorsFor?.(pick.id) ?? []).map((b) => `${b.title} (read it: hos behavior-show ${b.name})`),
      goals: touching(goals ?? [], pick.id),
    })
    setCopied(await copyText(prompt, { title: 'Copy roll prompt' }))
  }

  return (
    <div data-no-pan className="pointer-events-auto mr-auto flex items-center gap-2">
      <button
        type="button"
        data-testid="roll"
        aria-haspopup="dialog"
        title="Get the most useful next task"
        onClick={open}
        className="press key focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        style={{ height: 48 }}
      >
        Roll
        <span className="cap" aria-hidden>
          <Dices className="size-4" />
        </span>
      </button>
      <CatchUpButton
        fetcher={catchUp}
        className="relative"
        buttonClassName="press material flex h-12 items-center gap-1.5 rounded-[6px] px-2.5 text-sm font-medium whitespace-nowrap text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
        statusClassName="material absolute top-full left-0 z-30 mt-2 w-max max-w-[220px] rounded-[8px] px-2.5 py-1.5"
      />

      {state.at !== 'closed' && (
        <RollDialog onClose={close}>
          {(titleId) => (
            <>
              <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <h2 id={titleId} className="font-dot text-lg leading-tight font-black tracking-[0.02em] uppercase">
                    Your roll
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">The most useful task nobody is on.</p>
                </div>
                <button
                  type="button"
                  aria-label="Close roll card"
                  onClick={close}
                  className="press grid size-11 shrink-0 place-items-center rounded-[6px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-5">
                <fieldset>
                  <legend className="sr-only">Size of task</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {APPETITES.map((a) => (
                      <label key={a.value} className="cursor-pointer">
                        <input
                          type="radio"
                          name="roll-appetite"
                          value={a.value}
                          checked={appetite === a.value}
                          onChange={() => {
                            setAppetite(a.value)
                            setCopied(false)
                          }}
                          className="peer sr-only"
                        />
                        <span
                          className={`grid min-h-11 place-items-center rounded-[7px] border font-dot text-sm font-black tracking-[0.08em] uppercase peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring ${
                            appetite === a.value
                              ? 'border-transparent bg-foreground text-white shadow-[inset_0_-3px_0_rgb(255_255_255/0.22)]'
                              : 'border-border bg-card shadow-[0_2px_0_var(--plastic-edge)] hover:bg-secondary'
                          }`}
                        >
                          {a.label}
                        </span>
                      </label>
                    ))}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{APPETITES.find((a) => a.value === appetite)!.hint}</p>
                </fieldset>

                <div aria-live="polite" className="mt-4 min-h-[190px]">
                  {state.at === 'loading' && <p className="text-xs text-muted-foreground">Rolling…</p>}
                  {(state.at === 'none' || state.at === 'error') && (
                    <p data-testid="roll-none" className="rounded-[8px] border border-dashed border-[var(--line)] px-3 py-6 text-center text-sm leading-relaxed">
                      {state.message}
                    </p>
                  )}
                  {state.at === 'rolled' && <PickFace rolled={state.rolled} />}
                </div>
              </div>

              {state.at === 'error' && (
                <div className="flex justify-end border-t border-border px-4 py-3 sm:px-5">
                  <button type="button" onClick={roll} className={KEY_BUTTON}>
                    Try again
                  </button>
                </div>
              )}
              {state.at === 'rolled' && (
                <div className="border-t border-border px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={roll} className={`${KEY_BUTTON} flex-1 sm:flex-none`}>
                      <Dices className="size-3.5" aria-hidden />
                      Roll again
                    </button>
                    {onShow && (
                      <button
                        type="button"
                        onClick={() => {
                          const id = state.rolled.pick.id
                          close()
                          onShow(id)
                        }}
                        className={`${KEY_BUTTON} flex-1 sm:flex-none`}
                      >
                        <LocateFixed className="size-3.5" aria-hidden />
                        Show on map
                      </button>
                    )}
                    <button
                      type="button"
                      data-roll-primary
                      onClick={() => void copy(state.rolled)}
                      className="press inline-flex min-h-11 basis-full items-center justify-center gap-1.5 rounded-[6px] bg-foreground px-3.5 py-2 text-xs font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:ml-auto sm:basis-auto"
                    >
                      {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                      {copied ? 'Copied' : 'Copy prompt'}
                    </button>
                  </div>
                  <p role="status" className="mt-2 text-[11px] leading-snug text-muted-foreground empty:hidden">
                    {copied ? 'Paste it into an agent chat.' : ''}
                  </p>
                </div>
              )}
            </>
          )}
        </RollDialog>
      )}
    </div>
  )
}

function PickFace({ rolled: { pick, kind, position, count } }: { rolled: Rolled }) {
  const { score } = pick
  const importance = IMPORTANCE[score.importance]
  return (
    <article data-testid="roll-pick" data-box-id={pick.id}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`${TAG} ${importance.colour}`}>{importance.label}</span>
        <span className="text-[11px] text-muted-foreground">{kind === 'backend' ? 'Backend' : 'Frontend'}</span>
        {score.level > 0 && <span className="text-[11px] font-bold tabular-nums">Lv. {score.level}</span>}
        <span className="ml-auto text-[11px] text-muted-foreground tabular-nums">
          {position} of {count}
        </span>
      </div>
      <h3 className="mt-2.5 font-dot text-2xl leading-tight font-black tracking-[0.02em] break-words uppercase">{pick.title}</h3>
      <p className="mt-0.5 font-mono text-[11px] break-all text-muted-foreground select-text">{pick.path}</p>
      <p className="mt-2.5 text-sm leading-relaxed">{pick.why}</p>
      <dl aria-label="Score breakdown" className="mt-4 flex items-start gap-1">
        <Term label="Importance" value={num(score.importance)} />
        <Sign>×</Sign>
        <Term label="Rubric" value={num(score.rubric)} />
        <Sign>×</Sign>
        <Term label="Hunger" value={num(score.hunger)} />
        <Sign>+</Sign>
        <Term label="Bounty" value={num(score.bounty)} />
        <Sign>=</Sign>
        <Term label="Score" value={num(score.total)} total />
      </dl>
    </article>
  )
}

function Term({ label, value, total }: { label: string; value: string; total?: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col-reverse items-center gap-1">
      <dt className="text-[9px] leading-none text-muted-foreground sm:text-[10px]">{label}</dt>
      <dd
        className={`grid h-11 w-full place-items-center rounded-[7px] font-dot text-base leading-none font-black tabular-nums sm:text-lg ${
          total ? `bg-primary text-primary-foreground ${INSET}` : 'border border-border bg-card shadow-[inset_0_-3px_0_var(--plastic-edge)]'
        }`}
      >
        {value}
      </dd>
    </div>
  )
}

function Sign({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden className="grid h-11 shrink-0 place-items-center text-xs text-muted-foreground">
      {children}
    </span>
  )
}

/** Same native dialog shell as Share: focus is trapped, Escape closes and focus goes back to Roll. */
function RollDialog({ children, onClose }: { children: (titleId: string) => ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const focused = useRef(false)
  const titleId = useId()

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const el = dialog.current
    if (el && !el.open) el.showModal()
    return () => {
      if (el?.open) el.close()
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  // Copy is the next move, so focus it once the first pick is on the card.
  useEffect(() => {
    // A button that left the card must not drop focus onto the map, where Escape moves the camera instead.
    if (document.activeElement === document.body) dialog.current?.focus()
    if (focused.current) return
    const primary = dialog.current?.querySelector<HTMLElement>('[data-roll-primary]')
    if (!primary) return
    focused.current = true
    primary.focus({ preventScroll: true })
  })

  const trapTab = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key !== 'Tab') return
    const el = dialog.current
    if (!el) return
    const focusables = Array.from(el.querySelectorAll<HTMLElement>('button:not([disabled]), input:checked'))
    if (!focusables.length) return
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    const active = document.activeElement
    if (e.shiftKey) {
      if (active === first || active === el) {
        e.preventDefault()
        last.focus()
      }
    } else if (active === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return createPortal(
    <dialog
      ref={dialog}
      tabIndex={-1}
      data-no-pan
      data-testid="roll-card"
      aria-labelledby={titleId}
      onKeyDown={trapTab}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) onClose()
      }}
      className="material m-auto max-h-[min(92dvh,720px)] w-[min(440px,calc(100vw-1.5rem))] max-w-none rounded-[14px] bg-card p-0 text-foreground outline-none backdrop:bg-foreground/35 open:flex open:flex-col"
    >
      {children(titleId)}
    </dialog>,
    document.body,
  )
}
