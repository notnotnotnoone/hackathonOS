// Box ownership for behaviors (0.4.0 box-behaviors): a behavior whose front-matter
// `home` resolves to a box is a Rule of that box; a behavior that only mentions the
// box is "Mentioned in". Pure functions so plain Node tests can import this file.
//
// Runtime relative imports MUST keep the `.ts` extension so plain Node tests can import it.

import { renderBehavior, resolveHomeBoxId } from './parse.ts'
import type { BehaviorRecord, BoxRef, RemovedBoxRef } from './types.ts'

export { resolveHomeBoxId }

/** The box id a behavior belongs to (its `home`), or undefined when it has no matching home. */
export function behaviorHomeBoxId(behavior: BehaviorRecord, boxes: readonly BoxRef[]): string | undefined {
  if (!behavior || typeof behavior !== 'object') return undefined
  return resolveHomeBoxId(behavior.home, boxes)
}

/** Distinct ids of boxes a behavior mentions with `@Box...` references, in first-mention order. */
export function behaviorMentionedBoxIds(
  behavior: BehaviorRecord,
  boxes: readonly BoxRef[],
  removedBoxes?: readonly RemovedBoxRef[],
): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  try {
    const parsed = renderBehavior(behavior, boxes, removedBoxes && removedBoxes.length ? { removedBoxes } : undefined)
    for (const ref of parsed.refs) {
      if (ref.kind !== 'box' || !ref.boxId || seen.has(ref.boxId)) continue
      seen.add(ref.boxId)
      out.push(ref.boxId)
    }
  } catch {
    // A malformed behavior never breaks grouping.
  }
  return out
}

/** True when the behavior mentions `boxId` with an `@` reference. */
export function behaviorMentionsBox(behavior: BehaviorRecord, boxes: readonly BoxRef[], boxId: string): boolean {
  return behaviorMentionedBoxIds(behavior, boxes).includes(boxId)
}

/**
 * Split the behaviors connected to one box:
 * - rules: behaviors whose `home` is this box;
 * - mentioned: behaviors that are not owned by this box and mention it.
 * A behavior owned by this box appears only in rules, even when it mentions the box too.
 */
export function partitionBoxBehaviors(
  behaviors: readonly BehaviorRecord[],
  boxes: readonly BoxRef[],
  boxId: string,
): { rules: BehaviorRecord[]; mentioned: BehaviorRecord[] } {
  const rules: BehaviorRecord[] = []
  const mentioned: BehaviorRecord[] = []
  if (!boxId || !Array.isArray(behaviors)) return { rules, mentioned }
  for (const behavior of behaviors) {
    if (!behavior || typeof behavior.name !== 'string') continue
    if (behaviorHomeBoxId(behavior, boxes) === boxId) {
      rules.push(behavior)
      continue
    }
    if (behaviorMentionedBoxIds(behavior, boxes).includes(boxId)) mentioned.push(behavior)
  }
  return { rules, mentioned }
}

/** Number of owned rules per box id. Boxes without rules are absent, so a quiet map stays quiet. */
export function countOwnedBehaviors(behaviors: readonly BehaviorRecord[], boxes: readonly BoxRef[]): Record<string, number> {
  const counts: Record<string, number> = {}
  if (!Array.isArray(behaviors) || !Array.isArray(boxes)) return counts
  for (const behavior of behaviors) {
    if (!behavior || typeof behavior.name !== 'string') continue
    const homeId = behaviorHomeBoxId(behavior, boxes)
    if (!homeId) continue
    counts[homeId] = (counts[homeId] ?? 0) + 1
  }
  return counts
}

export interface BehaviorHomeGroup {
  boxId: string | null
  title: string
  path?: string
  box?: BoxRef
  behaviors: BehaviorRecord[]
}

/**
 * Group behaviors by their home box, in the boxes' own order. Behaviors without a
 * resolvable home land in a final group with `boxId: null` ("No home box").
 */
export function groupBehaviorsByHome(behaviors: readonly BehaviorRecord[], boxes: readonly BoxRef[]): BehaviorHomeGroup[] {
  const byBox = new Map<string, BehaviorRecord[]>()
  const unowned: BehaviorRecord[] = []
  if (Array.isArray(behaviors)) {
    for (const behavior of behaviors) {
      if (!behavior || typeof behavior.name !== 'string') continue
      const homeId = behaviorHomeBoxId(behavior, boxes)
      if (!homeId) {
        unowned.push(behavior)
        continue
      }
      const list = byBox.get(homeId)
      if (list) list.push(behavior)
      else byBox.set(homeId, [behavior])
    }
  }
  const groups: BehaviorHomeGroup[] = []
  const seen = new Set<string>()
  if (Array.isArray(boxes)) {
    for (const box of boxes) {
      if (!box || seen.has(box.id)) continue
      seen.add(box.id)
      const owned = byBox.get(box.id)
      if (!owned || !owned.length) continue
      groups.push({ boxId: box.id, title: box.title, path: box.path, box, behaviors: owned })
    }
  }
  if (unowned.length) groups.push({ boxId: null, title: 'No home box', behaviors: unowned })
  return groups
}

/** First non-empty line of a behavior body, without a leading Markdown `#` marker. */
function firstLineOf(text: string): string {
  const lines = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed) return trimmed.replace(/^#+\s*/, '')
  }
  return ''
}

/** Lowercase slug for a behavior name from its first line, e.g. "# One-tap add" -> "one-tap-add". */
export function slugFromFirstLine(text: string, fallback = 'behavior'): string {
  const raw = firstLineOf(text)
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '')
  const base = raw || String(fallback ?? 'behavior').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
  return base || 'behavior'
}

/** Slug suggested from the first line; appends -2, -3, ... when that name is already taken. */
export function suggestBehaviorName(
  text: string,
  existingNames: readonly string[] = [],
  fallback = 'behavior',
): string {
  const base = slugFromFirstLine(text, fallback)
  const taken = new Set(
    (Array.isArray(existingNames) ? existingNames : []).map((n) => String(n ?? '').trim().toLowerCase()).filter(Boolean),
  )
  if (!taken.has(base)) return base
  for (let n = 2; n < 10000; n++) {
    const suffix = `-${n}`
    const candidate = `${base.slice(0, 60 - suffix.length).replace(/-+$/g, '')}${suffix}`
    if (!taken.has(candidate)) return candidate
  }
  return base
}

/**
 * Put `home: <home>` in a leading front-matter block. Removes the block when home is
 * empty and none existed; replaces an existing home line instead of duplicating it.
 */
export function withHomeFrontMatter(text: string, home: string): string {
  const cleanHome = String(home ?? '').trim().replace(/[\r\n]+/g, ' ')
  const normalized = String(text ?? '').replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  if (lines.length > 0 && lines[0].trim() === '---') {
    let close = -1
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') {
        close = i
        break
      }
    }
    if (close !== -1) {
      const inner = lines.slice(1, close)
      const rest = lines.slice(close + 1)
      let replaced = false
      const nextInner: string[] = []
      for (const line of inner) {
        if (/^\s*home\s*:/i.test(line)) {
          if (!replaced) {
            if (cleanHome) nextInner.push(`home: ${cleanHome}`)
            replaced = true
          }
          continue
        }
        nextInner.push(line)
      }
      if (cleanHome && !replaced) nextInner.unshift(`home: ${cleanHome}`)
      const body = rest.join('\n')
      if (!nextInner.length) return body.replace(/^\n+/, '')
      return `---\n${nextInner.join('\n')}\n---\n${body}`
    }
  }
  if (!cleanHome) return normalized
  return `---\nhome: ${cleanHome}\n---\n${normalized}`
}

/** Prettify a behavior slug into a title: "voice-submit" -> "Voice submit". */
export function titleFromBehaviorName(name: string): string {
  const spaced = String(name ?? '').replace(/[-_\s]+/g, ' ').trim()
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : spaced
}

/** Draft title: the `# Heading` line when present, else the prettified slug. */
export function behaviorTitleFromText(text: string, fallbackName = 'behavior'): string {
  const normalized = String(text ?? '').replace(/\r\n?/g, '\n')
  for (const line of normalized.split('\n')) {
    const m = /^#\s+(.+?)\s*#*\s*$/.exec(line)
    if (m) return m[1].trim()
  }
  return titleFromBehaviorName(fallbackName)
}

export interface RawBehaviorParts {
  home?: string
  body: string
  title: string
}

/** Split raw behavior markdown into front-matter home, trimmed body and title (mirrors the server parser). */
export function splitBehaviorRaw(raw: string, fallbackName = 'behavior'): RawBehaviorParts {
  let content = String(raw ?? '')
  if (content.charCodeAt(0) === 0xfeff) content = content.slice(1)
  const lines = content.replace(/\r\n?/g, '\n').split('\n')
  let bodyLines = lines
  let home = ''
  if (lines.length > 0 && lines[0].trim() === '---') {
    let close = -1
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') {
        close = i
        break
      }
    }
    if (close !== -1) {
      for (let i = 1; i < close; i++) {
        const m = /^home\s*:\s*(.+?)\s*$/i.exec(lines[i].trim())
        if (!m) continue
        let value = m[1].trim()
        if (
          value.length >= 2 &&
          ((value[0] === '"' && value[value.length - 1] === '"') || (value[0] === "'" && value[value.length - 1] === "'"))
        ) {
          value = value.slice(1, -1).trim()
        }
        home = value
        break
      }
      bodyLines = lines.slice(close + 1)
    }
  }
  let start = 0
  let end = bodyLines.length
  while (start < end && bodyLines[start].trim() === '') start++
  while (end > start && bodyLines[end - 1].trim() === '') end--
  const finalLines = bodyLines.slice(start, end)
  const body = finalLines.join('\n')
  const fallback = String(fallbackName || 'behavior')
  return { ...(home ? { home } : {}), body, title: behaviorTitleFromText(body, fallback) }
}
