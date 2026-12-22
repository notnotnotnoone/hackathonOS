import { Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CopyDialog } from '@/map/CopyDialog'
import { copyText, registerCopyFallback } from '@/map/copy'
import type { Goal } from '@/map/goalTypes'
import { blastRadiusPrompt, fencedGoalPrompt, type FencedBox } from '@/map/goalPrompts'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Blast radius prompt',
  blurb: 'A fake goal over fake boxes; see the prompt that works out its direct and ripple boxes, and the prompt fenced to them.',
}

const FAKE_GOAL: Goal = {
  id: 'g1',
  title: 'Answer questions out loud',
  children: [
    { id: 'g2', title: 'Hands-free quiz', children: [], touch: null },
    { id: 'g3', title: 'Spoken follow-ups', children: [], touch: null },
  ],
  touch: null,
}

const FAKE_BOXES: FencedBox[] = [
  { id: 'c19a', title: 'Voice', kind: 'direct', why: 'Has to capture the question and send it to the quiz brain.' },
  { id: 'b7f2', title: 'Quiz brain', kind: 'direct', why: 'Must return a short answer script for the screen to speak.' },
  { id: 'd4e8', title: 'Ticker', kind: 'ripple', why: 'Mic polling during capture can make the ticker stutter on the demo path.' },
  { id: 'a3c5', title: 'Progress', kind: 'ripple', why: 'New spoken attempts change the counts shown after each question.' },
]

function PromptCard({ eyebrow, title, prompt }: { eyebrow: string; title: string; prompt: string }) {
  const [opened, setOpened] = useState(false)
  return (
    <section className="material flex min-w-0 flex-col rounded-[14px] p-5">
      <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">{eyebrow}</p>
      <h2 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">{title}</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {prompt.split('\n').length} lines, plain text ready to paste into any agent chat.
      </p>
      <pre className="mt-3 max-h-[26rem] overflow-auto rounded-[6px] border border-border bg-[var(--paper)] p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap select-text">
        {prompt}
      </pre>
      <button
        type="button"
        onClick={() => {
          setOpened(true)
          void copyText(prompt, { forceDialog: true, title })
        }}
        className="press mt-4 inline-flex min-h-11 items-center gap-1.5 self-start rounded-[6px] bg-foreground px-3.5 py-2 text-xs font-medium text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Copy className="size-3.5" aria-hidden />
        {title}
      </button>
      {opened && (
        <p aria-live="polite" className="mt-2 text-xs text-muted-foreground">
          {prompt.length.toLocaleString()} characters generated; the copy dialog shows the full prompt.
        </p>
      )}
    </section>
  )
}

export default function Playground() {
  const [fallback, setFallback] = useState<{ text: string; title: string } | null>(null)

  useEffect(() => registerCopyFallback((text, title) => setFallback({ text, title })), [])

  const blast = blastRadiusPrompt(FAKE_GOAL)
  const fenced = fencedGoalPrompt(FAKE_GOAL, FAKE_BOXES)

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-5xl gap-4">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake goal with fake boxes</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">{FAKE_GOAL.title}</h2>
            <span className="font-mono text-xs text-muted-foreground">goals/{FAKE_GOAL.id}</span>
          </div>
          <ul className="mt-4 grid list-none gap-2 text-xs sm:grid-cols-2">
            {FAKE_BOXES.map((box) => (
              <li key={box.id} className="rounded-[8px] border border-border bg-[var(--paper)] px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{box.title}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">{box.id}</span>
                  <span
                    className={`ml-auto rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                      box.kind === 'direct'
                        ? 'border-[var(--spec-1)] text-[var(--spec-1)]'
                        : 'border-[var(--warning)] text-[var(--warning)]'
                    }`}
                  >
                    {box.kind}
                  </span>
                </div>
                <p className="mt-1 leading-relaxed text-muted-foreground">{box.why}</p>
              </li>
            ))}
          </ul>
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <PromptCard eyebrow="Copied from Compute on a goal" title="Blast radius prompt" prompt={blast} />
          <PromptCard eyebrow="Copied from the touch list for the same goal" title="Fenced goal prompt" prompt={fenced} />
        </div>
      </div>
      {fallback && <CopyDialog text={fallback.text} title={fallback.title} onClose={() => setFallback(null)} />}
    </div>
  )
}
