import { CheckCircle2, Copy, Hand, ShieldAlert, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ServerBox } from '@/map/api'
import { CopyDialog } from '@/map/CopyDialog'
import { copyText, registerCopyFallback } from '@/map/copy'
import { reviewPrompt } from '@/map/reviewPrompt'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Red-team reviewer',
  blurb: 'A fake box with the copy-review-prompt fallback and mock pass, fail and hold verdict cards.',
}

const FAKE_BOX: ServerBox & { branch?: string } = {
  id: 'c19a',
  parent: null,
  title: 'Waveform',
  note: 'Live level bars while recording and a pause button that holds the level steady.',
  x: 40,
  y: 190,
  status: 'building',
  owner: 'Sam-agent',
  branch: 'feat/waveform-bars',
}

const PROMPT = reviewPrompt(FAKE_BOX, 'voice/waveform')

interface Verdict {
  kind: 'pass' | 'fail' | 'hold'
  title: string
  reason: string
  detail: string
  command: string
}

const VERDICTS: Verdict[] = [
  {
    kind: 'pass',
    title: 'Pass — silent',
    reason: 'Build, tests and scope checks pass.',
    detail: 'The reviewer makes one hos review call and replies with a one-line result. No narration.',
    command: 'hos review voice/waveform pass "build and tests pass; all files stay in voice/"',
  },
  {
    kind: 'fail',
    title: 'Fail — smallest fix',
    reason: 'The level bar drops to zero after pause.',
    detail:
      'The writing agent fixes the code and asks a fresh reviewer again. After two consecutive fails the server escalates the box to Needs you; the writing agent stops and waits for the human.',
    command: 'hos review voice/waveform fail "keep the last level while paused instead of resetting it"',
  },
  {
    kind: 'hold',
    title: 'Hold — protected file',
    reason: 'Protected files changed: index.html, styles/theme.css',
    detail:
      'A protected file changed without approval. A teammate must approve; hos approve turns the latest hold into a pass.',
    command: 'hos review voice/waveform hold "protected files changed: index.html, styles/theme.css"',
  },
]

const STYLES: Record<Verdict['kind'], string> = {
  pass: 'border-emerald-600/50 bg-emerald-50/60 dark:bg-emerald-950/20',
  fail: 'border-destructive/60 bg-destructive/5',
  hold: 'border-[var(--warning)] bg-[var(--warning)]/10',
}

const ICONS: Record<Verdict['kind'], typeof CheckCircle2> = {
  pass: CheckCircle2,
  fail: XCircle,
  hold: Hand,
}

export default function Playground() {
  const [fallback, setFallback] = useState<{ text: string; title: string } | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => registerCopyFallback((text, title) => setFallback({ text, title })), [])

  const copyFallback = async () => {
    const ok = await copyText(PROMPT, { title: 'Copy review prompt' })
    if (!ok) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-5xl gap-4">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
            Fake box · claimed by an agent about to push
          </p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">
              {FAKE_BOX.title}
            </h2>
            <span className="text-xs text-muted-foreground">
              box path voice/waveform · branch {FAKE_BOX.branch}
            </span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{FAKE_BOX.note}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="copy-review-prompt"
              onClick={() => void copyFallback()}
              className="press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Copy className="size-3.5" aria-hidden />
              <span aria-live="polite">{copied ? 'Copied' : 'Copy review prompt'}</span>
            </button>
            <span className="text-xs text-muted-foreground">
              Fallback for an agent that skipped the reviewer sub-agent or a harness with no sub-agents.
            </span>
          </div>
        </section>

        <section className="material flex min-w-0 flex-col rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
            Prompt to paste into a brand-new chat
          </p>
          <h2 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">
            Review prompt
          </h2>
          <pre className="mt-3 max-h-[26rem] overflow-auto rounded-[6px] border border-border bg-[var(--paper)] p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap select-text">
            {PROMPT}
          </pre>
        </section>

        <div className="grid gap-4 lg:grid-cols-3">
          {VERDICTS.map((verdict) => {
            const Icon = ICONS[verdict.kind]
            return (
              <section
                key={verdict.kind}
                className={`rounded-[14px] border p-4 ${STYLES[verdict.kind]}`}
                data-testid={`verdict-${verdict.kind}`}
              >
                <div className="flex items-center gap-2">
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <h3 className="font-dot text-base font-black tracking-[0.02em] uppercase">
                    {verdict.title}
                  </h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed">{verdict.reason}</p>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{verdict.detail}</p>
                <p className="mt-3 rounded-[6px] border border-border bg-card p-2 font-mono text-[10px] leading-relaxed break-words select-text">
                  {verdict.command}
                </p>
              </section>
            )
          })}
        </div>

        <section className="material rounded-[14px] p-4">
          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            The reviewer never edits code and never pushes. If the server is unreachable or the box name is
            unknown, it stops and tells the human instead of guessing or silently passing.
          </p>
        </section>
      </div>
      {fallback && <CopyDialog text={fallback.text} title={fallback.title} onClose={() => setFallback(null)} />}
    </div>
  )
}
