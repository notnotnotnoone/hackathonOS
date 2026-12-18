import { useState, type CSSProperties } from 'react'
import { RotateCcw } from 'lucide-react'
import type { PersonInfo } from '@/map/api'
import { cleanName, MAX_NAME, personOf } from '@/map/person'
import { WhoHere } from '@/map/PeopleUI'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Who’s here strip',
  blurb:
    'A top-bar strip of coloured initial chips for people online now (5 on wide screens, 3 narrow, then +N). Click it for the full team list with status, devices, claimed boxes and Rename.',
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

const now = Date.now()
const minutesAgo = (m: number) => new Date(now - m * 60_000).toISOString()

const INITIAL_PEOPLE: PersonInfo[] = [
  { name: 'Sam', online: true, devices: 2, lastSeen: minutesAgo(0), claimed: 2 },
  { name: 'Priya', online: true, devices: 1, lastSeen: minutesAgo(1), claimed: 1 },
  { name: 'Lee', online: true, devices: 1, lastSeen: minutesAgo(2), claimed: 1 },
  { name: 'Noor', online: true, devices: 2, lastSeen: minutesAgo(3), claimed: 0 },
  { name: 'Mateo', online: true, devices: 1, lastSeen: minutesAgo(4), claimed: 1 },
  { name: 'Ava', online: true, devices: 1, lastSeen: minutesAgo(6), claimed: 0 },
  { name: 'Kenji', online: false, devices: 1, lastSeen: minutesAgo(34), claimed: 0 },
  { name: 'Zoe', online: false, devices: 1, lastSeen: minutesAgo(190), claimed: 1 },
]

export default function Playground() {
  const [who, setWho] = useState('Sam')
  const [people, setPeople] = useState<PersonInfo[]>(() => INITIAL_PEOPLE)
  const [lastRename, setLastRename] = useState<string | null>(null)

  const rename = (raw: string) => {
    const next = cleanName(raw)
    if (!next || next === who) return
    setPeople((list) =>
      list.map((p) => (p.name === who || p.name.toLowerCase() === who.toLowerCase() ? { ...p, name: next } : p)),
    )
    setLastRename(`${who} → ${next}`)
    setWho(next)
  }

  const setOnline = (count: number) => {
    setPeople((list) =>
      INITIAL_PEOPLE.map((p, i) => {
        const base = list[i] ?? p
        return { ...base, online: i < count }
      }),
    )
  }

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={CAPS}>Fake data · live presence</p>
            <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">
              Who’s here
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Online people appear as coloured initial chips, most recent first. Up to 5 chips show on wide screens and 3 on narrow screens,
              with a +N chip for the rest. Click the strip to open the full team list. In the real app it updates from the stream’s
              <code className="mx-1 rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">people</code>
              event, with a 5-second poll of <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px]">/api/people</code> until
              the first event arrives.
            </p>
          </div>
          <button
            type="button"
            className={BTN}
            onClick={() => {
              setPeople(INITIAL_PEOPLE)
              setWho('Sam')
              setLastRename(null)
            }}
          >
            <RotateCcw className="size-3.5" aria-hidden /> Reset
          </button>
        </div>

        <div className="mt-7 rounded-[14px] border border-border bg-[var(--paper)] p-4">
          <p className={CAPS}>Mock top bar</p>
          <div className="material mt-2 flex flex-wrap items-center gap-2 rounded-[8px] p-2">
            <span className="px-1 font-dot text-base font-black tracking-[0.12em] uppercase">HackathonOS</span>
            <span className="h-4 w-px bg-border" aria-hidden />
            <span className="text-xs text-muted-foreground">Click the chips for the team list</span>
            <div className="ml-auto flex min-w-0 flex-wrap items-center gap-1.5">
              <WhoHere who={who} people={people} onRename={rename} />
              <span className="material rounded-[6px] px-2.5 py-2 text-[11px] font-medium">Needs attention (1)</span>
            </div>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            {people.filter((p) => p.online).length} online · {people.length} people on the team. Narrow screens show 3 chips + +N; wide
            screens show 5 chips + +N. Resize the window to see the switch.
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className={CAPS}>Try a team size</span>
          <button type="button" className={BTN} onClick={() => setOnline(2)}>
            2 online
          </button>
          <button type="button" className={BTN} onClick={() => setOnline(6)}>
            6 online (+1 on wide)
          </button>
          <button type="button" className={BTN} onClick={() => setOnline(8)}>
            8 online (+3 / +5)
          </button>
        </div>

        {lastRename && (
          <p role="status" aria-live="polite" className="material mt-4 inline-flex rounded-[8px] px-3 py-2 text-xs">
            Renamed {lastRename}. Colour and initials updated from the new name.
          </p>
        )}

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <section className="material rounded-[14px] p-4">
            <p className={CAPS}>In the team list dialog</p>
            <ul className="mt-2 flex list-none flex-col gap-1.5 text-xs">
              <li>• Name and colour chip for every person</li>
              <li>• Online, or “last seen 34m ago” when offline</li>
              <li>• Devices connected and boxes claimed</li>
              <li>• Rename for yourself, up to {MAX_NAME} characters</li>
              <li>• Most recent online first, keyboard and Esc close the dialog</li>
            </ul>
          </section>
          <section className="material rounded-[14px] p-4">
            <p className={CAPS}>Deterministic colours</p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
              Everyone’s chip colour and initial come from their name, never from a hard-coded list of people.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {people.slice(0, 6).map((p) => {
                const style = personOf(p.name)
                return (
                  <span key={p.name} className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                    <span
                      aria-hidden
                      className="grid size-6 place-items-center rounded-full text-[10px] font-bold ring-2 ring-white"
                      style={{ background: style.color, color: style.text }}
                    >
                      {style.initial}
                    </span>
                    {p.name}
                  </span>
                )
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
