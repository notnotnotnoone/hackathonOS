import { useReducer, useState, type CSSProperties, type FormEvent } from 'react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'hos minimal CLI',
  blurb: 'A fake terminal for hos init, claim, report, need, done and map-import: watch one-line outputs, map repairs and the offline outbox.',
}

type Status = 'ghost' | 'building' | 'solid'

type FakeBox = {
  id: string
  parent: string | null
  title: string
  note: string
  status: Status
  owner: string
  x: number
  y: number
  claimedAt?: string
  report?: { text: string; who: string; at: string }
}

type FakeNeed = { id: string; from: string; box: string | null; text: string }
type Queued = { cmd: 'report' | 'need' | 'done'; path?: string | null; text?: string; who: string }
type LogLine = { id: number; cmd: string; out: string; tone: 'ok' | 'err' | 'queued' }

type State = {
  boxes: FakeBox[]
  links: [string, string][]
  needs: FakeNeed[]
  outbox: Queued[]
  who: string
  agent: string
  online: boolean
  log: LogLine[]
  seq: number
}

type Action = { type: 'run'; raw: string } | { type: 'toggle-offline' }

const SEED_AGENT = 'Priya-k3f9'

const SEED_BOXES: FakeBox[] = [
  { id: 'b7f2', parent: null, title: 'Voice', note: 'Hold to talk, release to send.', status: 'solid', owner: '', x: 40, y: 60 },
  { id: 'c19a', parent: 'b7f2', title: 'Waveform', note: 'Live level bars while recording.', status: 'ghost', owner: '', x: 40, y: 190 },
  { id: 'e044', parent: null, title: 'Quiz', note: 'Turns the transcript into questions.', status: 'ghost', owner: '', x: 250, y: 60 },
  { id: 'a310', parent: null, title: 'Screen', note: 'Shows the question and listens again.', status: 'ghost', owner: '', x: 460, y: 60 },
]

const SEED: State = {
  boxes: SEED_BOXES,
  links: [['b7f2', 'e044']],
  needs: [],
  outbox: [],
  who: 'Priya',
  agent: SEED_AGENT,
  online: true,
  log: [{ id: 1, cmd: '', out: 'Fake terminal. Type a command or tap an example; nothing here touches the server or disk.', tone: 'ok' }],
  seq: 1,
}

const EXAMPLES = [
  { label: 'init', cmd: 'hos init http://192.168.1.5:4000/#a1b2c3d4 --who Priya' },
  { label: 'claim', cmd: 'hos claim voice/waveform' },
  { label: 'report', cmd: 'hos report voice/waveform "built the scrub bar"' },
  { label: 'need', cmd: 'hos need "Need transcript shape" --box voice/waveform' },
  { label: 'done', cmd: 'hos done voice/waveform' },
  { label: 'map-import (bad draft)', cmd: 'hos map-import map-draft.json' },
  { label: 'miss path', cmd: 'hos claim voice/wavform' },
]

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const STATUS_LABEL: Record<Status, string> = { ghost: 'ghost', building: 'building', solid: 'solid' }
const STATUS_COLOR: Record<Status, string> = {
  ghost: 'var(--ink-soft)',
  building: 'var(--spec-1)',
  solid: 'var(--spec-4)',
}

function slugify(value: string) {
  return (
    value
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
    if (cache.has(b.id)) return cache.get(b.id)!
    if (seen.has(b.id)) return slugify(b.title)
    seen.add(b.id)
    const parent = b.parent ? byId.get(b.parent) : undefined
    const p = parent ? `${pathOf(parent, seen)}/${slugify(b.title)}` : slugify(b.title)
    cache.set(b.id, p)
    return p
  }
  return boxes.map((box) => ({ box, path: pathOf(box, new Set()) }))
}

function distance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

type ResolvedBox = { box: FakeBox | null; path: string; error?: string }

function resolveBox(boxes: FakeBox[], ref: string): ResolvedBox {
  const input = ref.trim()
  if (!input) return { box: null, path: '', error: 'No box name given. Pass a box path like voice/waveform.' }
  const all = pathsFor(boxes)
  const byId = all.find((x) => x.box.id === input)
  if (byId) return { box: byId.box, path: byId.path }
  const normalized = input.replace(/^\/+|\/+$/g, '').toLowerCase()
  const byPath = all.find((x) => x.path.toLowerCase() === normalized)
  if (byPath) return { box: byPath.box, path: byPath.path }
  if (!all.length) return { box: null, path: '', error: `No box named ${input}. The map has no boxes yet.` }
  let best = all[0]
  let bestD = distance(normalized, best.path.toLowerCase())
  for (const cand of all.slice(1)) {
    const d = distance(normalized, cand.path.toLowerCase())
    if (d < bestD) {
      best = cand
      bestD = d
    }
  }
  return { box: null, path: '', error: `No box named ${input}. Did you mean ${best.path}?` }
}

function tokenize(input: string) {
  const out: string[] = []
  let cur = ''
  let quote: string | null = null
  for (const ch of input) {
    if (quote) {
      if (ch === quote) quote = null
      else cur += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (/\s/.test(ch)) {
      if (cur) {
        out.push(cur)
        cur = ''
      }
    } else {
      cur += ch
    }
  }
  if (cur) out.push(cur)
  return out
}

function cloneMap(state: State): State {
  return {
    ...state,
    boxes: state.boxes.map((b) => ({ ...b, report: b.report ? { ...b.report } : undefined })),
    links: state.links.map(([a, b]) => [a, b]),
    needs: state.needs.map((n) => ({ ...n })),
  }
}

function withLog(state: State, cmd: string, out: string, tone: LogLine['tone']): State {
  const seq = state.seq + 1
  return { ...state, seq, log: [...state.log.slice(-7), { id: seq, cmd, out, tone }] }
}

type MapOpResult = { ok: boolean; out: string; map: State }

function applyMapCommand(state: State, cmd: 'claim' | 'report' | 'need' | 'done', args: string[], who: string): MapOpResult {
  const map = cloneMap(state)
  if (cmd === 'claim') {
    const found = resolveBox(map.boxes, args[0] ?? '')
    if (!found.box) return { ok: false, out: found.error ?? 'No box named that.', map: state }
    if (found.box.owner) return { ok: false, out: `${found.path} is already claimed by ${found.box.owner}. Pick another box.`, map: state }
    found.box.owner = who
    found.box.status = 'building'
    found.box.claimedAt = 'just now'
    return { ok: true, out: `Claimed ${found.path} as ${who}.`, map }
  }
  if (cmd === 'report') {
    const found = resolveBox(map.boxes, args[0] ?? '')
    if (!found.box) return { ok: false, out: found.error ?? 'No box named that.', map: state }
    const text = args.slice(1).join(' ').trim()
    if (!text) return { ok: false, out: 'Missing report text. Run: hos report <box path> "<what you did>"', map: state }
    found.box.report = { text: text.slice(0, 500), who, at: 'just now' }
    return { ok: true, out: `Reported on ${found.path}: ${text}`, map }
  }
  if (cmd === 'need') {
    const rest = args.slice()
    let boxRef: string | null = null
    const idx = rest.indexOf('--box')
    if (idx >= 0) {
      boxRef = rest[idx + 1] ?? null
      rest.splice(idx, 2)
    }
    const text = rest.join(' ').trim()
    if (!text) return { ok: false, out: 'Usage: hos need "<what you need>" [--box <box path>]', map: state }
    let boxId: string | null = null
    let boxPath = ''
    if (boxRef) {
      const found = resolveBox(map.boxes, boxRef)
      if (!found.box) return { ok: false, out: found.error ?? 'No box named that.', map: state }
      boxId = found.box.id
      boxPath = found.path
    }
    map.seq += 1
    map.needs.push({ id: `n${map.seq}`, from: who, box: boxId, text: text.slice(0, 500) })
    return { ok: true, out: `Sent need${boxPath ? ` about ${boxPath}` : ''}: ${text}`, map }
  }
  const found = resolveBox(map.boxes, args[0] ?? '')
  if (!found.box) return { ok: false, out: found.error ?? 'No box named that.', map: state }
  map.seq += 1
  map.needs.push({ id: `n${map.seq}`, from: found.box.owner || who, box: found.box.id, text: `finished "${found.box.title}". Check it.` })
  return { ok: true, out: `Marked ${found.path} done. Added a check-it item to Needs attention.`, map }
}

function applyImport(state: State): State {
  const map = cloneMap(state)
  const uid = (base: string) => {
    let id = base
    let n = 2
    while (map.boxes.some((b) => b.id === id)) id = `${base}${n++}`
    return id
  }
  const maxX = map.boxes.reduce((m, b) => Math.max(m, b.x), 0)
  const baseX = maxX + 210
  const transcript = uid('imp-transcript')
  const quizClone = uid('imp-quiz-clone')
  const orphan = uid('imp-orphan')
  const wobbly = uid('imp-wobbly')
  const twin = uid('imp-twin')
  map.boxes.push(
    { id: transcript, parent: null, title: 'Transcript', note: 'turns speech into text', status: 'ghost', owner: '', x: baseX, y: 60 },
    { id: quizClone, parent: null, title: 'Quiz clone', note: '', status: 'building', owner: '', x: baseX + 210, y: 60 },
    { id: orphan, parent: null, title: 'Orphan', note: '', status: 'ghost', owner: '', x: baseX + 420, y: 60 },
    { id: wobbly, parent: null, title: 'Wobbly', note: '', status: 'ghost', owner: '', x: baseX + 630, y: 60 },
    { id: twin, parent: 'e044', title: 'Twin', note: '', status: 'ghost', owner: '', x: baseX + 840, y: 60 },
  )
  if (map.boxes.some((b) => b.id === 'c19a') && !map.links.some(([a, b]) => (a === 'c19a' && b === transcript) || (a === transcript && b === 'c19a'))) {
    map.links.push(['c19a', transcript])
  }
  if (map.boxes.some((b) => b.id === 'e044') && !map.links.some(([a, b]) => (a === 'e044' && b === wobbly) || (a === wobbly && b === 'e044'))) {
    map.links.push(['e044', wobbly])
  }
  return {
    ...map,
    seq: map.seq + 1,
    log: [
      ...state.log.slice(-7),
      {
        id: state.seq + 1,
        cmd: 'hos map-import map-draft.json',
        out:
          'Added 5 boxes, repaired 6: new id for \'Transcript\', new id for \'Quiz clone\' (duplicate id), status "lightspeed" -> ghost on \'Wobbly\', new id for \'Twin\' (duplicate id), cleared missing parent on \'Orphan\', dropped link "transcript" -> "nowhere".',
        tone: 'ok',
      },
    ],
  }
}

function queueOffline(state: State, entry: Queued, label: string, raw: string): State {
  const outbox = [...state.outbox, entry]
  const out = `Server unreachable; queued ${label} (${outbox.length} waiting in outbox). Next successful hos call sends it.`
  return withLog({ ...state, outbox }, raw, out, 'queued')
}

function reducer(state: State, action: Action): State {
  if (action.type === 'toggle-offline') {
    if (state.online) {
      return withLog({ ...state, online: false }, '', 'Offline mode on. report, need and done will queue in ~/.hos-outbox.jsonl; claim fails.', 'queued')
    }
    let map = cloneMap(state)
    let flushed = 0
    for (const entry of state.outbox) {
      const args = entry.cmd === 'need' ? [entry.text ?? ''] : entry.cmd === 'report' ? [entry.path ?? '', entry.text ?? ''] : [entry.path ?? '']
      if (entry.cmd === 'need' && entry.path) args.push('--box', entry.path)
      const res = applyMapCommand(map, entry.cmd, args, entry.who)
      if (res.ok) {
        map = res.map
        flushed += 1
      }
    }
    const next: State = { ...map, outbox: [], online: true, log: state.log }
    return withLog(next, '', `Online. Flushed ${flushed} queued command${flushed === 1 ? '' : 's'} into the fake map.`, 'ok')
  }

  const raw = action.raw.trim()
  if (!raw) return state
  const tokens = tokenize(raw)
  if (tokens[0]?.toLowerCase() === 'hos') tokens.shift()
  const cmd = (tokens.shift() ?? '').toLowerCase()
  const args = tokens
  const run = (out: string, tone: LogLine['tone'] = 'ok', next: State = state) => withLog(next, raw, out, tone)

  if (cmd === 'init') {
    const whoIdx = args.indexOf('--who')
    const who = whoIdx >= 0 && args[whoIdx + 1] ? args[whoIdx + 1] : state.who
    let link = ''
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--who') {
        i += 1
        continue
      }
      if (!args[i].startsWith('--')) {
        link = args[i]
        break
      }
    }
    if (!link) return run('Usage: hos init <team link> [--who Name]', 'err')
    let url = link
    try {
      const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(link) ? link : `http://${link}`)
      url = `${u.protocol}//${u.host}`
    } catch {
      return run(`That does not look like a team link: ${link}. Copy the link the server printed.`, 'err')
    }
    let agent = state.agent
    if (who !== state.who) {
      const hash = Array.from(who).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 1679616, 7)
      agent = `${who.replace(/\s+/g, '-')}-${hash.toString(36).padStart(4, '0').slice(0, 4)}`
    }
    return run(`Ready for ${who} at ${url}. Agent: ${agent} (saved in ~/.hos.json).`, 'ok', { ...state, who, agent })
  }

  if (cmd === 'claim') {
    const path = args[0] ?? ''
    if (!path) return run('Usage: hos claim <box path>', 'err')
    if (!state.online) return run(`Cannot claim ${path}: HackathonOS is unreachable. Claims need a live server so two agents cannot both take the same box.`, 'err')
    const res = applyMapCommand(state, 'claim', args, state.agent)
    return run(res.out, res.ok ? 'ok' : 'err', res.map)
  }

  if (cmd === 'report') {
    const path = args[0] ?? ''
    const text = args.slice(1).join(' ').trim()
    if (!path || !text) return run('Usage: hos report <box path> "<what you did>"', 'err')
    if (!state.online) {
      return queueOffline(state, { cmd: 'report', path, text, who: state.agent }, `report for ${path}`, raw)
    }
    const res = applyMapCommand(state, 'report', args, state.agent)
    return run(res.out, res.ok ? 'ok' : 'err', res.map)
  }

  if (cmd === 'need') {
    const boxIdx = args.indexOf('--box')
    const box = boxIdx >= 0 ? args[boxIdx + 1] : undefined
    if (!state.online) {
      const rest = args.slice()
      if (boxIdx >= 0) rest.splice(boxIdx, 2)
      const text = rest.join(' ').trim()
      if (!text) return run('Usage: hos need "<what you need>" [--box <box path>]', 'err')
      return queueOffline(state, { cmd: 'need', path: box ?? null, text, who: state.agent }, `need${box ? ` about ${box}` : ''}`, raw)
    }
    const res = applyMapCommand(state, 'need', args, state.agent)
    return run(res.out, res.ok ? 'ok' : 'err', res.map)
  }

  if (cmd === 'done') {
    const path = args[0] ?? ''
    if (!path) return run('Usage: hos done <box path>', 'err')
    if (!state.online) return queueOffline(state, { cmd: 'done', path, who: state.agent }, `done for ${path}`, raw)
    const res = applyMapCommand(state, 'done', args, state.agent)
    return run(res.out, res.ok ? 'ok' : 'err', res.map)
  }

  if (cmd === 'map-import') {
    if (!args[0]) return run('Usage: hos map-import <file>', 'err')
    if (!state.online) return run('Cannot reach HackathonOS at http://192.168.1.5:4000. map-import needs a live server.', 'err')
    return applyImport(state)
  }

  return run(`Unknown hos command "${cmd || raw}". Try: init, claim, report, need, done, map-import.`, 'err')
}

export default function Playground() {
  const [state, dispatch] = useReducer(reducer, SEED)
  const [input, setInput] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!input.trim()) return
    dispatch({ type: 'run', raw: input })
    setInput('')
  }

  const sorted = pathsFor(state.boxes).sort((a, b) => a.box.x - b.box.x || a.box.y - b.box.y)
  const boxTitle = (id: string | null) => (id ? state.boxes.find((b) => b.id === id)?.title ?? 'unknown' : 'general')

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake terminal · one short line per command</p>
        <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">hos minimal</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          The command agents run: init, claim, report, need, done and map-import. Everything below is fake — the map, the
          outbox and the terminal live only in this page. Flip Offline to watch reports queue and flush when you switch back.
        </p>

        <div className="mt-6 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
          <section className="material flex flex-col rounded-[14px] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Terminal</p>
                <h2 className="font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">Agent shell</h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-[5px] border border-border bg-secondary px-2 py-1 font-mono text-[11px] font-bold text-[var(--ink-soft)]">
                  Agent {state.agent}
                </span>
                <button
                  type="button"
                  aria-pressed={!state.online}
                  onClick={() => dispatch({ type: 'toggle-offline' })}
                  className={`press inline-flex min-h-10 items-center gap-2 rounded-[6px] border px-3 text-xs font-bold ${
                    state.online ? 'border-border bg-card text-foreground hover:bg-secondary' : 'border-transparent text-white'
                  }`}
                  style={state.online ? undefined : { backgroundColor: 'var(--spec-8)' }}
                >
                  <span aria-hidden className={`size-2 rounded-full ${state.online ? 'bg-[var(--spec-4)]' : 'bg-white'}`} />
                  {state.online ? 'Online · flip offline' : 'Offline · flip online'}
                </button>
              </div>
            </div>

            <div
              className="mt-3 h-[340px] overflow-y-auto rounded-[10px] border border-border p-3 font-mono text-[12px] leading-relaxed"
              style={{ backgroundColor: 'var(--ink)', color: 'var(--paper)' }}
              role="log"
              aria-live="polite"
              aria-label="Fake hos terminal output"
            >
              {state.log.map((entry) => (
                <div key={entry.id} className="mb-2 last:mb-0">
                  {entry.cmd && (
                    <div className="break-words">
                      <span style={{ color: 'var(--spec-3)' }}>hos&gt; </span>
                      <span>{entry.cmd}</span>
                    </div>
                  )}
                  <div
                    className="break-words pl-3"
                    style={{
                      color:
                        entry.tone === 'err'
                          ? 'var(--spec-8)'
                          : entry.tone === 'queued'
                            ? 'var(--spec-7)'
                            : 'var(--paper)',
                    }}
                  >
                    {entry.out}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={submit} className="mt-3 flex gap-2">
              <label htmlFor="hos-fake-input" className="sr-only">
                Type a hos command
              </label>
              <input
                id="hos-fake-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder='hos claim voice/waveform'
                autoComplete="off"
                spellCheck={false}
                className="min-h-11 flex-1 rounded-[6px] border border-border bg-card px-3 font-mono text-[12px] text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
              <button
                type="submit"
                className="press min-h-11 rounded-[6px] bg-foreground px-4 text-sm font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Run
              </button>
            </form>

            <div className="mt-3">
              <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Example commands</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EXAMPLES.map((example) => (
                  <button
                    key={example.label}
                    type="button"
                    onClick={() => dispatch({ type: 'run', raw: example.cmd })}
                    className="press min-h-9 rounded-[6px] border border-border bg-card px-2.5 font-mono text-[11px] font-bold text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {example.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <div className="grid content-start gap-4">
            <section className="material rounded-[14px] p-4 sm:p-5">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake map</p>
                  <h2 className="font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">
                    {state.boxes.length} boxes · {state.links.length} links
                  </h2>
                </div>
                <span className="font-mono text-[11px] font-bold text-[var(--ink-soft)]">{state.needs.length} needs</span>
              </div>

              <ul className="mt-3 grid list-none gap-2 sm:grid-cols-2">
                {sorted.map(({ box, path }) => (
                  <li
                    key={box.id}
                    className="rounded-[8px] border p-2.5"
                    style={{
                      borderStyle: box.status === 'ghost' ? 'dashed' : 'solid',
                      borderColor: box.status === 'solid' ? 'var(--ink)' : box.status === 'building' ? 'var(--spec-1)' : 'var(--plastic-edge)',
                      backgroundColor: box.status === 'building' ? 'color-mix(in srgb, var(--spec-1) 7%, var(--plastic))' : 'var(--plastic)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-bold">{box.title}</p>
                        <p className="truncate font-mono text-[10px] text-[var(--ink-soft)]">{path}</p>
                      </div>
                      <span
                        className="shrink-0 rounded-[4px] px-1.5 py-0.5 text-[10px] font-bold uppercase"
                        style={{ backgroundColor: STATUS_COLOR[box.status], color: box.status === 'solid' ? 'var(--ink)' : '#ffffff' }}
                      >
                        {STATUS_LABEL[box.status]}
                      </span>
                    </div>
                    {box.owner ? (
                      <p className="mt-1.5 truncate font-mono text-[10px] font-bold" style={{ color: 'var(--spec-1)' }}>
                        claimed by {box.owner}
                      </p>
                    ) : (
                      <p className="mt-1.5 font-mono text-[10px] text-[var(--ink-soft)]">unclaimed</p>
                    )}
                    {box.report && (
                      <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[var(--ink-soft)]">
                        <span className="font-bold text-foreground">report:</span> {box.report.text}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section className="material rounded-[14px] p-4 sm:p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Needs attention</p>
                  {state.needs.length === 0 ? (
                    <p className="mt-2 text-[12px] text-muted-foreground">Nothing waiting on the team.</p>
                  ) : (
                    <ul className="mt-2 list-none space-y-2">
                      {state.needs.slice(-4).map((n) => (
                        <li key={n.id} className="rounded-[6px] border border-border bg-card p-2 text-[11px] leading-snug">
                          <p>{n.text}</p>
                          <p className="mt-1 font-mono text-[10px] text-[var(--ink-soft)]">
                            {n.from} · {boxTitle(n.box)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Outbox · {state.outbox.length}</p>
                  {state.outbox.length === 0 ? (
                    <p className="mt-2 text-[12px] text-muted-foreground">Empty. Offline report, need and done wait here.</p>
                  ) : (
                    <ul className="mt-2 list-none space-y-1.5">
                      {state.outbox.map((q, i) => (
                        <li key={`${q.cmd}-${i}`} className="rounded-[6px] border border-border bg-secondary px-2 py-1.5 font-mono text-[10px] text-foreground">
                          {q.cmd} {q.path ?? ''} {q.text ? `"${q.text}"` : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
