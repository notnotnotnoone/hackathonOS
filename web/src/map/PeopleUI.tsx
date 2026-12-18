import { ArrowRight, Check, Pencil, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react'
import type { PersonInfo } from './api'
import { cleanName, formatLastSeen, lastSeenMs, MAX_NAME, personOf } from './person'

function chipStyle(name: string): CSSProperties {
  const p = personOf(name)
  return { background: p.color, color: p.text }
}

function PersonChip({ name, size = 28, className = '' }: { name: string; size?: number; className?: string }) {
  const p = personOf(name)
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full font-bold ring-2 ring-white ${className}`}
      style={{ ...chipStyle(name), width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.4)) }}
    >
      {p.initial || '?'}
    </span>
  )
}

function OverflowChip({ count, size = 28 }: { count: number; size?: number }) {
  if (count <= 0) return null
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full border border-border bg-secondary font-bold text-foreground ring-2 ring-white"
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.34)) }}
    >
      +{count}
    </span>
  )
}

/**
 * First open in share mode: type a name (max 40 chars, Enter joins).
 * Colour and initial preview live from the name itself.
 */
export function JoinCard({ initialName = '', onJoin }: { initialName?: string; onJoin: (name: string) => void | Promise<void> }) {
  const titleId = useId()
  const hintId = useId()
  const inputId = useId()
  const cardRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(initialName)
  const [busy, setBusy] = useState(false)
  const clean = cleanName(name)
  const preview = personOf(clean || '?')

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true })
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next = cleanName(name)
    if (!next || busy) return
    setBusy(true)
    try {
      await onJoin(next)
    } finally {
      setBusy(false)
    }
  }

  /** Keep Tab inside the small card while the name is still missing. */
  const trapTab = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return
    const el = cardRef.current
    if (!el) return
    const focusables = Array.from(el.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])'))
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
    <div className="pointer-events-auto absolute inset-0 z-50 grid place-items-center bg-[color-mix(in_srgb,var(--paper)_72%,transparent)] p-4">
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={hintId}
        data-testid="join-card"
        onKeyDown={trapTab}
        className="material w-[min(360px,100%)] rounded-[14px] p-5 text-sm"
      >
        <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">HackathonOS · Shared map</p>
        <h2 id={titleId} className="mt-1 font-dot text-2xl leading-none font-black tracking-[0.02em] uppercase">
          Pick a name
        </h2>
        <p id={hintId} className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Everyone here has the same rights. Your name picks your colour; you can rename later from Who’s here.
        </p>
        <form onSubmit={submit} className="mt-4">
          <label htmlFor={inputId} className="text-xs font-medium text-muted-foreground">
            Your name
          </label>
          <div className="mt-1.5 flex items-center gap-2.5">
            <span
              aria-hidden
              className="grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold ring-2 ring-white"
              style={{ background: preview.color, color: preview.text }}
            >
              {preview.initial || '?'}
            </span>
            <input
              ref={inputRef}
              id={inputId}
              name="name"
              autoComplete="given-name"
              maxLength={MAX_NAME}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sam"
              aria-describedby={hintId}
              className="min-h-11 min-w-0 flex-1 rounded-[6px] border border-border bg-card px-3 text-sm select-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </div>
          <div className="mt-1.5 flex justify-between gap-2 text-[11px] text-muted-foreground">
            <span>Up to {MAX_NAME} characters</span>
            <span className="tabular-nums">
              {clean.length}/{MAX_NAME}
            </span>
          </div>
          <button
            type="submit"
            disabled={!clean || busy}
            className="press mt-3 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[6px] bg-foreground px-3.5 py-2 text-xs font-medium text-white hover:bg-foreground/90 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Join
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </form>
      </div>
    </div>
  )
}

function TeamDialog({
  who,
  people,
  onRename,
  onClose,
}: {
  who: string
  people: PersonInfo[]
  onRename: (name: string) => void | Promise<void>
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const renameInput = useRef<HTMLInputElement>(null)
  const renameButton = useRef<HTMLButtonElement>(null)
  const wasRenaming = useRef(false)
  const titleId = useId()
  const hintId = useId()
  const renameId = useId()
  const [renaming, setRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState(who)
  const [busy, setBusy] = useState(false)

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
    if (renaming) {
      renameInput.current?.focus({ preventScroll: true })
    } else if (wasRenaming.current) {
      // Keep focus inside the dialog when the rename form unmounts, so Esc still closes it.
      renameButton.current?.focus({ preventScroll: true })
    }
    wasRenaming.current = renaming
  }, [renaming])

  const sorted = useMemo(() => {
    return [...people].sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1
      return (lastSeenMs(b.lastSeen) ?? 0) - (lastSeenMs(a.lastSeen) ?? 0)
    })
  }, [people])

  const cleanWho = cleanName(who)
  const samePerson = (p: PersonInfo) => p.name.toLowerCase() === cleanWho.toLowerCase()
  const hasSelf = !!cleanWho && sorted.some(samePerson)
  const rows: PersonInfo[] = hasSelf || !cleanWho
    ? sorted
    : [{ name: cleanWho, online: true, devices: 1, lastSeen: null, claimed: 0 }, ...sorted]
  const onlineCount = rows.filter((p) => p.online).length
  const cleanRename = cleanName(renameValue)

  const close = () => {
    if (dialog.current?.open) dialog.current.close()
    onClose()
  }

  const startRename = () => {
    setRenameValue(cleanWho)
    setRenaming(true)
  }

  const submitRename = async (e: FormEvent) => {
    e.preventDefault()
    const next = cleanName(renameValue)
    if (!next || busy) return
    setBusy(true)
    try {
      await onRename(next)
      setRenaming(false)
    } finally {
      setBusy(false)
    }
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

  const btn = 'press inline-flex min-h-11 items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

  return (
    <dialog
      ref={dialog}
      data-no-pan
      data-testid="team-dialog"
      aria-labelledby={titleId}
      aria-describedby={hintId}
      onKeyDown={trapTab}
      onCancel={(e) => {
        e.preventDefault()
        if (renaming) setRenaming(false)
        else close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
      className="material m-auto max-h-[min(86dvh,720px)] w-[min(460px,calc(100vw-1.5rem))] max-w-none rounded-[14px] bg-card p-0 text-foreground backdrop:bg-foreground/35 open:flex open:flex-col"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 id={titleId} className="font-dot text-lg leading-tight font-black tracking-[0.02em] uppercase">
            Who’s here
          </h2>
          <p id={hintId} className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {onlineCount} online · {rows.length} {rows.length === 1 ? 'person' : 'people'}
          </p>
        </div>
        <button
          type="button"
          aria-label="Close team list"
          onClick={close}
          className="press grid size-11 shrink-0 place-items-center rounded-[6px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-5">
        {rows.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No one has joined yet.</p>}
        <ul className="flex list-none flex-col gap-2">
          {rows.map((p) => {
            const self = samePerson(p) || (!hasSelf && p.name === cleanWho)
            const style = personOf(p.name)
            return (
              <li key={p.name} data-testid={`team-row-${p.name}`} className="rounded-[10px] border border-border bg-card p-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span
                    aria-hidden
                    className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold ring-2 ring-white"
                    style={{ background: style.color, color: style.text }}
                  >
                    {style.initial || '?'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-semibold">{p.name}</span>
                      {self && (
                        <span className="rounded-[4px] bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">You</span>
                      )}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                      {p.online ? (
                        <span className="inline-flex items-center gap-1 font-bold text-[var(--success)]">
                          <span aria-hidden className="size-1.5 rounded-full bg-success" />
                          Online
                        </span>
                      ) : (
                        <span>last seen {formatLastSeen(p.lastSeen)}</span>
                      )}
                      <span aria-hidden>·</span>
                      <span>
                        {p.devices} {p.devices === 1 ? 'device' : 'devices'}
                      </span>
                      <span aria-hidden>·</span>
                      <span>
                        {p.claimed} {p.claimed === 1 ? 'box' : 'boxes'} claimed
                      </span>
                    </p>
                  </div>
                  {self && !renaming && (
                    <button ref={renameButton} type="button" className={btn} onClick={startRename}>
                      <Pencil className="size-3.5" aria-hidden />
                      Rename
                    </button>
                  )}
                </div>
                {self && renaming && (
                  <form onSubmit={submitRename} className="mt-2 flex flex-wrap items-center gap-1.5">
                    <label htmlFor={renameId} className="sr-only">
                      Your name
                    </label>
                    <input
                      ref={renameInput}
                      id={renameId}
                      maxLength={MAX_NAME}
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      aria-label="Your name"
                      className="min-h-11 min-w-0 flex-1 rounded-[6px] border border-border bg-card px-3 text-xs select-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    />
                    <button
                      type="submit"
                      disabled={!cleanRename || busy}
                      className="press inline-flex min-h-11 items-center gap-1.5 rounded-[6px] bg-foreground px-3 py-2 text-xs font-medium text-white hover:bg-foreground/90 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <Check className="size-3.5" aria-hidden />
                      Save
                    </button>
                    <button type="button" className={btn} onClick={() => setRenaming(false)}>
                      Cancel
                    </button>
                  </form>
                )}
              </li>
            )
          })}
        </ul>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 sm:px-5">
        <p className="min-w-0 text-xs text-muted-foreground">Same rights for everyone on the map.</p>
        <button type="button" onClick={close} className={`${btn} shrink-0`}>
          Done
        </button>
      </div>
    </dialog>
  )
}

/**
 * Top-bar strip of coloured initial chips for people online now, newest first.
 * Shows up to 5 chips on desktop and 3 on narrow screens, then a +N chip.
 * Clicking opens the full team list dialog (with Rename for yourself).
 */
export function WhoHere({
  who,
  people,
  onRename,
}: {
  who: string
  people: PersonInfo[]
  onRename: (name: string) => void | Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const online = useMemo(
    () =>
      people
        .filter((p) => p.online)
        .sort((a, b) => (lastSeenMs(b.lastSeen) ?? 0) - (lastSeenMs(a.lastSeen) ?? 0)),
    [people],
  )
  const fallback: PersonInfo[] =
    people.length === 0 && cleanName(who)
      ? [{ name: cleanName(who), online: true, devices: 1, lastSeen: null, claimed: 0 }]
      : online
  const label = fallback.length
    ? `Who’s here: ${fallback.length} online. Open team list`
    : 'Who’s here. Open team list'

  return (
    <>
      <button
        type="button"
        data-testid="who-here-strip"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={fallback.length ? fallback.map((p) => p.name).join(', ') : 'Who’s here'}
        onClick={() => setOpen(true)}
        className="press flex h-11 shrink-0 items-center rounded-[6px] px-1.5 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {fallback.length === 0 ? (
          <span aria-hidden className="grid size-7 place-items-center rounded-full border border-dashed border-border text-[10px] text-muted-foreground">
            –
          </span>
        ) : (
          <>
            <span className="flex items-center -space-x-1.5 sm:hidden" aria-hidden>
              {fallback.slice(0, 3).map((p) => (
                <PersonChip key={p.name} name={p.name} />
              ))}
              <OverflowChip count={fallback.length - 3} />
            </span>
            <span className="hidden items-center -space-x-1.5 sm:flex" aria-hidden>
              {fallback.slice(0, 5).map((p) => (
                <PersonChip key={p.name} name={p.name} />
              ))}
              <OverflowChip count={fallback.length - 5} />
            </span>
          </>
        )}
      </button>
      {open && <TeamDialog who={who} people={people} onRename={onRename} onClose={() => setOpen(false)} />}
    </>
  )
}
