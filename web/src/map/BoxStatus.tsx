// Live agent status on a box, scaled by zoom level:
// far -> activity dot only; mid -> thin estimate bar; close -> two status lines and age.
// The zoom scaling is driven by MotionValues from the map's level-of-detail system,
// so the map never re-renders on a zoom tick.
import { motion, type MotionValue } from 'motion/react'
import type { ServerBox } from './api'
import { formatAgo, minutesSince, useNow } from './claimCopy'

type Live = NonNullable<ServerBox['live']>

/** True when a box has work worth showing: a live report, a quiet claim, or a fresh claim. Done boxes stay plain green. */
export function hasLiveStatus(box: ServerBox | undefined): boolean {
  if (!box || box.status === 'solid') return false
  return !!(box.live || box.quiet === true || (box.status === 'building' && box.owner))
}

/** Screen-reader summary for a box's accessible label. Display times stay out of it so the label only changes with data. */
export function liveAriaLabel(box: ServerBox | undefined): string {
  if (!hasLiveStatus(box) || !box) return ''
  const parts: string[] = []
  if (box.quiet === true) parts.push('Quiet claim')
  const live = box.live
  if (live) {
    if (live.lines[0]) parts.push(live.lines[0])
    if (live.lines[1]) parts.push(live.lines[1])
    if (live.pct !== null && live.pct !== undefined) parts.push(`Agent's estimate ${Math.round(live.pct)} percent`)
  }
  return parts.join('. ')
}

/** A small static dot: neutral while the agent reports, amber when the claim is quiet. Never pulses. */
export function ActivityDot({ quiet, className = '' }: { quiet: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block size-2.5 shrink-0 rounded-full shadow-[0_0_0_1.5px_var(--plastic)] ${className}`}
      style={{ background: quiet ? 'var(--warning)' : 'var(--ink-soft)' }}
    />
  )
}

function clampPct(pct: number): number {
  return Math.max(0, Math.min(100, Math.round(pct)))
}

const estimateTooltip = (value: number) =>
  `Agent's estimate: ${value}%. This is the agent's own guess, not a finished report. Only hos done marks a box built.`

/**
 * Thin estimate bar with the caption "agent's estimate" and a tooltip.
 * `screen` keeps a readable screen size inside the zoomed world; `box` and `panel` are fixed sizes.
 * 100% stays ink (or amber when quiet) and never turns green.
 */
export function EstimateBar({
  pct,
  quiet = false,
  opacity,
  variant = 'screen',
  className = '',
}: {
  pct: number | null
  quiet?: boolean
  opacity?: MotionValue<number> | number
  variant?: 'screen' | 'box' | 'panel'
  className?: string
}) {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return null
  const value = clampPct(pct)
  const fill = quiet ? 'var(--warning)' : 'var(--foreground)'
  const tooltip = estimateTooltip(value)

  if (variant === 'panel') {
    return (
      <div className={className} title={tooltip}>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--grid-line-major)]">
          <div className="h-full rounded-full" style={{ width: `${value}%`, background: fill }} />
        </div>
        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] leading-none text-muted-foreground">
          <span>agent's estimate</span>
          <span className="font-medium text-foreground tabular-nums">{value}%</span>
        </div>
      </div>
    )
  }

  if (variant === 'box') {
    return (
      <motion.div style={opacity === undefined ? undefined : { opacity }} className={className} title={tooltip}>
        <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--grid-line-major)]">
          <div className="h-full rounded-full" style={{ width: `${value}%`, background: fill }} />
        </div>
        <div className="mt-1 flex items-center justify-between gap-2 text-[9.5px] leading-none text-muted-foreground">
          <span className="whitespace-nowrap">agent's estimate</span>
          <span className="font-semibold text-foreground tabular-nums">{value}%</span>
        </div>
      </motion.div>
    )
  }

  return (
    <motion.div style={opacity === undefined ? undefined : { opacity }} className={className} title={tooltip}>
      <div
        className="w-full overflow-hidden rounded-full bg-[var(--grid-line-major)]"
        style={{ height: 'min(calc(4px * var(--inv, 1)), 8px)' }}
      >
        <div className="h-full rounded-full" style={{ width: `${value}%`, background: fill }} />
      </div>
      <div
        className="mt-1 flex w-full items-center justify-between gap-2 leading-none text-muted-foreground"
        style={{ fontSize: 'min(calc(9px * var(--inv, 1)), 26px)' }}
      >
        <span className="whitespace-nowrap">agent's estimate</span>
        <span className="font-semibold whitespace-nowrap text-foreground tabular-nums">{value}%</span>
      </div>
    </motion.div>
  )
}

/** Progress bar laid under the compact title in the far face; fades in at mid zoom. */
export function FarBar({
  live,
  quiet,
  opacity,
}: {
  live: Live
  quiet: boolean
  opacity: MotionValue<number> | number
}) {
  if (live.pct === null || live.pct === undefined) return null
  return <EstimateBar pct={live.pct} quiet={quiet} opacity={opacity} variant="screen" className="pointer-events-none mt-2 w-[82%]" />
}

/** Leaf boxes are one short row: a dot plus a slim estimate strip along the bottom edge. */
export function LeafLive({
  live,
  quiet,
  opacity,
}: {
  live?: Live
  quiet: boolean
  opacity: MotionValue<number> | number
}) {
  const now = useNow(30_000)
  const ago = formatAgo(live?.at, now)
  const pct = live?.pct
  const title = quiet
    ? `Quiet claim${ago ? ` · last signal ${ago}` : ''}`
    : live
      ? `${live.lines[0] || 'Working'}${live.lines[1] ? ` → ${live.lines[1]}` : ''}${ago ? ` · ${ago}` : ''}`
      : 'Working'
  return (
    <>
      <span aria-hidden className="ml-auto flex shrink-0 items-center pr-0.5" title={title}>
        <ActivityDot quiet={quiet} />
      </span>
      {pct !== null && pct !== undefined && Number.isFinite(pct) && (
        <motion.span
          aria-hidden
          style={{ opacity }}
          title={estimateTooltip(clampPct(pct))}
          className="pointer-events-none absolute inset-x-3 bottom-1 block h-[2.5px] overflow-hidden rounded-full bg-[var(--grid-line-major)]"
        >
          <span
            className="block h-full rounded-full"
            style={{ width: `${clampPct(pct)}%`, background: quiet ? 'var(--warning)' : 'var(--foreground)' }}
          />
        </motion.span>
      )}
    </>
  )
}

/**
 * Leaf boxes are 44 world units tall, so at close zoom (or after a dive) they swap their
 * single title row for a compact title + two status lines + age. Same data, no re-render on zoom.
 */
export function LeafClose({
  title,
  live,
  quiet,
  lastSignal,
  opacity,
}: {
  title: string
  live?: Live
  quiet: boolean
  lastSignal?: string
  opacity: MotionValue<number> | number
}) {
  const now = useNow(30_000)
  const ago = formatAgo(live?.at ?? lastSignal, now)
  const silent = minutesSince(lastSignal ?? live?.at, now)
  const pct = live?.pct
  const hasPct = pct !== null && pct !== undefined && Number.isFinite(pct)
  return (
    <motion.span
      aria-hidden
      style={{ opacity }}
      data-testid="leaf-live-close"
      className="pointer-events-none absolute inset-0 flex flex-col justify-center rounded-[6px] bg-card px-2.5 py-1 text-left"
    >
      <span className="flex items-center gap-1.5">
        <span className="truncate font-mono text-[10px] leading-[1.2] font-bold text-foreground">{title}</span>
        {hasPct && <span className="ml-auto shrink-0 font-mono text-[8px] leading-none text-muted-foreground tabular-nums">{clampPct(pct)}%</span>}
        <ActivityDot quiet={quiet} className={`${hasPct ? '' : 'ml-auto'} size-1.5 shadow-none`} />
      </span>
      {live ? (
        <>
          <span className="truncate font-mono text-[9px] leading-[1.2] font-semibold text-foreground">{live.lines[0] || 'Working'}</span>
          <span className="truncate font-mono text-[9px] leading-[1.2] text-muted-foreground">
            {live.lines[1] || 'No next step written'}
            {ago ? ` · ${ago}` : ''}
          </span>
        </>
      ) : (
        <>
          <span className="truncate font-mono text-[9px] leading-[1.2] font-semibold text-foreground">Quiet claim</span>
          <span className="truncate font-mono text-[9px] leading-[1.2] text-muted-foreground">
            no report{silent !== null ? ` for ${silent} min` : ' yet'}
          </span>
        </>
      )}
    </motion.span>
  )
}

/** Close zoom: the two status lines, the estimate bar and how long ago the agent wrote them. */
export function NearLiveCard({
  live,
  quiet = false,
  who,
  lastSignal,
}: {
  live?: Live
  quiet?: boolean
  who?: string
  lastSignal?: string
}) {
  const now = useNow(30_000)
  const ago = formatAgo(live?.at, now)
  const silent = minutesSince(lastSignal ?? live?.at, now)
  if (!live && !quiet) return null
  const name = (who || live?.who || '').trim()
  const tooltip = live
    ? `"${live.lines[0]}" → "${live.lines[1]}"${live.pct !== null && live.pct !== undefined ? ` · Agent's estimate: ${clampPct(live.pct)}%` : ''}${ago ? ` · ${ago}` : ''}`
    : undefined

  return (
    <div
      data-testid="box-live-near"
      title={tooltip}
      className="pointer-events-none mt-1.5 rounded-[5px] border border-border bg-card/85 px-2 py-1.5"
    >
      {live ? (
        <>
          <p className="line-clamp-1 text-[11px] leading-[1.3] font-semibold text-foreground">{live.lines[0] || 'Working'}</p>
          <p className="line-clamp-1 text-[11px] leading-[1.3] text-muted-foreground">
            {live.lines[1] || 'No next step written'}
          </p>
          {live.pct !== null && live.pct !== undefined && (
            <EstimateBar pct={live.pct} quiet={quiet} variant="box" className="mt-1.5" />
          )}
          <p className="mt-1.5 flex items-center gap-1.5 text-[9.5px] leading-none text-muted-foreground">
            <ActivityDot quiet={quiet} className="size-1.5 shadow-none" />
            <span className="truncate">
              {quiet ? 'Quiet' : 'Active'}
              {name ? ` · ${name}` : ''}
              {ago ? ` · ${ago}` : ''}
            </span>
          </p>
        </>
      ) : (
        <>
          <p className="flex items-center gap-1.5 text-[11px] leading-none font-semibold text-foreground">
            <ActivityDot quiet className="size-2" /> Quiet claim
          </p>
          <p className="mt-1.5 text-[9.5px] leading-none text-muted-foreground">
            {name ? `${name} · ` : ''}no report{silent !== null ? ` for ${silent} min` : ' yet'}
          </p>
        </>
      )}
    </div>
  )
}

/** Detail panel version of the live status: readable panel typography, same data. */
export function LiveDetail({ box }: { box?: ServerBox }) {
  const now = useNow(30_000)
  if (!box) return null
  const live = box.live
  const quiet = box.quiet === true
  if (!live && !quiet) return null
  const ago = formatAgo(live?.at ?? box.lastSignal, now)
  const silent = minutesSince(box.lastSignal ?? live?.at, now)
  const who = (live?.who || box.owner || box.by || '').trim()
  return (
    <section
      data-testid="live-detail"
      aria-label="Agent status"
      className={`mt-4 rounded-lg border p-3 ${quiet ? 'border-[var(--warning)]' : 'border-border'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold">
          <ActivityDot quiet={quiet} className="size-2 shadow-none" />
          {quiet ? 'Quiet claim' : 'Latest report'}
        </p>
        <span className="text-[11px] text-muted-foreground">{ago}</span>
      </div>
      {live ? (
        <>
          <p className="mt-2 text-[13px] leading-snug font-medium text-foreground">{live.lines[0] || 'No status line'}</p>
          {live.lines[1] && <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{live.lines[1]}</p>}
          {live.pct !== null && live.pct !== undefined && (
            <EstimateBar pct={live.pct} quiet={quiet} variant="panel" className="mt-2" />
          )}
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            {who ? `${who} · ` : ''}
            {quiet
              ? silent !== null
                ? `quiet for ${silent} min`
                : 'quiet'
              : ago
                ? `reported ${ago}`
                : 'reported recently'}
          </p>
        </>
      ) : (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {who ? `${who} · ` : ''}quiet{silent !== null ? ` for ${silent} min` : ''}. No status lines yet.
        </p>
      )}
    </section>
  )
}
