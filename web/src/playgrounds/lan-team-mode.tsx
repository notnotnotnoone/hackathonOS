import { useState, type CSSProperties } from 'react'
import { Flag, Link2, Lock, Pencil, Plus, Trash2, UserCheck } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'LAN team mode',
  blurb: 'Three laptops share one fake map. Jeremy tries owner-only changes and they become calm needs-you requests on Owner’s pane, while allowed actions show everywhere.',
}

type Status = 'ghost' | 'building' | 'solid'

interface FakeBox {
  id: string
  parent: string | null
  title: string
  note: string
  status: Status
  owner: string
  by?: string
}

interface FakeNeed {
  id: string
  by: Person
  text: string
  box: string | null
}

interface FakeMap {
  revision: number
  open: boolean
  idea: string
  boxes: FakeBox[]
  links: [string, string][]
  needs: FakeNeed[]
}

const PEOPLE = {
  Owner: { initial: 'O', color: '#12263a', text: '#ffffff', role: 'Runs the server · owns the line', accent: 'var(--ink)' },
  Jeremy: { initial: 'J', color: '#1d5fd8', text: '#ffffff', role: 'Joins with the Jeremy link', accent: 'var(--spec-1)' },
  Gretzky: { initial: 'G', color: '#18c9a8', text: '#12263a', role: 'Joins with the Gretzky link', accent: 'var(--spec-4)' },
} as const
type Person = keyof typeof PEOPLE
const ORDER: Person[] = ['Owner', 'Jeremy', 'Gretzky']
const KEYS: Record<Person, string> = { Owner: '#f1a2c3d4', Jeremy: '#a1b2c3d4', Gretzky: '#9f8e7d6c' }

const INITIAL_MAP: FakeMap = {
  revision: 7,
  open: true,
  idea: 'Study app: you talk to it and it quizzes you back.',
  boxes: [
    { id: 'voice', parent: null, title: 'Voice', note: 'Hold to talk, release to send.', status: 'solid', owner: '' },
    { id: 'waveform', parent: 'voice', title: 'Waveform', note: 'Live level bars while the mic is open.', status: 'ghost', owner: '' },
    { id: 'recorder', parent: 'voice', title: 'Recorder', note: 'Keeps the last clip until it is sent.', status: 'solid', owner: '' },
    { id: 'quiz', parent: null, title: 'Quiz brain', note: 'Turns the transcript into the next question.', status: 'building', owner: 'Gretzky-agent-1', by: 'Gretzky' },
    { id: 'grading', parent: 'quiz', title: 'Grading', note: 'Checks your answer and explains the gap.', status: 'ghost', owner: '' },
    { id: 'screen', parent: null, title: 'Screen', note: 'Shows one question at a time.', status: 'ghost', owner: '' },
  ],
  links: [
    ['voice', 'quiz'],
    ['quiz', 'screen'],
  ],
  needs: [],
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const BTN =
  'press inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const BTN_DARK =
  'press inline-flex min-h-9 items-center gap-1.5 rounded-[6px] bg-foreground px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const BTN_TRY =
  'press inline-flex min-h-9 items-center justify-start gap-1.5 rounded-[6px] border border-dashed border-border bg-card px-2.5 py-1.5 text-left text-[11px] font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const CAPS = 'text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase'

let seq = 100
const nextId = () => `fake-${++seq}`

const STATUS: Record<Status, { label: string; mark: string }> = {
  ghost: { label: 'Planned', mark: 'border border-dashed border-muted-foreground' },
  building: { label: 'Being built', mark: 'bg-[var(--spec-1)]' },
  solid: { label: 'Built', mark: 'bg-success' },
}

function Avatar({ person, size = 28, online = false }: { person: Person; size?: number; online?: boolean }) {
  const p = PEOPLE[person]
  return (
    <span className="relative inline-grid shrink-0" style={{ width: size, height: size }} title={person}>
      <span
        aria-hidden
        className="grid size-full place-items-center rounded-full font-bold ring-2 ring-white"
        style={{ background: p.color, color: p.text, fontSize: Math.max(10, size * 0.42) }}
      >
        {p.initial}
      </span>
      {online && (
        <span
          aria-hidden
          className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-success ring-2 ring-white"
        />
      )}
    </span>
  )
}

function MiniBox({ box }: { box: FakeBox }) {
  const st = STATUS[box.status]
  const by = box.by as Person | undefined
  return (
    <div
      className={`flex items-start gap-2 rounded-[8px] border bg-card px-2.5 py-2 ${
        box.parent ? 'border-border' : 'border-border shadow-[0_2px_0_var(--plastic-edge)]'
      }`}
    >
      <span className={`mt-1.5 size-2 shrink-0 rounded-full ${st.mark}`} title={st.label} aria-label={st.label} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className={`truncate ${box.parent ? 'text-[11px] font-bold' : 'font-dot text-[15px] leading-none font-black tracking-[0.02em] uppercase'}`}>
            {box.title}
          </span>
          {box.owner && (
            <span className="ml-auto inline-flex max-w-[55%] items-center gap-1 rounded-full border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-medium">
              {by && <Avatar person={by} size={13} />}
              <span className="truncate" title={`Claimed by ${box.owner}${by ? ` (${by})` : ''}`}>
                {box.owner}
              </span>
            </span>
          )}
        </div>
        {!box.parent && <p className="mt-1 line-clamp-1 text-[11px] text-muted-foreground">{box.note}</p>}
      </div>
    </div>
  )
}

function MapPane({ map, titleOf }: { map: FakeMap; titleOf: (id: string) => string }) {
  const tops = map.boxes.filter((b) => !b.parent)
  const childrenOf = (id: string) => map.boxes.filter((b) => b.parent === id)
  return (
    <div className="mt-3 rounded-[10px] border border-border bg-[var(--paper)] p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className={CAPS}>Fake map · rev {map.revision}</span>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
            map.open ? 'border-[color-mix(in_srgb,var(--success)_40%,white)] text-[var(--success)]' : 'border-border text-muted-foreground'
          }`}
        >
          <span className={`size-1.5 rounded-full ${map.open ? 'bg-success' : 'bg-muted-foreground'}`} />
          {map.open ? 'Open' : 'Closed'}
        </span>
      </div>
      <ul className="mt-2 flex list-none flex-col gap-2">
        {tops.map((top) => (
          <li key={top.id}>
            <MiniBox box={top} />
            {childrenOf(top.id).length > 0 && (
              <ul className="mt-1.5 ml-4 flex list-none flex-col gap-1.5 border-l-2 border-border pl-2.5">
                {childrenOf(top.id).map((child) => (
                  <li key={child.id}>
                    <MiniBox box={child} />
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
        <Link2 className="size-3 shrink-0" aria-hidden />
        {map.links.length === 0 ? 'No links yet' : map.links.map(([a, b]) => `${titleOf(a)} ↔ ${titleOf(b)}`).join(' · ')}
      </p>
    </div>
  )
}

export default function Playground() {
  const [map, setMap] = useState<FakeMap>(() => JSON.parse(JSON.stringify(INITIAL_MAP)) as FakeMap)
  const [msg, setMsg] = useState<Record<Person, string>>({
    Owner: 'You own the top boxes, links and the slice. Requests from the team land on this pane.',
    Jeremy: 'Try an owner-only action, or one everyone is allowed to do.',
    Gretzky: 'Same map, same rules: add inside boxes, claim, edit notes, flag the owner.',
  })

  const titleOf = (id: string) => map.boxes.find((b) => b.id === id)?.title ?? 'a box'
  const say = (person: Person, message: string) => setMsg((prev) => ({ ...prev, [person]: message }))

  function pushNeed(person: Person, text: string, box: string | null = null, notice?: string) {
    setMap((m) => ({
      ...m,
      revision: m.revision + 1,
      needs: [...m.needs, { id: nextId(), by: person, text, box }],
    }))
    say(person, notice ?? 'Sent to Owner as a needs-you request. The map did not change.')
  }

  function addChild(person: Person, parentId: string, baseName: string, options: string[]) {
    const count = map.boxes.filter((b) => b.parent === parentId).length
    const title = options[count % options.length]
    setMap((m) => {
      if (m.boxes.some((b) => b.parent === parentId && b.title === title)) return m
      return {
        ...m,
        revision: m.revision + 1,
        boxes: [
          ...m.boxes,
          { id: nextId(), parent: parentId, title, note: `${baseName} added by ${person}.`, status: 'ghost', owner: '' },
        ],
      }
    })
    say(person, `Added “${title}” inside ${titleOf(parentId)}. It shows on all three panes right away.`)
  }

  function claimBox(person: Person, boxId: string, agent: string) {
    const box = map.boxes.find((b) => b.id === boxId)
    if (!box) return
    if (!map.open) {
      say(person, 'The map is closed. Ask Owner to open it, then claim again.')
      return
    }
    if (box.owner && box.by !== person) {
      say(person, `${box.title} is already claimed by ${box.owner}. Pick another box.`)
      return
    }
    if (box.owner) {
      setMap((m) => ({
        ...m,
        revision: m.revision + 1,
        boxes: m.boxes.map((b) => (b.id === boxId ? { ...b, owner: '', by: undefined, status: 'ghost' } : b)),
      }))
      say(person, `Released ${box.title}. It is free for someone else to claim.`)
      return
    }
    setMap((m) => ({
      ...m,
      revision: m.revision + 1,
      boxes: m.boxes.map((b) =>
        b.id === boxId ? { ...b, owner: agent, by: person, status: 'building' } : b,
      ),
    }))
    say(person, `Claimed ${box.title} as ${agent}. The server records you (${person}) as the person behind it.`)
  }

  function editNote(person: Person, boxId: string) {
    const box = map.boxes.find((b) => b.id === boxId)
    if (!box) return
    setMap((m) => ({
      ...m,
      revision: m.revision + 1,
      boxes: m.boxes.map((b) =>
        b.id === boxId ? { ...b, note: `${b.note.replace(/ \(edited by \w+\)$/, '')} (edited by ${person})` } : b,
      ),
    }))
    say(person, `Edited the note on ${box.title}. Notes, state and position are open to everyone.`)
  }

  function ownerAddTop() {
    const options = ['Ideas', 'Saved progress', 'Timer']
    const title = options.find((t) => !map.boxes.some((b) => !b.parent && b.title === t)) ?? `Section ${map.boxes.filter((b) => !b.parent).length + 1}`
    setMap((m) => ({
      ...m,
      revision: m.revision + 1,
      boxes: [...m.boxes, { id: nextId(), parent: null, title, note: 'Top-level box added by Owner.', status: 'ghost', owner: '' }],
    }))
    say('Owner', `Added top-level box “${title}”. Only Owner can do this; teammates can add inside it.`)
  }

  function ownerRenameTop() {
    const top = map.boxes.find((b) => !b.parent)
    if (!top) return
    const next = top.title === 'Speech' ? 'Voice' : 'Speech'
    setMap((m) => ({
      ...m,
      revision: m.revision + 1,
      boxes: m.boxes.map((b) => (b.id === top.id ? { ...b, title: next } : b)),
    }))
    say('Owner', `Renamed “${top.title}” to “${next}”. A teammate’s try would wait here as a request.`)
  }

  function ownerLink() {
    const has = map.links.some(([a, b]) => (a === 'voice' && b === 'screen') || (a === 'screen' && b === 'voice'))
    setMap((m) => ({
      ...m,
      revision: m.revision + 1,
      links: has ? m.links.filter(([a, b]) => !((a === 'voice' && b === 'screen') || (a === 'screen' && b === 'voice'))) : [...m.links, ['voice', 'screen']],
    }))
    say('Owner', has ? 'Removed the link between Voice and Screen.' : 'Linked Voice and Screen. Any link change is Owner-only.')
  }

  function ownerToggleOpen() {
    setMap((m) => ({ ...m, revision: m.revision + 1, open: !m.open }))
    say('Owner', map.open ? 'Closed the map. Teammates can still edit and flag, but claims wait until it is open.' : 'Opened the map so teammates can claim boxes.')
  }

  function dismissNeed(id: string) {
    setMap((m) => ({ ...m, revision: m.revision + 1, needs: m.needs.filter((n) => n.id !== id) }))
    say('Owner', 'Dismissed a needs-you request.')
  }

  const waveform = map.boxes.find((b) => b.id === 'waveform')
  const screen = map.boxes.find((b) => b.id === 'screen')

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={CAPS}>Fake data · three laptops, one shared map</p>
            <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">
              Three links, one map
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Each pane is one person’s laptop looking at the same in-memory map. The key in the link decides who you are: Owner controls
              are hidden for Jeremy and Gretzky, and owner-only attempts become calm requests in Owner’s needs-you list.
            </p>
          </div>
          <div className="material flex shrink-0 items-center gap-3 rounded-full py-2 pr-4 pl-2.5">
            <span className="flex -space-x-2">
              {ORDER.map((p) => (
                <Avatar key={p} person={p} size={30} online />
              ))}
            </span>
            <span className="text-[11px] font-bold text-muted-foreground">3 laptops connected</span>
          </div>
        </div>

        <div className="mt-7 grid gap-4 lg:grid-cols-3">
          {ORDER.map((person) => {
            const p = PEOPLE[person]
            const isOwner = person === 'Owner'
            return (
              <section
                key={person}
                aria-label={`${person}’s laptop`}
                className="material flex flex-col rounded-[14px] border-t-[4px] p-3.5"
                style={{ borderTopColor: p.accent }}
              >
                <header className="flex items-center gap-2.5">
                  <Avatar person={person} size={36} online />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="font-dot text-xl leading-none font-black tracking-[0.02em] uppercase">{person}</h2>
                      {isOwner && (
                        <span className="rounded-full bg-foreground px-2 py-0.5 text-[10px] font-bold text-white">Owner</span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">{p.role}</p>
                  </div>
                  <span
                    className="ml-auto shrink-0 rounded-[5px] border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--ink-soft)]"
                    title={`Fake team link for ${person}`}
                  >
                    {KEYS[person]}
                  </span>
                </header>

                <MapPane map={map} titleOf={titleOf} />

                {isOwner ? (
                  <>
                    <div className="mt-3 rounded-[10px] border border-border bg-card p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-dot text-base leading-none font-black tracking-[0.02em] uppercase">Needs you</h3>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            map.needs.length ? 'border-[var(--warning)] bg-[color-mix(in_srgb,var(--warning)_16%,var(--plastic))]' : 'border-border text-muted-foreground'
                          }`}
                        >
                          <span className={`size-1.5 rounded-full ${map.needs.length ? 'bg-[var(--spec-8)]' : 'bg-muted-foreground'}`} />
                          {map.needs.length}
                        </span>
                      </div>
                      {map.needs.length === 0 ? (
                        <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                          Nothing waiting. Jeremy’s owner-only tries land here without changing the map.
                        </p>
                      ) : (
                        <ul aria-live="polite" className="mt-2 flex list-none flex-col gap-1.5">
                          {map.needs.map((n) => (
                            <li key={n.id} className="rounded-[8px] border border-border p-2 text-[11px] leading-relaxed">
                              <p className="flex items-start gap-2">
                                <Avatar person={n.by} size={18} />
                                <span>{n.text}</span>
                              </p>
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                <button type="button" className={BTN} onClick={() => dismissNeed(n.id)} title="Only Owner resolves requests">
                                  Dismiss
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <p className={`${CAPS} mt-3`}>Owner controls</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <button type="button" className={BTN_DARK} onClick={ownerAddTop}>
                        <Plus className="size-3.5" aria-hidden /> Add top-level box
                      </button>
                      <button type="button" className={BTN} onClick={ownerRenameTop}>
                        <Pencil className="size-3.5" aria-hidden /> Rename top-level
                      </button>
                      <button type="button" className={BTN} onClick={ownerLink}>
                        <Link2 className="size-3.5" aria-hidden /> Link Voice ↔ Screen
                      </button>
                      <button type="button" className={BTN} onClick={ownerToggleOpen}>
                        {map.open ? 'Close map' : 'Open map'}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p
                      className="mt-3 inline-flex cursor-help items-center gap-1.5 text-[11px] text-muted-foreground"
                      title={`Owner-only controls are hidden on ${person}’s page. An agent or stale page can still try; the server answers with a calm request.`}
                    >
                      <Lock className="size-3.5 shrink-0" aria-hidden />
                      Owner-only controls hidden
                    </p>

                    {person === 'Jeremy' ? (
                      <>
                        <p className={`${CAPS} mt-3`}>Try an owner-only action (as Jeremy)</p>
                        <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                          <button
                            type="button"
                            className={BTN_TRY}
                            onClick={() => pushNeed('Jeremy', 'Jeremy asked to rename "Voice" to "Speech"', 'voice')}
                          >
                            <Pencil className="size-3.5 shrink-0" aria-hidden /> Rename top-level box
                          </button>
                          <button
                            type="button"
                            className={BTN_TRY}
                            onClick={() => pushNeed('Jeremy', 'Jeremy asked to delete "Screen"', 'screen')}
                          >
                            <Trash2 className="size-3.5 shrink-0" aria-hidden /> Delete top-level box
                          </button>
                          <button
                            type="button"
                            className={BTN_TRY}
                            onClick={() => pushNeed('Jeremy', 'Jeremy asked to link "Voice" and "Screen"', 'voice')}
                          >
                            <Link2 className="size-3.5 shrink-0" aria-hidden /> Link two boxes
                          </button>
                          <button
                            type="button"
                            className={BTN_TRY}
                            onClick={() => pushNeed('Jeremy', 'Jeremy asked to add top-level box "Saved progress"', null)}
                          >
                            <Plus className="size-3.5 shrink-0" aria-hidden /> Import a top-level box
                          </button>
                          <button
                            type="button"
                            className={BTN_TRY}
                            onClick={() =>
                              pushNeed('Jeremy', `Jeremy asked to ${map.open ? 'close' : 'open'} the map`, null)
                            }
                          >
                            {map.open ? 'Close the map' : 'Open the map'}
                          </button>
                        </div>

                        <p className={`${CAPS} mt-3`}>Allowed for everyone (as Jeremy)</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <button type="button" className={BTN_DARK} onClick={() => addChild('Jeremy', 'voice', 'Child box', ['Mic boost', 'Noise gate', 'Hotkey'])}>
                            <Plus className="size-3.5" aria-hidden /> Add inside Voice
                          </button>
                          <button
                            type="button"
                            className={BTN}
                            onClick={() => claimBox('Jeremy', 'waveform', 'Jeremy-agent-1')}
                          >
                            <UserCheck className="size-3.5" aria-hidden />
                            {waveform?.owner === '' ? 'Claim Waveform' : waveform?.by === 'Jeremy' ? 'Release Waveform' : 'Waveform is taken'}
                          </button>
                          <button type="button" className={BTN} onClick={() => editNote('Jeremy', 'voice')}>
                            <Pencil className="size-3.5" aria-hidden /> Edit Voice note
                          </button>
                          <button
                            type="button"
                            className={BTN}
                            onClick={() =>
                              pushNeed('Jeremy', 'Jeremy flagged Quiz brain: “Is the transcript shape settled?”', 'quiz', 'Added a flag to Needs you. The map is unchanged.')
                            }
                          >
                            <Flag className="size-3.5" aria-hidden /> Flag Owner
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className={`${CAPS} mt-3`}>Allowed for everyone (as Gretzky)</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <button type="button" className={BTN_DARK} onClick={() => addChild('Gretzky', 'quiz', 'Child box', ['Question picker', 'Timer'])}>
                            <Plus className="size-3.5" aria-hidden /> Add inside Quiz brain
                          </button>
                          <button type="button" className={BTN} onClick={() => claimBox('Gretzky', 'screen', 'Gretzky-agent-1')}>
                            <UserCheck className="size-3.5" aria-hidden />
                            {screen?.owner === '' ? 'Claim Screen' : screen?.by === 'Gretzky' ? 'Release Screen' : 'Screen is taken'}
                          </button>
                          <button type="button" className={BTN} onClick={() => editNote('Gretzky', 'screen')}>
                            <Pencil className="size-3.5" aria-hidden /> Edit Screen note
                          </button>
                          <button
                            type="button"
                            className={BTN}
                            onClick={() =>
                              pushNeed('Gretzky', 'Gretzky flagged Grading: “Which answer format should it expect?”', 'grading', 'Added a flag to Needs you. The map is unchanged.')
                            }
                          >
                            <Flag className="size-3.5" aria-hidden /> Flag Owner
                          </button>
                        </div>
                      </>
                    )}
                  </>
                )}

                <p
                  role="status"
                  aria-live="polite"
                  className="mt-3 min-h-[3.25rem] rounded-[8px] bg-secondary px-2.5 py-2 text-[11px] leading-relaxed text-foreground"
                >
                  {msg[person]}
                </p>
              </section>
            )
          })}
        </div>

        <p className="mt-5 text-[11px] leading-relaxed text-muted-foreground">
          Fake data only: this preview never calls the server or saves anything. In the real app the server checks the key on every change,
          stores requests in the same map history, and pushes the updated map to every page.
        </p>
      </div>
    </div>
  )
}
