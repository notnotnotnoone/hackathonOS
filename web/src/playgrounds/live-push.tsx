import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Plus, Save, Wifi, WifiOff } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Live push',
  blurb: 'Two fake pages share one map. Edit on one and watch the other update after a fake network delay, with a live millisecond readout and a cut-connection toggle.',
}

type Status = 'ghost' | 'building' | 'solid'
type PageName = 'A' | 'B'

interface FakeBox {
  id: string
  title: string
  note: string
  status: Status
}

interface Snapshot {
  revision: number
  boxes: FakeBox[]
}

const INITIAL: Snapshot = {
  revision: 12,
  boxes: [
    { id: 'waveform', title: 'Waveform', note: 'Live level bars while the mic is open.', status: 'building' },
    { id: 'recorder', title: 'Recorder', note: 'Keeps the last clip until it is sent.', status: 'ghost' },
    { id: 'grading', title: 'Grading', note: 'Checks your answer and explains the gap.', status: 'ghost' },
  ],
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
  'press inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40'
const BTN_DARK =
  'press inline-flex min-h-9 items-center gap-1.5 rounded-[6px] bg-foreground px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40'

const STATUS_LABEL: Record<Status, string> = { ghost: 'Planned', building: 'Being built', solid: 'Built' }
const STATUS_MARK: Record<Status, string> = {
  ghost: 'border border-dashed border-muted-foreground',
  building: 'bg-[var(--spec-1)]',
  solid: 'bg-success',
}

const PAGES: Record<PageName, { name: string; sub: string; color: string; text: string; accent: string }> = {
  A: { name: 'Page A', sub: 'Owner’s browser', color: '#12263a', text: '#ffffff', accent: 'var(--ink)' },
  B: { name: 'Page B', sub: 'Jeremy’s browser', color: '#1d5fd8', text: '#ffffff', accent: 'var(--spec-1)' },
}

const clone = (s: Snapshot): Snapshot => JSON.parse(JSON.stringify(s)) as Snapshot

let clipSeq = 0
const nextClipId = () => `clip-${++clipSeq}`

function FakePage({
  page,
  view,
  cut,
  draft,
  onDraft,
  onSaveNote,
  onAddBox,
}: {
  page: PageName
  view: Snapshot
  cut: boolean
  draft: string
  onDraft: (text: string) => void
  onSaveNote: () => void
  onAddBox: () => void
}) {
  const p = PAGES[page]
  const live = !cut
  return (
    <section aria-label={`${p.name} (${p.sub})`} className="material overflow-hidden rounded-[14px] border-t-[4px]" style={{ borderTopColor: p.accent }}>
      {cut && (
        <div
          role="status"
          className="flex items-center gap-1.5 border-b border-border bg-[color-mix(in_srgb,var(--warning)_10%,var(--paper))] px-3.5 py-1.5 text-[11px] font-bold text-foreground"
        >
          <WifiOff className="size-3.5 shrink-0 text-[var(--spec-8)]" aria-hidden />
          Reconnecting…
        </div>
      )}
      <div className="p-3.5">
        <header className="flex items-center gap-2.5">
          <span className="relative inline-grid size-9 shrink-0">
            <span
              aria-hidden
              className="grid size-full place-items-center rounded-full text-sm font-bold ring-2 ring-white"
              style={{ background: p.color, color: p.text }}
            >
              {page}
            </span>
            <span
              aria-hidden
              className={`absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-white ${live ? 'bg-success' : 'bg-[var(--spec-8)]'}`}
            />
          </span>
          <div className="min-w-0">
            <h2 className="font-dot text-xl leading-none font-black tracking-[0.02em] uppercase">{p.name}</h2>
            <p className="mt-1 text-[11px] text-muted-foreground">{p.sub}</p>
          </div>
          <span
            className={`ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold ${
              live
                ? 'border-[color-mix(in_srgb,var(--success)_40%,white)] bg-[color-mix(in_srgb,var(--success)_8%,var(--card))] text-[var(--success)]'
                : 'border-[var(--warning)] bg-[color-mix(in_srgb,var(--warning)_12%,var(--card))] text-foreground'
            }`}
          >
            <span className={`size-1.5 rounded-full ${live ? 'bg-success' : 'bg-[var(--spec-8)]'}`} />
            {live ? `Live · rev ${view.revision}` : 'Reconnecting'}
          </span>
        </header>

        <div className="mt-3 rounded-[10px] border border-border bg-[var(--paper)] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className={CAPS}>Fake map · rev {view.revision}</span>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-muted-foreground">
              {live ? <Wifi className="size-3 text-[var(--success)]" aria-hidden /> : <WifiOff className="size-3 text-[var(--spec-8)]" aria-hidden />}
              {live ? 'stream open' : 'stream down'}
            </span>
          </div>
          <ul className="mt-2 flex list-none flex-col gap-1.5">
            {view.boxes.map((box) => (
              <li key={box.id} className="rounded-[8px] border border-border bg-card px-2.5 py-2 shadow-[0_2px_0_var(--plastic-edge)]">
                <div className="flex items-center gap-2">
                  <span className={`size-2 shrink-0 rounded-full ${STATUS_MARK[box.status]}`} title={STATUS_LABEL[box.status]} aria-label={STATUS_LABEL[box.status]} />
                  <span className="truncate font-dot text-[15px] leading-none font-black tracking-[0.02em] uppercase">{box.title}</span>
                  <span className="ml-auto text-[10px] font-bold text-muted-foreground">{STATUS_LABEL[box.status]}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">{box.note}</p>
              </li>
            ))}
          </ul>
        </div>

        <form
          className="mt-3 border-t border-border pt-3"
          onSubmit={(e) => {
            e.preventDefault()
            onSaveNote()
          }}
        >
          <label className="flex flex-col gap-1 text-[11px] font-medium text-muted-foreground">
            Edit Waveform note from {p.name}
            <input
              value={draft}
              disabled={cut}
              title={cut ? 'Reconnecting — edits wait until the connection is back' : undefined}
              onChange={(e) => onDraft(e.target.value)}
              className="min-h-10 w-full rounded-[6px] border border-border bg-card px-2.5 text-xs text-foreground select-text disabled:cursor-not-allowed disabled:opacity-50"
            />
          </label>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="submit" className={BTN_DARK} disabled={cut} title={cut ? 'Reconnecting — edits wait until the connection is back' : undefined}>
              <Save className="size-3.5" aria-hidden /> Save note
            </button>
            <button type="button" className={BTN} disabled={cut} title={cut ? 'Reconnecting — edits wait until the connection is back' : undefined} onClick={onAddBox}>
              <Plus className="size-3.5" aria-hidden /> Add box
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}

export default function Playground() {
  const [cut, setCut] = useState(false)
  const [delay, setDelay] = useState(300)
  const [viewA, setViewA] = useState<Snapshot>(() => clone(INITIAL))
  const [viewB, setViewB] = useState<Snapshot>(() => clone(INITIAL))
  const [lastMs, setLastMs] = useState<number | null>(null)
  const [log, setLog] = useState('Both pages are live on revision 12. Change something on one page.')
  const [draftA, setDraftA] = useState('Live level bars while the mic is open. Edited from Page A')
  const [draftB, setDraftB] = useState('Live level bars while the mic is open. Edited from Page B')

  const server = useRef<Snapshot>(clone(INITIAL))
  const timers = useRef<number[]>([])

  useEffect(() => {
    const pending = timers.current
    return () => {
      pending.forEach((t) => window.clearTimeout(t))
    }
  }, [])

  function apply(page: PageName, change: (s: Snapshot) => void) {
    if (cut) {
      setLog(`Page ${page} tried to save, but the connection is cut. The page keeps its last view until it reconnects.`)
      return
    }
    const next = clone(server.current)
    change(next)
    next.revision = server.current.revision + 1
    server.current = next
    const t0 = performance.now()
    const other: PageName = page === 'A' ? 'B' : 'A'
    if (page === 'A') setViewA(clone(next))
    else setViewB(clone(next))
    setLog(`Saved on Page ${page} at revision ${next.revision}. In flight to Page ${other} with ${delay} ms of fake delay…`)
    const timer = window.setTimeout(() => {
      // A newer save already superseded this frame: let the newer timer deliver it.
      if (next.revision !== server.current.revision) return
      if (page === 'A') setViewB(clone(next))
      else setViewA(clone(next))
      const ms = Math.max(0, Math.round(performance.now() - t0))
      setLastMs(ms)
      setLog(`Page ${other} received revision ${next.revision} from the stream in ${ms} ms.`)
    }, delay)
    timers.current.push(timer)
  }

  function saveNote(page: PageName, text: string) {
    const note = text.trim() || '(no note)'
    apply(page, (s) => {
      const box = s.boxes.find((b) => b.id === 'waveform')
      if (box) box.note = note
    })
  }

  function addBox(page: PageName) {
    apply(page, (s) => {
      const n = s.boxes.filter((b) => b.id.startsWith('clip-')).length + 1
      s.boxes.push({
        id: nextClipId(),
        title: `Clip ${n}`,
        note: `Added from Page ${page}. It shows on both pages once the push arrives.`,
        status: 'ghost',
      })
    })
  }

  function toggleCut() {
    if (!cut) {
      timers.current.forEach((t) => window.clearTimeout(t))
      timers.current = []
      setCut(true)
      setLastMs(null)
      setLog('Connection cut. Both pages show Reconnecting… and keep their last view.')
      return
    }
    setCut(false)
    setViewA(clone(server.current))
    setViewB(clone(server.current))
    setLog(`Reconnected. Both pages refetched revision ${server.current.revision} and show the same map again.`)
  }

  const synced = viewA.revision === viewB.revision && viewA.boxes.length === viewB.boxes.length

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={CAPS}>Fake data · server-sent events, no polling</p>
            <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">
              One edit, two pages
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Two fake browser pages share one in-memory map. Edit on either page and the change is pushed to the other after the
              fake network delay, like the real EventSource stream. Cut the connection to see the calm reconnecting state.
            </p>
          </div>
          <span className="material shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold tracking-[0.06em] uppercase">
            {synced && !cut ? 'Both pages in sync' : cut ? 'Connection cut' : 'Push in flight'}
          </span>
        </div>

        <div className="material mt-6 grid gap-4 rounded-[14px] p-4 sm:grid-cols-[1.1fr_0.9fr_1fr] sm:items-center">
          <div>
            <label htmlFor="fake-delay" className={CAPS}>
              Fake network delay · {delay} ms
            </label>
            <input
              id="fake-delay"
              type="range"
              min={0}
              max={1200}
              step={50}
              value={delay}
              onChange={(e) => setDelay(Number(e.target.value))}
              className="mt-2 h-9 w-full cursor-pointer"
              style={{ accentColor: 'var(--ink)' }}
            />
          </div>

          <div className="rounded-[10px] border border-border bg-[var(--paper)] px-3 py-2">
            <p className={CAPS}>Measured update on the other page</p>
            <p className="mt-1 flex items-baseline gap-1.5" aria-live="polite">
              <span className="font-num text-4xl leading-none font-extrabold tabular-nums" data-testid="measured-ms">
                {lastMs === null ? '—' : lastMs}
              </span>
              <span className="text-xs font-bold tracking-[0.06em] text-muted-foreground uppercase">ms</span>
            </p>
          </div>

          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <button
              type="button"
              aria-pressed={cut}
              onClick={toggleCut}
              className={
                cut
                  ? 'press inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-[var(--spec-8)] px-3 py-2 text-xs font-bold text-[#3a2600] hover:bg-[var(--spec-7)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
                  : 'press inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
              }
            >
              {cut ? <Wifi className="size-4" aria-hidden /> : <WifiOff className="size-4" aria-hidden />}
              {cut ? 'Restore connection' : 'Cut the connection'}
            </button>
            <span className="text-[11px] text-muted-foreground">{cut ? 'Pages keep their last view' : 'Stream is live'}</span>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <FakePage
            page="A"
            view={viewA}
            cut={cut}
            draft={draftA}
            onDraft={setDraftA}
            onSaveNote={() => saveNote('A', draftA)}
            onAddBox={() => addBox('A')}
          />
          <FakePage
            page="B"
            view={viewB}
            cut={cut}
            draft={draftB}
            onDraft={setDraftB}
            onSaveNote={() => saveNote('B', draftB)}
            onAddBox={() => addBox('B')}
          />
        </div>

        <p role="status" aria-live="polite" className="material mt-4 rounded-[10px] px-3 py-2 text-xs leading-relaxed">
          {log}
        </p>

        <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
          Fake data only: the “server” is one value in memory and the delay and cut switch only affect this preview. The real page uses
          EventSource with auto-reconnect, one refetch on reconnect, and a slow 10-second fallback poll.
        </p>
      </div>
    </div>
  )
}
