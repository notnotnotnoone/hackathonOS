// Quiet claims in the needs-you list: Copy nudge or Still working, plus a release countdown when known.
import { Check, Clock, Copy } from 'lucide-react'
import { useState } from 'react'
import type { ServerBox } from './api'
import { minutesSince, nudgePrompt, releaseCountdown, slugify, useNow } from './claimCopy'
import { copyText } from './copy'

const KEY =
  'press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const PRIMARY =
  'press inline-flex min-h-11 items-center justify-center rounded-[6px] bg-foreground px-3 py-2 text-xs font-medium text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

export function QuietCard({
  box,
  title,
  path,
  onKeep,
}: {
  box: ServerBox
  title: string
  path: string
  onKeep: (id: string) => void
}) {
  const now = useNow(30_000)
  const [copied, setCopied] = useState(false)
  const label = title.trim() || box.title.trim() || box.id
  const agent = (box.owner || box.live?.who || '').trim()
  const person = (box.by || '').trim()
  const who = agent && person && agent.toLowerCase() !== person.toLowerCase() ? `${agent} (${person})` : agent || person || 'Agent'
  const silent = minutesSince(box.lastSignal ?? box.live?.at, now)
  const countdown = releaseCountdown(box.releaseAt, now)

  const copyNudge = async () => {
    const ok = await copyText(nudgePrompt(path), { title: 'Copy nudge' })
    if (!ok) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <li data-testid="quiet-card" data-box-id={box.id} className="rounded-lg border border-[var(--warning)] p-3">
      <p className="flex items-start gap-2">
        <Clock className="mt-0.5 size-3.5 shrink-0 text-[var(--spec-8)]" aria-hidden />
        <span>
          <b className="font-semibold">{label}</b> has been quiet
        </span>
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {who}
        {silent !== null && <> · quiet for {silent < 1 ? 'under 1 min' : `${silent} min`}</>}
      </p>
      {countdown && <p className="mt-1 text-xs font-medium text-foreground">{countdown}</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" className={PRIMARY} onClick={() => void copyNudge()}>
          {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy nudge'}</span>
        </button>
        <button type="button" className={KEY} onClick={() => onKeep(box.id)}>
          Still working
        </button>
      </div>
    </li>
  )
}

export function QuietCards({
  boxes,
  titleOf,
  paths,
  onKeep,
}: {
  boxes: ServerBox[]
  titleOf: (box: ServerBox) => string
  paths: Map<string, string>
  onKeep: (id: string) => void
}) {
  if (!boxes.length) return null
  return (
    <>
      {boxes.map((box) => (
        <QuietCard key={box.id} box={box} title={titleOf(box)} path={paths.get(box.id) ?? slugify(box.title)} onKeep={onKeep} />
      ))}
    </>
  )
}
