// Highlight-to-copy prompt builder for Behaviors (0.4.0 Laws).
// Runtime relative imports MUST keep the `.ts` extension so plain Node tests can import this file directly.

import type { BehaviorPart, BehaviorRecord, ParsedBehavior } from './types.ts'

export interface BuildPromptInput {
  behavior: BehaviorRecord
  parsed: ParsedBehavior
  /** Highlighted lines/text, verbatim. */
  selectedText: string
  /** Display line indexes selected; when omitted, parts are matched from `selectedText`. */
  lineIndexes?: number[]
  /** Optional character offsets within behavior.text. */
  selection?: { start: number; end: number }
}

/** Distinct parts mentioned by a selection, in order of appearance. */
export function partsForSelection(_input: BuildPromptInput): BehaviorPart[] {
  throw new Error('partsForSelection is not implemented yet')
}

/**
 * Build the highlight-to-copy prompt from docs/PLAN.md (0.4 draft):
 * homing tag `[hos:<behavior.name>]`, the BEHAVIOR block with `selectedText`, and a PARTS
 * line for every distinct box or ghost the selected lines mention, with the files behind
 * each part (`- @Voice: voice/**  (note: ...)`), then the "Stay inside these parts" footer.
 * A ghost part says it does not exist yet and asks for a small placeholder in its own folder.
 */
export function buildPrompt(_input: BuildPromptInput): string {
  throw new Error('buildPrompt is not implemented yet')
}
