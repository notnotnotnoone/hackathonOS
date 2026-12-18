import { useMemo, useState } from 'react'
import { CornerDownRight, Folder, Search, TriangleAlert } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Box file ownership',
  blurb: 'Fake boxes own their folder by default. Type a path to see who owns it, when a declared glob wins and when two boxes tie.',
}

type FakeBox = {
  id: string
  title: string
  parent: string | null
  files: string[]
}

type OwnerCandidate = {
  box: string
  path: string
  via: 'declared' | 'folder'
  matched: string
}

type OwnerResult = {
  box: string | null
  path: string | null
  via: 'declared' | 'folder' | null
  matched: string | null
  tied: OwnerCandidate[]
}

// Fake map: folders come from the parent chain, files are the extra `hos files` globs.
const BOXES: FakeBox[] = [
  { id: 'voice', title: 'Voice', parent: null, files: [] },
  {
    id: 'waveform',
    title: 'Waveform',
    parent: 'voice',
    files: ['tests/waveform.test.js', 'shared/mic-types.ts', 'shared/audio/**', 'voice/legacy-waveform.js'],
  },
  { id: 'quiz', title: 'Quiz', parent: null, files: ['shared/theme.css', 'shared/quiz-schema.json'] },
  { id: 'screen', title: 'Screen', parent: null, files: ['shared/theme.css'] },
]

const SAMPLES = [
  { path: 'voice/waveform/mic.ts', label: 'deepest folder' },
  { path: 'voice/legacy-waveform.js', label: 'glob beats folder' },
  { path: 'shared/audio/fft.js', label: 'extra glob' },
  { path: 'shared/theme.css', label: 'tie' },
  { path: 'README.md', label: 'nobody' },
]

// ---- Tiny mirror of tools/globs.js so the fake-data page stays self-contained. ----
const BS = String.fromCharCode(92)
const slashes = (s: string) => s.split(BS).join('/')
const norm = (p: string) => slashes(p || '').replace(/^\.\//, '').replace(/^\/+/, '')

function toRegex(pattern: string): RegExp | null {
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

function matches(pattern: string, file: string) {
  const re = toRegex(pattern)
  return !!re && re.test(norm(file))
}

// ---- Mirror of tools/ownership.js ownerOf(map, file). ----
function slugify(v: string) {
  return (
    String(v ?? '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'box'
  )
}

function pathsFor(boxes: FakeBox[]) {
  const byId = new Map(boxes.map((b) => [b.id, b]))
  const cache = new Map<string, string>()
  const pathOf = (b: FakeBox, seen: Set<string>): string => {
    const cached = cache.get(b.id)
    if (cached) return cached
    if (seen.has(b.id)) return slugify(b.title)
    seen.add(b.id)
    const parent = b.parent ? byId.get(b.parent) : null
    const p = parent ? `${pathOf(parent, seen)}/${slugify(b.title)}` : slugify(b.title)
    cache.set(b.id, p)
    return p
  }
  return boxes.map((box) => ({ box, path: pathOf(box, new Set()) }))
}

function normalizeFile(file: string): string | null {
  const raw = String(file ?? '').trim().split(BS).join('/')
  if (!raw) return null
  const parts: string[] = []
  for (const seg of raw.split('/')) {
    if (!seg || seg === '.') continue
    if (seg === '..') return null
    parts.push(seg)
  }
  return parts.length ? parts.join('/') : null
}

function ownerOf(boxes: FakeBox[], file: string): OwnerResult {
  const none: OwnerResult = { box: null, path: null, via: null, matched: null, tied: [] }
  const f = normalizeFile(file)
  if (!f) return none
  const all = pathsFor(boxes)
  const declared: OwnerCandidate[] = []
  const folders: OwnerCandidate[] = []
  for (const { box, path: folder } of all) {
    const pattern = box.files.find((p) => matches(p, f))
    if (pattern !== undefined) {
      declared.push({ box: box.id, path: folder, via: 'declared', matched: pattern })
    }
    if (f.startsWith(folder + '/')) {
      folders.push({ box: box.id, path: folder, via: 'folder', matched: folder })
    }
  }
  if (declared.length) {
    if (declared.length === 1) return { ...declared[0], tied: [] }
    return { ...none, tied: declared }
  }
  if (!folders.length) return none
  const depth = (p: string) => p.split('/').length
  folders.sort((a, b) => depth(b.path) - depth(a.path) || b.path.length - a.path.length)
  const top = folders[0]
  const best = folders.filter((x) => depth(x.path) === depth(top.path) && x.path.length === top.path.length)
  if (best.length === 1) return { ...best[0], tied: [] }
  return { ...none, tied: best }
}

function titleOf(id: string) {
  return BOXES.find((b) => b.id === id)?.title ?? id
}

export default function Playground() {
  const [file, setFile] = useState('voice/waveform/mic.ts')
  const trimmed = file.trim()
  const owner = useMemo(() => ownerOf(BOXES, file), [file])
  const normalized = normalizeFile(file)
  const folders = useMemo(() => pathsFor(BOXES), [])
  const highlighted = useMemo(() => {
    if (owner.box) return new Set([owner.box])
    return new Set(owner.tied.map((t) => t.box))
  }, [owner])

  const status = !trimmed ? 'empty' : !normalized ? 'outside' : owner.box ? 'owned' : owner.tied.length > 1 ? 'tie' : 'nobody'
  const hosLine =
    status === 'outside'
      ? 'Nobody owns paths that leave the repo.'
      : owner.box
        ? owner.path
        : status === 'tie'
          ? `Tie: ${owner.tied.map((t) => t.path).join(' and ')}`
          : `Nobody owns ${normalized ?? trimmed}.`

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-[0.95fr_1.05fr]">
        <section className="material self-start rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake boxes</p>
          <h2 className="mt-1 font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">Who owns what</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Every box owns everything under its own folder with no declaring at all. Agents only run{' '}
            <code className="rounded-[5px] bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-bold">hos files</code> for
            extra paths that live somewhere else.
          </p>
          <ul className="mt-4 space-y-2.5">
            {folders.map(({ box, path }) => {
              const active = highlighted.has(box.id)
              return (
                <li
                  key={box.id}
                  className={`rounded-[8px] border bg-[var(--paper)] px-3 py-2.5 transition-colors ${
                    active ? 'border-[var(--spec-1)]' : 'border-border'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Folder className="size-3.5 shrink-0" style={{ color: active ? 'var(--spec-1)' : 'var(--ink-soft)' }} />
                    <span className="text-sm font-bold">{box.title}</span>
                    <span className="ml-auto rounded-[5px] bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-bold">
                      {path}/
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    folder default: owns everything under <span className="font-mono font-bold">{path}/</span>
                  </p>
                  {box.files.length > 0 ? (
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">
                      {box.files.map((pattern) => (
                        <li
                          key={pattern}
                          className={`rounded-[5px] border px-1.5 py-0.5 font-mono text-[10.5px] ${
                            owner.via === 'declared' && owner.box === box.id && owner.matched === pattern
                              ? 'border-[var(--spec-1)] font-bold text-foreground'
                              : 'border-border text-muted-foreground'
                          }`}
                        >
                          {pattern}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-muted-foreground italic">no extra globs</p>
                  )}
                </li>
              )
            })}
          </ul>
        </section>

        <section className="material flex min-w-0 flex-col gap-4 self-start rounded-[14px] p-5">
          <div>
            <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Type a file path</p>
            <label className="mt-2 flex items-center gap-2 rounded-[8px] border border-border bg-[var(--paper)] px-3">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input
                value={file}
                onChange={(e) => setFile(e.target.value)}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                placeholder="voice/waveform/mic.ts"
                aria-label="File path"
                className="min-h-11 w-full bg-transparent font-mono text-sm outline-none"
              />
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SAMPLES.map((sample) => (
                <button
                  key={sample.path}
                  type="button"
                  onClick={() => setFile(sample.path)}
                  className={`press min-h-9 rounded-[6px] border px-2.5 text-left font-mono text-[11px] font-bold ${
                    trimmed === sample.path ? 'border-foreground bg-foreground text-white' : 'border-border bg-[var(--paper)]'
                  }`}
                >
                  {sample.path} <span className="font-sans font-normal opacity-70">· {sample.label}</span>
                </button>
              ))}
            </div>
          </div>

          {status === 'owned' ? (
            <div className="rounded-[10px] border-2 border-[var(--spec-1)] bg-[var(--paper)] p-4">
              <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Owner</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-dot text-xl font-black tracking-[0.02em] uppercase">{titleOf(owner.box ?? '')}</span>
                <span className="font-mono text-xs font-bold text-[var(--spec-1)]">{owner.path}</span>
              </div>
              <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
                <CornerDownRight className="mt-0.5 size-3.5 shrink-0" />
                {owner.via === 'declared' ? (
                  <span>
                    Declared glob <span className="font-mono font-bold text-foreground">{owner.matched}</span> beats every
                    folder, so this box wins even if another box folder contains the file.
                  </span>
                ) : (
                  <span>
                    No declared glob matched, so the deepest folder wins:{' '}
                    <span className="font-mono font-bold text-foreground">{owner.path}/</span>.
                  </span>
                )}
              </p>
            </div>
          ) : status === 'tie' ? (
            <div className="rounded-[10px] border-2 border-[var(--spec-8)] bg-[var(--paper)] p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                <TriangleAlert className="size-3.5" style={{ color: 'var(--spec-8)' }} /> Tie
              </p>
              <p className="mt-1 text-sm font-bold">
                {owner.tied.length} boxes match <span className="font-mono">{normalized}</span> at the same priority.
              </p>
              <ul className="mt-2.5 space-y-1.5">
                {owner.tied.map((t) => (
                  <li key={t.box} className="flex flex-wrap items-center gap-2 rounded-[6px] border border-border px-2.5 py-1.5">
                    <span className="text-xs font-bold">{titleOf(t.box)}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">{t.path}</span>
                    <span className="ml-auto font-mono text-[11px] font-bold">
                      {t.via === 'declared' ? t.matched : `${t.path}/`}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Declared globs do not outrank each other, and boxes with the same folder path tie too. The team should
                narrow one glob or split the folder.
              </p>
            </div>
          ) : (
            <div className="rounded-[10px] border border-border bg-[var(--paper)] p-4">
              <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Owner</p>
              <p className="mt-1 text-sm font-bold">
                {status === 'empty'
                  ? 'Type a path to look it up.'
                  : status === 'outside'
                    ? 'That path leaves the repo, so nobody owns it.'
                    : 'Nobody owns this path.'}
              </p>
              {status === 'nobody' ? (
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  No box folder contains it and no box declares a glob that matches it. It may be shared root work, or
                  the team may want to run <span className="font-mono font-bold">hos files &lt;box&gt; &lt;glob&gt;</span>.
                </p>
              ) : null}
            </div>
          )}

          <div className="rounded-[8px] border border-border bg-foreground px-3 py-2.5 font-mono text-[11px] leading-relaxed text-[var(--paper)]">
            <div className="opacity-60">$ hos where {trimmed || 'path/to/file'}</div>
            <div className="mt-0.5 break-words whitespace-pre-wrap font-bold">{hosLine}</div>
          </div>
        </section>
      </div>
    </div>
  )
}
