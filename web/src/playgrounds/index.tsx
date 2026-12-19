import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useState,
  type ComponentType,
  type CSSProperties,
  type ErrorInfo,
  type LazyExoticComponent,
  type ReactNode,
} from 'react'
import { AlertTriangle, ArrowLeft, ArrowUpRight, Play, RotateCcw, TriangleAlert } from 'lucide-react'
import type { PlaygroundRoute } from './route'

export type PlaygroundMeta = { title: string; blurb: string }
type PlaygroundModule = { meta?: PlaygroundMeta; default?: ComponentType }

/**
 * Discovery: every `web/src/playgrounds/<task-id>.tsx` becomes one playground.
 * Files named `index.*` or starting with `_` (like `_template.tsx`) are ignored.
 * Lazy so the main map bundle does not carry playground code.
 */
const LOADERS = import.meta.glob<PlaygroundModule>('/src/playgrounds/*.tsx')

type Entry = { id: string; load: () => Promise<PlaygroundModule> }

const ENTRIES: Entry[] = Object.entries(LOADERS)
  .filter(([path]) => {
    const file = path.slice(path.lastIndexOf('/') + 1)
    return !file.startsWith('_') && !file.startsWith('index.')
  })
  .map(([path, load]) => {
    const file = path.slice(path.lastIndexOf('/') + 1)
    return { id: file.replace(/\.tsx$/, ''), load }
  })
  .sort((a, b) => a.id.localeCompare(b.id))

const moduleCache = new Map<string, Promise<PlaygroundModule>>()
function loadEntry(entry: Entry): Promise<PlaygroundModule> {
  let pending = moduleCache.get(entry.id)
  if (!pending) {
    pending = entry.load()
    moduleCache.set(entry.id, pending)
  }
  return pending
}

type ListedPlayground = { id: string; title: string; blurb: string }

let catalogPromise: Promise<ListedPlayground[]> | null = null
function loadCatalog(): Promise<ListedPlayground[]> {
  if (!catalogPromise) {
    catalogPromise = Promise.all(
      ENTRIES.map(async (entry) => {
        try {
          const mod = await loadEntry(entry)
          return {
            id: entry.id,
            title: mod.meta?.title?.trim() || entry.id,
            blurb: mod.meta?.blurb?.trim() || 'No blurb yet. Add a short blurb to meta.',
          }
        } catch (error) {
          console.error(`Playground "${entry.id}" failed to load`, error)
          return { id: entry.id, title: entry.id, blurb: 'This playground failed to load.' }
        }
      }),
    )
  }
  return catalogPromise
}

function useCatalog(): ListedPlayground[] | null {
  const [catalog, setCatalog] = useState<ListedPlayground[] | null>(null)
  useEffect(() => {
    let alive = true
    void loadCatalog().then((list) => {
      if (alive) setCatalog(list)
    })
    return () => {
      alive = false
    }
  }, [])
  return catalog
}

const MissingPlayground: ComponentType = () => (
  <BrokenPlayground reason="This file has no default exported React component. Export a default function Playground()." />
)

// Built once at module load: React.lazy is cheap here, and the import only starts on first render.
const COMPONENTS = new Map<string, LazyExoticComponent<ComponentType>>(
  ENTRIES.map((entry) => [
    entry.id,
    lazy(async (): Promise<{ default: ComponentType }> => {
      const mod = await loadEntry(entry)
      return { default: typeof mod.default === 'function' ? mod.default : MissingPlayground }
    }),
  ]),
)

/**
 * Network guard: while a playground route is mounted, block any `fetch` aimed at `/api`
 * and log a loud warning. Other requests pass through. Restored on unmount.
 */
function usePlaygroundNetworkGuard() {
  useEffect(() => {
    const original = window.fetch
    if (typeof original !== 'function') return

    const guarded: typeof window.fetch = (input, init) => {
      const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      let path = raw
      try {
        path = new URL(raw, window.location.href).pathname
      } catch {
        // Keep raw for the check below.
      }
      if (path === '/api' || path.startsWith('/api/')) {
        console.warn(
          `%c[Playgrounds] Blocked fetch to ${raw}. Playgrounds run on fake data and must not call the server.`,
          'color: #c4231b; font-weight: 900; font-size: 13px; background: #fff4e0; padding: 4px 8px; border-radius: 4px;',
        )
        return Promise.reject(new Error(`Playgrounds cannot reach the server (${raw}). Use fake data instead.`))
      }
      return original.call(window, input, init)
    }

    window.fetch = guarded
    return () => {
      if (window.fetch === guarded) window.fetch = original
    }
  }, [])
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const ACCENTS = ['var(--spec-1)', 'var(--spec-4)', 'var(--spec-8)', 'var(--spec-2)', 'var(--spec-5)']

function FakeDataBadge() {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--warning)] bg-[color-mix(in_srgb,var(--warning)_16%,var(--plastic))] px-2.5 py-1 text-[11px] leading-none font-bold tracking-[0.02em] text-foreground"
      data-testid="fake-data-badge"
    >
      <TriangleAlert className="size-3.5 shrink-0 text-[var(--spec-8)]" aria-hidden />
      <span>Fake data - nothing here is saved or shared</span>
    </span>
  )
}

function Frame({
  taskId,
  backHref,
  backLabel,
  onReset,
  children,
}: {
  taskId?: string
  backHref: string
  backLabel: string
  onReset: () => void
  children: ReactNode
}) {
  usePlaygroundNetworkGuard()
  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--paper)] text-foreground">
      {taskId ? <h1 className="sr-only">{taskId} playground</h1> : null}
      <header className="relative z-10 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--plastic-edge)] bg-[var(--plastic)] px-3 py-2 shadow-[0_2px_0_var(--plastic-edge)] sm:min-h-13 sm:flex-nowrap sm:py-1.5 sm:pr-3 sm:pl-4">
        <a
          href={backHref}
          className="press inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 text-xs font-bold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          {backLabel}
        </a>
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-dot text-base leading-none font-black tracking-[0.04em] uppercase">{taskId ? 'Sandbox' : 'Playgrounds'}</span>
          {taskId ? (
            <>
              <span aria-hidden className="text-muted-foreground">
                /
              </span>
              <code
                className="truncate rounded-[5px] border border-border bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--ink-soft)]"
                data-testid="task-id"
              >
                {taskId}
              </code>
            </>
          ) : null}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <FakeDataBadge />
          <button
            type="button"
            onClick={onReset}
            className="press inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 text-xs font-bold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Reset
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </div>
  )
}

class PlaygroundErrorBoundary extends Component<{ taskId: string; children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`Playground "${this.props.taskId}" crashed`, error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <div role="alert" className="grid min-h-full place-items-center px-4 py-10" style={PAPER}>
          <div className="material w-full max-w-lg rounded-[14px] border-[color-mix(in_srgb,var(--destructive)_40%,var(--plastic-edge))] p-5">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-[8px] bg-[color-mix(in_srgb,var(--destructive)_12%,var(--plastic))] text-destructive">
                <AlertTriangle className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h2 className="font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">This playground broke</h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                  The sandbox caught the error, so the rest of the page is still up. Press Reset in the top bar to remount{' '}
                  <code className="font-mono text-[12px] font-bold text-foreground">{this.props.taskId}</code> from scratch.
                </p>
              </div>
            </div>
            <pre className="mt-4 max-h-40 overflow-auto rounded-[8px] border border-border bg-secondary p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-foreground">
              {this.state.error.message || String(this.state.error)}
            </pre>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => this.setState({ error: null })}
                className="press inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-foreground px-3 text-xs font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

function BrokenPlayground({ reason }: { reason: string }) {
  return (
    <div className="grid min-h-full place-items-center px-4 py-10" style={PAPER}>
      <div role="alert" className="material max-w-md rounded-[14px] p-5 text-sm">
        <h2 className="font-dot text-xl font-black tracking-[0.02em] uppercase">Playground not wired up</h2>
        <p className="mt-2 leading-relaxed text-muted-foreground">{reason}</p>
      </div>
    </div>
  )
}

function PlaygroundIndex() {
  const [resetCount, setResetCount] = useState(0)
  const catalog = useCatalog()

  return (
    <Frame backHref="#/" backLabel="Map" onReset={() => setResetCount((n) => n + 1)}>
      <div key={resetCount} className="min-h-full" style={PAPER}>
        <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">HackathonOS · Sandbox shelf</p>
              <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">Playgrounds</h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
                Clickable previews of finished features running on fake data. Poke around freely. Nothing here is saved, shared, or sent to the
                server.
              </p>
            </div>
            <span className="material shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold tracking-[0.06em] uppercase">
              {catalog ? `${catalog.length} ${catalog.length === 1 ? 'sandbox' : 'sandboxes'}` : 'Loading'}
            </span>
          </div>

          <a
            href="#/live"
            className="material press group mt-6 flex flex-col gap-4 rounded-[14px] p-4 hover:bg-[color-mix(in_srgb,var(--secondary)_45%,var(--plastic))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:flex-row sm:items-center sm:justify-between sm:p-5"
          >
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.12em] text-[var(--spec-8)] uppercase">
                <Play className="size-3 fill-current" aria-hidden />
                Live Hackathon · four-minute fake night
              </p>
              <h2 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">Watch the whole night play out</h2>
              <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-muted-foreground">
                The whole hackathon night plays out here on the real map with fake data. Nothing is saved or sent.
              </p>
            </div>
            <span className="press inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 self-start rounded-[6px] bg-foreground px-3.5 text-xs font-bold text-white group-hover:bg-foreground/90 sm:self-center">
              <Play className="size-3.5 fill-current" aria-hidden />
              Play the live hackathon
              <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
            </span>
          </a>

          {!catalog ? (
            <div className="material mt-8 rounded-[14px] p-6 text-sm text-muted-foreground">Loading playgrounds…</div>
          ) : catalog.length === 0 ? (
            <div className="material mt-8 rounded-[14px] p-5 text-sm">
              <h2 className="font-dot text-xl font-black tracking-[0.02em] uppercase">No playgrounds yet</h2>
              <p className="mt-2 max-w-xl leading-relaxed text-muted-foreground">
                Copy <code className="rounded-[5px] bg-secondary px-1.5 py-0.5 font-mono text-[12px] font-bold">web/src/playgrounds/_template.tsx</code>{' '}
                to <code className="rounded-[5px] bg-secondary px-1.5 py-0.5 font-mono text-[12px] font-bold">web/src/playgrounds/&lt;task-id&gt;.tsx</code>{' '}
                and give it a title and blurb.
              </p>
            </div>
          ) : (
            <ul className="mt-8 grid list-none gap-4 sm:grid-cols-2">
              {catalog.map((item, i) => (
                <li key={item.id} className="flex">
                  <a
                    href={`#/playgrounds/${encodeURIComponent(item.id)}`}
                    className="material press group flex w-full flex-col rounded-[14px] p-4 hover:-translate-y-0.5 hover:bg-[color-mix(in_srgb,var(--secondary)_45%,var(--plastic))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span
                        aria-hidden
                        className="grid size-8 place-items-center rounded-[7px] font-dot text-sm leading-none font-black text-white shadow-[inset_0_-2px_0_rgb(18_38_58/0.22)]"
                        style={{ backgroundColor: ACCENTS[i % ACCENTS.length] }}
                      >
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-[0.06em] text-muted-foreground uppercase transition-colors group-hover:text-foreground">
                        Open
                        <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
                      </span>
                    </div>
                    <h2 className="mt-4 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">{item.title}</h2>
                    <p className="mt-2 flex-1 text-[13px] leading-relaxed text-muted-foreground">{item.blurb}</p>
                    <code className="mt-4 inline-block self-start rounded-[5px] border border-border bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--ink-soft)]">
                      {item.id}
                    </code>
                  </a>
                </li>
              ))}
            </ul>
          )}

          <p className="mt-8 text-[11px] leading-relaxed text-muted-foreground">
            Each sandbox is one file in <code className="font-mono font-bold">web/src/playgrounds/</code>. Add a file, get a link.
          </p>
        </div>
      </div>
    </Frame>
  )
}

function PlaygroundDetail({ id }: { id: string }) {
  const [resetCount, setResetCount] = useState(0)
  const entry = ENTRIES.find((e) => e.id === id)
  const reset = () => setResetCount((n) => n + 1)

  if (!entry) {
    return (
      <Frame taskId={id} backHref="#/playgrounds" backLabel="Playgrounds" onReset={reset}>
        <div className="grid min-h-full place-items-center px-4 py-10" style={PAPER}>
          <div role="alert" className="material w-full max-w-md rounded-[14px] p-5">
            <h2 className="font-dot text-xl font-black tracking-[0.02em] uppercase">No playground here</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              There is no file called <code className="font-mono text-[12px] font-bold text-foreground">{id}.tsx</code> in{' '}
              <code className="font-mono text-[12px] font-bold text-foreground">web/src/playgrounds/</code>.
            </p>
            <a
              href="#/playgrounds"
              className="press mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-foreground px-3 text-xs font-bold text-white hover:bg-foreground/90"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              All playgrounds
            </a>
          </div>
        </div>
      </Frame>
    )
  }

  const Playground = COMPONENTS.get(id)

  return (
    <Frame taskId={id} backHref="#/playgrounds" backLabel="Playgrounds" onReset={reset}>
      <PlaygroundErrorBoundary key={`${id}:${resetCount}`} taskId={id}>
        <Suspense
          fallback={
            <div className="grid min-h-full place-items-center px-4 py-10" style={PAPER}>
              <p role="status" className="text-sm text-muted-foreground">
                Loading playground…
              </p>
            </div>
          }
        >
          {/* oxlint-disable-next-line react/static-components -- stable lazy component from the module-level cache */}
          {Playground ? <Playground key={`${id}:${resetCount}`} /> : <MissingPlayground />}
        </Suspense>
      </PlaygroundErrorBoundary>
    </Frame>
  )
}

export function PlaygroundsRoutes({ route }: { route: PlaygroundRoute }) {
  return route.kind === 'index' ? <PlaygroundIndex /> : <PlaygroundDetail id={route.id} />
}
