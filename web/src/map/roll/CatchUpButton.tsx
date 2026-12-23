import { Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { hashKey } from '../api'
import { copyText } from '../copy'
import { storedName } from '../person'
import { catchUpPrompt, normalizeCatchUp, type CatchUpData } from './catchUp'

export interface CatchUpButtonProps {
  /** How far back to gather, in minutes. The server clamps this to 5..720. */
  minutes?: number
  /** Optional fetcher for playgrounds and tests; defaults to GET /api/catchup. */
  fetcher?: (minutes: number) => Promise<CatchUpData>
  className?: string
  /** Lets a host such as the map's top bar match its own buttons. */
  buttonClassName?: string
  /** Where the short result note sits; it clears itself after a few seconds. */
  statusClassName?: string
}

const BUTTON =
  'press inline-flex min-h-11 items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-bold text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60'

/** Default fetch: GET /api/catchup with the same team key and name headers as the map. */
async function fetchCatchUp(minutes = 30): Promise<CatchUpData> {
  const headers: Record<string, string> = { 'x-hos': hashKey() }
  const name = storedName()
  if (name) headers['x-hos-name'] = name
  const res = await fetch(`/api/catchup?minutes=${encodeURIComponent(String(minutes))}`, {
    method: 'GET',
    headers,
    cache: 'no-store',
  })
  let body: unknown = null
  try {
    body = await res.json()
  } catch {
    // A non-JSON answer is handled below.
  }
  if (!res.ok) {
    const message = body && typeof body === 'object' ? String((body as { error?: unknown }).error || '') : ''
    throw new Error(message || `Server error (${res.status})`)
  }
  return normalizeCatchUp(body)
}

/**
 * Self-contained "Catch me up" button: fetches the last stretch of the
 * activity feed and git history, builds the four-bullet prompt and copies it.
 * It is not mounted here; the roulette card mounts it next to the Roll button.
 */
export function CatchUpButton({
  minutes = 30,
  fetcher,
  className = '',
  buttonClassName = BUTTON,
  statusClassName = '',
}: CatchUpButtonProps) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<'idle' | 'copied' | 'shown' | 'error'>('idle')
  const [error, setError] = useState('')

  useEffect(() => {
    if (status === 'idle') return
    const timer = window.setTimeout(() => setStatus('idle'), 6000)
    return () => window.clearTimeout(timer)
  }, [status])

  const run = async () => {
    if (busy) return
    setBusy(true)
    setStatus('idle')
    setError('')
    try {
      const data = await (fetcher ? fetcher(minutes) : fetchCatchUp(minutes))
      const prompt = catchUpPrompt(normalizeCatchUp(data))
      const copied = await copyText(prompt, { title: 'Copy catch me up' })
      setStatus(copied ? 'copied' : 'shown')
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Could not gather the catch-up.')
      setStatus('error')
    } finally {
      setBusy(false)
    }
  }

  const message =
    status === 'copied'
      ? 'Copied. Paste it into an agent chat.'
      : status === 'shown'
        ? 'Copy prompt opened below.'
        : status === 'error'
          ? error
          : ''

  return (
    <div className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={() => void run()}
        disabled={busy}
        aria-busy={busy}
        className={buttonClassName}
      >
        <Copy className="size-3.5" aria-hidden />
        {busy ? 'Gathering…' : 'Catch me up'}
      </button>
      <span
        role={status === 'error' ? 'alert' : 'status'}
        aria-live="polite"
        className={
          message
            ? `text-[11px] leading-snug ${status === 'error' ? 'text-[var(--warning)]' : 'text-muted-foreground'} ${statusClassName}`
            : 'sr-only'
        }
      >
        {message}
      </span>
    </div>
  )
}

export default CatchUpButton
