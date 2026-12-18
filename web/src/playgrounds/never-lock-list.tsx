import { useState, type CSSProperties } from 'react'
import { FileText, Lock, Plus, ShieldAlert, X } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Never-lock and protected lists',
  blurb: 'Type a fake file path and watch the two glob lists decide: never-lock, protected or ordinary. Edit both lists by hand.',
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
  'press inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const BTN_DARK =
  'press inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[6px] bg-foreground px-3 text-xs font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40'

const DEFAULT_NEVER_LOCK = ['index.html', 'package.json', 'package-lock.json', '*.css', '*.lock']
const FAKE_PROTECTED = ['src/auth/**', 'server.js']
const SAMPLE_FILES = ['package.json', 'web/theme.css', 'src/auth/login.ts', 'src/cart/total.ts', 'README.md']

// Mirrors tools/globs.js so the sandbox behaves like the server without any network call.
const BS = String.fromCharCode(92)
const slashes = (s: string) => s.split(BS).join('/')
const normPath = (p: string) => slashes(p || '').replace(/^\.\//, '').replace(/^\/+/, '')

function globToRegex(pattern: string): RegExp | null {
  let p = slashes(pattern || '').trim()
  if (!p) return null
  const anchored = p.startsWith('/')
  p = p.replace(/^\/+/, '')
  if (p.endsWith('/')) p += '**'
  if (!anchored && !p.includes('/')) p = '**/' + p
  let re = ''
  for (let i = 0; i < p.length; i += 1) {
    const c = p[i]
    if (c === '*' && p[i + 1] === '*') {
      if (p[i + 2] === '/') {
        re += '(?:.*/)?'
        i += 2
      } else {
        re += '.*'
        i += 1
      }
    } else if (c === '*') re += '[^/]*'
    else if (c === '?') re += '[^/]'
    else re += '.+^${}()|[]'.includes(c) ? BS + c : c
  }
  return new RegExp('^' + re + '$')
}

function firstMatch(patterns: string[], file: string): string | null {
  const wanted = normPath(file)
  for (const pattern of patterns) {
    const re = globToRegex(pattern)
    if (re && re.test(wanted)) return pattern
  }
  return null
}

type Verdict = 'never-lock' | 'protected' | 'ordinary'

function PatternList({
  id,
  title,
  hint,
  patterns,
  draft,
  onDraft,
  onAdd,
  onRemove,
}: {
  id: string
  title: string
  hint: string
  patterns: string[]
  draft: string
  onDraft: (value: string) => void
  onAdd: () => void
  onRemove: (pattern: string) => void
}) {
  const trimmed = draft.trim()
  const tooLong = trimmed.length > 200
  const blocked = !trimmed || tooLong || patterns.includes(trimmed) || patterns.length >= 100

  return (
    <section className="material rounded-[14px] p-4" aria-labelledby={`${id}-title`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 id={`${id}-title`} className={CAPS}>
            {title}
          </h2>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{hint}</p>
        </div>
        <span className="font-num shrink-0 rounded-full border border-border bg-[var(--paper)] px-2 py-0.5 text-[10px] font-bold">
          {patterns.length}/100
        </span>
      </div>

      <ul className="mt-3 flex min-h-10 list-none flex-wrap gap-1.5" aria-label={`${title} patterns`}>
        {patterns.length === 0 ? (
          <li className="py-2 text-xs text-muted-foreground">No patterns yet.</li>
        ) : (
          patterns.map((pattern) => (
            <li key={pattern}>
              <span className="inline-flex items-center gap-1 rounded-[6px] border border-border bg-[var(--paper)] py-1 pr-1 pl-2 font-mono text-[11px] font-bold">
                {pattern}
                <button
                  type="button"
                  onClick={() => onRemove(pattern)}
                  aria-label={`Remove ${pattern} from ${title}`}
                  className="press grid size-6 place-items-center rounded-[4px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </span>
            </li>
          ))
        )}
      </ul>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!blocked) onAdd()
        }}
      >
        <label htmlFor={id} className="sr-only">
          Add a pattern to {title}
        </label>
        <input
          id={id}
          value={draft}
          onChange={(e) => onDraft(e.target.value)}
          placeholder="e.g. src/auth/**"
          autoComplete="off"
          spellCheck={false}
          className="min-h-10 min-w-0 flex-1 rounded-[6px] border border-border bg-[var(--paper)] px-2.5 font-mono text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        <button type="submit" disabled={blocked} className={BTN_DARK}>
          <Plus className="size-3.5" aria-hidden />
          Add
        </button>
      </form>
      {tooLong ? (
        <p role="alert" className="mt-1.5 text-[11px] font-bold text-destructive">
          Patterns are 200 characters at most.
        </p>
      ) : null}
    </section>
  )
}

export default function Playground() {
  const [neverLock, setNeverLock] = useState<string[]>(DEFAULT_NEVER_LOCK)
  const [protectedList, setProtectedList] = useState<string[]>(FAKE_PROTECTED)
  const [file, setFile] = useState('package.json')
  const [draftNever, setDraftNever] = useState('')
  const [draftProtected, setDraftProtected] = useState('')

  const shownPath = file.trim()
  const protectedPattern = shownPath ? firstMatch(protectedList, shownPath) : null
  const neverPattern = shownPath ? firstMatch(neverLock, shownPath) : null
  const verdict: Verdict | null = !shownPath ? null : protectedPattern ? 'protected' : neverPattern ? 'never-lock' : 'ordinary'

  const removeFrom = (list: string[], setList: (next: string[]) => void, pattern: string) =>
    setList(list.filter((p) => p !== pattern))
  const appendTo = (list: string[], setList: (next: string[]) => void, draft: string, clear: () => void) => {
    const p = draft.trim()
    if (!p || p.length > 200 || list.length >= 100 || list.includes(p)) return
    setList([...list, p])
    clear()
  }

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={CAPS}>Fake data · never-lock-list preview</p>
            <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">
              Two lists decide every file
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              A file on the never-lock list (like CSS or package files) does not need a review before pushing. A file on the protected
              list does. A file on both counts as <span className="font-bold text-foreground">protected</span>.
            </p>
          </div>
          <span className="material shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold tracking-[0.06em] uppercase">
            Nothing saved
          </span>
        </div>

        <section className="material mt-5 rounded-[14px] p-4">
          <label htmlFor="fake-file-path" className={CAPS}>
            Type a file path
          </label>
          <div className="mt-2 flex items-center gap-2 rounded-[8px] border border-border bg-[var(--paper)] px-2.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
            <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              id="fake-file-path"
              value={file}
              onChange={(e) => setFile(e.target.value)}
              placeholder="src/auth/login.ts"
              autoComplete="off"
              spellCheck={false}
              className="min-h-11 min-w-0 flex-1 bg-transparent py-2 font-mono text-sm font-bold outline-none placeholder:font-normal placeholder:text-muted-foreground"
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Sample file paths">
            {SAMPLE_FILES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setFile(sample)}
                className={`${BTN} ${sample === shownPath ? 'border-transparent bg-foreground font-bold text-white hover:bg-foreground/90' : ''}`}
              >
                {sample}
              </button>
            ))}
          </div>

          <div
            className={`mt-4 rounded-[10px] border px-3.5 py-3 ${
              verdict === 'protected'
                ? 'border-[color-mix(in_srgb,var(--destructive)_45%,var(--border))] bg-[color-mix(in_srgb,var(--destructive)_8%,var(--paper))]'
                : verdict === 'never-lock'
                  ? 'border-[color-mix(in_srgb,var(--info)_45%,var(--border))] bg-[color-mix(in_srgb,var(--info)_8%,var(--paper))]'
                  : 'border-border bg-[var(--paper)]'
            }`}
            aria-live="polite"
            data-testid="verdict"
          >
            {!verdict ? (
              <p className="text-sm text-muted-foreground">Type a file path or pick a sample to check it.</p>
            ) : (
              <div className="flex items-start gap-3">
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-[8px] ${
                    verdict === 'protected'
                      ? 'bg-[color-mix(in_srgb,var(--destructive)_14%,var(--paper))] text-destructive'
                      : verdict === 'never-lock'
                        ? 'bg-[color-mix(in_srgb,var(--info)_14%,var(--paper))] text-[var(--info)]'
                        : 'bg-secondary text-muted-foreground'
                  }`}
                >
                  {verdict === 'protected' ? (
                    <ShieldAlert className="size-5" aria-hidden />
                  ) : verdict === 'never-lock' ? (
                    <Lock className="size-5" aria-hidden />
                  ) : (
                    <FileText className="size-5" aria-hidden />
                  )}
                </span>
                <div className="min-w-0">
                  <p className={CAPS}>{verdict}</p>
                  <p className="mt-0.5 font-mono text-sm font-bold break-all">{normPath(shownPath)}</p>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
                    {verdict === 'protected' && protectedPattern ? (
                      <>
                        Matched protected pattern{' '}
                        <code className="rounded-[4px] bg-secondary px-1 py-0.5 font-mono text-[11px] font-bold text-foreground">
                          {protectedPattern}
                        </code>
                        . A teammate must approve this change before push.
                        {neverPattern ? (
                          <>
                            {' '}
                            It also matches never-lock pattern{' '}
                            <code className="rounded-[4px] bg-secondary px-1 py-0.5 font-mono text-[11px] font-bold text-foreground">
                              {neverPattern}
                            </code>
                            , but for review it counts as protected.
                          </>
                        ) : null}
                      </>
                    ) : verdict === 'never-lock' && neverPattern ? (
                      <>
                        Matched never-lock pattern{' '}
                        <code className="rounded-[4px] bg-secondary px-1 py-0.5 font-mono text-[11px] font-bold text-foreground">
                          {neverPattern}
                        </code>
                        . This file skips the review requirement.
                      </>
                    ) : (
                      'Neither list matched. Treat it as ordinary code.'
                    )}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <PatternList
            id="fake-never-lock"
            title="never-lock list"
            hint="Patterns that skip review. Defaults start with index.html, package files, *.css and *.lock."
            patterns={neverLock}
            draft={draftNever}
            onDraft={setDraftNever}
            onAdd={() => appendTo(neverLock, setNeverLock, draftNever, () => setDraftNever(''))}
            onRemove={(p) => removeFrom(neverLock, setNeverLock, p)}
          />
          <PatternList
            id="fake-protected"
            title="protected list"
            hint="Patterns that need a teammate's approval. A protected match always beats never-lock."
            patterns={protectedList}
            draft={draftProtected}
            onDraft={setDraftProtected}
            onAdd={() => appendTo(protectedList, setProtectedList, draftProtected, () => setDraftProtected(''))}
            onRemove={(p) => removeFrom(protectedList, setProtectedList, p)}
          />
        </div>

        <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
          Try adding <code className="rounded-[4px] bg-secondary px-1 py-0.5 font-mono font-bold text-foreground">package.json</code> to the
          protected list while checking package.json: it becomes protected and says it is on both lists. Everything on this page is fake and
          stays in your browser; press Reset in the top bar to start over.
        </p>
      </div>
    </div>
  )
}
