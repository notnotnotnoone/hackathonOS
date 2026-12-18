import { useState, type CSSProperties } from 'react'
import {
  FileCode2,
  FileJson2,
  FileText,
  Folder,
  FolderOpen,
  Hammer,
  Lock,
  Play,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Terminal,
} from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Install & bootstrap',
  blurb: 'One command adds .canvas/ to a sample project: watch the folder appear, then re-install to see ui/ replaced while data/ stays untouched. Fake tree and log only.',
}

type LogEntry = { id: number; text: string; tone: 'ok' | 'dry' | 'warn' }

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const CAPS = 'text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase'
const RULE_COUNT = 7
const DATA_SHA = 'a91f…7c2e'

const INSTALL_LINES = [
  'create .canvas/',
  'write .canvas/server.js',
  'write .canvas/ui/ (2 files)',
  'write .canvas/hos.js',
  'write .canvas/hos',
  'write .canvas/hos.cmd',
  'write .canvas/README.md',
  'update .gitignore (added .canvas/data/, .inspiration/)',
  'write .claude/settings.json (7 allow rules)',
  'Installed HackathonOS into ../study-app/.canvas',
]

const DRY_LINES = [
  '[dry-run] would write .canvas/server.js',
  '[dry-run] would replace .canvas/ui/ (2 files)',
  '[dry-run] would add .canvas/data/, .inspiration/ to .gitignore',
  '[dry-run] would add 7 allow rules to .claude/settings.json',
  'Dry run: nothing was changed.',
]

const REINSTALL_LINES = [
  'update .canvas/ (data/ left untouched)',
  'write .canvas/server.js',
  'write .canvas/ui/ (2 files) — rewritten UI restored',
  'write .canvas/hos.js',
  'write .canvas/hos',
  'write .canvas/hos.cmd',
  'write .canvas/README.md',
  '.gitignore already has .canvas/data/ and .inspiration/',
  '.claude/settings.json already has all 7 allow rules',
  'Installed HackathonOS into ../study-app/.canvas',
]

const BEFORE_ROWS = [
  { id: 'app', depth: 0, icon: FolderOpen, name: 'study-app/', note: 'your project', tone: 'muted' },
  { id: 'agents', depth: 1, icon: FileText, name: 'AGENTS.md', note: '', tone: 'plain' },
  { id: 'pkg', depth: 1, icon: FileJson2, name: 'package.json', note: '', tone: 'plain' },
  { id: 'src', depth: 1, icon: Folder, name: 'src/', note: '', tone: 'muted' },
  { id: 'apptsx', depth: 2, icon: FileCode2, name: 'App.tsx', note: '', tone: 'plain' },
  { id: 'gitignore', depth: 1, icon: FileText, name: '.gitignore', note: 'node_modules/', tone: 'plain' },
] as const

type AddedRow = {
  id: string
  depth: number
  icon: typeof Folder
  name: string
  note: string
  tone: 'changed' | 'canvas' | 'ui' | 'skin' | 'data'
}

const ADDED_ROWS: AddedRow[] = [
  { id: 'gitignore', depth: 1, icon: FileText, name: '.gitignore', note: '+ .canvas/data/  + .inspiration/', tone: 'changed' },
  { id: 'settings', depth: 1, icon: Settings2, name: '.claude/settings.json', note: 'merged 7 allow rules, kept existing', tone: 'changed' },
  { id: 'canvas', depth: 1, icon: FolderOpen, name: '.canvas/', note: 'installed', tone: 'canvas' },
  { id: 'server', depth: 2, icon: FileCode2, name: 'server.js', note: 'serves ui/ and data/', tone: 'skin' },
  { id: 'ui', depth: 2, icon: Folder, name: 'ui/', note: 'built web/dist · rewrite freely', tone: 'ui' },
  { id: 'ui-index', depth: 3, icon: FileText, name: 'index.html', note: '', tone: 'ui' },
  { id: 'ui-assets', depth: 3, icon: Folder, name: 'assets/', note: '', tone: 'ui' },
  { id: 'hosjs', depth: 2, icon: FileCode2, name: 'hos.js', note: 'agent CLI', tone: 'skin' },
  { id: 'hos', depth: 2, icon: Terminal, name: 'hos', note: 'macOS / Linux', tone: 'skin' },
  { id: 'hosc cmd', depth: 2, icon: Terminal, name: 'hos.cmd', note: 'Windows shim', tone: 'skin' },
  { id: 'readme', depth: 2, icon: FileText, name: 'README.md', note: '15 lines', tone: 'skin' },
  { id: 'data', depth: 2, icon: Lock, name: 'data/', note: 'state · gitignored · never written by install', tone: 'data' },
  { id: 'mapjson', depth: 3, icon: FileJson2, name: 'map.json', note: `rev 7 · sha ${DATA_SHA}`, tone: 'data' },
]

function toneClass(tone: AddedRow['tone'] | 'muted' | 'plain' | 'warn') {
  switch (tone) {
    case 'changed':
      return 'border-l-2 border-l-[var(--spec-1)] text-foreground'
    case 'canvas':
      return 'text-foreground'
    case 'ui':
      return 'text-foreground'
    case 'data':
      return 'text-foreground'
    case 'warn':
      return 'text-[var(--spec-8)]'
    default:
      return 'text-[var(--ink-soft)]'
  }
}

function badgeStyle(tone: AddedRow['tone']) {
  if (tone === 'data') return { backgroundColor: 'var(--spec-4)', color: 'var(--ink)' }
  if (tone === 'ui') return { backgroundColor: 'var(--spec-1)', color: '#ffffff' }
  if (tone === 'changed') return { backgroundColor: 'var(--spec-2)', color: 'var(--ink)' }
  return { backgroundColor: 'var(--spec-7)', color: 'var(--ink)' }
}

export default function Playground() {
  const [installed, setInstalled] = useState(false)
  const [dryRun, setDryRun] = useState(false)
  const [uiVersion, setUiVersion] = useState(1)
  const [dataPulse, setDataPulse] = useState(0)
  const [installPulse, setInstallPulse] = useState(0)
  const [log, setLog] = useState<LogEntry[]>([
    { id: 0, text: 'Fake install preview. Press Install to add .canvas/ to the sample project.', tone: 'ok' },
  ])
  const [seq, setSeq] = useState(1)

  const pushLines = (lines: string[], tone: LogEntry['tone'], startId: number) => {
    const next = lines.map((text, i) => ({ id: startId + i, text, tone }))
    setLog((prev) => [...prev.slice(-14), ...next])
    setSeq(startId + lines.length)
  }

  function install() {
    if (installed) return
    if (dryRun) {
      pushLines(DRY_LINES, 'dry', seq)
      return
    }
    setInstalled(true)
    setInstallPulse((n) => n + 1)
    pushLines(INSTALL_LINES, 'ok', seq)
  }

  function reinstall() {
    if (!installed) {
      install()
      return
    }
    if (dryRun) {
      pushLines(DRY_LINES, 'dry', seq)
      return
    }
    setUiVersion((n) => n + 1)
    setDataPulse((n) => n + 1)
    pushLines(REINSTALL_LINES, 'ok', seq)
  }

  function toggleDryRun() {
    const next = !dryRun
    setDryRun(next)
    setLog((prev) => [
      ...prev.slice(-14),
      {
        id: seq,
        text: next ? 'Dry run on: buttons will print the plan and change nothing.' : 'Dry run off: buttons will apply the fake install.',
        tone: 'warn',
      },
    ])
    setSeq((n) => n + 1)
  }

  const changedNote = installed ? (dryRun ? 'installed · dry run armed' : 'installed') : dryRun ? 'dry run armed' : 'not installed'

  return (
    <div className="min-h-full" style={PAPER}>
      <style>{`
        @keyframes ib-slide-in { from { opacity: 0; transform: translateX(-7px); } to { opacity: 1; transform: none; } }
        @keyframes ib-data-pulse {
          0% { background-color: color-mix(in srgb, var(--spec-4) 30%, var(--plastic)); }
          100% { background-color: transparent; }
        }
        @keyframes ib-ui-pulse {
          0% { background-color: color-mix(in srgb, var(--spec-1) 22%, var(--plastic)); }
          100% { background-color: transparent; }
        }
        @media (prefers-reduced-motion: reduce) {
          .ib-anim, .ib-ui-anim, .ib-data-anim { animation: none !important; }
        }
      `}</style>
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <p className={CAPS}>Fake install · one command into .canvas/</p>
        <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">Install &amp; bootstrap</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          A hackathon team&apos;s project gets HackathonOS in one command. The server, UI and <code className="font-mono text-[12px] font-bold">hos</code>{' '}
          live in <code className="font-mono text-[12px] font-bold">.canvas/</code> beside the project. Everything below is a fake tree and fake
          log — nothing is read, written or sent anywhere.
        </p>

        <div className="mt-6 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
          <section className="material flex flex-col rounded-[14px] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className={CAPS}>Sample project</p>
                <h2 className="mt-0.5 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">study-app/</h2>
              </div>
              <span
                className="inline-flex items-center gap-1.5 rounded-[5px] border border-border bg-secondary px-2 py-1 font-mono text-[11px] font-bold text-[var(--ink-soft)]"
                data-testid="install-status"
              >
                <span
                  aria-hidden
                  className="size-2 rounded-full"
                  style={{ backgroundColor: installed ? (dryRun ? 'var(--spec-7)' : 'var(--spec-4)') : 'var(--ink-soft)' }}
                />
                {changedNote}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={install}
                disabled={installed}
                className="press inline-flex min-h-11 items-center gap-2 rounded-[6px] bg-foreground px-4 text-sm font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Hammer className="size-4" aria-hidden />
                {installed ? 'Installed' : 'Install'}
              </button>
              <button
                type="button"
                onClick={reinstall}
                className="press inline-flex min-h-11 items-center gap-2 rounded-[6px] border border-border bg-card px-3.5 text-sm font-bold text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <RefreshCw className="size-4" aria-hidden />
                Re-install
              </button>
              <button
                type="button"
                aria-pressed={dryRun}
                onClick={toggleDryRun}
                className={`press ml-auto inline-flex min-h-11 items-center gap-2 rounded-[6px] border px-3.5 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  dryRun ? 'border-transparent text-[var(--ink)]' : 'border-border bg-card text-foreground hover:bg-secondary'
                }`}
                style={dryRun ? { backgroundColor: 'var(--spec-7)' } : undefined}
              >
                <Play className="size-3.5" aria-hidden />
                Dry run {dryRun ? 'on' : 'off'}
              </button>
            </div>

            <div className="mt-4 rounded-[10px] border border-border bg-card p-2.5 sm:p-3" aria-label="Fake project file tree">
              <div className="flex items-center justify-between gap-2 px-1 pb-2">
                <span className={CAPS}>File tree · before / after</span>
                <code className="font-mono text-[10px] font-bold text-[var(--ink-soft)]">node install.js ../study-app</code>
              </div>
              <ul className="list-none font-mono text-[12px] leading-none">
                {BEFORE_ROWS.map((row) => {
                  const Icon = row.icon
                  return (
                    <li key={`before-${row.id}`} className="flex min-h-8 items-center gap-2 rounded-[5px] px-1.5 py-1">
                      <span aria-hidden style={{ width: `${row.depth * 16}px` }} className="shrink-0" />
                      <Icon className="size-3.5 shrink-0 text-[var(--ink-soft)]" aria-hidden />
                      <span className={`truncate font-bold ${row.tone === 'muted' ? 'text-[var(--ink-soft)]' : 'text-foreground'}`}>{row.name}</span>
                      {row.note && <span className="ml-auto truncate pl-2 text-right text-[10px] text-[var(--ink-soft)]">{row.note}</span>}
                    </li>
                  )
                })}
                {installed &&
                  ADDED_ROWS.map((row, i) => {
                    const Icon = row.icon
                    const isData = row.tone === 'data'
                    const isUi = row.id === 'ui'
                    const pulseKey = isData ? `${row.id}-d-${dataPulse}` : isUi ? `ui-u-${uiVersion}` : `${row.id}-${installPulse}`
                    const animStyle: CSSProperties =
                      dataPulse > 0 && (isData || row.id === 'mapjson')
                        ? { animation: `ib-data-pulse 900ms var(--ease-out) 1`, animationDelay: `${i * 12}ms` }
                        : isUi && uiVersion > 1
                          ? { animation: `ib-ui-pulse 650ms var(--ease-out) 1` }
                          : { animation: `ib-slide-in 340ms var(--ease-out) both`, animationDelay: `${i * 28}ms` }
                    return (
                      <li
                        key={`add-${pulseKey}`}
                        className={`ib-anim flex min-h-8 items-center gap-2 rounded-[5px] px-1.5 py-1 ${toneClass(row.tone)} ${isData ? 'border border-dashed border-border' : ''}`}
                        style={animStyle}
                        data-testid={row.id === 'data' ? 'tree-data' : row.id === 'ui' ? 'tree-ui' : undefined}
                      >
                        <span aria-hidden style={{ width: `${row.depth * 16}px` }} className="shrink-0" />
                        <Icon
                          className="size-3.5 shrink-0"
                          style={{ color: isData ? 'var(--spec-4)' : isUi || row.tone === 'changed' ? 'var(--spec-1)' : 'var(--ink-soft)' }}
                          aria-hidden
                        />
                        <span className="truncate font-bold">{row.name}</span>
                        {row.note && (
                          <span
                            className={`ml-auto truncate pl-2 text-right text-[10px] font-bold ${
                              isData && dataPulse > 0 && !dryRun ? 'text-[var(--spec-4)]' : 'text-[var(--ink-soft)]'
                            }`}
                          >
                            {isData && dataPulse > 0 && !dryRun ? `untouched · sha ${DATA_SHA}` : row.note}
                          </span>
                        )}
                        {isData && (
                          <span
                            className="shrink-0 rounded-[4px] px-1.5 py-0.5 text-[9px] font-bold tracking-[0.06em] uppercase"
                            style={{ backgroundColor: 'var(--spec-4)', color: 'var(--ink)' }}
                          >
                            {dataPulse > 0 && !dryRun ? 'untouched' : 'state'}
                          </span>
                        )}
                        {row.tone === 'changed' && (
                          <span
                            className="shrink-0 rounded-[4px] px-1.5 py-0.5 text-[9px] font-bold tracking-[0.06em] uppercase"
                            style={badgeStyle(row.tone)}
                          >
                            {row.id === 'settings' ? `+${RULE_COUNT}` : '+2'}
                          </span>
                        )}
                      </li>
                    )
                  })}
              </ul>
              {!installed && (
                <p className="mt-2 border-t border-dashed border-border px-1.5 pt-2 font-mono text-[11px] text-[var(--ink-soft)]">
                  {dryRun ? 'Dry run armed: Install prints the plan and leaves this tree alone.' : 'No .canvas/ yet. Press Install to see it appear.'}
                </p>
              )}
            </div>
          </section>

          <div className="grid content-start gap-4">
            <section className="material rounded-[14px] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className={CAPS}>Command output</p>
                  <h2 className="mt-0.5 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">One line per action</h2>
                </div>
                <span className="rounded-[5px] border border-border bg-secondary px-2 py-1 font-mono text-[10px] font-bold text-[var(--ink-soft)]">
                  {dryRun ? '--dry-run' : 'install.js'}
                </span>
              </div>
              <div
                className="mt-3 h-[240px] overflow-y-auto rounded-[10px] border border-border p-3 font-mono text-[11px] leading-relaxed"
                style={{ backgroundColor: 'var(--ink)', color: 'var(--paper)' }}
                role="log"
                aria-live="polite"
                aria-label="Fake install output"
              >
                {log.map((entry) => (
                  <div
                    key={entry.id}
                    className="break-words py-0.5"
                    style={{
                      color: entry.tone === 'dry' ? 'var(--spec-7)' : entry.tone === 'warn' ? 'var(--spec-3)' : 'var(--paper)',
                    }}
                  >
                    {entry.text}
                  </div>
                ))}
              </div>
              <p className="mt-3 flex items-start gap-1.5 text-[12px] leading-relaxed text-muted-foreground">
                <Terminal className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>
                  Re-install replaces <code className="font-mono font-bold text-foreground">server.js</code>,{' '}
                  <code className="font-mono font-bold text-foreground">ui/</code> and the <code className="font-mono font-bold text-foreground">hos</code>{' '}
                  scripts. Data files keep their bytes and extra files.
                </span>
              </p>
            </section>

            <section className="material rounded-[14px] p-4 sm:p-5">
              <p className={CAPS}>Skeleton and skin</p>
              <h2 className="mt-0.5 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">State stays safe</h2>
              <div className="mt-3 grid gap-2.5">
                <div className="flex items-start gap-2.5 rounded-[8px] border border-border bg-card p-2.5">
                  <span
                    aria-hidden
                    className="grid size-7 shrink-0 place-items-center rounded-[6px] text-[var(--ink)]"
                    style={{ backgroundColor: 'var(--spec-4)' }}
                  >
                    <ShieldCheck className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[12px] font-bold">.canvas/data/ · stay out of install</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ink-soft)]">
                      Plain JSON, gitignored. Fake <code className="font-mono font-bold">map.json</code> keeps sha{' '}
                      <code className="font-mono font-bold">{DATA_SHA}</code> after Re-install.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-[8px] border border-border bg-card p-2.5">
                  <span
                    aria-hidden
                    className="grid size-7 shrink-0 place-items-center rounded-[6px] text-white"
                    style={{ backgroundColor: 'var(--spec-1)' }}
                  >
                    <RefreshCw className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[12px] font-bold">.canvas/ui/ · the mutable skin</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ink-soft)]">
                      Agents may rewrite it freely. Restore with <code className="font-mono font-bold">git checkout .canvas/ui/</code> or by
                      re-running install.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-[8px] border border-border bg-card p-2.5">
                  <span
                    aria-hidden
                    className="grid size-7 shrink-0 place-items-center rounded-[6px] text-[var(--ink)]"
                    style={{ backgroundColor: 'var(--spec-7)' }}
                  >
                    <Lock className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[12px] font-bold">Keys in the home folder only</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ink-soft)]">
                      <code className="font-mono font-bold">hos init</code> writes <code className="font-mono font-bold">~/.hos.json</code>;
                      install writes no key into the project.
                    </p>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground" aria-live="polite">
                {installed
                  ? dataPulse > 0
                    ? `Re-install #${uiVersion - 1}: ui/ replaced, data/ untouched (fake sha ${DATA_SHA}).`
                    : 'Installed: inspect the .canvas/ rows, then press Re-install.'
                  : 'Fake preview only — pick Dry run to see what would happen without changing the tree.'}
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
