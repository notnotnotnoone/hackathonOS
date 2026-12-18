import { useState, type CSSProperties, type FormEvent } from 'react'
import { ArrowRight, Check, Flag, Link2, Pencil, Plus, RefreshCw, UserCheck } from 'lucide-react'
import type { PersonInfo } from '@/map/api'
import { cleanName, MAX_NAME, personOf } from '@/map/person'
import { WhoHere } from '@/map/PeopleUI'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'LAN team mode',
  blurb:
    'Everyone joins with a name and gets the same rights: no special role, the same buttons for everyone, one shared Needs attention list, and a live Who’s here strip with one QR share link.',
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
  by: string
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

interface Person {
  id: string
  name: string
}

const INITIAL_PERSONS: Person[] = [
  { id: 'p1', name: 'Sam' },
  { id: 'p2', name: 'Priya' },
  { id: 'p3', name: 'Lee' },
]

const INITIAL_MESSAGES: Record<string, string> = {
  p1: 'You joined by name. Your colour comes from your name. Same rights as everyone on this map.',
  p2: 'Same rights for everyone. Add a top-level box, rename, link, claim or resolve anything.',
  p3: 'The whole team sees the same map and the same Needs attention list.',
}

const INITIAL_MAP: FakeMap = {
  revision: 7,
  open: true,
  idea: 'Study app: you talk to it and it quizzes you back.',
  boxes: [
    { id: 'voice', parent: null, title: 'Voice', note: 'Hold to talk, release to send.', status: 'solid', owner: '' },
    { id: 'waveform', parent: 'voice', title: 'Waveform', note: 'Live level bars while the mic is open.', status: 'ghost', owner: '' },
    { id: 'recorder', parent: 'voice', title: 'Recorder', note: 'Keeps the last clip until it is sent.', status: 'solid', owner: '' },
    { id: 'quiz', parent: null, title: 'Quiz brain', note: 'Turns the transcript into the next question.', status: 'building', owner: 'Lee-agent-1', by: 'Lee' },
    { id: 'grading', parent: 'quiz', title: 'Grading', note: 'Checks your answer and explains the gap.', status: 'ghost', owner: '' },
    { id: 'screen', parent: null, title: 'Screen', note: 'Shows one question at a time.', status: 'ghost', owner: '' },
  ],
  links: [
    ['voice', 'quiz'],
    ['quiz', 'screen'],
  ],
  needs: [
    { id: 'need-seed', by: 'Priya', text: 'Need to settle the transcript shape going into quiz brain. OK?', box: 'quiz' },
  ],
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const BTN =
  'press inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40'
const BTN_DARK =
  'press inline-flex min-h-9 items-center gap-1.5 rounded-[6px] bg-foreground px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40'
const CAPS = 'text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase'

let seq = 100
const nextId = () => `fake-${++seq}`

const STATUS: Record<Status, { label: string; mark: string }> = {
  ghost: { label: 'Planned', mark: 'border border-dashed border-muted-foreground' },
  building: { label: 'Being built', mark: 'bg-[var(--spec-1)]' },
  solid: { label: 'Built', mark: 'bg-success' },
}

function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  const p = personOf(name)
  return (
    <span
      className="relative inline-grid shrink-0 place-items-center rounded-full font-bold ring-2 ring-white"
      style={{ width: size, height: size, background: p.color, color: p.text, fontSize: Math.max(10, size * 0.42) }}
      title={name}
      aria-hidden
    >
      {p.initial || '?'}
    </span>
  )
}

function MiniBox({ box }: { box: FakeBox }) {
  const st = STATUS[box.status]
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
              {box.by && <Avatar name={box.by} size={13} />}
              <span className="truncate" title={`Claimed by ${box.owner}${box.by ? ` (${box.by})` : ''}`}>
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
  const [persons, setPersons] = useState<Person[]>(INITIAL_PERSONS)
  const [messages, setMessages] = useState<Record<string, string>>(INITIAL_MESSAGES)
  const [joinName, setJoinName] = useState('')

  const titleOf = (id: string) => map.boxes.find((b) => b.id === id)?.title ?? 'a box'
  const say = (personId: string, message: string) => setMessages((prev) => ({ ...prev, [personId]: message }))
  const sayAll = (message: string) => {
    setMessages((prev) => {
      const next: Record<string, string> = { ...prev }
      for (const id of Object.keys(next)) next[id] = message
      return next
    })
  }

  const people: PersonInfo[] = persons.map((p) => ({
    name: p.name,
    online: true,
    devices: 1,
    lastSeen: null,
    claimed: map.boxes.filter((b) => b.by === p.name).length,
  }))

  function renamePerson(oldName: string, raw: string) {
    const next = cleanName(raw)
    if (!next || next === oldName) return
    if (persons.some((p) => p.name.toLowerCase() === next.toLowerCase() && p.name !== oldName)) return
    setPersons((list) => list.map((p) => (p.name === oldName ? { ...p, name: next } : p)))
    setMap((m) => ({
      ...m,
      boxes: m.boxes.map((b) =>
        b.by === oldName
          ? { ...b, by: next, owner: b.owner.startsWith(`${oldName}-`) ? `${next}${b.owner.slice(oldName.length)}` : b.owner }
          : b,
      ),
      needs: m.needs.map((n) => (n.by === oldName ? { ...n, by: next } : n)),
    }))
    sayAll(`Renamed ${oldName} to ${next}. Their colour and initials changed because they come from the name.`)
  }

  function join(e: FormEvent) {
    e.preventDefault()
    const name = cleanName(joinName)
    if (!name) return
    if (persons.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      setJoinName('')
      return
    }
    const id = nextId()
    setPersons((list) => [...list, { id, name }])
    setMessages((prev) => ({ ...prev, [id]: `Joined as ${name}. Same rights as everyone — no approvals needed.` }))
    setJoinName('')
  }

  function addBox(personName: string, parentId: string | null, options: string[]) {
    const count = parentId ? map.boxes.filter((b) => b.parent === parentId).length : map.boxes.filter((b) => !b.parent).length
    const title =
      options.find((t) => !map.boxes.some((b) => b.parent === parentId && b.title === t)) ?? `Box ${count + 1}`
    setMap((m) => ({
      ...m,
      revision: m.revision + 1,
      boxes: [...m.boxes, { id: nextId(), parent: parentId, title, note: `Added by ${personName}.`, status: 'ghost', owner: '' }],
    }))
    sayAll(`${personName} added “${title}”${parentId ? ` inside ${titleOf(parentId)}` : ' at the top level'}. Everyone can do this.`)
  }

  function claimBox(personName: string, boxId: string, agent: string) {
    const box = map.boxes.find((b) => b.id === boxId)
    if (!box) return
    if (!map.open) {
      sayAll(`${personName}: the map is closed. Anyone can open it again from their own top bar.`)
      return
    }
    if (box.owner && box.by !== personName) {
      sayAll(`${box.title} is already claimed by ${box.by ?? box.owner}. Anyone can release it first if it is stale.`)
      return
    }
    if (box.owner) {
      setMap((m) => ({
        ...m,
        revision: m.revision + 1,
        boxes: m.boxes.map((b) => (b.id === boxId ? { ...b, owner: '', by: undefined, status: 'ghost' } : b)),
      }))
      sayAll(`${personName} released ${box.title}. It is free for anyone to claim.`)
      return
    }
    setMap((m) => ({
      ...m,
      revision: m.revision + 1,
      boxes: m.boxes.map((b) => (b.id === boxId ? { ...b, owner: agent, by: personName, status: 'building' } : b)),
    }))
    sayAll(`${personName} claimed ${box.title} as ${agent}. The server records the person by name.`)
  }

  function editNote(personName: string, boxId: string) {
    const box = map.boxes.find((b) => b.id === boxId)
    if (!box) return
    setMap((m) => ({
      ...m,
      revision: m.revision + 1,
      boxes: m.boxes.map((b) =>
        b.id === boxId ? { ...b, note: `${b.note.replace(/ \(edited by [^)]+\)$/, '')} (edited by ${personName})` } : b,
      ),
    }))
    sayAll(`${personName} edited the note on ${box.title}. Notes, state and position are open to everyone.`)
  }

  function renameTop(personName: string) {
    const top = map.boxes.find((b) => !b.parent)
    if (!top) return
    const next = top.title === 'Speech' ? 'Voice' : 'Speech'
    setMap((m) => ({
      ...m,
      revision: m.revision + 1,
      boxes: m.boxes.map((b) => (b.id === top.id ? { ...b, title: next } : b)),
    }))
    sayAll(`${personName} renamed “${top.title}” to “${next}”. Top-level boxes are open to everyone now.`)
  }

  function toggleLink(personName: string) {
    const has = map.links.some(([a, b]) => (a === 'voice' && b === 'screen') || (a === 'screen' && b === 'voice'))
    setMap((m) => ({
      ...m,
      revision: m.revision + 1,
      links: has
        ? m.links.filter(([a, b]) => !((a === 'voice' && b === 'screen') || (a === 'screen' && b === 'voice')))
        : [...m.links, ['voice', 'screen']],
    }))
    sayAll(has ? `${personName} removed the link between Voice and Screen.` : `${personName} linked Voice and Screen. Anyone can change links.`)
  }

  function toggleOpen(personName: string) {
    setMap((m) => ({ ...m, revision: m.revision + 1, open: !m.open }))
    sayAll(
      map.open
        ? `${personName} closed the map so claims pause. Anyone can open it again.`
        : `${personName} opened the map so claims are live.`,
    )
  }

  function flagNeed(personName: string, boxId: string, text: string) {
    setMap((m) => ({ ...m, revision: m.revision + 1, needs: [...m.needs, { id: nextId(), by: personName, text, box: boxId }] }))
    sayAll(`${personName} added a flag. It appears in Needs attention on every laptop, and anyone can resolve it.`)
  }

  function resolveNeed(personId: string, needId: string, built: boolean) {
    const personName = persons.find((p) => p.id === personId)?.name ?? 'Someone'
    const need = map.needs.find((n) => n.id === needId)
    if (!need) return
    setMap((m) => ({
      ...m,
      revision: m.revision + 1,
      needs: m.needs.filter((n) => n.id !== needId),
      boxes: built && need.box ? m.boxes.map((b) => (b.id === need.box ? { ...b, status: 'solid' } : b)) : m.boxes,
    }))
    sayAll(`${personName} ${built ? 'marked the box built and resolved' : 'dismissed'} “${need.text}”.`)
    say(personId, `You resolved a Needs attention item. Everyone has the same rights.`)
  }

  const waveform = map.boxes.find((b) => b.id === 'waveform')
  const preview = personOf(cleanName(joinName) || '?')
  const selfName = persons[0]?.name ?? ''

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={CAPS}>Fake data · equal rights, any team size</p>
            <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">
              Join by name, same rights
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Each pane is one person who typed a name on first open. Their colour comes from the name. There is no special role and no
              approvals: every pane has the same buttons, sees the same shared Needs attention list, and anyone can resolve any item.
            </p>
          </div>
          <div className="material flex shrink-0 flex-wrap items-center gap-3 rounded-[10px] px-2.5 py-2">
            <WhoHere
              who={selfName}
              people={people}
              onRename={(next) => {
                if (selfName) renamePerson(selfName, next)
              }}
            />
            <span className="text-[11px] font-bold text-muted-foreground">{people.length} people connected</span>
          </div>
        </div>

        <form
          onSubmit={join}
          className="material mt-5 flex flex-wrap items-end gap-2.5 rounded-[14px] p-3.5"
          aria-label="Join by name"
        >
          <div className="min-w-0 flex-1 basis-52">
            <label htmlFor="playground-join-name" className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase">
              Join with a name
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold ring-2 ring-white"
                style={{ background: preview.color, color: preview.text }}
              >
                {preview.initial || '?'}
              </span>
              <input
                id="playground-join-name"
                name="join-name"
                maxLength={MAX_NAME}
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                placeholder="e.g. Alex"
                className="min-h-10 min-w-0 flex-1 rounded-[6px] border border-border bg-card px-3 text-xs select-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
            </div>
          </div>
          <button type="submit" className={BTN_DARK} disabled={!cleanName(joinName)}>
            <ArrowRight className="size-3.5" aria-hidden /> Join
          </button>
          <p className="max-w-xs text-[11px] leading-relaxed text-muted-foreground">
            Adds a new pane with the same rights. Rename yourself from the Who’s here dialog.
          </p>
        </form>

        <section aria-label="Shared Needs attention list" className="material mt-4 rounded-[14px] p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-dot text-xl leading-none font-black tracking-[0.02em] uppercase">Needs attention</h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                map.needs.length ? 'border-[var(--warning)] bg-[color-mix(in_srgb,var(--warning)_16%,var(--plastic))]' : 'border-border text-muted-foreground'
              }`}
            >
              <span className={`size-1.5 rounded-full ${map.needs.length ? 'bg-[var(--spec-8)]' : 'bg-muted-foreground'}`} />
              {map.needs.length}
            </span>
            <span className="text-[11px] text-muted-foreground">The whole team’s list. Anyone can mark built or dismiss any item.</span>
          </div>
          {map.needs.length === 0 ? (
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              Nothing waiting. Flag a box from any pane and it appears here on every laptop.
            </p>
          ) : (
            <ul aria-live="polite" className="mt-2 flex list-none flex-col gap-1.5">
              {map.needs.map((n) => (
                <li key={n.id} className="flex flex-wrap items-center gap-2 rounded-[8px] border border-border p-2 text-[11px] leading-relaxed">
                  <Avatar name={n.by} size={18} />
                  <span className="min-w-0 flex-1">
                    <b>{n.by}</b>: {n.text}
                    {n.box && <span className="text-muted-foreground"> · {titleOf(n.box)}</span>}
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    <button type="button" className={BTN} onClick={() => resolveNeed(persons[0]?.id ?? '', n.id, true)}>
                      <Check className="size-3.5" aria-hidden /> Mark built
                    </button>
                    <button type="button" className={BTN} onClick={() => resolveNeed(persons[0]?.id ?? '', n.id, false)}>
                      Dismiss
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          {persons.map((person, i) => {
            const p = personOf(person.name)
            const nextTop = ['Ideas', 'Saved progress', 'Timer'].find(
              (t) => !map.boxes.some((b) => !b.parent && b.title === t),
            ) ?? `Section ${map.boxes.filter((b) => !b.parent).length + 1}`
            return (
              <section
                key={person.id}
                aria-label={`${person.name}’s laptop`}
                className="material flex flex-col rounded-[14px] border-t-[4px] p-3.5"
                style={{ borderTopColor: p.color }}
              >
                <header className="flex items-center gap-2.5">
                  <Avatar name={person.name} size={36} />
                  <div className="min-w-0">
                    <h2 className="truncate font-dot text-xl leading-none font-black tracking-[0.02em] uppercase">{person.name}</h2>
                    <p className="mt-1 text-[11px] text-muted-foreground">Joined by name · colour from name</p>
                  </div>
                  <span className="ml-auto shrink-0 rounded-[5px] border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--ink-soft)]">
                    same rights
                  </span>
                </header>

                <MapPane map={map} titleOf={titleOf} />

                <p className={`${CAPS} mt-3`}>Everyone can do this (as {person.name})</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <button type="button" className={BTN_DARK} onClick={() => addBox(person.name, null, [nextTop])}>
                    <Plus className="size-3.5" aria-hidden /> Add top-level box
                  </button>
                  <button type="button" className={BTN} onClick={() => renameTop(person.name)}>
                    <Pencil className="size-3.5" aria-hidden /> Rename top-level
                  </button>
                  <button type="button" className={BTN} onClick={() => toggleLink(person.name)}>
                    <Link2 className="size-3.5" aria-hidden /> Link Voice ↔ Screen
                  </button>
                  <button type="button" className={BTN} onClick={() => toggleOpen(person.name)}>
                    <RefreshCw className="size-3.5" aria-hidden /> {map.open ? 'Close map' : 'Open map'}
                  </button>
                  <button type="button" className={BTN} onClick={() => addBox(person.name, 'voice', ['Mic boost', 'Noise gate', 'Hotkey'])}>
                    <Plus className="size-3.5" aria-hidden /> Add inside Voice
                  </button>
                  <button type="button" className={BTN} onClick={() => claimBox(person.name, 'waveform', `${person.name}-agent-1`)}>
                    <UserCheck className="size-3.5" aria-hidden />
                    {waveform?.owner ? 'Release Waveform' : 'Claim Waveform'}
                  </button>
                  <button type="button" className={BTN} onClick={() => editNote(person.name, 'voice')}>
                    <Pencil className="size-3.5" aria-hidden /> Edit Voice note
                  </button>
                  <button
                    type="button"
                    className={BTN}
                    onClick={() => flagNeed(person.name, 'quiz', `${person.name} flagged Quiz brain: is the transcript shape settled?`)}
                  >
                    <Flag className="size-3.5" aria-hidden /> Flag Quiz brain
                  </button>
                </div>

                <p
                  role="status"
                  aria-live="polite"
                  className="mt-3 min-h-[3.25rem] rounded-[8px] bg-secondary px-2.5 py-2 text-[11px] leading-relaxed text-foreground"
                >
                  {messages[person.id] ?? 'Same map, same rights.'}
                </p>
                {i === 0 && (
                  <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
                    Try the Who’s here strip above: click a chip to see devices, claimed boxes and Rename.
                  </p>
                )}
              </section>
            )
          })}
        </div>

        <p className="mt-5 text-[11px] leading-relaxed text-muted-foreground">
          Fake data only: this preview never calls the server or saves anything. In the real app the name is sent with every request, the
          stream updates Who’s here live, and every person has the same rights.
        </p>
      </div>
    </div>
  )
}
