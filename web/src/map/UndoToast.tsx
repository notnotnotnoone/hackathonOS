import { RotateCcw, X } from 'lucide-react'

/** Confirmation toast after Undo/Redo: says what changed and offers Redo. */
export function UndoToast({
  message,
  onRedo,
  onClose,
  busy = false,
}: {
  message: string
  onRedo?: () => void
  onClose: () => void
  busy?: boolean
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="undo-toast"
      className="material pointer-events-auto absolute bottom-20 left-1/2 z-40 flex max-w-[min(560px,calc(100vw-2rem))] -translate-x-1/2 flex-wrap items-center gap-x-2 gap-y-2 rounded-[10px] px-3 py-2 text-xs"
    >
      <span className="min-w-0 flex-1 basis-48 leading-relaxed">{message}</span>
      {onRedo && (
        <button
          type="button"
          onClick={onRedo}
          disabled={busy}
          className="press inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[6px] bg-foreground px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-foreground/90 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          Redo
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onClose}
        className="press grid size-9 shrink-0 place-items-center rounded-[6px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  )
}
