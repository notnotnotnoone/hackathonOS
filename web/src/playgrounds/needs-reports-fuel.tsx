import { useEffect, useMemo, useState } from 'react'
import type { ServerBox } from '@/map/api'
import { ActivityDot, EstimateBar, NearLiveCard } from '@/map/BoxStatus'
import { boxPathMap, nudgePrompt, replyPrompt } from '@/map/claimCopy'
import { CopyDialog } from '@/map/CopyDialog'
import { registerCopyFallback } from '@/map/copy'
import { FuelPlaceholder } from '@/map/FuelPlaceholder'
import { PingCard, type Ping } from '@/map/PingCards'
import { QuietCard } from '@/map/QuietCard'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Needs, reports and fuel',
  blurb:
    'Live status on boxes at three zoom levels, a quiet claim card with Copy nudge, a ping card, and the placeholder fuel bar, all on fake data.',
}

type Level = 'out' | 'mid' | 'close'

const LEVELS: { id: Level; label: string; hint: string }[] = [
  { id: 'out', label: 'Zoomed out', hint: 'Only a small dot: neutral while active, amber when quiet.' },
  { id: 'mid', label: 'Mid zoom', hint: 'A thin bar under the title, captioned as the agent’s estimate.' },
  { id: 'close', label: 'Close / after a dive', hint: 'The two status lines, the estimate and how long ago.' },
]

export default function Playground() {
  const [level, setLevel] = useState<Level>('mid')
  const [quietOn, setQuietOn] = useState(true)
  const [pingOpen, setPingOpen] = useState(true)
  const [kept, setKept] = useState(false)
  const [flewTo, setFlewTo] = useState<string | null>(null)
  const [fallback, setFallback] = useState<{ text: string; title: string } | null>(null)
  const [now] = useState(() => Date.now())

  useEffect(() => registerCopyFallback((text, title) => setFallback({ text, title })), [])

  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString()
  const soon = new Date(now + 5 * 60_000).toISOString()

  const boxes = useMemo<ServerBox[]>(
    () => [
      { id: 'study', parent: null, title: 'Study app', note: 'Talk to it and it quizzes you back.', x: 0, y: 0, status: 'building', owner: '' },
      {
        id: 'quick-add',
        parent: 'study',
        title: 'Quick add',
        note: 'Type a task in plain words and it lands on the right day.',
        x: 40,
        y: 190,
        status: 'building',
        owner: 'claude-2',
        by: 'Priya',
        live: { lines: ['Task input and date parser are in', 'Wiring the project picker next'], pct: 40, who: 'claude-2', at: ago(4) },
        lastSignal: ago(4),
      },
      {
        id: 'calendar-sync',
        parent: 'study',
        title: 'Calendar sync',
        note: 'Paste a school .ics link and classes appear read-only.',
        x: 250,
        y: 190,
        status: 'building',
        owner: 'claude-3',
        by: 'Lee',
        live: { lines: ['ICS parser done, conflict rules half done', 'Checking timezone edge cases'], pct: 75, who: 'claude-3', at: ago(22) },
        lastSignal: ago(24),
        quiet: true,
        releaseAt: soon,
      },
      {
        id: 'week-view',
        parent: 'study',
        title: 'Week view',
        note: 'Seven columns with a time grid. Drag a task onto a slot.',
        x: 460,
        y: 190,
        status: 'building',
        owner: 'gemini',
        by: 'Sam',
        live: { lines: ['Grid and now line are done', 'Polishing drag handles; reporting 100% soon'], pct: 100, who: 'gemini', at: ago(2) },
        lastSignal: ago(2),
      },
    ],
    // The fake clock is pinned when the playground mounts; the timestamps only need to be stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [now],
  )

  const paths = useMemo(() => boxPathMap(boxes), [boxes])
  const titles = useMemo(() => new Map(boxes.map((b) => [b.id, b.title])), [boxes])
  const previewBoxes = useMemo(
    () => boxes.filter((b) => b.parent === 'study').map((b) => (b.id === 'calendar-sync' ? { ...b, quiet: quietOn } : b)),
    [boxes, quietOn],
  )
  const quietBox = boxes.find((b) => b.id === 'calendar-sync')!
  const quietPath = paths.get('calendar-sync') ?? 'study/calendar-sync'
  const ping: Ping = useMemo(
    () => ({
      id: 'ping-1',
      to: 'You',
      from: 'Jeremy',
      box: 'calendar-sync',
      text: 'Can you confirm the conflict rule before I merge?',
      at: ago(6),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [now],
  )

  const activeLevel = LEVELS.find((l) => l.id === level)!

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-4">
        <header className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">HackathonOS · 0.2.0 preview</p>
          <h1 className="mt-1 font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">Needs, reports and fuel</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Fake boxes show the same live-status pieces the real map uses. Nothing here talks to a server or saves anything.
          </p>
        </header>

        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Live status on a box</p>
          <h2 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">Status by zoom</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Three fake claimed boxes: 40% active, 75% quiet, and 100% still active. A 100% estimate stays ink; only hos done turns a box green.
          </p>

          <div role="group" aria-label="Zoom level" className="mt-3 inline-flex flex-wrap gap-1 rounded-[8px] border border-border bg-secondary p-1">
            {LEVELS.map((item) => {
              const on = item.id === level
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setLevel(item.id)}
                  className={`press inline-flex min-h-11 items-center rounded-[6px] px-3 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    on ? 'bg-foreground text-white' : 'text-muted-foreground hover:bg-card hover:text-foreground'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-xs text-muted-foreground" role="status">
            {activeLevel.hint}
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {previewBoxes.map((box) => {
              const quiet = box.quiet === true
              const pct = box.live?.pct ?? null
              return (
                <div key={box.id} className="flex flex-col gap-1.5">
                  <div
                    data-testid={`zoom-preview-${level}-${box.id}`}
                    data-level={level}
                    data-box-id={box.id}
                    className="relative flex aspect-[16/10] w-full flex-col overflow-hidden rounded-[14px] border border-border bg-card shadow-[0_2px_0_var(--plastic-edge)]"
                    style={{ ['--hue' as string]: box.id === 'calendar-sync' ? '#3ba8ff' : box.id === 'quick-add' ? '#ff9f2e' : '#18c9a8' }}
                  >
                    <span aria-hidden className={`block h-2 w-full shrink-0 ${quiet ? 'stripes' : 'bg-destructive'}`} />

                    {level === 'out' && (
                      <div className="relative flex flex-1 items-center justify-center px-4 text-center">
                        <span className="line-clamp-2 font-dot text-base leading-tight font-black tracking-[0.02em] uppercase">
                          {box.title}
                        </span>
                        <span className="absolute top-3 right-3">
                          <ActivityDot quiet={quiet} />
                        </span>
                      </div>
                    )}

                    {level === 'mid' && (
                      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
                        <span className="line-clamp-2 font-dot text-base leading-tight font-black tracking-[0.02em] uppercase">
                          {box.title}
                        </span>
                        {box.live && pct !== null && (
                          <EstimateBar pct={pct} quiet={quiet} variant="box" className="w-[82%] text-left" />
                        )}
                      </div>
                    )}

                    {level === 'close' && (
                      <div className="flex min-h-0 flex-1 flex-col px-3.5 pt-2.5 pb-3">
                        <p className="truncate font-dot text-[15px] leading-tight font-black tracking-[0.02em] uppercase">{box.title}</p>
                        <NearLiveCard
                          live={box.live}
                          quiet={quiet}
                          who={box.live?.who || box.owner || box.by}
                          lastSignal={box.lastSignal}
                        />
                        <p className="mt-1.5 line-clamp-1 text-[11px] leading-snug text-muted-foreground">{box.note}</p>
                      </div>
                    )}
                  </div>
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    <b className="font-semibold text-foreground">{box.title}</b> · {box.by ?? 'Unclaimed'}
                    {quiet ? ' · quiet' : ''}
                    {pct !== null ? ` · ${pct}% estimate` : ' · no estimate'}
                  </p>
                </div>
              )
            })}
          </div>
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="material rounded-[14px] p-5">
            <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Needs attention · quiet claim</p>
            <h2 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">Quiet card</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              A quiet box appears in the needs-you list. From 40 minutes the card shows a countdown taken from the box’s release time.
            </p>
            <ul className="mt-4 flex list-none flex-col gap-2">
              {kept ? (
                <li className="rounded-lg border border-border p-3 text-xs text-muted-foreground">
                  <p>Still working pressed: the quiet marker clears and the clock would restart.</p>
                  <button
                    type="button"
                    className="press mt-2 inline-flex min-h-11 items-center rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    onClick={() => {
                      setKept(false)
                      setQuietOn(true)
                    }}
                  >
                    Make it quiet again
                  </button>
                </li>
              ) : (
                <QuietCard
                  box={quietBox}
                  title={quietBox.title}
                  path={quietPath}
                  onKeep={() => {
                    setKept(true)
                    setQuietOn(false)
                  }}
                />
              )}
            </ul>
            <div className="mt-3 rounded-[6px] border border-dashed border-border bg-[var(--paper)] p-2.5">
              <p className="text-[10px] font-bold tracking-[0.08em] text-muted-foreground uppercase">Copy nudge copies</p>
              <code className="mt-1 block font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap">{nudgePrompt(quietPath)}</code>
            </div>
          </section>

          <section className="material rounded-[14px] p-5">
            <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Needs attention · ping</p>
            <h2 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">Ping card</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              Only pings addressed to you appear. A ping for someone else stays hidden.
            </p>
            <ul className="mt-4 flex list-none flex-col gap-2">
              {pingOpen ? (
                <PingCard
                  ping={ping}
                  boxTitle={titles.get('calendar-sync')}
                  boxPath={quietPath}
                  onShow={(id) => setFlewTo(titles.get(id) ?? id)}
                  onDismiss={() => setPingOpen(false)}
                />
              ) : (
                <li className="rounded-lg border border-border p-3 text-xs text-muted-foreground">
                  <p>Dismiss pressed: the ping would send pingdone and disappear for you only.</p>
                  <button
                    type="button"
                    className="press mt-2 inline-flex min-h-11 items-center rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    onClick={() => setPingOpen(true)}
                  >
                    Bring ping back
                  </button>
                </li>
              )}
            </ul>
            {flewTo && (
              <p role="status" className="mt-2 text-xs text-muted-foreground">
                Camera flew to <b className="font-semibold text-foreground">{flewTo}</b>.
              </p>
            )}
            <div className="mt-3 rounded-[6px] border border-dashed border-border bg-[var(--paper)] p-2.5">
              <p className="text-[10px] font-bold tracking-[0.08em] text-muted-foreground uppercase">Copy reply prompt copies</p>
              <code className="mt-1 block font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap">
                {replyPrompt({ from: ping.from, text: ping.text, boxPath: quietPath })}
              </code>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              A second fake ping is addressed to Sam, so it never shows on this page.
            </p>
          </section>
        </div>

        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Top bar</p>
          <h2 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">Fuel placeholder</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            A greyed bar with no data, no clicks and no ops. It sits with the other top-bar controls for now.
          </p>
          <div className="material mt-3 flex flex-wrap items-center gap-2 rounded-[6px] px-2 py-1.5">
            <span className="px-1 font-dot text-base font-black tracking-[0.14em] uppercase">HackathonOS</span>
            <span className="mx-1 hidden h-4 w-px bg-border sm:inline-block" />
            <span className="press flex h-11 items-center rounded-[6px] bg-foreground px-2.5 text-sm font-medium text-white">Needs attention (2)</span>
            <FuelPlaceholder />
            <span className="press flex h-11 items-center rounded-[6px] px-2.5 text-sm font-medium">Fit</span>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            The tab title in the real app reads “(2) HackathonOS” while two items are open for you, and returns to “HackathonOS” at zero.
          </p>
        </section>
      </div>

      {fallback && <CopyDialog text={fallback.text} title={fallback.title} onClose={() => setFallback(null)} />}
    </div>
  )
}
