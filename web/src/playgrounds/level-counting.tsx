import { useState } from 'react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Level counting',
  blurb: 'A box gains one level when a reviewed change to it is merged. Try what counts and what does not.',
}

type Kind = 'frontend' | 'backend'
type Verdict = 'pass' | 'fail' | 'skip'

/** The same order of checks hos merged uses, over fake facts. */
function refusal(kind: Kind, verdict: Verdict, visible: boolean, merged: boolean, counted: boolean): string {
  if (verdict !== 'pass') return `The latest review is "${verdict}", not pass.`
  if (counted) return 'This change was already counted.'
  if (kind === 'frontend' && !visible) return 'A frontend box only levels up for a change a user can see, so typo fixes do not count.'
  if (!merged) return 'The reviewed change is not merged yet.'
  return ''
}

function Choice<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (next: T) => void }) {
  return (
    <fieldset className="mt-3">
      <legend className="text-xs font-bold">{label}</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {options.map(([id, name]) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onPick(id)}
            className={`press min-h-11 rounded-[6px] border px-3 text-sm font-bold ${value === id ? 'border-transparent bg-foreground text-white' : 'border-border bg-card hover:bg-secondary'}`}
          >
            {name}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export default function Playground() {
  const [kind, setKind] = useState<Kind>('frontend')
  const [verdict, setVerdict] = useState<Verdict>('pass')
  const [visible, setVisible] = useState<'yes' | 'no'>('yes')
  const [merged, setMerged] = useState<'yes' | 'no'>('yes')
  const [level, setLevel] = useState(3)
  const [counted, setCounted] = useState(false)
  const [message, setMessage] = useState('')

  const changed = () => {
    setCounted(false)
    setMessage('')
  }

  const count = () => {
    const why = refusal(kind, verdict, visible === 'yes', merged === 'yes', counted)
    if (why) {
      setMessage(`No level. ${why}`)
      return
    }
    setLevel((n) => n + 1)
    setCounted(true)
    setMessage(`Level ${level + 1}. The merge is tagged level/screen/${level + 1}.`)
  }

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <section className="material mx-auto max-w-lg rounded-[14px] p-5">
        <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake box</p>
        <h2 className="mt-1 font-dot text-2xl font-black tracking-[0.02em] uppercase">
          Screen <span className="text-muted-foreground">Lv. {level}</span>
        </h2>
        <Choice label="Kind of box" value={kind} options={[['frontend', 'Frontend'], ['backend', 'Backend']]} onPick={(v) => { setKind(v); changed() }} />
        <Choice label="Review" value={verdict} options={[['pass', 'Pass'], ['fail', 'Fail'], ['skip', 'Skipped']]} onPick={(v) => { setVerdict(v); changed() }} />
        <Choice label="Can a user see the change?" value={visible} options={[['yes', 'Yes'], ['no', 'No']]} onPick={(v) => { setVisible(v); changed() }} />
        <Choice label="Merged into the main branch?" value={merged} options={[['yes', 'Merged'], ['no', 'Not yet']]} onPick={(v) => { setMerged(v); changed() }} />
        <button type="button" onClick={count} className="press mt-4 min-h-11 rounded-[6px] bg-foreground px-4 text-sm font-bold text-white">
          Count the level
        </button>
        <p className="mt-3 min-h-10 text-sm leading-relaxed text-muted-foreground" role="status">
          {message || 'Press the button twice to see that one change never counts twice.'}
        </p>
      </section>
    </div>
  )
}
