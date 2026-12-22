import { Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CopyDialog } from '@/map/CopyDialog'
import { copyText, registerCopyFallback } from '@/map/copy'
import type { Bounty } from '@/map/goalTypes'
import { bountyTagPrompt } from '@/map/goalPrompts'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Bounty tagging prompt',
  blurb: 'A fake sponsor prize list; see the prompt that names ready and near boxes and saves tags with hos bounty-tag.',
}

const FAKE_BOUNTIES: Bounty[] = [
  {
    id: 'b1',
    sponsor: 'Acme Cloud',
    prize: 'Best voice demo',
    requirement: 'Use our speech API for at least one spoken answer.',
    boxes: [],
  },
  {
    id: 'b2',
    sponsor: 'Beta Labs',
    prize: 'Best hardware hack',
    requirement: 'Run on a physical microcontroller.',
    boxes: [],
  },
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

  const prompt = bountyTagPrompt(FAKE_BOUNTIES)

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-[0.8fr_1.2fr]">
        <section className="material self-start rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake sponsor prizes</p>
          <h2 className="mt-1 font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">Prizes loaded</h2>
          <ul className="mt-4 grid list-none gap-2 text-xs">
            {FAKE_BOUNTIES.map((bounty) => (
              <li key={bounty.id} className="rounded-[8px] border border-border bg-[var(--paper)] px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] text-muted-foreground">{bounty.id}</span>
                  <span className="font-bold">{bounty.prize}</span>
                  <span className="ml-auto text-muted-foreground">{bounty.sponsor}</span>
                </div>
                <p className="mt-1 leading-relaxed text-muted-foreground">{bounty.requirement}</p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            The agent tags the boxes that already qualify or nearly qualify, and lists prizes that need a new top-level system for the
            owner.
          </p>
        </section>

        <PromptCard eyebrow="Copied from Tag bounties in the goals rail" title="Bounty tagging prompt" prompt={prompt} />
      </div>
      {fallback && <CopyDialog text={fallback.text} title={fallback.title} onClose={() => setFallback(null)} />}
    </div>
  )
}
