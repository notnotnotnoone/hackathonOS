import { Check, Copy, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { teamLink } from './api'
import { copyText } from './copy'
import { qrSvg } from './qr'

const SVG_PREFIX = 'data:image/svg+xml;charset=utf-8,'

/**
 * One team link for everyone: a single QR code, the link itself, and a Copy
 * link button. On plain network addresses the shared CopyDialog fallback opens.
 */
export function ShareDialog({ url = teamLink(), onClose }: { url?: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const hintId = useId()
  const linkId = useId()
  const [status, setStatus] = useState<'idle' | 'copied' | 'dialog'>('idle')
  const svg = useMemo(() => qrSvg(url), [url])

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const el = dialog.current
    if (el && !el.open) el.showModal()
    return () => {
      if (el?.open) el.close()
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  const close = () => {
    if (dialog.current?.open) dialog.current.close()
    onClose()
  }

  const copy = async () => {
    const ok = await copyText(url, { title: 'Copy team link' })
    if (ok) {
      setStatus('copied')
      return
    }
    // The CopyDialog fallback opened; select the link here too in case it is dismissed.
    const el = input.current
    if (el) {
      el.focus({ preventScroll: true })
      el.select()
      el.setSelectionRange(0, el.value.length)
    }
    setStatus('dialog')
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
      className="material m-auto max-h-[min(90dvh,780px)] w-[min(420px,calc(100vw-1.5rem))] max-w-none rounded-[14px] bg-card p-0 text-foreground backdrop:bg-foreground/35 open:flex open:flex-col"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 id={titleId} className="font-dot text-lg leading-tight font-black tracking-[0.02em] uppercase">
            Share the map
          </h2>
          <p id={hintId} className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Anyone with this link joins the same map with the same rights. Scan the code or send the link.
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
        <div className="mx-auto aspect-square w-full max-w-[220px] shrink-0 overflow-hidden rounded-[10px] border border-border bg-white p-2">
          <img
            src={`${SVG_PREFIX}${encodeURIComponent(svg)}`}
            alt="QR code for the team link"
            width={220}
            height={220}
            draggable={false}
            className="size-full [image-rendering:pixelated]"
          />
        </div>

        <label htmlFor={linkId} className="mt-4 block text-xs font-medium text-muted-foreground">
          Team link
        </label>
        <input
          ref={input}
          id={linkId}
          readOnly
          value={url}
          spellCheck={false}
          aria-label="Team link"
          onFocus={(e) => e.currentTarget.select()}
          className="mt-1 w-full min-w-0 rounded-[6px] border border-border bg-[var(--paper)] px-2.5 py-2 font-mono text-[11px] text-foreground select-all focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
        />
        <button
          type="button"
          onClick={copy}
          className="press mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[6px] bg-foreground px-3.5 py-2 text-xs font-medium text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {status === 'copied' ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          {status === 'copied' ? 'Copied' : 'Copy link'}
        </button>
        <p aria-live="polite" className="mt-1.5 min-h-4 text-center text-[11px] font-medium text-muted-foreground">
          {status === 'copied' ? 'Link copied' : status === 'dialog' ? 'Opened the copy dialog' : ''}
        </p>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 sm:px-5">
        <p className="min-w-0 text-xs text-muted-foreground">Scan on a device on the same network.</p>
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
