// Behaviors V1 parser and resolver (0.4.0 Laws).
// Runtime relative imports MUST keep the `.ts` extension so plain Node tests can import this file directly.
//
// V1 format: short ON/IF blocks that refer to parts of the app as `@Box.member(args)` or
// `@Box.member`. `Box` matches a box title or box path ignoring case (a path looks like
// `voice/waveform`). Unknown names become ghost references instead of errors. When a name
// matches more than one box, pick the nearest box in the map tree from the behavior's home
// (opts.homeBoxId, or behavior.home resolved by title/path, else the root) and record the
// alternatives in `ref.ambiguous`. Ties break deterministically by path, then id.

import type { BehaviorRecord, BoxRef, ParsedBehavior, ResolvedRef } from './types.ts'

/** A raw `@` reference token found in plain text, before resolution. */
export interface RawRefToken {
  /** Exact source token, e.g. "@Voice.release(audio)". */
  raw: string
  /** Box name without `@`: "Voice" or "voice/waveform". */
  boxName: string
  /** Member after the dot, when present. */
  member?: string
  /** Text inside the parentheses, when present. */
  args?: string
  /** Character offsets in the scanned text. */
  start: number
  end: number
}

/** Find every `@` reference token in `text`, in order. Pure and deterministic. */
export function findRefTokens(_text: string): RawRefToken[] {
  throw new Error('findRefTokens is not implemented yet')
}

/**
 * Parse one behavior and resolve every `@` reference against `boxes`.
 * - Lines keep their exact text: joining the spans of a line reproduces `line.text`.
 * - A leading front-matter block (`---` ... `---`) and a leading `# Title` heading are
 *   hidden from `lines`; the heading is still available through `behavior.title`.
 * - Parts are distinct and ordered by first mention: key `box:<id>` or `ghost:<lowercased name>`.
 * - A resolved box's `files` are `<box.path>/**` plus any declared `box.files` (deduplicated).
 */
export function renderBehavior(
  _behavior: BehaviorRecord,
  _boxes: readonly BoxRef[],
  _opts?: { homeBoxId?: string },
): ParsedBehavior {
  throw new Error('renderBehavior is not implemented yet')
}

/** Exported for callers that want one resolved reference's label; keeps the type import used. */
export type { ResolvedRef }
