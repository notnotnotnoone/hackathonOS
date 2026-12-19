// Behaviors side-module panel (0.4.0 Laws, the Taste Boss).
// Lists every behavior as a note with pills; hover peeks, click flies, ghost pills create
// boxes, and highlight-to-copy produces the prompt with the files behind each part.

import type { ReactNode } from 'react'
import type { BehaviorRecord, BoxRef, GhostTarget } from './types.ts'

export interface BehaviorsPanelProps {
  behaviors: BehaviorRecord[]
  boxes: BoxRef[]
  loading?: boolean
  error?: string | null
  /** Reload behavior files from the server. */
  onRefresh?: () => void
  /** Called when a resolved pill is activated; the map closes this panel, selects and flies to the box. */
  onOpenBox: (boxId: string) => void
  /** Called when a dashed ghost pill is activated; create the ghost box on the map (add op). */
  onCreateGhost: (ghost: GhostTarget) => void | Promise<void>
  onClose: () => void
  /** Behavior name to scroll to and mark when opened from a box's Rules list. */
  focusName?: string | null
  /** Optional override for copying a behavior prompt; defaults to copyText. */
  onCopyPrompt?: (prompt: string) => void | Promise<void>
  className?: string
}

/**
 * Positioned material panel (consistent with Needs attention / DetailPanel: absolute on
 * the right, top-[132px], data-no-pan, data-map-panel, aria-label="Behaviors").
 * Shows loading, error and empty states, a Refresh action, and one BehaviorView per behavior.
 */
export function BehaviorsPanel(_props: BehaviorsPanelProps): ReactNode {
  return null
}

export default BehaviorsPanel
