import { useMemo, useState, type CSSProperties } from 'react'
import ActivityFeed from '@/map/ActivityFeed'
import { mergeFeed } from '@/map/activity'
import type { FeedEvent } from '@/map/api'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Activity feed',
  blurb:
    'A calm, collapsible list of hos events in the right-hand column. Click any line to fly to its box, and send fake events to watch new lines settle in.',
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
  'press inline-flex min-h-9 items-center justify-center rounded-[6px] border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

const BOXES = [
  { id: 'add-date', title: 'Date guess', section: 'Add item' },
  { id: 'add-picks', title: 'Quick picks', section: 'Add item' },
  { id: 'use-by-timers', title: 'Use-by timers', section: 'Add item' },
  { id: 'recipes', title: 'Recipes', section: 'Recipes' },
  { id: 'whos-cooking', title: "Who's cooking", section: 'Recipes' },
  { id: 'shared-list', title: 'Shared list', section: 'Shopping' },
] as const

type BoxId = (typeof BOXES)[number]['id']

const TITLE_OF = (id: string): string | undefined => BOXES.find((b) => b.id === id)?.title

function seedEvents(base: number, viewer: string): FeedEvent[] {
  const at = (minutesAgo: number): string => new Date(base - minutesAgo * 60_000).toISOString()
  const you = `${viewer || 'Sam'}-Claude`
  const by = viewer || 'Sam'
  const list: FeedEvent[] = [
    { id: 'seed-01', at: at(46), who: you, by, kind: 'claim', box: 'add-date', boxTitle: 'Date guess', boxPath: 'add-item/date-guess', text: 'branch sam/add-date' },
    { id: 'seed-02', at: at(38), who: you, by, kind: 'update', box: 'add-date', boxTitle: 'Date guess', boxPath: 'add-item/date-guess', text: '60% · Wiring date shortcuts / Next: tonight vs tomorrow' },
    { id: 'seed-03', at: at(31), who: 'red-team', by, kind: 'review-fail', box: 'add-date', boxTitle: 'Date guess', boxPath: 'add-item/date-guess', text: "Date guess still ignores 'tonight'" },
    { id: 'seed-04', at: at(24), who: 'Priya-Claude-2', by: 'Priya', kind: 'claim', box: 'use-by-timers', boxTitle: 'Use-by timers', boxPath: 'add-item/use-by-timers', text: 'branch priya/timers' },
    { id: 'seed-05', at: at(18), who: 'Priya-Claude-2', by: 'Priya', kind: 'need', box: 'use-by-timers', boxTitle: 'Use-by timers', boxPath: 'add-item/use-by-timers', text: 'Should a two-day item show amber from day one?' },
    { id: 'seed-06', at: at(12), who: 'Lee-Gemini', by: 'Lee', kind: 'update', box: 'recipes', boxTitle: 'Recipes', boxPath: 'recipes', text: '35% · Ranking dinner ideas by use-by date' },
    { id: 'seed-07', at: at(9), who: 'Priya', by: 'Priya', kind: 'ping', box: 'use-by-timers', boxTitle: 'Use-by timers', boxPath: 'add-item/use-by-timers', to: by, text: 'Can you glance at the timer bar before I push?' },
    { id: 'seed-08', at: at(7), who: 'Priya', by: 'Priya', kind: 'handoff', box: 'shared-list', boxTitle: 'Shared list', boxPath: 'shopping/shared-list', text: 'branch priya/shared-list · List rows and tick-off are built.' },
    { id: 'seed-09', at: at(5), who: 'red-team', by: 'Lee', kind: 'review-pass', box: 'recipes', boxTitle: 'Recipes', boxPath: 'recipes', text: 'Looks good. Lock turned amber, waiting for merge.' },
    { id: 'seed-10', at: at(3), who: 'Priya-Claude-2', by: 'Priya', kind: 'done', box: 'add-picks', boxTitle: 'Quick picks', boxPath: 'add-item/quick-picks', text: 'finished "Quick picks"' },
    { id: 'seed-11', at: at(45 / 60), who: 'system', kind: 'quiet', box: 'whos-cooking', boxTitle: "Who's cooking", boxPath: 'recipes/whos-cooking', text: "Lee-OpenCode has not reported for 22 minutes" },
  ]
  return list.reverse()
}

let simSeq = 0

const SIMULATIONS: { kind: string; label: string; box: BoxId; make: (viewer: string, at: string) => Omit<FeedEvent, 'id' | 'at'> }[] = [
  { kind: 'claim', label: 'Claimed', box: 'add-picks', make: (v) => ({ who: `${v}-Claude`, by: v, kind: 'claim', box: 'add-picks', boxTitle: 'Quick picks', text: 'branch picks' }) },
  { kind: 'update', label: 'Updated', box: 'add-date', make: (v) => ({ who: `${v}-Claude`, by: v, kind: 'update', box: 'add-date', boxTitle: 'Date guess', text: '80% · Handling "tonight" / Next: this week' }) },
  { kind: 'review-fail', label: 'Review failed', box: 'add-date', make: () => ({ who: 'red-team', kind: 'review-fail', box: 'add-date', boxTitle: 'Date guess', text: 'Still reads "tonight" as tomorrow.' }) },
  { kind: 'need', label: 'Needed help', box: 'use-by-timers', make: (v) => ({ who: 'Priya-Claude-2', by: 'Priya', kind: 'need', box: 'use-by-timers', boxTitle: 'Use-by timers', text: `Should amber start on day one? ${v} to decide.` }) },
  { kind: 'review-pass', label: 'Review passed', box: 'recipes', make: () => ({ who: 'red-team', kind: 'review-pass', box: 'recipes', boxTitle: 'Recipes', text: 'Clean diff, lock turned amber.' }) },
  { kind: 'done', label: 'Done', box: 'add-picks', make: (v) => ({ who: `${v}-Claude`, by: v, kind: 'done', box: 'add-picks', boxTitle: 'Quick picks', text: 'finished "Quick picks"' }) },
  { kind: 'ping', label: 'Pinged', box: 'use-by-timers', make: (v) => ({ who: 'Priya', by: 'Priya', kind: 'ping', box: 'use-by-timers', boxTitle: 'Use-by timers', to: v, text: 'Glance at the timer bar?' }) },
  { kind: 'handoff', label: 'Handed off', box: 'shared-list', make: () => ({ who: 'Priya', by: 'Priya', kind: 'handoff', box: 'shared-list', boxTitle: 'Shared list', text: 'branch priya/shared-list · Sync stub is in place.' }) },
  { kind: 'cleaned', label: 'Cleaned up', box: 'add-picks', make: (v) => ({ who: v, by: v, kind: 'cleaned', box: 'add-picks', boxTitle: 'Quick picks', text: 'finished "Quick picks". Check it.' }) },
  { kind: 'quiet', label: 'Went quiet', box: 'whos-cooking', make: () => ({ who: 'system', kind: 'quiet', box: 'whos-cooking', boxTitle: "Who's cooking", text: 'Lee-OpenCode has not reported for 20 minutes' }) },
  { kind: 'freed', label: 'Freed', box: 'whos-cooking', make: () => ({ who: 'system', kind: 'freed', box: 'whos-cooking', boxTitle: "Who's cooking", text: 'Lee-OpenCode was silent for 45 minutes' }) },
]

export default function Playground() {
  const [viewer] = useState('Sam')
  const [base] = useState(() => Date.now())
  const [events, setEvents] = useState<FeedEvent[]>(() => seedEvents(base, viewer))
  const [focused, setFocused] = useState<string | null>(null)
  const [flyCount, setFlyCount] = useState(0)
  const [simCount, setSimCount] = useState(0)

  const nowBox = useMemo(() => (focused ? TITLE_OF(focused) ?? focused : null), [focused])

  const send = (spec: (typeof SIMULATIONS)[number]) => {
    const at = new Date().toISOString()
    const next: FeedEvent = { id: `sim-${++simSeq}`, at, ...spec.make(viewer, at) }
    setEvents((prev) => mergeFeed(prev, [next]))
    setSimCount((n) => n + 1)
  }

  const burst = () => {
    const batch: FeedEvent[] = []
    const order = ['claim', 'update', 'review-fail', 'need', 'review-pass', 'done', 'ping', 'handoff']
    const started = Date.now()
    order.forEach((kind, i) => {
      const spec = SIMULATIONS.find((s) => s.kind === kind)
      if (!spec) return
      const at = new Date(started + i * 40).toISOString()
      batch.push({ id: `sim-${++simSeq}`, at, ...spec.make(viewer, at) })
    })
    setEvents((prev) => mergeFeed(prev, [...batch].reverse()))
    setSimCount((n) => n + batch.length)
  }

  const pick = (boxId: string) => {
    setFocused(boxId)
    setFlyCount((n) => n + 1)
  }

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={CAPS}>Fake data · Right-hand column preview</p>
            <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">Activity</h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Every <code className="rounded-[5px] bg-secondary px-1.5 py-0.5 font-mono text-[12px] font-bold text-foreground">hos</code> command
              adds one terse line here: who did what, to which box, and when. The newest line sits on top. Click a line to fly the map to
              its box. Review failures and calls for help are tinted; everything else stays quiet.
            </p>
          </div>
          <span className="material shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold tracking-[0.06em] uppercase">
            {events.length} {events.length === 1 ? 'event' : 'events'}
          </span>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_336px] lg:grid-rows-[auto_1fr]">
          {/* Right-hand column preview: Needs attention on top, Activity below. On phones this comes first. */}
          <div className="flex flex-col gap-3 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <section className="material rounded-[14px] p-4 text-sm" aria-label="Needs attention preview">
              <div className="flex items-center justify-between">
                <h2 className="font-dot text-lg leading-none font-black tracking-[0.02em] uppercase">Needs attention</h2>
                <span className="rounded-full border border-border bg-secondary px-1.5 py-px font-mono text-[10px] font-bold text-muted-foreground tabular-nums">2</span>
              </div>
              <ul className="mt-3 flex flex-col gap-2 text-[12px] leading-snug">
                <li className="rounded-lg border border-border p-2.5">
                  <p>
                    <b>Priya-Claude-2</b>: Should a two-day item show amber from day one?
                  </p>
                  <button type="button" onClick={() => pick('use-by-timers')} className={`${BTN} mt-2 min-h-8`}>
                    Show
                  </button>
                </li>
                <li className="rounded-lg border border-border p-2.5">
                  <p>
                    <b>Priya-Claude-2</b>: finished &quot;Quick picks&quot;. Check it.
                  </p>
                  <button type="button" onClick={() => pick('add-picks')} className={`${BTN} mt-2 min-h-8`}>
                    Show
                  </button>
                </li>
              </ul>
              <p className="mt-2.5 text-[11px] leading-snug text-muted-foreground">
                On the map, the list below always sits under this panel.
              </p>
            </section>

            <ActivityFeed events={events} titleOf={TITLE_OF} onPick={pick} className="max-h-[360px]" />
          </div>

          <section className="material rounded-[14px] p-4 lg:col-start-1 lg:row-start-1" aria-label="Simulate a hos event">
            <p className={CAPS}>Try it · send a fake event</p>
            <h2 className="mt-1 font-dot text-lg leading-none font-black tracking-[0.02em] uppercase">Watch a line arrive</h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
              Each button adds one event at the top of the list, the way a teammate running <b>hos</b> would. New lines settle in softly. The
              list keeps the newest 100 lines.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {SIMULATIONS.map((spec) => (
                <button
                  key={spec.kind}
                  type="button"
                  data-sim={spec.kind}
                  title={spec.box === 'add-date' ? 'Date guess' : undefined}
                  onClick={() => send(spec)}
                  className={BTN}
                >
                  {spec.label}
                </button>
              ))}
              <button
                type="button"
                data-sim="burst"
                onClick={burst}
                className="press inline-flex min-h-9 items-center justify-center rounded-[6px] bg-foreground px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Burst of 8
              </button>
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">
              Sent so far: <span className="font-mono font-bold text-foreground tabular-nums" data-testid="sim-count">{simCount}</span>
            </p>
          </section>

          <section className="material rounded-[14px] p-4 lg:col-start-1 lg:row-start-2" aria-label="Fake map">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className={CAPS}>Fake map · where a click flies</p>
                <h2 className="mt-1 font-dot text-lg leading-none font-black tracking-[0.02em] uppercase">Fridge Raid</h2>
              </div>
              <p role="status" aria-live="polite" data-testid="focus-status" className="text-[11.5px] font-medium text-foreground">
                {nowBox ? (
                  <>
                    Flew to <span className="font-bold">{nowBox}</span>
                    <span className="ml-1.5 font-mono text-[10px] text-muted-foreground tabular-nums">({flyCount})</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">Click a line in Activity to fly to its box.</span>
                )}
              </p>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {['Add item', 'Recipes', 'Shopping'].map((section) => (
                <div key={section} className="rounded-[10px] border border-border bg-[var(--paper)] p-2.5">
                  <p className={CAPS}>{section}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {BOXES.filter((b) => b.section === section).map((b) => {
                      const on = focused === b.id
                      return (
                        <button
                          key={b.id}
                          type="button"
                          data-testid={`fake-box-${b.id}`}
                          data-focused={on ? 'true' : undefined}
                          onClick={() => pick(b.id)}
                          className={`press min-h-9 rounded-[8px] border px-2.5 py-1.5 text-left text-[12px] font-semibold ${RING} ${
                            on
                              ? 'border-foreground bg-foreground text-white shadow-[0_0_0_3px_rgb(18_38_58/0.16)]'
                              : 'border-border bg-card text-foreground hover:bg-secondary'
                          }`}
                        >
                          {b.title}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
              On the real map the camera pans and dives to the box, and its details panel opens above Activity. The list stays put underneath.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
