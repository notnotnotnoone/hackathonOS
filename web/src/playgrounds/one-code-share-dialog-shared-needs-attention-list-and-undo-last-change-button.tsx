import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Check, QrCode, RotateCcw, Undo2 } from 'lucide-react'
import { teamLink } from '@/map/api'
import { CopyDialog } from '@/map/CopyDialog'
import { registerCopyFallback } from '@/map/copy'
import { ShareDialog } from '@/map/ShareDialog'
import { UndoToast } from '@/map/UndoToast'
import { cleanName, MAX_NAME, personOf } from '@/map/person'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Share, Needs attention and Undo',
  blurb:
    'One QR code and one team link, a shared Needs attention list anyone can resolve, and an Undo last change button with a toast that names what changed and offers Redo.',
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const CAPS = 'text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase'
const BTN =
  'press inline-flex min-h-11 items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40'
const BTN_DARK =
  'press inline-flex min-h-11 items-center gap-1.5 rounded-[6px] bg-foreground px-3.5 py-2 text-xs font-medium text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40'

interface NeedItem {
  id: string
  from: string
  text: string
  box: string
}

interface Snapshot {
  revision: number
  change: string
  actor: string
  boxes: string[]
}

const INITIAL_NEEDS: NeedItem[] = [
  { id: 'n1', from: 'Priya', text: 'Is 1 second the right minimum for a mis-tap?', box: 'Voice' },
  { id: 'n2', from: 'Lee', text: 'Need to settle the transcript shape going into quiz brain.', box: 'Quiz brain' },
  { id: 'n3', from: 'Sam', text: 'Should the screen show the timer while listening?', box: 'Screen' },
]

const INITIAL_HISTORY: Snapshot[] = [
  { revision: 1, change: 'added “Voice”', actor: 'Sam', boxes: ['Voice'] },
  { revision: 2, change: 'added “Quiz brain”', actor: 'Priya', boxes: ['Voice', 'Quiz brain'] },
  { revision: 3, change: 'added “Screen”', actor: 'Lee', boxes: ['Voice', 'Quiz brain', 'Screen'] },
]

export default function Playground() {
  const [shareOpen, setShareOpen] = useState(false)
  const [needs, setNeeds] = useState<NeedItem[]>(INITIAL_NEEDS)
  const [history, setHistory] = useState<Snapshot[]>(INITIAL_HISTORY)
  const [redoStack, setRedoStack] = useState<Snapshot[]>([])
  const [toast, setToast] = useState<{ message: string; canRedo: boolean } | null>(null)
  const [fallback, setFallback] = useState<{ text: string; title: string } | null>(null)
  const [joinName, setJoinName] = useState('Sam')
  const [status, setStatus] = useState('Everyone has the same rights: one link, one QR code, one shared list.')

  const link = useMemo(() => teamLink('team-demo-key'), [])
  const current = history[history.length - 1]
  const joined = cleanName(joinName)

  useEffect(() => registerCopyFallback((text, title) => setFallback({ text, title })), [])

  const makeChange = () => {
    const seq = current.revision + 1
    const titles = ['Timer', 'Saved progress', 'Notes', 'Calendar']
    const title = titles.find((t) => !current.boxes.includes(t)) ?? `Box ${seq}`
    const next: Snapshot = {
      revision: seq,
      change: `added “${title}”`,
      actor: joined || 'You',
      boxes: [...current.boxes, title],
    }
    setHistory((h) => [...h, next])
    setRedoStack([])
    setToast(null)
    setStatus(`${next.actor} added “${title}” as revision ${seq}. Press Undo last change to undo it.`)
  }

  const undo = () => {
    if (history.length < 2) {
      setToast({ message: 'Nothing to undo yet.', canRedo: false })
      return
    }
    const latest = history[history.length - 1]
    const previous = history[history.length - 2]
    setHistory(history.slice(0, -1))
    setRedoStack((s) => [...s, latest])
    setToast({ message: `Undid ${latest.actor}’s change: ${latest.change}`, canRedo: true })
    setStatus(`Restored revision ${previous.revision} as a new revision, just like the real restore op.`)
  }

  const redo = () => {
    const latest = redoStack[redoStack.length - 1]
    if (!latest) return
    setRedoStack((s) => s.slice(0, -1))
    setHistory((h) => [...h, latest])
    setToast({ message: `Redid the change: ${latest.change}`, canRedo: false })
    setStatus(`Redid revision ${latest.revision} (${latest.change}).`)
  }

  const resolve = (need: NeedItem, built: boolean) => {
    setNeeds((list) => list.filter((n) => n.id !== need.id))
    setStatus(`${joined || 'You'} ${built ? 'marked it built and resolved' : 'dismissed'} ${need.from}’s item on ${need.box}. Anyone can resolve any item.`)
  }

  return (
    <div className="relative min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={CAPS}>Fake data · share, resolve, undo</p>
            <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">
              One link, one list
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              The Share dialog has one QR code for the current page origin plus <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">#key</code>,
              one team link and a Copy link button. Needs attention is the whole team’s list, and anyone can resolve any item. Undo last
              change restores the revision before the latest one and offers Redo in the toast.
            </p>
          </div>
        </div>

        <div className="material mt-6 flex flex-wrap items-center gap-2 rounded-[8px] p-2">
          <span className="px-1 font-dot text-base font-black tracking-[0.12em] uppercase">HackathonOS</span>
          <span className="h-4 w-px bg-border" aria-hidden />
          <button type="button" className={BTN} onClick={makeChange}>
            <RotateCcw className="size-3.5" aria-hidden /> Make a change
          </button>
          <button type="button" className={BTN} onClick={undo}>
            <Undo2 className="size-3.5" aria-hidden /> Undo last change
          </button>
          <button type="button" className={BTN_DARK} onClick={() => setShareOpen(true)}>
            <QrCode className="size-3.5" aria-hidden /> Share
          </button>
          <span className="ml-auto inline-flex h-11 items-center rounded-[6px] bg-foreground px-3 text-xs font-medium whitespace-nowrap text-white">
            Needs attention ({needs.length})
          </span>
        </div>

        <p role="status" aria-live="polite" className="mt-3 rounded-[8px] bg-secondary px-3 py-2 text-[11px] leading-relaxed">
          {status}
        </p>

        <div className="mt-5 grid items-start gap-4 md:grid-cols-2">
          <section className="material rounded-[14px] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-dot text-xl leading-none font-black tracking-[0.02em] uppercase">Share the map</h2>
              <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                one code for everyone
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              The QR code is generated in the browser for the current page origin plus the key already in the URL hash. Copy link tries the
              clipboard first and opens the shared Copy dialog on plain HTTP network addresses.
            </p>
            <div className="mt-3 rounded-[8px] border border-border bg-[var(--paper)] px-3 py-2 font-mono text-[11px] break-all select-all">
              {link}
            </div>
            <button type="button" className={`${BTN_DARK} mt-3`} onClick={() => setShareOpen(true)}>
              <QrCode className="size-3.5" aria-hidden /> Open Share dialog
            </button>
          </section>

          <section className="material rounded-[14px] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-dot text-xl leading-none font-black tracking-[0.02em] uppercase">Needs attention</h2>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                  needs.length ? 'border-[var(--warning)] bg-[color-mix(in_srgb,var(--warning)_16%,var(--plastic))]' : 'border-border text-muted-foreground'
                }`}
              >
                {needs.length}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              The whole team’s list. There is no creator-only resolve rule: anyone can mark built or dismiss any item.
            </p>
            {needs.length === 0 ? (
              <p className="mt-3 rounded-[8px] border border-border bg-[var(--paper)] p-3 text-xs text-muted-foreground">
                Nothing needs attention. Press Reset to bring the fake items back.
              </p>
            ) : (
              <ul className="mt-3 flex list-none flex-col gap-2">
                {needs.map((n) => {
                  const p = personOf(n.from)
                  return (
                    <li key={n.id} className="rounded-[10px] border border-border bg-card p-3 text-xs">
                      <p className="flex items-start gap-2">
                        <span
                          aria-hidden
                          className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[9px] font-bold"
                          style={{ background: p.color, color: p.text }}
                        >
                          {p.initial}
                        </span>
                        <span>
                          <b>{n.from}</b>: {n.text} <span className="text-muted-foreground">· {n.box}</span>
                        </span>
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button type="button" className={BTN} onClick={() => resolve(n, true)}>
                          <Check className="size-3.5" aria-hidden /> Mark built
                        </button>
                        <button type="button" className={BTN} onClick={() => resolve(n, false)}>
                          Dismiss
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className="material rounded-[14px] p-4 md:col-span-2">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className={CAPS}>Undo last change</p>
                <h2 className="mt-1 font-dot text-xl leading-none font-black tracking-[0.02em] uppercase">
                  Revision {current.revision}
                </h2>
              </div>
              <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                Your name
                <input
                  maxLength={MAX_NAME}
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  aria-label="Your name"
                  className="min-h-10 w-36 rounded-[6px] border border-border bg-card px-2.5 text-xs text-foreground select-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                />
              </label>
            </div>
            <ol className="mt-3 flex list-none flex-wrap gap-2">
              {history.map((h) => (
                <li key={h.revision} className="rounded-[8px] border border-border bg-card px-2.5 py-1.5 text-[11px]">
                  <b className="font-mono">rev {h.revision}</b> · {h.actor} {h.change}
                </li>
              ))}
              {redoStack.map((h) => (
                <li key={`redo-${h.revision}`} className="rounded-[8px] border border-dashed border-border px-2.5 py-1.5 text-[11px] text-muted-foreground">
                  <b className="font-mono">redo rev {h.revision}</b> · {h.change}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
              Click “Make a change”, then “Undo last change”. The toast names the change and shows Redo. In the real app it reads
              <code className="mx-1 rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">GET /api/history</code>
              and posts <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">restore</code> for the revision just before
              the latest one.
            </p>
          </section>
        </div>
      </div>

      {shareOpen && <ShareDialog url={link} onClose={() => setShareOpen(false)} />}
      {fallback && <CopyDialog text={fallback.text} title={fallback.title} onClose={() => setFallback(null)} />}
      {toast && (
        <UndoToast
          message={toast.message}
          onRedo={toast.canRedo ? redo : undefined}
          onClose={() => setToast(null)}
        />
      )}
      <span className="sr-only" aria-live="polite">
        {current.revision}
      </span>
    </div>
  )
}
