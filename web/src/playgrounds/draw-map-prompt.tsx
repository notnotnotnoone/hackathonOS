import { Copy } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { CopyDialog } from '@/map/CopyDialog'
import { copyText, registerCopyFallback } from '@/map/copy'
import { drawMapPrompt, type ExistingBox } from '@/map/prompts'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Draw my map prompt',
  blurb: 'A fake idea box and a fake existing map; the button builds the Draw my map prompt and shows it in the copy dialog.',
}

const FAKE_BOXES: ExistingBox[] = [
  { title: 'Accounts', note: 'Sign in with just a name so quiz history follows you.', parent: null, x: 40, y: 40 },
  { title: 'Saved quizzes', note: 'Every quiz you finish stays on your list.', parent: null, x: 250, y: 40 },
]

const FAKE_LINKS: [string, string][] = [['Accounts', 'Saved quizzes']]

export default function Playground() {
  const [idea, setIdea] = useState('Talk to it and it quizzes you back.')
  const [fallback, setFallback] = useState<{ text: string; title: string } | null>(null)
  const [built, setBuilt] = useState(false)

  useEffect(() => registerCopyFallback((text, title) => setFallback({ text, title })), [])

  const prompt = useMemo(() => drawMapPrompt(idea, FAKE_BOXES, FAKE_LINKS), [idea])

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-4xl gap-4 lg:grid-cols-[1fr_1fr]">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake owner input</p>
          <h2 className="mt-1 font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">Draw my map</h2>
          <label className="mt-4 flex flex-col gap-1 text-xs text-muted-foreground">
            Idea
            <textarea
              rows={3}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              className="rounded-[6px] border border-border bg-[var(--paper)] p-2.5 font-mono text-[13px] leading-relaxed text-foreground select-text focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
            />
          </label>
          <div className="mt-4">
            <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake existing map</p>
            <ul className="mt-2 flex list-none flex-wrap gap-2">
              {FAKE_BOXES.map((b) => (
                <li key={b.title} className="rounded-[6px] border border-border bg-[var(--paper)] px-2.5 py-1.5 text-xs">
                  <b>{b.title}</b>
                  <span className="text-muted-foreground"> · {b.x},{b.y}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              Link: {FAKE_LINKS.map(([a, b]) => `${a} → ${b}`).join(', ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setBuilt(true)
              void copyText(prompt, { forceDialog: true, title: 'Draw my map prompt' })
            }}
            className="press mt-5 inline-flex min-h-11 items-center gap-1.5 rounded-[6px] bg-foreground px-3.5 py-2 text-xs font-medium text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Copy className="size-3.5" aria-hidden />
            Draw my map prompt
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
