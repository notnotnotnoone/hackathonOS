import { Check, Copy, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { PEOPLE } from './data'
import type { ShareInfo, ShareLink } from './api'
import { writeClipboard } from './copy'

const SVG_PREFIX = 'data:image/svg+xml;charset=utf-8,'

function PersonMark({ person }: { person: string }) {
  const p = PEOPLE[person]
  return (
    <span
      aria-hidden
      className="grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold"
      style={{ color: p?.text ?? 'white', background: p?.color ?? 'var(--foreground)', boxShadow: '0 0 0 2px white' }}
    >
      {p?.initial ?? person.slice(0, 1).toUpperCase()}
    </span>
  )
}

function ShareCard({ person, owner, link }: { person: string; owner: boolean; link: ShareLink }) {
  const input = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<'idle' | 'copied' | 'blocked'>('idle')

  const copy = async () => {
    const ok = await writeClipboard(link.url)
    if (ok) {
      setStatus('copied')
      return
    }
    const el = input.current
    if (el) {
      el.focus({ preventScroll: true })
      el.select()
      el.setSelectionRange(0, el.value.length)
    }
    setStatus('blocked')
  }

  return (
    <article className="flex min-w-0 flex-col rounded-[10px] border border-border bg-card p-3" data-testid={`share-card-${person}`}>
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <PersonMark person={person} />
        <span className="min-w-0 flex-1 truncate">{person}</span>
        {owner && <span className="rounded-[4px] bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">Owner</span>}
      </h3>
      <div className="mx-auto mt-3 aspect-square w-full max-w-[168px] shrink-0 overflow-hidden rounded-[8px] border border-border bg-white p-1.5">
        <img
          src={`${SVG_PREFIX}${encodeURIComponent(link.svg)}`}
          alt={`QR code for ${person}'s link`}
          width={168}
          height={168}
          draggable={false}
          className="size-full [image-rendering:pixelated]"
        />
      </div>
      <input
        ref={input}
        readOnly
        value={link.url}
        spellCheck={false}
        aria-label={`${person} team link`}
        onFocus={(e) => e.currentTarget.select()}
        className="mt-3 w-full rounded-[6px] border border-border bg-[var(--paper)] px-2 py-1.5 font-mono text-[10px] text-foreground select-all focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
      />
      <button
        type="button"
        onClick={copy}
        className="press mt-2 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {status === 'copied' ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
        {status === 'copied' ? 'Copied' : 'Copy link'}
      </button>
      <p aria-live="polite" className="mt-1.5 min-h-4 text-center text-[11px] font-medium text-muted-foreground">
        {status === 'copied' ? 'Link copied' : status === 'blocked' ? 'Press Ctrl+C — link selected' : ''}
      </p>
    </article>
  )
}

/**
 * Owner-only Share dialog for --share mode: one QR code and copyable link per
 * person, so teammates can scan instead of typing a long URL.
 */
export function ShareDialog({ load, onClose }: { load: () => Promise<ShareInfo>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const hintId = useId()
  const [info, setInfo] = useState<ShareInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [address, setAddress] = useState('')

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const el = dialog.current
    if (el && !el.open) el.showModal()
    return () => {
      if (el?.open) el.close()
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError(null)
    load()
      .then((next) => {
        if (!alive) return
        setInfo(next)
        setAddress((prev) => (next.addresses.includes(prev) ? prev : (next.addresses[0] ?? '')))
        setLoading(false)
      })
      .catch((e: unknown) => {
        if (!alive) return
        setError(e instanceof Error && e.message ? e.message : 'Could not load share links.')
        setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [load, attempt])

  const close = () => {
    if (dialog.current?.open) dialog.current.close()
    onClose()
  }

  /** Native <dialog> traps focus, and this keeps Tab inside even at the last control in headless browsers. */
  const trapTab = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key !== 'Tab') return
    const el = dialog.current
    if (!el) return
    const focusables = Array.from(
      el.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'),
    )
    if (!focusables.length) return
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    const active = document.activeElement
    if (e.shiftKey) {
      if (active === first || !el.contains(active)) {
        e.preventDefault()
        last.focus()
      }
    } else if (active === last || !el.contains(active)) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <dialog
      ref={dialog}
      data-no-pan
      data-testid="share-dialog"
      aria-labelledby={titleId}
      aria-describedby={hintId}
      onKeyDown={trapTab}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
      className="material m-auto max-h-[min(90dvh,780px)] w-[min(720px,calc(100vw-1.5rem))] max-w-none rounded-[14px] bg-card p-0 text-foreground backdrop:bg-foreground/35 open:flex open:flex-col"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 id={titleId} className="font-dot text-lg leading-tight font-black tracking-[0.02em] uppercase">
            Share the map
          </h2>
          <p id={hintId} className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Point a phone camera at each person's code, or send them their own link. Each link is their private key.
          </p>
        </div>
        <button
          type="button"
          aria-label="Close share dialog"
          onClick={close}
          className="press grid size-11 shrink-0 place-items-center rounded-[6px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-5">
        {loading && (
          <p role="status" className="py-10 text-center text-sm text-muted-foreground">
            Loading share links…
          </p>
        )}
        {!loading && error && (
          <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center text-sm">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="press inline-flex min-h-11 items-center rounded-[6px] border border-border bg-card px-3.5 py-2 text-xs font-medium hover:bg-secondary"
            >
              Try again
            </button>
          </div>
        )}
        {!loading && !error && info && !info.people.length && (
          <p className="py-10 text-center text-sm text-muted-foreground">No share links yet. Restart the server with --share.</p>
        )}
        {!loading && !error && info && info.people.length > 0 && (
          <>
            {info.addresses.length > 1 && (
              <label className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>Network address</span>
                <select
                  aria-label="Network address for QR codes"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="h-10 rounded-[6px] border border-border bg-card px-2 font-mono text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {info.addresses.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {info.people.map((p) => {
                const link = p.links.find((l) => l.address === address) ?? p.links[0]
                return <ShareCard key={p.person} person={p.person} owner={p.owner} link={link} />
              })}
            </div>
          </>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 sm:px-5">
        <p className="min-w-0 text-xs text-muted-foreground">Scan on the person's device while both are on the same network.</p>
        <button
          type="button"
          onClick={close}
          className="press inline-flex min-h-11 shrink-0 items-center rounded-[6px] border border-border bg-card px-3.5 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Done
        </button>
      </div>
    </dialog>
  )
}
