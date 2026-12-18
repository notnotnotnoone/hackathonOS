// Handoff controls in the detail panel: leave prompt for a claimed box,
// handoff note card with continue prompt, and Clear note.
import { Check, Copy, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { ServerBox } from './api'
import { formatAgo, useNow } from './claimCopy'
import { copyText } from './copy'
import { continuePrompt, leavePrompt } from './handoffPrompts'
import { ReviewPromptButton } from './ReviewPromptSection'

const KEY =
  'press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const SUBTLE =
  'press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[6px] px-2.5 py-2 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

function withPath(box: ServerBox, path?: string): ServerBox {
  return path ? ({ ...box, path } as ServerBox) : box
}

export function HandoffSection({
  box,
  claimed = false,
  hosPath,
  onClear,
}: {
  box?: ServerBox
  /** Full `hos` path, so the prompts name nested boxes correctly. */
  hosPath?: string
  claimed?: boolean
  onClear: (id: string) => void
}) {
  const now = useNow(30_000)
  const [leaveCopied, setLeaveCopied] = useState(false)
  const [continueCopied, setContinueCopied] = useState(false)
  if (!box) return null

  const isClaimed = claimed || (box.status === 'building' && !!box.owner)
  const handoff = box.handoff
  if (!isClaimed && !handoff) {
    return (
      <div className="mt-4 border-t border-border pt-3">
        <ReviewPromptButton box={box} hosPath={hosPath} />
      </div>
    )
  }

  const copyLeave = async () => {
    const ok = await copyText(leavePrompt(withPath(box, hosPath)), { title: 'Copy handoff prompt' })
    if (!ok) return
    setLeaveCopied(true)
    window.setTimeout(() => setLeaveCopied(false), 2000)
  }

  const copyContinue = async () => {
    const ok = await copyText(continuePrompt(withPath(box, hosPath)), { title: 'Copy continue prompt' })
    if (!ok) return
    setContinueCopied(true)
    window.setTimeout(() => setContinueCopied(false), 2000)
  }

  const ago = handoff ? formatAgo(handoff.at, now) : ''
  const note = handoff?.note

  return (
    <div className="mt-4 border-t border-border pt-3">
      {isClaimed && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            className={KEY}
            data-testid="copy-handoff-prompt"
            title="Copy a prompt that asks the agent to commit, push and leave a handoff note"
            onClick={() => void copyLeave()}
          >
            {leaveCopied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            <span aria-live="polite">{leaveCopied ? 'Copied' : 'Copy handoff prompt'}</span>
          </button>
        </div>
      )}
      {handoff && note && (
        <div
          data-testid="handoff-note"
          className={`rounded-lg border border-border bg-[var(--paper)] p-3 ${isClaimed ? 'mt-2' : ''}`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-dot text-sm font-black tracking-[0.04em] uppercase">Handoff note</p>
            {ago && <span className="text-[11px] text-muted-foreground">{ago}</span>}
          </div>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
            <dt className="text-muted-foreground">Done</dt>
            <dd className="break-words whitespace-pre-wrap">{note.done || '—'}</dd>
            <dt className="text-muted-foreground">Next</dt>
            <dd className="break-words whitespace-pre-wrap">{note.next || '—'}</dd>
            <dt className="text-muted-foreground">Gotchas</dt>
            <dd className="break-words whitespace-pre-wrap">{note.gotchas || '—'}</dd>
            <dt className="text-muted-foreground">Branch</dt>
            <dd className="font-mono text-[11px] break-all">
              {handoff.branch || '—'}
              {handoff.commit ? <span className="text-muted-foreground"> @ {handoff.commit}</span> : null}
            </dd>
          </dl>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            {handoff.who || 'A teammate'}
            {ago ? ` · ${ago}` : ''}
            {handoff.takenBy ? ` · taken by ${handoff.takenBy}` : ''}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              className={KEY}
              data-testid="copy-continue-prompt"
              title="Copy a prompt that starts a new agent from this handoff note"
              onClick={() => void copyContinue()}
            >
              {continueCopied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
              <span aria-live="polite">{continueCopied ? 'Copied' : 'Copy continue prompt'}</span>
            </button>
            <button type="button" className={SUBTLE} data-testid="clear-handoff-note" onClick={() => onClear(box.id)}>
              <Trash2 className="size-3.5" aria-hidden />
              Clear note
            </button>
          </div>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <ReviewPromptButton box={box} hosPath={hosPath} />
      </div>
    </div>
  )
}
