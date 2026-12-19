// Behaviors read-only note view (0.4.0 Laws, the Taste Boss).
// Renders one parsed behavior as a note with inline @ pills.

import type { ReactNode } from 'react'
import type { BehaviorSelection, GhostTarget, ParsedBehavior, ResolvedRef } from './types.ts'

export interface BehaviorViewProps {
  /** Parsed behavior from renderBehavior(). */
  parsed: ParsedBehavior
  /** Fly the map to a resolved pill's box (click / Enter / Space). */
  onOpenBox: (boxId: string, ref: ResolvedRef) => void
  /** Create a ghost box for a dashed pill (click / Enter / Space). */
  onCreateGhost: (ghost: GhostTarget, ref: ResolvedRef) => void
  /**
   * Called after the user highlights text and presses the floating Copy prompt button.
   * When omitted, copies the prompt with copyText(prompt, { title: 'Copy behavior prompt' }).
   */
  onCopyPrompt?: (prompt: string, selection: BehaviorSelection) => void | Promise<void>
  /** Disable pill actions while a ghost create is in flight. */
  busy?: boolean
  /** Optional accessible label override for the behavior note. */
  label?: string
}

/**
 * Read-only note rendering of one behavior with inline @ pills:
 * - resolved pills peek the box on hover/focus and call onOpenBox on activation;
 * - ghost pills render dashed and call onCreateGhost on activation;
 * - text stays selectable across pills; selecting lines shows a floating "Copy prompt"
 *   button that builds the prompt with buildPrompt() and calls onCopyPrompt (or copyText).
 */
export function BehaviorView(_props: BehaviorViewProps): ReactNode {
  return null
}

export default BehaviorView
