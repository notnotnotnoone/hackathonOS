// "Copy review prompt" button for the box detail panel and any needs-you card.
// Copies the fallback prompt that asks a fresh reviewer to run the red-team skill
// by hand in a brand-new chat.
import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import type { ServerBox } from './api'
import { copyText } from './copy'
import { reviewPrompt } from './reviewPrompt'

const KEY =
  'press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

export function ReviewPromptButton({
  box,
  hosPath,
  label = 'Copy review prompt',
}: {
  box?: ServerBox
  /** Full `hos` path, so the prompt names nested boxes correctly. */
  hosPath?: string
  label?: string
}) {
  const [copied, setCopied] = useState(false)
  if (!box) return null
  const copy = async () => {
    const ok = await copyText(reviewPrompt(box, hosPath), { title: 'Copy review prompt' })
    if (!ok) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }
  return (
    <button
      type="button"
      className={KEY}
      data-testid="copy-review-prompt"
      title="Copy a prompt that asks a fresh reviewer agent to check this box before pushing"
      onClick={() => void copy()}
    >
      {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      <span aria-live="polite">{copied ? 'Copied' : label}</span>
    </button>
  )
}

export function ReviewPromptSection({ box, hosPath }: { box?: ServerBox; hosPath?: string }) {
  if (!box) return null
  return (
    <div className="mt-4 border-t border-border pt-3">
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Before pushing, ask a fresh reviewer agent to check this box. Copy the prompt for a new chat if
        your agent skipped the step.
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <ReviewPromptButton box={box} hosPath={hosPath} />
      </div>
    </div>
  )
}

export default ReviewPromptSection
