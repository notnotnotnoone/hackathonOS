// Pings addressed to the current person, shown as cards in the needs-you list.
import { Check, Copy, MapPin, MessageSquare, X } from 'lucide-react'
import { useState } from 'react'
import type { ServerMap } from './api'
import { formatAgo, replyPrompt, useNow } from './claimCopy'
import { copyText } from './copy'

export type Ping = NonNullable<ServerMap['pings']>[number]

const KEY =
  'press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const PRIMARY =
  'press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[6px] bg-foreground px-3 py-2 text-xs font-medium text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

export function PingCard({
  ping,
  boxTitle,
  boxPath,
  onShow,
  onDismiss,
}: {
  ping: Ping
  boxTitle?: string
  boxPath?: string | null
  onShow: (boxId: string) => void
  onDismiss: (pingId: string) => void
}) {
  const now = useNow(30_000)
  const [copied, setCopied] = useState(false)
  const from = ping.from.trim() || 'Someone'
  const ago = formatAgo(ping.at, now)

  const copyReply = async () => {
    const ok = await copyText(replyPrompt({ from, text: ping.text, boxPath: boxPath ?? null }), { title: 'Copy reply prompt' })
    if (!ok) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  return (
    <li data-testid="ping-card" data-ping-id={ping.id} className="rounded-lg border border-border p-3">
      <p className="flex items-start gap-2">
        <MessageSquare className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <span>
          <b className="font-semibold">{from}</b> pinged you
        </span>
      </p>
      <p className="mt-1.5 text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground">{ping.text}</p>
      {ago && <p className="mt-1 text-[11px] text-muted-foreground">{ago}</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {ping.box && boxTitle && (
          <button type="button" className={KEY} onClick={() => onShow(ping.box!)} title={`Fly to ${boxTitle}`}>
            <MapPin className="size-3.5" aria-hidden />
            Show {boxTitle}
          </button>
        )}
        <button type="button" className={PRIMARY} onClick={() => void copyReply()} title="Copy a short prompt that replies to this ping">
          {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy reply prompt'}</span>
        </button>
        <button type="button" className={KEY} aria-label={`Dismiss ping from ${from}`} onClick={() => onDismiss(ping.id)}>
          <X className="size-3.5" aria-hidden />
          Dismiss
        </button>
      </div>
    </li>
  )
}

export function PingCards({
  pings,
  boxTitleOf,
  paths,
  onShow,
  onDismiss,
}: {
  pings: Ping[]
  boxTitleOf: (id: string) => string | undefined
  paths: Map<string, string>
  onShow: (id: string) => void
  onDismiss: (id: string) => void
}) {
  if (!pings.length) return null
  return (
    <>
      {pings.map((ping) => {
        const title = ping.box ? boxTitleOf(ping.box) : undefined
        return (
          <PingCard
            key={ping.id}
            ping={ping}
            boxTitle={title}
            boxPath={ping.box && title ? (paths.get(ping.box) ?? null) : null}
            onShow={onShow}
            onDismiss={onDismiss}
          />
        )
      })}
    </>
  )
}
