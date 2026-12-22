// The goals rail: a quiet column on the left. The list adds goals; clicking a card
// locks it and the column becomes that goal's touch list.

import { motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, PanelLeftClose, Plus, Target, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNow } from '../claimCopy'
import { blastRadiusPrompt, bountyTagPrompt, rubricImportPrompt } from '../goalPrompts'
import type { Goal } from '../goalTypes'
import type { GoalOp, ServerBox } from '../api'
import TouchList, { CopyButton, RAIL_KEY } from './TouchList'
import { computedAgo, coversMostOfMap, findGoal, partsLabel, touchEntries } from './goalsView'
import type { GoalsState } from './useGoals'

/** Screen room the camera keeps clear for the open rail: its width plus both margins. */
export const RAIL_SPACE = 320
const MAX_GOALS = 5
const FUEL = 'Run it in whichever agent has the most fuel left.'

const FIELD = 'min-h-11 w-full min-w-0 rounded-[6px] border border-border bg-card px-2.5 text-xs select-text'
const ICON_BUTTON =
  'press grid size-11 shrink-0 place-items-center rounded-[6px] text-muted-foreground hover:bg-secondary hover:text-foreground'

const slide = (reduce: boolean | null) => ({
  initial: { x: -24, opacity: 0 },
  animate: { x: 0, opacity: 1 },
  transition: reduce ? { duration: 0.15 } : ({ type: 'spring', bounce: 0, visualDuration: 0.3 } as const),
})

/** One-line form in the box note editor's style. Enter saves, Escape backs out. */
function TitleForm({
  goals,
  draftKey,
  label,
  initial = '',
  action,
  autoFocus,
  op,
  onSaved,
  onCancel,
}: {
  goals: GoalsState
  /** Where the typed words live while this form comes and goes. */
  draftKey: string
  label: string
  initial?: string
  action: string
  autoFocus?: boolean
  op: (title: string) => GoalOp
  onSaved?: () => void
  onCancel?: () => void
}) {
  const value = goals.drafts[draftKey] ?? initial
  const busy = !!goals.saving[draftKey]
  return (
    <form
      className="flex gap-1.5"
      onSubmit={async (e) => {
        e.preventDefault()
        const title = value.trim()
        if (!title || busy) return
        if (await goals.saveDraft(draftKey, op(title))) onSaved?.()
      }}
    >
      <input
        aria-label={label}
        placeholder={label}
        value={value}
        maxLength={200}
        autoFocus={autoFocus}
        readOnly={busy}
        onChange={(e) => goals.setDraft(draftKey, e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          e.stopPropagation()
          if (busy) return
          goals.setDraft(draftKey, null)
          onCancel?.()
        }}
        className={FIELD}
      />
      <button className={RAIL_KEY} disabled={busy || !value.trim()} aria-label={action} title={action}>
        <Plus className="size-3.5" aria-hidden />
      </button>
    </form>
  )
}

function Card({
  goal,
  goals,
  total,
  known,
  locked,
}: {
  goal: Goal
  goals: GoalsState
  total: number
  known: Map<string, ServerBox>
  locked?: boolean
}) {
  const now = useNow(30_000)
  const entries = touchEntries(goal.touch, known)
  const age = goal.touch ? computedAgo(goal.touch.at, now) : ''
  const empty = entries.length === 0
  return (
    <button
      type="button"
      data-goal-card={goal.id}
      aria-pressed={!!locked}
      title={locked ? 'Back to all goals' : 'Show what this goal touches'}
      onClick={() => goals.lock(locked ? null : goal.id)}
      onPointerEnter={(e) => e.pointerType !== 'touch' && goals.setPreviewId(goal.id)}
      onPointerLeave={() => goals.setPreviewId(null)}
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && goals.setPreviewId(goal.id)}
      onBlur={() => goals.setPreviewId(null)}
      className={`press block min-h-11 w-full rounded-[8px] border px-2.5 py-2 text-left hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring ${
        locked ? 'border-foreground bg-card shadow-[0_2px_0_var(--ink)]' : empty ? 'border-dashed border-[var(--line)]' : 'border-border bg-card shadow-[0_2px_0_var(--plastic-edge)]'
      }`}
    >
      <span className={`line-clamp-3 text-[13px] leading-snug font-bold break-words ${empty && !locked ? 'text-muted-foreground' : ''}`}>{goal.title}</span>
      <span className="mt-1 block text-[11px] text-muted-foreground tabular-nums">
        {partsLabel(entries)}
        {age && ` · ${age}`}
      </span>
      {coversMostOfMap(entries.length, total) && (
        <span className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug font-medium">
          <TriangleAlert className="mt-px size-3 shrink-0 text-[var(--warning)]" aria-hidden />
          This lights up most of the map. Try splitting it.
        </span>
      )}
    </button>
  )
}

function Compute({ goal, stale, again }: { goal: Goal; stale: boolean; again: boolean }) {
  return (
    <CopyButton
      disabled={stale}
      title="Blast radius prompt"
      hint={FUEL}
      label={again ? 'Recompute' : 'Compute'}
      text={() => blastRadiusPrompt(goal)}
    />
  )
}

function Locked({
  goal,
  goals,
  boxes,
  total,
  onBox,
}: {
  goal: Goal
  goals: GoalsState
  boxes: Map<string, ServerBox>
  total: number
  onBox: (id: string) => void
}) {
  // A form with words in it comes back open after the rail was folded away.
  const [form, setForm] = useState<'rename' | 'sub' | null>(() =>
    goals.drafts[`sub:${goal.id}`] !== undefined ? 'sub' : goals.drafts[`rename:${goal.id}`] !== undefined ? 'rename' : null,
  )
  const top = goals.data!.goals.some((g) => g.id === goal.id)
  const entries = touchEntries(goal.touch, boxes)
  return (
    <>
      <button
        type="button"
        onClick={() => goals.lock(null)}
        className="press -ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-[6px] px-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        All goals
      </button>
      <Card goal={goal} goals={goals} total={total} known={boxes} locked />
      <div className="mt-2 flex items-start gap-2">
        <Compute goal={goal} stale={goals.stale} again={!!goal.touch} />
        <p className="min-w-0 text-[11px] leading-snug text-muted-foreground">{FUEL}</p>
      </div>
      <TouchList goal={goal} entries={entries} boxes={boxes} stale={goals.stale} onBox={onBox} />

      {top && goal.children.length > 0 && (
        <ul aria-label="Sub-goals" className="mt-3 flex flex-col gap-1.5 border-l border-border pl-2.5">
          {goal.children.map((c) => (
            <li key={c.id}>
              <Card goal={c} goals={goals} total={total} known={boxes} />
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-3">
        {top && (
          <button type="button" className={RAIL_KEY} aria-expanded={form === 'sub'} onClick={() => setForm(form === 'sub' ? null : 'sub')}>
            Add sub-goal
          </button>
        )}
        <button type="button" className={RAIL_KEY} aria-expanded={form === 'rename'} onClick={() => setForm(form === 'rename' ? null : 'rename')}>
          Rename
        </button>
        <button
          type="button"
          className={RAIL_KEY}
          onClick={async () => {
            const subs = goal.children.length ? ' and its sub-goals' : ''
            if (window.confirm(`Delete "${goal.title}"${subs}?`) && (await goals.send({ op: 'goal-delete', id: goal.id }))) goals.lock(null)
          }}
        >
          Delete
        </button>
      </div>
      {form && (
        <div className="mt-2">
          <TitleForm
            key={form}
            goals={goals}
            draftKey={`${form}:${goal.id}`}
            autoFocus
            label={form === 'sub' ? 'New sub-goal' : 'Goal title'}
            initial={form === 'rename' ? goal.title : ''}
            action={form === 'sub' ? 'Add sub-goal' : 'Save title'}
            onCancel={() => setForm(null)}
            onSaved={() => setForm(null)}
            op={(title) => (form === 'sub' ? { op: 'goal-add', title, parent: goal.id } : { op: 'goal-edit', id: goal.id, title })}
          />
        </div>
      )}
    </>
  )
}

export default function GoalsRail({
  goals,
  boxes,
  total,
  onBox,
  top,
  bottom,
  covered,
}: {
  goals: GoalsState
  boxes: Map<string, ServerBox>
  /** How many boxes the map has, for the "split it" warning. */
  total: number
  onBox: (id: string) => void
  /** Pixels kept clear for the header above and the legend below. */
  top: number
  bottom: number
  /** A panel is open: on phones the folded button would sit on top of it. */
  covered: boolean
}) {
  const reduce = useReducedMotion()
  const { data, locked, open } = goals
  const railRef = useRef<HTMLElement>(null)

  // Locking and unlocking swap the whole column, so keyboard focus follows the goal.
  const lockedId = locked?.id
  const last = useRef<string | undefined>(undefined)
  useEffect(() => {
    const id = lockedId ?? last.current
    last.current = lockedId
    if (!id) return
    railRef.current?.querySelector<HTMLElement>(`[data-goal-card="${CSS.escape(id)}"]`)?.focus({ preventScroll: true })
  }, [lockedId])

  // Words typed for a goal a teammate has just deleted move to the add field.
  const { drafts, saving, setDraft } = goals
  useEffect(() => {
    if (!data) return
    for (const [key, text] of Object.entries(drafts)) {
      const id = key.split(':')[1]
      if (!id || saving[key] || findGoal(data.goals, id)) continue
      // One at a time: the rest wait here until the add field is free.
      if (drafts.add) break
      setDraft('add', text)
      setDraft(key, null)
      break
    }
  }, [data, drafts, saving, setDraft])

  if (!open) {
    return (
      <button
        type="button"
        data-no-pan
        aria-expanded={false}
        onClick={() => goals.setOpen(true)}
        // On phones the activity column spans the screen under the header, so the button sits at the bottom.
        className={`press material absolute top-(--goals-top) left-2 z-30 flex h-11 items-center gap-1.5 rounded-[6px] px-3 text-sm font-medium max-sm:top-auto max-sm:bottom-4 sm:left-4 ${covered ? 'max-sm:hidden' : ''}`}
        style={{ ['--goals-top' as string]: `${top}px` }}
      >
        <Target className="size-4" aria-hidden />
        Goals
        {data && data.goals.length > 0 && <span className="text-muted-foreground tabular-nums">{data.goals.length}</span>}
      </button>
    )
  }

  const card = (g: Goal) => (
    <>
      <Card goal={g} goals={goals} total={total} known={boxes} />
      {!g.touch && (
        <div className="mt-1.5">
          <Compute goal={g} stale={goals.stale} again={false} />
        </div>
      )}
    </>
  )

  return (
    <motion.aside
      ref={railRef}
      data-no-pan
      data-goals-rail
      aria-label="Goals"
      {...slide(reduce)}
      className="material absolute left-2 z-20 flex w-72 max-w-[calc(100vw-1rem)] flex-col rounded-[14px] text-sm max-sm:z-30 sm:left-4"
      style={{ top, maxHeight: `calc(100% - ${top + bottom}px)` }}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 pt-1 pr-1 pl-3.5">
        <h2 className="font-dot text-lg font-black tracking-[0.02em] uppercase">Goals</h2>
        <button type="button" aria-label="Collapse goals" title="Collapse goals" onClick={() => goals.setOpen(false)} className={ICON_BUTTON}>
          <PanelLeftClose className="size-4" aria-hidden />
        </button>
      </div>

      {(goals.stale || goals.error) && (
        <p role="alert" className="mx-3 mb-2 shrink-0 rounded-[6px] border border-[var(--warning)] px-2.5 py-2 text-xs leading-snug">
          {goals.error ?? "Can't reach the goals on the server. This list may be out of date."}
        </p>
      )}

      <div data-goals-scroll className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 pt-0.5 pb-3">
        {!data ? (
          <p role="status" className="text-xs text-muted-foreground">
            {goals.failed ? "Can't load goals from the server. Trying again." : 'Loading goals…'}
          </p>
        ) : locked ? (
          <Locked key={locked.id} goal={locked} goals={goals} boxes={boxes} total={total} onBox={onBox} />
        ) : (
          <div className={goals.stale ? 'opacity-60' : ''}>
            {data.goals.length === 0 && (
              <p className="mb-2 text-xs leading-relaxed text-muted-foreground">No goals yet. Type one and see which parts it would touch.</p>
            )}
            <ul className="flex flex-col gap-2">
              {data.goals.map((g) => (
                <li key={g.id}>
                  {card(g)}
                  {g.children.length > 0 && (
                    <ul className="mt-1.5 ml-2 flex flex-col gap-1.5 border-l border-border pl-2.5">
                      {g.children.map((c) => (
                        <li key={c.id}>{card(c)}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-2">
              {(data.goals.length < MAX_GOALS || !!goals.drafts.add) && (
                <TitleForm goals={goals} draftKey="add" label="Add a goal" action="Add goal" op={(title) => ({ op: 'goal-add', title })} />
              )}
              {data.goals.length >= MAX_GOALS && (
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Five goals is the limit. Delete one to add another.</p>
              )}
            </div>
          </div>
        )}
      </div>

      {data && !locked && (
        <div className="shrink-0 border-t border-border px-1.5 py-1.5">
          <div className="flex flex-wrap">
            <CopyButton quiet title="Judging rubric prompt" label="Add judging rubric" text={() => rubricImportPrompt('rubric')} />
            <CopyButton quiet title="Prizes prompt" label="Add prizes" text={() => rubricImportPrompt('prizes')} />
            {data.bounties.length > 0 && (
              <CopyButton quiet disabled={goals.stale} title="Bounty tagging prompt" label="Tag bounties" text={() => bountyTagPrompt(data.bounties)} />
            )}
          </div>
          {data.problems.length > 0 && (
            <ul className="flex flex-col gap-1 px-1.5 py-1">
              {data.problems.map((p) => (
                <li key={p} className="flex items-start gap-1.5 text-[11px] leading-snug">
                  <TriangleAlert className="mt-px size-3 shrink-0 text-[var(--warning)]" aria-hidden />
                  <span className="min-w-0 break-words">{p}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </motion.aside>
  )
}
