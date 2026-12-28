import { useState } from 'react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Talk, and the map follows',
  blurb: 'Step through a short chat and watch what each sentence changes on the map.',
}

type Box = { name: string; who?: string; times: number; idea?: string }

const STEPS: { say: string; reply: string; change: (boxes: Box[]) => Box[] }[] = [
  {
    say: 'Add a feature for sharing lists.',
    reply: 'Added. It is on the map.',
    change: (b) => [...b, { name: 'Sharing', times: 0 }],
  },
  {
    say: 'Suggest on sharing: one tap to share.',
    reply: 'Left your idea on Sharing.',
    change: (b) => b.map((x) => (x.name === 'Sharing' ? { ...x, idea: 'one tap to share' } : x)),
  },
  {
    say: 'What should I do next?',
    reply: 'Sharing has never been improved. How can we make it better?',
    change: (b) => b,
  },
  {
    say: 'Sending a list to my roommate takes too long.',
    reply: 'Then let us start there. Sharing is yours while we work.',
    change: (b) => b.map((x) => (x.name === 'Sharing' ? { ...x, who: 'Jeremy' } : x)),
  },
  {
    say: 'That works. We are done.',
    reply: 'Finished. Anyone can improve it again later.',
    change: (b) => b.map((x) => (x.name === 'Sharing' ? { name: x.name, times: x.times + 1 } : x)),
  },
]

const START: Box[] = [{ name: 'Timers', who: 'Priya', times: 2 }]

export default function Playground() {
  const [step, setStep] = useState(0)
  const boxes = STEPS.slice(0, step).reduce((b, s) => s.change(b), START)
  const next = STEPS[step]
  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <section className="material rounded-[14px] p-4 text-sm" aria-live="polite">
          {STEPS.slice(0, step).map((s) => (
            <div key={s.say} className="mb-3">
              <p className="font-bold">You: {s.say}</p>
              <p className="text-muted-foreground">Agent: {s.reply}</p>
            </div>
          ))}
          {next ? (
            <button type="button" onClick={() => setStep(step + 1)} className="press min-h-11 rounded-[6px] bg-foreground px-3.5 text-left font-bold text-white">
              Say: {next.say}
            </button>
          ) : (
            <p>That is the whole loop. Press Reset to run it again.</p>
          )}
        </section>
        <ul className="grid gap-3 sm:grid-cols-2">
          {boxes.map((box) => (
            <li key={box.name} className="material rounded-[14px] p-4 text-sm">
              <h2 className="font-dot text-lg font-black uppercase">{box.name}</h2>
              <p>
                {box.who ? `${box.who} is on it` : 'Free'}, improved {box.times === 1 ? '1 time' : `${box.times} times`}
              </p>
              {box.idea && <p className="mt-2 text-muted-foreground">Idea: {box.idea}</p>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
