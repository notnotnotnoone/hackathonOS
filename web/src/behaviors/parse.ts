// Behaviors V1 parser and resolver (0.4.0 Laws).
// Runtime relative imports MUST keep the `.ts` extension so plain Node tests can import this file directly.
//
// V1 format: short ON/IF blocks that refer to parts of the app as `@Box.member(args)` or
// `@Box.member`. `Box` matches a box title or box path ignoring case (a path looks like
// `voice/waveform`). Unknown names become ghost references instead of errors. When a name
// matches more than one box, pick the nearest box in the map tree from the behavior's home
// (opts.homeBoxId, or behavior.home resolved by stable box id first, then title/path, else
// the root) and record the alternatives in `ref.ambiguous`. Ties break deterministically by
// path, then id.

import type {
  BehaviorPart,
  BehaviorRecord,
  BoxRef,
  InlineSpan,
  ParsedBehavior,
  ParsedLine,
  RemovedBoxRef,
  ResolvedRef,
} from './types.ts'

/** A raw `@` reference token found in plain text, before resolution. */
export interface RawRefToken {
  /** Exact source token, e.g. "@Voice.release(audio)". */
  raw: string
  /** Box name without `@`: "Voice" or "voice/waveform". */
  boxName: string
  /** Member after the dot, when present: "release". */
  member?: string
  /** Text inside the parentheses, when present: "audio". */
  args?: string
  /** Character offsets in the scanned text. */
  start: number
  end: number
}

function isNameChar(ch: string | undefined): boolean {
  if (!ch) return false
  const code = ch.charCodeAt(0)
  return (
    (code >= 48 && code <= 57) || // 0-9
    (code >= 65 && code <= 90) || // A-Z
    (code >= 97 && code <= 122) || // a-z
    ch === '_' ||
    ch === '-' ||
    ch === '/'
  )
}

function isIdentStart(ch: string | undefined): boolean {
  if (!ch) return false
  const code = ch.charCodeAt(0)
  return (
    (code >= 65 && code <= 90) || // A-Z
    (code >= 97 && code <= 122) || // a-z
    ch === '_' ||
    ch === '$'
  )
}

function isIdentPart(ch: string | undefined): boolean {
  if (!ch) return false
  const code = ch.charCodeAt(0)
  return (code >= 48 && code <= 57) || isIdentStart(ch)
}

/** Find every `@` reference token in `text`, in order. Pure and deterministic. */
export function findRefTokens(text: string): RawRefToken[] {
  const tokens: RawRefToken[] = []
  if (typeof text !== 'string' || text.length === 0) return tokens

  let i = 0
  while (i < text.length) {
    if (text[i] !== '@' || !isNameChar(text[i + 1])) {
      i++
      continue
    }
    const start = i
    let pos = i + 1
    while (pos < text.length && isNameChar(text[pos])) pos++
    // A single internal space joins words in a multi-word title ("Cook now"), but only
    // when a member or argument list anchors the name so prose after a bare @Name is not eaten.
    while (text[pos] === ' ' && isNameChar(text[pos + 1])) {
      let probe = pos + 1
      while (probe < text.length && isNameChar(text[probe])) probe++
      let look = probe
      while (text[look] === ' ' && isNameChar(text[look + 1])) {
        look += 1
        while (look < text.length && isNameChar(text[look])) look++
      }
      if (text[look] !== '.' && text[look] !== '(') break
      pos = probe
    }
    const boxName = text.slice(start + 1, pos)

    let member: string | undefined
    if (text[pos] === '.' && isIdentStart(text[pos + 1])) {
      const memberStart = pos + 1
      let memberEnd = memberStart + 1
      while (memberEnd < text.length && isIdentPart(text[memberEnd])) memberEnd++
      member = text.slice(memberStart, memberEnd)
      pos = memberEnd
    }

    let args: string | undefined
    if (text[pos] === '(') {
      let depth = 0
      let scan = pos
      let closed = false
      while (scan < text.length) {
        const ch = text[scan]
        if (ch === '(') {
          depth++
        } else if (ch === ')') {
          depth--
          if (depth === 0) {
            closed = true
            break
          }
        }
        scan++
      }
      if (closed) {
        args = text.slice(pos + 1, scan).trim()
        pos = scan + 1
      }
      // Unbalanced parentheses: leave `(` out of the token.
    }

    const end = pos
    const token: RawRefToken = {
      raw: text.slice(start, end),
      boxName,
      ...(member !== undefined ? { member } : {}),
      ...(args !== undefined ? { args } : {}),
      start,
      end,
    }
    tokens.push(token)
    i = end
  }
  return tokens
}

type RefMatch = { box: BoxRef; matchedBy: 'title' | 'path' }

function normalizeBehaviorText(text: unknown): string {
  return typeof text === 'string' ? text.replace(/\r\n?/g, '\n') : ''
}

function normalizeName(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function indexBoxes(boxes: readonly BoxRef[]): Map<string, BoxRef> {
  const byId = new Map<string, BoxRef>()
  if (!Array.isArray(boxes)) return byId
  for (const box of boxes) {
    if (!box || typeof box !== 'object') continue
    if (!byId.has(box.id)) byId.set(box.id, box)
  }
  return byId
}

function findBoxMatches(boxes: readonly BoxRef[], boxName: string, pathOnly = false): RefMatch[] {
  const query = normalizeName(boxName)
  const matches: RefMatch[] = []
  if (!query || !Array.isArray(boxes)) return matches
  const seen = new Set<string>()
  for (const box of boxes) {
    if (!box || typeof box !== 'object') continue
    const titleHit = !pathOnly && normalizeName(box.title) === query
    const pathHit = normalizeName(box.path) === query
    if (!titleHit && !pathHit) continue
    if (seen.has(box.id)) continue
    seen.add(box.id)
    matches.push({ box, matchedBy: titleHit ? 'title' : 'path' })
  }
  return matches
}

function ancestorChain(box: BoxRef, byId: Map<string, BoxRef>): BoxRef[] {
  const chain: BoxRef[] = []
  const seen = new Set<string>()
  let current: BoxRef | undefined = box
  while (current && typeof current === 'object' && !seen.has(current.id)) {
    seen.add(current.id)
    chain.push(current)
    const parentId: string | null = current.parent
    current = typeof parentId === 'string' ? byId.get(parentId) : undefined
  }
  return chain
}

function boxDepth(box: BoxRef, byId: Map<string, BoxRef>): number {
  return ancestorChain(box, byId).length - 1
}

function treeDistance(a: BoxRef, b: BoxRef, byId: Map<string, BoxRef>): number {
  const chainA = ancestorChain(a, byId)
  const chainB = ancestorChain(b, byId)
  const indexA = new Map<string, number>()
  for (let i = 0; i < chainA.length; i++) {
    indexA.set(chainA[i].id, i)
  }
  for (let j = 0; j < chainB.length; j++) {
    const i = indexA.get(chainB[j].id)
    if (i !== undefined) return i + j
  }
  // Separate top-level trees meet at the implicit map root above both roots.
  return chainA.length + chainB.length
}

function distanceFromHome(box: BoxRef, home: BoxRef | undefined, byId: Map<string, BoxRef>): number {
  return home ? treeDistance(home, box, byId) : boxDepth(box, byId)
}

function compareMatches(
  a: RefMatch,
  b: RefMatch,
  home: BoxRef | undefined,
  byId: Map<string, BoxRef>,
): number {
  const distanceDiff = distanceFromHome(a.box, home, byId) - distanceFromHome(b.box, home, byId)
  if (distanceDiff !== 0) return distanceDiff
  const depthDiff = boxDepth(a.box, byId) - boxDepth(b.box, byId)
  if (depthDiff !== 0) return depthDiff
  const pathDiff = String(a.box.path ?? '').localeCompare(String(b.box.path ?? ''))
  if (pathDiff !== 0) return pathDiff
  return String(a.box.id ?? '').localeCompare(String(b.box.id ?? ''))
}

function pickNearest(matches: RefMatch[], home: BoxRef | undefined, byId: Map<string, BoxRef>): RefMatch {
  let best = matches[0]
  for (let i = 1; i < matches.length; i++) {
    if (compareMatches(matches[i], best, home, byId) < 0) best = matches[i]
  }
  return best
}

/**
 * Resolve a behavior `home` value to a box id. A home may be a stable box id
 * (written by the box panel for new/edited files), a box title, or a box path.
 * Ids win; titles and paths keep old files working. Returns undefined when
 * nothing on the current map matches.
 */
export function resolveHomeBoxId(home: unknown, boxes: readonly BoxRef[]): string | undefined {
  if (typeof home !== 'string') return undefined
  const raw = home.trim()
  if (!raw || !Array.isArray(boxes)) return undefined
  const byId = indexBoxes(boxes)
  if (byId.has(raw)) return raw
  const matches = findBoxMatches(boxes, raw)
  if (matches.length === 1) return matches[0].box.id
  if (matches.length > 1) return pickNearest(matches, undefined, byId).box.id
  return undefined
}

function resolveHomeBox(
  behavior: BehaviorRecord,
  boxes: readonly BoxRef[],
  byId: Map<string, BoxRef>,
  opts?: { homeBoxId?: string },
): BoxRef | undefined {
  const optId = opts?.homeBoxId
  if (typeof optId === 'string' && byId.has(optId)) return byId.get(optId)
  const resolved = resolveHomeBoxId(behavior.home, boxes)
  return resolved ? byId.get(resolved) : undefined
}

function normalizeRemovedBoxes(removed: readonly RemovedBoxRef[] | undefined): RemovedBoxRef[] {
  const out: RemovedBoxRef[] = []
  if (!Array.isArray(removed)) return out
  const seen = new Set<string>()
  for (const raw of removed as readonly unknown[]) {
    if (!raw) continue
    const item: RemovedBoxRef = typeof raw === 'string' ? { title: raw } : (raw as RemovedBoxRef)
    const title = typeof item.title === 'string' ? item.title.trim() : ''
    const path = typeof item.path === 'string' ? item.path.trim() : ''
    if (!title && !path) continue
    const key = `${title.toLowerCase()}\u0000${path.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ ...(title ? { title } : {}), ...(path ? { path } : {}) })
  }
  return out
}

function findRemovedMatch(removed: readonly RemovedBoxRef[], boxName: string): RemovedBoxRef | undefined {
  const query = normalizeName(boxName)
  if (!query) return undefined
  const matches: RemovedBoxRef[] = []
  for (const item of removed) {
    const titleHit = normalizeName(item.title) === query
    const pathHit = normalizeName(item.path) === query
    if (titleHit || pathHit) matches.push(item)
  }
  if (matches.length === 0) return undefined
  matches.sort((a, b) => {
    const titleDiff = String(a.title ?? '').localeCompare(String(b.title ?? ''))
    if (titleDiff !== 0) return titleDiff
    return String(a.path ?? '').localeCompare(String(b.path ?? ''))
  })
  return matches[0]
}

function classifyRole(trimmed: string): ParsedLine['role'] {
  if (trimmed === '') return 'blank'
  const upper = trimmed.toUpperCase()
  if (/^ELSE\b/.test(upper)) return 'branch'
  if (/^ON\b/.test(upper)) return 'on'
  if (/^IF\b/.test(upper)) return 'if'
  if (/^RETURN\b/.test(upper)) return 'return'
  if (trimmed.startsWith('#') || trimmed.startsWith('//')) return 'comment'
  return 'text'
}

/**
 * Parse one behavior and resolve every `@` reference against `boxes`.
 * - Lines keep their exact text: joining the spans of a line reproduces `line.text`.
 * - A leading front-matter block (`---` ... `---`) and a leading `# Title` heading are
 *   hidden from `lines`; the heading is still available through `behavior.title`.
 * - Parts are distinct and ordered by first mention: key `box:<id>` or `ghost:<lowercased name>`.
 * - A resolved box's `files` are `<box.path>/**` plus any declared `box.files` (deduplicated).
 *
 * The behavior text is normalized to LF line endings first (`\r\n` / `\r` -> `\n`), and every
 * line span and ref `start`/`end` offset refers to that normalized string.
 */
export function renderBehavior(
  behavior: BehaviorRecord,
  boxes: readonly BoxRef[],
  opts?: { homeBoxId?: string; removedBoxes?: readonly RemovedBoxRef[] },
): ParsedBehavior {
  const boxList = Array.isArray(boxes) ? boxes : []
  const boxById = indexBoxes(boxList)
  const removedList = normalizeRemovedBoxes(opts?.removedBoxes)
  const homeBox = resolveHomeBox(behavior, boxList, boxById, opts)
  const homeBoxId = homeBox ? homeBox.id : undefined

  const normalized = normalizeBehaviorText(behavior?.text)
  if (normalized === '') {
    return {
      behavior,
      lines: [],
      refs: [],
      parts: [],
      hasGhosts: false,
      ...(homeBoxId !== undefined ? { homeBoxId } : {}),
    }
  }

  const rawLines: Array<{ text: string; start: number }> = []
  let lineStart = 0
  while (lineStart <= normalized.length) {
    const nl = normalized.indexOf('\n', lineStart)
    if (nl === -1) {
      rawLines.push({ text: normalized.slice(lineStart), start: lineStart })
      break
    }
    rawLines.push({ text: normalized.slice(lineStart, nl), start: lineStart })
    lineStart = nl + 1
  }

  let frontStart = -1
  let frontEnd = -1
  if (rawLines.length > 0 && rawLines[0].text.trim() === '---') {
    for (let i = 1; i < rawLines.length; i++) {
      if (rawLines[i].text.trim() === '---') {
        frontStart = 0
        frontEnd = i
        break
      }
    }
  }

  let headingIndex = -1
  let probe = frontEnd >= 0 ? frontEnd + 1 : 0
  while (probe < rawLines.length && rawLines[probe].text.trim() === '') probe++
  if (probe < rawLines.length && rawLines[probe].text.trim().startsWith('#')) {
    headingIndex = probe
  }

  const visible: Array<{ text: string; start: number; end: number; index: number }> = []
  for (let r = 0; r < rawLines.length; r++) {
    if (r >= frontStart && r <= frontEnd) continue
    if (r === headingIndex) continue
    const raw = rawLines[r]
    visible.push({
      text: raw.text,
      start: raw.start,
      end: raw.start + raw.text.length,
      index: visible.length,
    })
  }

  const tokens = findRefTokens(normalized)
  let tokenCursor = 0
  const refs: ResolvedRef[] = []
  const lines: ParsedLine[] = []

  const resolveToken = (token: RawRefToken): ResolvedRef => {
    const base = {
      id: `r${refs.length}`,
      raw: token.raw,
      boxName: token.boxName,
      ...(token.member !== undefined ? { member: token.member } : {}),
      ...(token.args !== undefined ? { args: token.args } : {}),
      start: token.start,
      end: token.end,
    }
    const matches = findBoxMatches(boxList, token.boxName)
    if (matches.length > 0) {
      const chosen = matches.length === 1 ? matches[0] : pickNearest(matches, homeBox, boxById)
      return {
        ...base,
        kind: 'box',
        boxId: chosen.box.id,
        ...(matches.length > 1
          ? {
              ambiguous: {
                count: matches.length,
                pickedId: chosen.box.id,
                pickedPath: chosen.box.path,
                candidates: matches.map((match) => match.box.path).sort((a, b) => a.localeCompare(b)),
              },
            }
          : {}),
        matchedBy: chosen.matchedBy,
        boxPath: chosen.box.path,
      }
    }

    const written = token.boxName.trim()
    const label = written
    const segments = written.split('/')
    let title = written
    let parent: string | null = null
    if (segments.length > 1) {
      title = segments[segments.length - 1]
      const prefix = segments.slice(0, -1).join('/')
      const parentMatches = findBoxMatches(boxList, prefix, true)
      if (parentMatches.length > 0) {
        parent = pickNearest(parentMatches, homeBox, boxById).box.id
      }
    }
    const removedMatch = findRemovedMatch(removedList, token.boxName)
    return {
      ...base,
      kind: 'ghost',
      ghost: { title, parent, label },
      ...(removedMatch ? { warning: true } : {}),
    }
  }

  for (const lineInfo of visible) {
    const lineText = lineInfo.text
    const indentMatch = /^[ \t]*/.exec(lineText)
    const indent = indentMatch ? indentMatch[0] : ''
    let indentWidth = 0
    for (const ch of indent) indentWidth += ch === '\t' ? 2 : 1
    const depth = Math.floor(indentWidth / 2)
    const role = classifyRole(lineText.trim())

    while (tokenCursor < tokens.length && tokens[tokenCursor].end <= lineInfo.start) {
      tokenCursor++
    }
    const lineTokens: RawRefToken[] = []
    while (tokenCursor < tokens.length && tokens[tokenCursor].start < lineInfo.end) {
      const token = tokens[tokenCursor]
      tokenCursor++
      if (token.start >= lineInfo.start && token.end <= lineInfo.end) {
        lineTokens.push(token)
      }
    }

    const spans: InlineSpan[] = []
    const lineRefs: ResolvedRef[] = []
    let cursor = lineInfo.start
    for (const token of lineTokens) {
      if (token.start > cursor) {
        spans.push({ kind: 'text', text: normalized.slice(cursor, token.start) })
      }
      const ref = resolveToken(token)
      refs.push(ref)
      lineRefs.push(ref)
      spans.push({ kind: 'ref', ref })
      cursor = token.end
    }
    if (cursor < lineInfo.end) {
      spans.push({ kind: 'text', text: normalized.slice(cursor, lineInfo.end) })
    }

    lines.push({
      index: lineInfo.index,
      text: lineText,
      indent,
      depth,
      role,
      spans,
      refs: lineRefs,
    })
  }

  const parts: BehaviorPart[] = []
  const seenParts = new Set<string>()
  for (const ref of refs) {
    if (ref.kind === 'box') {
      const box = ref.boxId !== undefined ? boxById.get(ref.boxId) : undefined
      if (!box) continue
      const key = `box:${box.id}`
      if (seenParts.has(key)) continue
      seenParts.add(key)

      const seenFiles = new Set<string>()
      const files: string[] = []
      const allFiles = [box.path + '/**', ...(Array.isArray(box.files) ? box.files : [])]
      for (const file of allFiles) {
        if (!seenFiles.has(file)) {
          seenFiles.add(file)
          files.push(file)
        }
      }

      parts.push({
        key,
        kind: 'box',
        boxName: box.title,
        label: box.title,
        boxId: box.id,
        path: box.path,
        title: box.title,
        ...(box.note ? { note: box.note } : {}),
        ...(box.status ? { status: box.status } : {}),
        files,
      })
    } else {
      const key = `ghost:${ref.boxName.toLowerCase()}`
      if (seenParts.has(key)) continue
      seenParts.add(key)
      const ghost = ref.ghost ?? { title: ref.boxName, parent: null, label: ref.boxName }
      parts.push({
        key,
        kind: 'ghost',
        boxName: ghost.label,
        label: ghost.label,
        path: ghost.label,
        title: ghost.title,
        ...(ref.warning ? { warning: true } : {}),
        files: [],
      })
    }
  }

  return {
    behavior,
    lines,
    refs,
    parts,
    hasGhosts: refs.some((ref) => ref.kind === 'ghost'),
    ...(homeBoxId !== undefined ? { homeBoxId } : {}),
  }
}

/** Exported for callers that want one resolved reference's label; keeps the type import used. */
export type { ResolvedRef }
