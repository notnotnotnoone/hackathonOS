// A small quiet "$" on a box tagged for one or more sponsor prizes. Hover or focus
// lists each prize, its sponsor, and whether the box qualifies or nearly does.

import { useRef, useState } from 'react'
import { bountyFitLabel, type BoxBounty } from './goalsView'

export default function BountyBadge({
  tags,
  boxTitle,
  className = '',
}: {
  tags: readonly BoxBounty[]
  boxTitle: string
  className?: string
}) {
  const popover = useRef<HTMLSpanElement>(null)
  const [flip, setFlip] = useState(false)
  if (!tags.length) return null
  // Open leftward when the list would run off the right edge of the window.
  const place = (badge: HTMLElement) => {
    const width = popover.current?.getBoundingClientRect().width ?? 0
    setFlip(badge.getBoundingClientRect().left + width > window.innerWidth - 8)
  }
  const noun = tags.length === 1 ? 'prize' : 'prizes'
  const details = tags
    .map((tag) => `${tag.prize || 'Prize not named'}, ${tag.sponsor || 'sponsor not listed'}: ${bountyFitLabel(tag)}`)
    .join('. ')
  return (
    <span
      className={`group relative inline-flex align-middle ${className}`}
      onPointerEnter={(e) => place(e.currentTarget)}
      onFocus={(e) => place(e.currentTarget)}
    >
      <button
        type="button"
        data-no-pan
        data-bounty-badge={tags.length}
        aria-label={`${boxTitle}: ${tags.length} ${noun} it could win. ${details}`}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') e.stopPropagation()
        }}
        className="press pointer-events-auto inline-flex items-center justify-center rounded-[5px] border border-border bg-card px-1 py-0.5 font-mono text-[10px] leading-none font-bold text-[var(--ink-soft)] shadow-[0_1px_0_var(--plastic-edge)] hover:border-[color-mix(in_srgb,var(--ink-soft)_45%,var(--border))] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--spec-1)]"
      >
        <span aria-hidden>$</span>
      </button>
      <span
        ref={popover}
        aria-hidden
        className={`pointer-events-none invisible absolute top-full z-50 mt-1 w-max max-w-[240px] opacity-0 transition-opacity duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 motion-reduce:transition-none ${flip ? 'right-0' : 'left-0'}`}
      >
        <span className="block rounded-[8px] border border-border bg-card px-2.5 py-2 text-left shadow-[0_4px_14px_-6px_var(--shadow-soft)]">
          <ul className="flex flex-col gap-1.5">
            {tags.map((tag) => (
              <li key={tag.bountyId}>
                <span className="block text-[11px] leading-snug font-bold text-foreground">{tag.prize || 'Prize not named'}</span>
                <span className="block font-mono text-[10px] leading-snug text-muted-foreground">
                  {tag.sponsor || 'Sponsor not listed'}
                </span>
                <span
                  className={`block font-mono text-[10px] leading-snug ${
                    tag.fit === 'ready' ? 'font-bold text-foreground' : 'text-[var(--ink-soft)]'
                  }`}
                >
                  {bountyFitLabel(tag)}
                </span>
              </li>
            ))}
          </ul>
        </span>
      </span>
    </span>
  )
}
