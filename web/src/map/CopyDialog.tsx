import { Check, Copy, TriangleAlert, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { writeClipboard } from './copy'
import type { CopyWarning } from './warRoom'

/**
 * Fallback copy dialog for plain-HTTP addresses where the browser blocks the
 * clipboard API. Native <dialog> traps focus and handles Esc; the textarea
 * holds the FULL prompt, pre-selected on open, and Copy retries the clipboard.
 * A locked box adds a short warning and labels the primary action "Copy anyway".
 */
export function CopyDialog({
  text,
  title = 'Copy prompt',
  warning,
  onClose,
}: {
  text: string
  title?: string
  warning?: CopyWarning
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const [status, setStatus] = useState<'idle' | 'copied' | 'blocked'>('idle')
  const titleId = useId()
  const hintId = useId()
  const warnId = useId()
  const primaryLabel = status === 'copied' ? 'Copied' : warning ? 'Copy anyway' : 'Copy'

  const selectAll = () => {
    const el = area.current
    if (!el) return
    el.focus({ preventScroll: true })
    el.select()
    el.setSelectionRange(0, el.value.length)
  }

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const el = dialog.current
    if (el && !el.open) el.showModal()
    selectAll()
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
    const ok = await writeClipboard(text)
    setStatus(ok ? 'copied' : 'blocked')
    if (!ok) selectAll()
  }

  /** Native <dialog> traps focus, and this keeps Tab inside even at the last control in headless browsers. */
  const trapTab = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key !== 'Tab') return
    const el = dialog.current
    if (!el) return
    const focusables = Array.from(
      el.querySelectorAll<HTMLElement>('button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'),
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
      aria-labelledby={titleId}
      aria-describedby={warning ? `${hintId} ${warnId}` : hintId}
      onKeyDown={trapTab}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
      className="material m-auto max-h-[min(86dvh,760px)] w-[min(680px,calc(100vw-1.5rem))] max-w-none rounded-[14px] bg-card p-0 text-foreground backdrop:bg-foreground/35 open:flex open:flex-col"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 id={titleId} className="font-dot text-lg leading-tight font-black tracking-[0.02em] uppercase">
            {title}
          </h2>
          <p id={hintId} className="mt-1 text-xs leading-relaxed text-muted-foreground">
            The full text is selected below. If your browser blocks copying, press Ctrl+C, or use Copy to try again.
          </p>
        </div>
        <button
          type="button"
          aria-label="Close copy dialog"
          onClick={close}
          className="press grid size-11 shrink-0 place-items-center rounded-[6px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <div className="min-h-0 flex-1 p-4 sm:p-5">
        {warning && (
          <div
            id={warnId}
            role="note"
            className="mb-3 flex items-start gap-2.5 rounded-[8px] border border-l-[4px] px-3 py-2.5 text-xs leading-relaxed"
            style={{
              ['--tone' as string]: warning.tone === 'red' ? 'var(--destructive)' : 'var(--warning)',
              borderColor: 'color-mix(in srgb, var(--tone) 32%, var(--plastic-edge))',
              borderLeftColor: 'var(--tone)',
              background: 'color-mix(in srgb, var(--tone) 7%, var(--card))',
            }}
          >
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--tone)' }} />
            <div className="min-w-0">
              <p className="font-bold text-foreground">{warning.title}</p>
              <p className="mt-0.5 text-muted-foreground">{warning.body}</p>
            </div>
          </div>
        )}
        <textarea
          ref={area}
          readOnly
          value={text}
          spellCheck={false}
          aria-label={`${title} full text`}
          aria-describedby={hintId}
          onFocus={(e) => e.currentTarget.select()}
          className="block h-[min(46dvh,360px)] min-h-[180px] w-full resize-none rounded-[6px] border border-border bg-[var(--paper)] p-3 font-mono text-[12px] leading-relaxed text-foreground select-text focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3 sm:px-5">
        <p aria-live="polite" className="min-w-0 flex-1 text-xs font-medium text-muted-foreground">
          {status === 'copied'
            ? 'Copied'
            : status === 'blocked'
              ? 'Press Ctrl+C — the text is selected.'
              : `${text.length.toLocaleString()} characters`}
        </p>
        <button
          type="button"
          onClick={close}
          className="press inline-flex min-h-11 items-center rounded-[6px] border border-border bg-card px-3.5 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Close
        </button>
        <button
          type="button"
          onClick={copy}
          className="press inline-flex min-h-11 items-center gap-1.5 rounded-[6px] bg-foreground px-3.5 py-2 text-xs font-medium text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {status === 'copied' ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          {primaryLabel}
        </button>
      </div>
    </dialog>
  )
}
