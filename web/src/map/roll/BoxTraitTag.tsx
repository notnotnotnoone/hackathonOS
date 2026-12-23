// Plain level or Sealed text on a map box (Spin 0.7.0): a small square
// plastic tag in the map's own style, readable and never a progress bar.

import type { CSSProperties } from 'react'
import { boxFaceText } from './traitsView'

export function BoxTraitTag({
  box,
  level = 0,
  className = '',
  style,
}: {
  box: unknown
  level?: number
  className?: string
  style?: CSSProperties
}) {
  const text = boxFaceText(box, level)
  if (!text.level && !text.sealed) return null
  const label = text.sealed ? 'Sealed' : (text.level as string)
  return (
    <span
      data-box-trait={text.sealed ? 'sealed' : 'level'}
      title={text.sealed ? 'Sealed: behaviors passed, left out of the roll.' : `Level ${text.level?.replace('Lv. ', '')}`}
      className={`pointer-events-none inline-flex shrink-0 items-center rounded-[5px] border border-border bg-card px-1.5 py-0.5 font-dot text-[11px] leading-none font-bold tracking-[0.02em] text-foreground shadow-[0_1px_0_var(--plastic-edge)] ${className}`}
      style={style}
    >
      {label}
    </span>
  )
}
