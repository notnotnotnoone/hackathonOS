import { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Check, ChevronUp, ListVideo, Pause, Play, RotateCcw, SkipBack, SkipForward, X } from 'lucide-react'
import { TreeMap } from '@/map/Map'
import type { MapApi } from '@/map/api'
import { personOf } from '@/map/person'
import { LiveShow } from './engine.ts'
import type { Cue, FeedEntry } from './types.ts'

/** Playback speeds the Speed button cycles through, slowest first. */
const SPEEDS = [0.5, 1, 2, 4] as const

/** Camera framing margins for the live page: below the map's floating top bar, above the deck. */
const LIVE_INSETS = { top: 166, bottom: 18 }

const RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
// No display class here: each link picks its own so `hidden sm:inline-flex` never fights `inline-flex`.
const HEAD_BTN =
  'press min-h-10 shrink-0 items-center rounded-[6px] border px-2.5 text-xs font-bold whitespace-nowrap text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
const HEAD_LINK = `${HEAD_BTN} border-white/15 hover:bg-white/10`
const HEAD_EXIT = `${HEAD_BTN} border-white/25 bg-white/5 hover:bg-white/15`
const ICON_BTN = `press inline-flex size-10 shrink-0 items-center justify-center rounded-[8px] border border-border bg-card text-foreground hover:bg-secondary disabled:pointer-events-none disabled:opacity-40 ${RING}`
const STEP_BTN = `press inline-flex h-10 shrink-0 items-center gap-1 rounded-[8px] border px-2.5 text-xs font-bold ${RING}`

/**
 * The real map on the show's fake server. Memoised so it re-renders only when
 * the director sends a new cue (the engine keeps the cue reference stable
 * between cues); narration and feed updates never touch the map.
 */
const LiveMap = memo(function LiveMap({ api, cue }: { api: MapApi; cue: Cue | null }) {
  return <TreeMap api={api} cue={cue} insets={LIVE_INSETS} />
})

/** Index of the cycling speed closest to the engine's current speed. */
function speedIndex(speed: number): number {
  let best = 0
  for (let i = 1; i < SPEEDS.length; i++) {
    if (Math.abs(SPEEDS[i] - speed) < Math.abs(SPEEDS[best] - speed)) best = i
  }
  return best
}

const speedLabel = (speed: number) => `${speed}×`
const pad2 = (n: number) => String(n).padStart(2, '0')

/**
 * Live Hackathon demo (#/live): the real map mounted on an in-memory fake
 * server and a scripted hackathon night played through a director dock
 * (narration, transport, chapters, speed, jump-to-act track) and an event feed.
 */
export function Live() {
  const [show] = useState(() => new LiveShow())
  useEffect(() => () => show.dispose(), [show])
  const snap = useSyncExternalStore(show.subscribe, show.getSnapshot)
  const [feedOpen, setFeedOpen] = useState(false)
  const [chaptersOpen, setChaptersOpen] = useState(false)
  const chaptersBtnRef = useRef<HTMLButtonElement>(null)
  const feedBtnRef = useRef<HTMLButtonElement>(null)

  const closeChapters = useCallback((refocus = false) => {
    setChaptersOpen(false)
    if (refocus) chaptersBtnRef.current?.focus({ preventScroll: true })
  }, [])

  const togglePlay = useCallback(() => {
    closeChapters()
    show.toggle()
  }, [closeChapters, show])
  const restart = useCallback(() => {
    closeChapters()
    show.restart()
  }, [closeChapters, show])
  const prev = useCallback(() => {
    closeChapters()
    show.prev()
  }, [closeChapters, show])
  const next = useCallback(() => {
    closeChapters()
    show.next()
  }, [closeChapters, show])
  const cycleSpeed = useCallback(() => {
    show.setSpeed(SPEEDS[(speedIndex(snap.speed) + 1) % SPEEDS.length])
  }, [show, snap.speed])
  /** Track segment click: the segment keeps focus, so do not pull it back to the Chapters button. */
  const jumpFromTrack = useCallback(
    (i: number) => {
      closeChapters()
      show.jumpToChapter(i)
    },
    [closeChapters, show],
  )
  /** Chapter list click: the row unmounts with the popover, so focus returns to Chapters. */
  const jumpFromList = useCallback(
    (i: number) => {
      show.jumpToChapter(i)
      closeChapters(true)
    },
    [closeChapters, show],
  )
  const toggleFeed = useCallback(() => setFeedOpen((v) => !v), [])
  const closeFeed = useCallback(() => {
    setFeedOpen(false)
    feedBtnRef.current?.focus({ preventScroll: true })
  }, [])
  const focusBox = useCallback((boxId: string) => show.focusBox(boxId), [show])

  // Show-wide shortcuts: ← previous beat, → next beat, Escape closes the chapter list.
  // Typing in the Join card or any field, native dialogs, and modifier chords are left alone.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target instanceof HTMLElement ? e.target : null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (document.querySelector('dialog[open]')) return
      if (!snap.joined) return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        closeChapters()
        show.next()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        closeChapters()
        show.prev()
      } else if (e.key === 'Escape' && chaptersOpen) {
        e.preventDefault()
        closeChapters(true)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [show, chaptersOpen, closeChapters, snap.joined])

  const locked = !snap.joined
  const active = snap.playing && snap.joined
  const primaryLabel = snap.ended ? 'Replay' : active ? 'Pause' : 'Play'
  const primaryTitle = snap.ended ? 'Replay from the top' : active ? 'Pause the show' : 'Play the show'

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-[var(--paper)] text-foreground">
      <h1 className="sr-only">Live Hackathon demo</h1>

      {/* Own dark strip: what this mode is, where we are in the night, and the way out. */}
      <header className="relative z-40 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 bg-foreground px-3 py-1.5 text-white sm:px-4">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-[var(--spec-5)]" />
          <span className="font-dot text-base leading-none font-black tracking-[0.08em] whitespace-nowrap uppercase">Live Hackathon</span>
          <span className="inline-flex rounded-[4px] border border-white/25 bg-white/10 px-1.5 py-1 font-mono text-[10px] leading-none font-bold tracking-[0.04em] whitespace-nowrap uppercase">
            Fake data · nothing saved
          </span>
        </div>
        {snap.joined && (
          <div className="hidden min-w-0 items-center gap-2 font-mono text-[11px] leading-none whitespace-nowrap sm:flex">
            <span className="font-bold tabular-nums text-white">{snap.clock}</span>
            <span className="text-white/75">
              Act {snap.act} / {snap.chapters.length}
            </span>
            <span className="hidden max-w-56 truncate text-white/75 xl:inline">{snap.chapterTitle}</span>
          </div>
        )}
        <nav aria-label="Show links" className="ml-auto flex shrink-0 flex-wrap items-center gap-1.5">
          <a href="#/demo" className={`${HEAD_LINK} inline-flex`}>
            Demo guide
          </a>
          <a href="#/playgrounds" className={`${HEAD_LINK} hidden sm:inline-flex`}>
            Playgrounds
          </a>
          <a href="#/" className={`${HEAD_EXIT} inline-flex`}>
            Exit show
          </a>
        </nav>
      </header>

      <div data-live-map className="relative min-h-0 flex-1">
        <LiveMap api={show.api} cue={snap.cue} />

        {feedOpen && <EventFeed entries={snap.log} onPick={focusBox} onClose={closeFeed} />}

        {/* Map's built-in celebration sparks draw onto #fx. */}
        <canvas id="fx" aria-hidden className="pointer-events-none fixed inset-0 z-50 h-full w-full" />
      </div>

      {/* Director deck: a real bottom bar below the map, so framed boxes never hide behind it. */}
      <section
        aria-label="Show director"
        className="relative z-30 shrink-0 border-t border-[var(--plastic-edge)] bg-[var(--plastic)] px-3 pt-2.5 pb-2 shadow-[0_-8px_18px_-14px_var(--shadow-soft)] sm:px-4"
      >
        <div className="relative mx-auto flex w-full max-w-[900px] flex-col">
          {/* Fixed-height narration: the map keeps the same size from beat to beat, so the camera never jumps. */}
          <div className="flex h-[190px] min-w-0 flex-col overflow-hidden sm:h-[142px] lg:h-[124px]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="inline-flex rounded-[5px] bg-foreground px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold tracking-[0.06em] text-white uppercase">
                {snap.feature}
              </span>
              <span className="font-mono text-[10px] leading-none font-bold tracking-[0.08em] text-muted-foreground uppercase">
                Act {snap.act} · {snap.chapterTitle}
              </span>
            </div>
            <p
              aria-live="polite"
              aria-atomic="true"
              className="mt-1.5 line-clamp-6 text-[13px] leading-snug font-medium text-foreground sm:line-clamp-4 sm:text-sm lg:line-clamp-3"
            >
              {snap.text}
            </p>
            {snap.note && (
              <p className="mt-1 line-clamp-3 text-[11.5px] leading-snug text-muted-foreground lg:line-clamp-2">{snap.note}</p>
            )}
          </div>

          <div className="mt-2 flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
            <button type="button" className={ICON_BTN} aria-label="Restart show" title="Restart from the top" disabled={locked} onClick={restart}>
              <RotateCcw className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              className={ICON_BTN}
              aria-label="Previous beat"
              title="Previous beat (←)"
              disabled={locked || snap.cursor <= 0}
              onClick={prev}
            >
              <SkipBack className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              aria-label={primaryLabel}
              title={primaryTitle}
              disabled={locked}
              onClick={togglePlay}
              className={`press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[8px] bg-foreground px-3.5 text-xs font-bold text-white disabled:pointer-events-none disabled:opacity-40 ${RING}`}
            >
              {snap.ended ? (
                <RotateCcw className="size-4" aria-hidden />
              ) : active ? (
                <Pause className="size-4" aria-hidden />
              ) : (
                <Play className="size-4" aria-hidden />
              )}
              {primaryLabel}
            </button>
            <button
              type="button"
              className={ICON_BTN}
              aria-label="Next beat"
              title="Next beat (→)"
              disabled={locked || snap.ended}
              onClick={next}
            >
              <SkipForward className="size-4" aria-hidden />
            </button>
            <button
              ref={chaptersBtnRef}
              type="button"
              aria-expanded={chaptersOpen}
              aria-controls={chaptersOpen ? 'live-chapters' : undefined}
              title="Chapters"
              disabled={locked}
              onClick={() => setChaptersOpen((v) => !v)}
              className={`${STEP_BTN} disabled:pointer-events-none disabled:opacity-40 ${chaptersOpen ? 'border-foreground bg-secondary text-foreground' : 'border-border bg-card text-foreground hover:bg-secondary'}`}
            >
              <ChevronUp
                className={`size-3.5 shrink-0 transition-transform duration-150 motion-reduce:transition-none ${chaptersOpen ? 'rotate-180' : ''}`}
                aria-hidden
              />
              Chapters
              {snap.chapters.length > 0 && (
                <span className="font-mono text-[10px] leading-none font-bold text-muted-foreground tabular-nums">
                  {snap.act}/{snap.chapters.length}
                </span>
              )}
            </button>
            <button
              type="button"
              className={`${STEP_BTN} border-border bg-card px-2 font-mono text-foreground tabular-nums hover:bg-secondary disabled:pointer-events-none disabled:opacity-40`}
              aria-label="Change playback speed"
              title="Playback speed"
              disabled={locked}
              onClick={cycleSpeed}
            >
              {speedLabel(snap.speed)}
            </button>

            {/* Chapter track: one segment per act, width follows beat count, click to jump. */}
            <ol aria-label="Chapters progress" className="order-last flex w-full min-w-0 items-center gap-1 sm:order-none sm:flex-1">
              {snap.chapters.map((ch, i) => {
                const current = i === snap.chapterIndex
                const progress = ch.done ? 1 : current ? Math.min(1, Math.max(0, (snap.cursor - ch.start) / Math.max(1, ch.count))) : 0
                return (
                  <li key={ch.id} className="flex h-5 min-w-0 items-center" style={{ flexGrow: Math.max(1, ch.count), flexBasis: 0 }}>
                    <button
                      type="button"
                      aria-label={`Jump to act ${i + 1}: ${ch.title}`}
                      title={`${i + 1}. ${ch.title}`}
                      disabled={locked}
                      onClick={() => jumpFromTrack(i)}
                      className={`flex h-5 w-full items-center rounded-full disabled:pointer-events-none ${RING}`}
                    >
                      <span
                        className={`w-full overflow-hidden rounded-full bg-[var(--grid-line-major)] ${
                          current ? 'h-2.5 ring-1 ring-foreground/25' : 'h-2'
                        }`}
                      >
                        <span
                          className="block h-full rounded-full bg-foreground transition-[width] duration-300 ease-[var(--ease-out)] motion-reduce:transition-none"
                          style={{ width: `${progress * 100}%` }}
                        />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>

            <button
              ref={feedBtnRef}
              type="button"
              aria-expanded={feedOpen}
              aria-controls={feedOpen ? 'live-event-feed' : undefined}
              title="Event feed"
              disabled={locked}
              onClick={toggleFeed}
              className={`press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[6px] border px-2.5 text-xs font-bold disabled:pointer-events-none disabled:opacity-40 ${
                feedOpen ? 'border-foreground bg-secondary text-foreground' : 'border-border bg-card text-foreground hover:bg-secondary'
              } ${RING}`}
            >
              <ListVideo className="size-3.5 shrink-0" aria-hidden />
              Event feed
              <span className="rounded-[4px] border border-border bg-card px-1 py-0.5 font-mono text-[10px] leading-none font-bold text-muted-foreground tabular-nums">
                {snap.logCount}
              </span>
            </button>
          </div>

          {chaptersOpen && (
            <div
              id="live-chapters"
              role="region"
              aria-label="Chapters"
              className="material absolute right-0 bottom-[calc(100%+18px)] left-0 z-40 flex max-h-[min(52vh,440px)] flex-col overflow-hidden rounded-[14px] p-2"
            >
              <div className="flex items-start gap-2 px-1.5 pt-1 pb-2">
                <p className="min-w-0 flex-1 text-[11px] leading-snug text-muted-foreground">
                  Jump to any act. The show replays from 19:00 so the map is always in the right state for that moment.
                </p>
                <button
                  type="button"
                  aria-label="Close chapters"
                  title="Close chapters (Esc)"
                  onClick={() => closeChapters(true)}
                  className={`press grid size-10 shrink-0 place-items-center rounded-[6px] text-muted-foreground hover:bg-secondary hover:text-foreground ${RING}`}
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </div>
              <ol className="min-h-0 flex-1 overflow-y-auto">
                {snap.chapters.map((ch, i) => {
                  const current = i === snap.chapterIndex
                  return (
                    <li key={ch.id}>
                      <button
                        type="button"
                        aria-current={current ? 'step' : undefined}
                        onClick={() => jumpFromList(i)}
                        className={`press flex w-full items-start gap-2.5 rounded-[8px] px-2 py-2 text-left hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                          current ? 'bg-secondary' : ''
                        }`}
                      >
                        <span
                          aria-hidden
                          className={`grid size-6 shrink-0 place-items-center rounded-[5px] font-dot text-[11px] leading-none font-black ${
                            ch.done
                              ? 'bg-[var(--spec-5)] text-white'
                              : current
                                ? 'bg-foreground text-white'
                                : 'border border-border bg-card text-muted-foreground'
                          }`}
                        >
                          {ch.done ? <Check className="size-3.5" /> : pad2(i + 1)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12.5px] leading-tight font-semibold text-foreground">{ch.title}</span>
                          <span className="mt-0.5 block font-mono text-[10px] leading-snug tracking-[0.04em] text-muted-foreground uppercase">
                            {ch.feature} · {ch.release} · {ch.count} {ch.count === 1 ? 'beat' : 'beats'}
                          </span>
                        </span>
                        {current && (
                          <span className="mt-0.5 shrink-0 font-mono text-[10px] leading-none font-bold tracking-[0.08em] text-foreground uppercase">
                            Now
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ol>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

/** Newest-first log of every fake `hos` call; clicking a line flies the camera to its box. */
function EventFeed({ entries, onPick, onClose }: { entries: FeedEntry[]; onPick: (boxId: string) => void; onClose: () => void }) {
  const newest = [...entries].reverse()
  return (
    <aside
      id="live-event-feed"
      aria-label="Event feed"
      className="material absolute top-[132px] bottom-3 left-4 z-20 flex w-[min(330px,calc(100vw-2rem))] flex-col rounded-[14px] text-xs"
    >
      <div className="flex items-start justify-between gap-2 px-3 pt-2.5 pb-2">
        <div className="min-w-0">
          <h2 className="font-dot text-base leading-none font-black tracking-[0.04em] text-foreground uppercase">Event feed</h2>
          <p className="mt-1 text-[10.5px] leading-snug text-muted-foreground">Every hos call as it happened · click a line to fly to its box</p>
        </div>
        <button
          type="button"
          aria-label="Close event feed"
          title="Close event feed"
          onClick={onClose}
          className={`press grid size-10 shrink-0 place-items-center rounded-[6px] border border-border bg-card text-foreground hover:bg-secondary ${RING}`}
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
      <div aria-hidden className="mx-3 h-px shrink-0 bg-border" />
      {newest.length === 0 ? (
        <p className="px-3 py-4 text-[11.5px] leading-snug text-muted-foreground">Nothing yet. Press play.</p>
      ) : (
        <ol aria-label="Events, newest first" className="min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
          {newest.map((entry) => {
            const boxId = entry.boxId
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  tabIndex={boxId ? undefined : -1}
                  aria-disabled={boxId ? undefined : true}
                  title={boxId ? 'Fly to its box' : undefined}
                  onClick={boxId ? () => onPick(boxId) : undefined}
                  className={`block w-full rounded-[8px] border border-transparent px-2 py-1.5 text-left ${RING} ${
                    boxId ? 'press cursor-pointer hover:border-border hover:bg-secondary' : 'cursor-default'
                  }`}
                >
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[10.5px] leading-tight">
                    <span className="tabular-nums text-muted-foreground">{entry.clock}</span>
                    <span
                      aria-hidden
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: personOf(entry.whoName || entry.who).color }}
                    />
                    <span className="font-bold text-foreground">{entry.who}</span>
                    <span className="min-w-0 truncate text-muted-foreground">{entry.cmd}</span>
                  </span>
                  <span className="mt-0.5 block text-[11.5px] leading-snug text-muted-foreground">{entry.text}</span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </aside>
  )
}
