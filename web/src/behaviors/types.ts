// Behaviors (0.4.0 Laws): shared types for the V1 behavior format, parsed
// references and the behaviors shown in the side module and playground.
// Pure types only, so plain Node tests can import the parser files directly.

/** One behavior file: `.canvas/data/behaviors/<name>.md`. */
export interface BehaviorRecord {
  /** File slug without `.md`, e.g. "voice-submit". */
  name: string
  /** Human title: the first `# Heading` line, or a prettified slug. */
  title: string
  /** Behavior body without any leading front-matter block. */
  text: string
  /**
   * Optional home box from front matter (`home: <box id>` for new files, or a box
   * title/path in older files), used for the box's Rules list and nearest-box resolution.
   */
  home?: string
}

/** A box name that used to be on the map, so references to it show as warning ghosts. */
export interface RemovedBoxRef {
  /** Deleted box title, e.g. "Voice". */
  title?: string
  /** Deleted box path, e.g. "voice/waveform". */
  path?: string
  /** Deleted box id, so a behavior whose home was that id still warns. */
  id?: string
}

/** A map box as the parser sees it. The map page builds these from the server boxes. */
export interface BoxRef {
  id: string
  parent: string | null
  title: string
  /** kebab-case path from titles joined by `/`, e.g. "voice/waveform". */
  path: string
  note?: string
  status?: 'ghost' | 'building' | 'solid'
  owner?: string
  /** Extra file globs the box declares (`box.files`); the box always owns `<path>/**`. */
  files?: string[]
}

/** Where a ghost reference would create its box if the owner clicks it. */
export interface GhostTarget {
  /** Title for the new ghost box: the last path segment, or the whole name for a bare name. */
  title: string
  /** Suggested parent box id when the reference looks like a path (`@voice/waveform` -> box at path "voice"), else null. */
  parent: string | null
  /** Display label for the pill, e.g. "Network" or "voice/waveform". */
  label: string
}

/** One `@` reference in behavior text, after name resolution. */
export interface ResolvedRef {
  /** Unique per occurrence in a parsed behavior, e.g. "r0", "r1". */
  id: string
  /** Exact source token, e.g. "@Voice.release(audio)" or "@Voice.minDuration". */
  raw: string
  /** The box name part, without `@`: "Voice" or "voice/waveform". */
  boxName: string
  /** Member after the dot, when present: "release". */
  member?: string
  /** Text inside the parentheses, when present: "audio". */
  args?: string
  /** Character offsets of the whole token in behavior.text. */
  start: number
  end: number
  /** `box` when a map box matched; `ghost` when no box exists yet. */
  kind: 'box' | 'ghost'
  /** Resolved box id when kind === 'box'. */
  boxId?: string
  /** Present when kind === 'ghost': what clicking the pill would create. */
  ghost?: GhostTarget
  /** Present when more than one box matched `boxName`: the pick made by nearest-to-home and its alternatives. */
  ambiguous?: {
    count: number
    pickedId: string
    pickedPath: string
    candidates: string[]
  }
  /** True for a reference whose box no longer exists (deleted-box warning ghost). */
  warning?: boolean
  /** Whether the box matched by title or by path. */
  matchedBy?: 'title' | 'path'
  /** Path of the resolved box (when kind === 'box'), for labels and peeks. */
  boxPath?: string
}

export interface TextSpan {
  kind: 'text'
  text: string
}

export interface RefSpan {
  kind: 'ref'
  ref: ResolvedRef
}

export type InlineSpan = TextSpan | RefSpan

/** One display line of a behavior, keeping the exact characters in `spans`. */
export interface ParsedLine {
  /** 0-based index within `ParsedBehavior.lines` (after hidden front matter is removed). */
  index: number
  /** Original line without its newline. */
  text: string
  /** Leading whitespace (spaces/tabs) of the line. */
  indent: string
  /** Number of 2-space indent steps (rounded down), for block indentation. */
  depth: number
  /**
   * Line shape for styling:
   * - `on`: an `ON ...:` block opener
   * - `if`: an `IF ...:` block opener
   * - `branch`: an `ELSE` / `ELSE IF ...:` style line
   * - `return`: a `RETURN` statement
   * - `comment`: starts with `#` or `//` inside the body
   * - `text`: any other statement or prose line
   * - `blank`: empty or whitespace-only line
   */
  role: 'on' | 'if' | 'branch' | 'return' | 'comment' | 'text' | 'blank'
  /** Every character of `text`, split into plain text and pill spans, in order. Empty text spans are omitted. */
  spans: InlineSpan[]
  /** References on this line, in order. */
  refs: ResolvedRef[]
}

/** One distinct part a behavior mentions: a resolved box or a ghost. */
export interface BehaviorPart {
  /** Stable key: `box:<boxId>` or `ghost:<lowercased name>`. */
  key: string
  kind: 'box' | 'ghost'
  /** Display name without `@`, e.g. "Voice" (for ghosts, as written). */
  boxName: string
  /** Short label for the PARTS list / peek heading, e.g. "Voice". */
  label: string
  boxId?: string
  /** Real box path (kind === 'box') or ghost label (kind === 'ghost'). */
  path?: string
  title: string
  note?: string
  status?: 'ghost' | 'building' | 'solid'
  /** True for a ghost whose box was removed from the map. */
  warning?: boolean
  /** Files behind the part: `<box.path>/**` plus declared `box.files`; empty for ghosts. */
  files: string[]
}

export interface ParsedBehavior {
  behavior: BehaviorRecord
  /** Display lines; leading front matter and a leading `# Title` heading are stripped and skipped. */
  lines: ParsedLine[]
  /** Every reference in order. */
  refs: ResolvedRef[]
  /** Distinct parts in order of first mention. */
  parts: BehaviorPart[]
  /** True when any reference is a ghost. */
  hasGhosts: boolean
  /** Home box id used for ambiguous-name resolution, when one was found. */
  homeBoxId?: string
}

/** A text selection inside one rendered behavior, as reported by BehaviorView. */
export interface BehaviorSelection {
  /** Selected text, verbatim from the DOM selection (trailing newline trimmed). */
  text: string
  /** Display line indexes covered by the selection, ascending. */
  lineIndexes: number[]
  /** Distinct parts mentioned by references inside the selected text/lines. */
  parts: BehaviorPart[]
  /** References inside the selection, in order of appearance. */
  refs: ResolvedRef[]
}
