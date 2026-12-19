// Highlight-to-copy prompt builder for Behaviors (0.4.0 Laws).
// Runtime relative imports MUST keep the `.ts` extension so plain Node tests can import this file directly.

import type { BehaviorPart, BehaviorRecord, ParsedBehavior, ResolvedRef } from './types.ts'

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

function toLF(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n') : ''
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function refPartKey(ref: ResolvedRef): string {
  if (ref.kind === 'box') return `box:${ref.boxId ?? ''}`
  const name = typeof ref.boxName === 'string' ? ref.boxName.toLowerCase() : ''
  return `ghost:${name}`
}

/** Distinct parts mentioned by a selection, in order of appearance. */
export function partsForSelection(input: BuildPromptInput): BehaviorPart[] {
  const parsed = input.parsed
  const refs = Array.isArray(parsed?.refs) ? parsed.refs : []
  const behaviorText = toLF(input.behavior?.text ?? parsed?.behavior?.text)
  const selection = input.selection
  const hasValidSelection =
    !!selection &&
    typeof selection.start === 'number' &&
    typeof selection.end === 'number' &&
    Number.isFinite(selection.start) &&
    Number.isFinite(selection.end) &&
    selection.start >= 0 &&
    selection.start < selection.end &&
    selection.end <= behaviorText.length

  let selectedRefs: ResolvedRef[] = []
  if (hasValidSelection && selection) {
    selectedRefs = refs.filter((ref) => ref.end > selection.start && ref.start < selection.end)
  } else if (Array.isArray(input.lineIndexes) && input.lineIndexes.length > 0) {
    const wanted = new Set<number>()
    for (const index of input.lineIndexes) {
      if (typeof index === 'number' && Number.isFinite(index)) wanted.add(index)
    }
    const lines = Array.isArray(parsed?.lines) ? parsed.lines : []
    for (const line of lines) {
      if (!wanted.has(line.index)) continue
      for (const ref of line.refs) selectedRefs.push(ref)
    }
  } else {
    const selectedText = typeof input.selectedText === 'string' ? input.selectedText : ''
    for (const ref of refs) {
      if (!ref) continue
      if (typeof ref.raw === 'string' && selectedText.includes(ref.raw)) {
        selectedRefs.push(ref)
        continue
      }
      if (typeof ref.boxName === 'string' && ref.boxName.length > 0) {
        const pattern = new RegExp(`@${escapeRegExp(ref.boxName)}(?=\\b|[.(])`, 'i')
        if (pattern.test(selectedText)) selectedRefs.push(ref)
      }
    }
  }

  const partsByKey = new Map<string, BehaviorPart>()
  const parsedParts = Array.isArray(parsed?.parts) ? parsed.parts : []
  for (const part of parsedParts) {
    if (part && typeof part.key === 'string') partsByKey.set(part.key, part)
  }

  const out: BehaviorPart[] = []
  const seenKeys = new Set<string>()
  for (const ref of selectedRefs) {
    const key = refPartKey(ref)
    if (seenKeys.has(key)) continue
    const part = partsByKey.get(key)
    if (!part) continue
    seenKeys.add(key)
    out.push(part)
  }
  return out
}

function normalizeSelectedText(value: unknown): string {
  let text = toLF(value)
  // Trim trailing whitespace/newlines, then drop only leading blank lines.
  text = text.replace(/\s+$/, '')
  text = text.replace(/^(?:[^\S\n]*\n)+/, '')
  return text
}

function oneLineNote(note: string): string {
  return note.replace(/\s+/g, ' ').trim()
}

/**
 * Build the highlight-to-copy prompt from docs/PLAN.md (0.4 draft):
 * homing tag `[hos:<behavior.name>]`, the BEHAVIOR block with `selectedText`, and a PARTS
 * line for every distinct box or ghost the selected lines mention, with the files behind
 * each part (`- @Voice: voice/**  (note: ...)`), then the "Stay inside these parts" footer.
 * A ghost part says it does not exist yet and asks for a small placeholder in its own folder.
 */
export function buildPrompt(input: BuildPromptInput): string {
  const selected = normalizeSelectedText(input.selectedText)
  const parts = partsForSelection(input)
  const name = typeof input.behavior?.name === 'string' ? input.behavior.name : ''

  const partLines = parts.map((part) => {
    if (part.kind === 'ghost') {
      return `- @${part.boxName}: does not exist yet - create a small placeholder in its own folder`
    }
    const files = Array.isArray(part.files) ? part.files.join(', ') : ''
    const note = part.note ? `  (note: ${oneLineNote(part.note)})` : ''
    return `- @${part.boxName}: ${files}${note}`
  })

  return [
    `[hos:${name}]`,
    'Implement exactly this behavior. Each @ name is a part of our app;',
    "the files for each are listed below. If a part it names doesn't exist",
    'yet, create it as a small placeholder in its own folder and tell me.',
    '',
    `BEHAVIOR (${name}; edit it with hos behavior-save if it's wrong):`,
    selected,
    '',
    'PARTS:',
    partLines.length > 0 ? partLines.join('\n') : '(none)',
    '',
    'Stay inside these parts. If the behavior is wrong, fix it with',
    'hos behavior-save and say why in your report.',
  ].join('\n')
}
