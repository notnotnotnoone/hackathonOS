import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Goals store',
  blurb: 'Team goals with one level of sub-goals and a touch list showing which map boxes each goal would change.',
}

type Touch = { direct: string[]; ripple: string[]; why: Record<string, string>; at: string }
type Goal = { id: string; title: string; children: Goal[]; touch: Touch | null }

const BOXES: Record<string, string> = {
  b7f2: 'Voice',
  c19a: 'Waveform',
  e044: 'Quiz',
  a310: 'Screen',
}

const INITIAL_GOALS: Goal[] = [
  {
    id: 'g1',
    title: 'Ship a demo that a judge can try alone',
    children: [
      { id: 'g2', title: 'Polish the opening screen', children: [], touch: null },
      { id: 'g3', title: 'Record a 60 second backup clip', children: [], touch: null },
    ],
    touch: {
      direct: ['b7f2', 'c19a'],
      ripple: ['e044'],
      why: { b7f2: 'hold-to-talk needs a shorter start', c19a: 'waveform shows while listening', e044: 'new quiz copy' },
      at: new Date(Date.now() - 12 * 60000).toISOString(),
    },
  },
  {
    id: 'g4',
    title: 'Make the first run feel calm',
    children: [],
    touch: { direct: ['a310'], ripple: [], why: { a310: 'one clear next step' }, at: new Date(Date.now() - 2 * 3600000).toISOString() },
  },
]

const MAX_TOP = 5
const MAX_TITLE = 200

function ageLabel(at: string): string {
  const ms = Date.now() - Date.parse(at)
  if (!Number.isFinite(ms)) return 'age unknown'
  const min = Math.floor(Math.max(0, ms) / 60000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min}m ago`
  const hr = Math.floor(min / 60)
  return hr < 24 ? `${hr}h ago` : `${Math.floor(hr / 24)}d ago`
}

export default function Playground() {
  const [goals, setGoals] = useState<Goal[]>(INITIAL_GOALS)
  const [draft, setDraft] = useState('')
  const [parent, setParent] = useState('')
  const [error, setError] = useState('')
  const [nextId, setNextId] = useState(5)
  const [picked, setPicked] = useState<{ indirect: boolean; box: string }[]>([
    { indirect: false, box: 'b7f2' },
    { indirect: false, box: 'c19a' },
    { indirect: true, box: 'e044' },
  ])

  const addGoal = () => {
    const title = draft.trim()
    if (!title) {
      setError('Give the goal a name first.')
      return
    }
    if (title.length > MAX_TITLE) {
      setError(`A goal title can be at most ${MAX_TITLE} characters.`)
      return
    }
    if (parent) {
      setGoals((list) => list.map((g) => (g.id === parent ? { ...g, children: [...g.children, { id: `g${nextId}`, title, children: [], touch: null }] } : g)))
    } else {
      if (goals.length >= MAX_TOP) {
        setError(`Team goals hold at most ${MAX_TOP} top-level goals. Turn an old one into a sub-goal to make room.`)
        return
      }
      setGoals((list) => [...list, { id: `g${nextId}`, title, children: [], touch: null }])
    }
    setNextId((n) => n + 1)
    setDraft('')
    setError('')
  }

  const updateTouch = (goalId: string) => {
    const direct = picked.filter((p) => !p.indirect).map((p) => p.box)
    const ripple = picked.filter((p) => p.indirect && !direct.includes(p.box)).map((p) => p.box)
    const why: Record<string, string> = {}
    for (const id of [...direct, ...ripple]) why[id] = 'checked in this sandbox'
    setGoals((list) =>
      list.map((g) => {
        if (g.id === goalId) return { ...g, touch: { direct, ripple, why, at: new Date().toISOString() } }
        return { ...g, children: g.children.map((c) => (c.id === goalId ? { ...c, touch: { direct, ripple, why, at: new Date().toISOString() } } : c)) }
      }),
    )
  }

  const deleteGoal = (goalId: string) => {
    setGoals((list) => list.filter((g) => g.id !== goalId).map((g) => ({ ...g, children: g.children.filter((c) => c.id !== goalId) })))
    setParent((p) => (p === goalId ? '' : p))
  }

  const renderTouch = (goal: Goal) => {
    if (!goal.touch) return <p className="mt-1 text-xs text-muted-foreground">No touch list yet.</p>
    const rows = [
      ...goal.touch.direct.map((id) => ({ kind: 'direct', id })),
      ...goal.touch.ripple.map((id) => ({ kind: 'ripple', id })),
    ]
    return (
      <ul className="mt-1.5 space-y-1 text-xs">
        {rows.map(({ kind, id }) => (
          <li key={`${kind}-${id}`} className="flex flex-wrap items-baseline gap-x-2">
            <span className={`rounded-[4px] px-1.5 py-0.5 text-[10px] font-bold uppercase ${kind === 'direct' ? 'bg-foreground text-white' : 'border border-border text-muted-foreground'}`}>
              {kind}
            </span>
            <span className="font-semibold">{BOXES[id] ?? id}</span>
            {goal.touch?.why[id] ? <span className="text-muted-foreground">{goal.touch.why[id]}</span> : null}
            <span className="ml-auto font-num text-[11px] text-muted-foreground">{ageLabel(goal.touch!.at)}</span>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-4xl gap-4 lg:grid-cols-[1.3fr_1fr]">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake team goals</p>
          <h2 className="mt-1 font-dot text-2xl font-black tracking-[0.02em] uppercase">Goals and their touches</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Direct boxes are the core of a goal; ripple boxes are the side effects. A box in both lists counts as direct only.
          </p>
          <ul className="mt-4 space-y-3">
            {goals.map((goal) => (
              <li key={goal.id} className="rounded-[10px] border border-border bg-card p-3">
                <div className="flex items-start gap-2">
                  <span className="font-num text-[11px] font-bold text-muted-foreground">{goal.id}</span>
                  <span className="flex-1 text-sm font-bold">{goal.title}</span>
                  <button
                    type="button"
                    onClick={() => deleteGoal(goal.id)}
                    aria-label={`Delete ${goal.title}`}
                    className="press rounded-[6px] p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </div>
                {renderTouch(goal)}
                {goal.children.length > 0 ? (
                  <ul className="mt-3 space-y-2 border-l-2 border-border pl-3">
                    {goal.children.map((child) => (
                      <li key={child.id}>
                        <div className="flex items-start gap-2">
                          <span className="font-num text-[11px] font-bold text-muted-foreground">{child.id}</span>
                          <span className="flex-1 text-[13px] font-semibold">{child.title}</span>
                          <button
                            type="button"
                            onClick={() => deleteGoal(child.id)}
                            aria-label={`Delete ${child.title}`}
                            className="press rounded-[6px] p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </button>
                        </div>
                        {renderTouch(child)}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
          {goals.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No goals yet. Stores start empty.</p> : null}
        </section>

        <div className="space-y-4">
          <section className="material rounded-[14px] p-5">
            <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Try the rules</p>
            <h2 className="mt-1 font-dot text-xl font-black tracking-[0.02em] uppercase">Add a goal</h2>
            <label className="mt-3 block text-xs font-bold" htmlFor="goal-title">
              Title ({draft.trim().length}/{MAX_TITLE})
            </label>
            <input
              id="goal-title"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="What should the team finish?"
              className="mt-1 w-full rounded-[6px] border border-border bg-card px-2.5 py-2 text-sm outline-none focus-visible:outline-2 focus-visible:outline-ring"
            />
            <label className="mt-3 block text-xs font-bold" htmlFor="goal-parent">
              Sub-goal of
            </label>
            <select
              id="goal-parent"
              value={parent}
              onChange={(e) => setParent(e.target.value)}
              className="mt-1 w-full rounded-[6px] border border-border bg-card px-2.5 py-2 text-sm"
            >
              <option value="">Top-level goal</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={addGoal}
              className="press mt-3 inline-flex min-h-11 items-center gap-2 rounded-[6px] bg-foreground px-4 text-sm font-bold text-white hover:bg-foreground/90"
            >
              <Plus className="size-4" aria-hidden />
              Add goal
            </button>
            {error ? (
              <p className="mt-2 rounded-[6px] border border-border px-2.5 py-2 text-xs text-muted-foreground" role="alert">
                {error}
              </p>
            ) : null}
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Root goals: {goals.length} of {MAX_TOP}. Sub-goals go one level deep only.
            </p>
          </section>

          <section className="material rounded-[14px] p-5">
            <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Touch sandbox</p>
            <h2 className="mt-1 font-dot text-xl font-black tracking-[0.02em] uppercase">Pick boxes</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {Object.entries(BOXES).map(([id, title]) => {
                const current = picked.find((p) => p.box === id)
                const on = !!current
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setPicked((list) => {
                        if (!current) return [...list, { indirect: false, box: id }]
                        if (!current.indirect) return list.map((p) => (p.box === id ? { ...p, indirect: true } : p))
                        return list.filter((p) => p.box !== id)
                      })
                    }
                    className={`press min-h-10 rounded-[6px] border px-2.5 text-xs font-bold ${on ? 'border-transparent bg-foreground text-white' : 'border-border bg-card hover:bg-secondary'}`}
                  >
                    {title}
                    {on ? <span className="ml-1 opacity-75">({current?.indirect ? 'ripple' : 'direct'})</span> : null}
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Click once for direct, again for ripple, again to remove.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {goals.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => updateTouch(g.id)}
                  className="press min-h-9 rounded-[6px] border border-border bg-card px-2.5 text-xs font-bold hover:bg-secondary"
                >
                  Apply to {g.id}
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
