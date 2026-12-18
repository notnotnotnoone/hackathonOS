import { Copy } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { CopyDialog } from '@/map/CopyDialog'
import { copyText, registerCopyFallback } from '@/map/copy'
import type { MapNode } from '@/map/data'
import { buildSlicePrompt } from '@/map/prompts'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Build slice prompt',
  blurb: 'A fake traced slice on a fake map; the button builds the Build slice prompt and shows it in the copy dialog.',
}

const FAKE_ROOT: MapNode = {
  id: 'root',
  title: 'Our app',
  note: 'Talk to it and it quizzes you back.',
  state: 'planned',
  children: [
    {
      id: 'voice',
      title: 'Voice',
      note: 'Student talks out loud and the app hears the question.',
      state: 'planned',
    },
    {
      id: 'quiz-brain',
      title: 'Quiz brain',
      note: 'Turns your notes into questions and asks follow-ups.',
      state: 'planned',
    },
    {
      id: 'screen',
      title: 'Screen',
      note: 'Shows each quiz card and the conversation around it.',
      state: 'planned',
    },
    {
      id: 'progress',
      title: 'Progress',
      note: 'Shows what you have mastered and what to revisit.',
      state: 'planned',
    },
    {
      id: 'accounts',
      title: 'Accounts',
      note: 'Sign in with just a name so quiz history follows you.',
      state: 'planned',
    },
  ],
}

const FAKE_LINKS: [string, string][] = [
  ['voice', 'quiz-brain'],
  ['quiz-brain', 'screen'],
  ['quiz-brain', 'progress'],
  ['accounts', 'progress'],
]

const FAKE_SLICE = ['voice', 'quiz-brain', 'screen']

const titleOf = (id: string) => FAKE_ROOT.children?.find((c) => c.id === id)?.title ?? id

export default function Playground() {
  const [fallback, setFallback] = useState<{ text: string; title: string } | null>(null)
  const [built, setBuilt] = useState(false)

  useEffect(() => registerCopyFallback((text, title) => setFallback({ text, title })), [])

  const prompt = useMemo(() => buildSlicePrompt(FAKE_ROOT, FAKE_LINKS, FAKE_SLICE), [])

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-4xl gap-4 lg:grid-cols-[1fr_1fr]">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake owner input</p>
          <h2 className="mt-1 font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">Build slice</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Idea: <span className="text-foreground">Talk to it and it quizzes you back.</span>
          </p>
          <div className="mt-4">
            <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake traced slice · in order</p>
            <ol className="mt-2 flex list-none flex-wrap items-center gap-1.5 text-xs">
              {FAKE_SLICE.map((id, i) => (
                <li key={id} className="flex items-center gap-1.5">
                  {i > 0 && <span className="text-muted-foreground">→</span>}
                  <span className="rounded-[6px] bg-foreground px-2.5 py-1.5 font-bold text-white">{titleOf(id)}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="mt-4">
            <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake placeholders outside the slice</p>
            <ul className="mt-2 flex list-none flex-wrap gap-2 text-xs">
              {FAKE_ROOT.children?.filter((c) => !FAKE_SLICE.includes(c.id)).map((c) => (
                <li key={c.id} className="rounded-[6px] border border-dashed border-border px-2.5 py-1.5 text-muted-foreground">
                  {c.title}/
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => {
              setBuilt(true)
              void copyText(prompt, { forceDialog: true, title: 'Build slice prompt' })
            }}
            className="press mt-5 inline-flex min-h-11 items-center gap-1.5 rounded-[6px] bg-foreground px-3.5 py-2 text-xs font-medium text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Copy className="size-3.5" aria-hidden />
            Build slice prompt
          </button>
          {built && (
            <p aria-live="polite" className="mt-2 text-xs text-muted-foreground">
              {prompt.length.toLocaleString()} characters generated; the copy dialog shows the full prompt.
            </p>
          )}
        </section>

        <section className="material flex min-w-0 flex-col rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Generated prompt · preview</p>
          <pre className="mt-2 max-h-[28rem] overflow-auto rounded-[6px] border border-border bg-[var(--paper)] p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap select-text">
            {prompt}
          </pre>
        </section>
      </div>
      {fallback && <CopyDialog text={fallback.text} title={fallback.title} onClose={() => setFallback(null)} />}
    </div>
  )
}
