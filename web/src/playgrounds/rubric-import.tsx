import { Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CopyDialog } from '@/map/CopyDialog'
import { copyText, registerCopyFallback } from '@/map/copy'
import { rubricImportPrompt } from '@/map/goalPrompts'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Rubric and prize import prompts',
  blurb: 'Two paste-under prompts for importing the judging rubric and the sponsor prize list with hos.',
}

const FAKE_RUBRIC_TEXT = `Working demo 40%
Design 30%
Technical depth 30%`

const FAKE_PRIZE_TEXT = `Acme Cloud — Best voice demo
Use our speech API for at least one spoken answer.

Beta Labs — Best hardware hack
Run on a physical microcontroller.`

function PromptCard({
  eyebrow,
  title,
  prompt,
  pasted,
}: {
  eyebrow: string
  title: string
  prompt: string
  pasted: string
}) {
  const [opened, setOpened] = useState(false)
  return (
    <section className="material flex min-w-0 flex-col rounded-[14px] p-5">
      <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">{eyebrow}</p>
      <h2 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">{title}</h2>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {prompt.split('\n').length} lines, plain text; the owner pastes the event text under the copied prompt.
      </p>
      <pre className="mt-3 max-h-[24rem] overflow-auto rounded-[6px] border border-border bg-[var(--paper)] p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap select-text">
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
      <div className="mt-4 rounded-[8px] border border-dashed border-border p-3">
        <p className="text-[11px] font-bold tracking-[0.06em] text-muted-foreground uppercase">Example text pasted under it</p>
        <pre className="mt-1.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-muted-foreground select-text">{pasted}</pre>
      </div>
    </section>
  )
}

export default function Playground() {
  const [fallback, setFallback] = useState<{ text: string; title: string } | null>(null)

  useEffect(() => registerCopyFallback((text, title) => setFallback({ text, title })), [])

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-2">
        <PromptCard
          eyebrow="Copied from Add judging rubric"
          title="Rubric import prompt"
          prompt={rubricImportPrompt('rubric')}
          pasted={FAKE_RUBRIC_TEXT}
        />
        <PromptCard
          eyebrow="Copied from Add prizes"
          title="Prize import prompt"
          prompt={rubricImportPrompt('prizes')}
          pasted={FAKE_PRIZE_TEXT}
        />
      </div>
      {fallback && <CopyDialog text={fallback.text} title={fallback.title} onClose={() => setFallback(null)} />}
    </div>
  )
}
