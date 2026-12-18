import { Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CopyDialog } from '@/map/CopyDialog'
import { copyText, registerCopyFallback } from '@/map/copy'
import { continuePrompt, leavePrompt } from '@/map/handoffPrompts'
import type { ServerBox } from '@/map/api'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Handoff prompts',
  blurb: 'A fake box with a fake handoff note; see the copyable prompts to leave work and to continue it on a new laptop.',
}

const FAKE_HANDOFF = {
  note: {
    done: 'Built the live level bars and wired them to the fake audio level.',
    next: 'Add the paused state and check the layout at narrow widths.',
    gotchas: 'The canvas clears on resize; call redraw after resizing.',
  },
  branch: 'feat/waveform-bars',
  commit: '4f2c9ab',
  who: 'Sam-agent',
  at: '2026-12-18T10:00:00.000Z',
}

const FAKE_BOX: ServerBox = {
  id: 'c19a',
  parent: null,
  title: 'Waveform',
  note: 'Live level bars while recording.',
  x: 40,
  y: 190,
  status: 'building',
  owner: 'Sam-agent',
  handoff: FAKE_HANDOFF,
}

function PromptCard({
  eyebrow,
  title,
  prompt,
}: {
  eyebrow: string
  title: string
  prompt: string
}) {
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

  const leave = leavePrompt(FAKE_BOX)
  const cont = continuePrompt(FAKE_BOX)

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-5xl gap-4">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake box with a fake note</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">{FAKE_BOX.title}</h2>
            <span className="text-xs text-muted-foreground">
              box path waveform · held by {FAKE_BOX.owner}
            </span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{FAKE_BOX.note}</p>
          <dl className="mt-4 grid gap-2 text-xs sm:grid-cols-2">
            <div>
              <dt className="font-bold text-muted-foreground">Done</dt>
              <dd>{FAKE_HANDOFF.note.done}</dd>
            </div>
            <div>
              <dt className="font-bold text-muted-foreground">Next</dt>
              <dd>{FAKE_HANDOFF.note.next}</dd>
            </div>
            <div>
              <dt className="font-bold text-muted-foreground">Gotchas</dt>
              <dd>{FAKE_HANDOFF.note.gotchas}</dd>
            </div>
            <div>
              <dt className="font-bold text-muted-foreground">Branch and commit</dt>
              <dd>
                {FAKE_HANDOFF.branch} @ {FAKE_HANDOFF.commit}
              </dd>
            </div>
          </dl>
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <PromptCard eyebrow="For the agent holding the box" title="Leave prompt" prompt={leave} />
          <PromptCard eyebrow="For a new agent picking it up" title="Continue prompt" prompt={cont} />
        </div>
      </div>
      {fallback && <CopyDialog text={fallback.text} title={fallback.title} onClose={() => setFallback(null)} />}
    </div>
  )
}
