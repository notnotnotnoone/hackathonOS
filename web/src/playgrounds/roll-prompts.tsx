import { Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CopyDialog } from '@/map/CopyDialog'
import { copyText, registerCopyFallback } from '@/map/copy'
import { rollPrompt } from '@/map/roll/rollPrompts'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Roll prompts',
  blurb: 'Fake boxes rolled Quick hit and Open-ended: see both copy-prompts, including behaviors, goals, claim, review and hos merged.',
}

const FAKE_BOX = {
  path: 'screen/quiz-card',
  level: 2,
  why: 'Hero (on the demo path), Design is 30% of the rubric, low level.',
  behaviors: ['Shows one question at a time with large, readable text.', 'Reads the question out loud when the speaker is on.'],
  goals: ['Hands-free quiz', 'Answer questions out loud'],
  kind: 'frontend' as const,
}

function PromptCard({ eyebrow, title, prompt }: { eyebrow: string; title: string; prompt: string }) {
  const [opened, setOpened] = useState(false)
  return (
    <section className="material flex min-w-0 flex-col rounded-[14px] p-5">
      <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">{eyebrow}</p>
      <h2 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">{title}</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {prompt.split('\n').length} lines, plain text ready to paste into any agent chat.
      </p>
      <pre className="mt-3 max-h-[30rem] overflow-auto rounded-[6px] border border-border bg-[var(--paper)] p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap select-text">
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

  const quick = rollPrompt({ ...FAKE_BOX, appetite: 'quick' })
  const open = rollPrompt({ ...FAKE_BOX, appetite: 'open' })

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-5xl gap-4">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake box pick</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">Quiz card</h2>
            <span className="font-mono text-xs text-muted-foreground">{FAKE_BOX.path}</span>
            <span className="rounded-[4px] border border-border px-1.5 py-0.5 font-mono text-[10px] font-bold text-muted-foreground">
              Lv. {FAKE_BOX.level}
            </span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Why this was picked: {FAKE_BOX.why}</p>
        </section>
        <div className="grid gap-4 lg:grid-cols-2">
          <PromptCard eyebrow="Appetite: Quick hit" title="Quick hit prompt" prompt={quick} />
          <PromptCard eyebrow="Appetite: Open-ended" title="Open-ended prompt" prompt={open} />
        </div>
      </div>
      {fallback && <CopyDialog text={fallback.text} title={fallback.title} onClose={() => setFallback(null)} />}
    </div>
  )
}
