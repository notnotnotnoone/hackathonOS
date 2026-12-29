// Prompt builders for the two map-level chats ("Draw my map" and "Build slice")
// and the pure validator for map-draft.json. Every copied prompt follows the
// anatomy in docs/PLAN.md section 4.3: homing tag, rules reminder, idea, task,
// fence, finish. No DOM or network access, so plain Node can import this file.

import type { MapNode } from './data'

export const HOMING_TAG = '[hos:map]'

/** One line: the fallback for harnesses that skip AGENTS.md. */
export const RULES_REMINDER = 'Read AGENTS.md. Report with hos. Stay inside your box.'

/**
 * Short footer appended to every copied prompt. It mirrors tools/protocol.md
 * (the canonical text) rule for rule; tests check that every protocol
 * rule's `hos` command names appear on the matching footer line.
 */
export const REPORT_PROTOCOL_FOOTER = `REPORT PROTOCOL (the shared map shows only what you record):
1. \`hos claim <box>\` before editing; if the server is unreachable, stop. \`hos watch\` once per session (shares times, branch, model and token counts only).
2. \`hos update <box> --pct <0-100> "<done>" "<next>"\` after each major step. A report covers every box you touched and the choices you made that the human did not ask for.
3. \`hos done <box>\` finishes and frees a box.
4. \`hos need "<question>"\` asks the team; \`hos ping <name> "<message>"\` asks one person.
5. \`hos handoff <box> "<done, next, gotchas>"\` after pushing; \`hos release <box>\` gives it back without a note.
6. \`hos next\`, \`hos add\`, \`hos set\` and \`hos suggest\` pick work and keep the map current.
7. Offline, \`hos update\`, \`hos report\`, \`hos need\` and \`hos ping\` queue; \`hos claim\`, \`hos release\`, \`hos handoff\` and \`hos done\` do not.
8. A claim with no \`hos update\` or other \`hos\` call is marked quiet at 20 minutes and released at 45.
9. Before you push, spawn a fresh reviewer sub-agent with the red-team skill. It records \`hos review <box> pass|skip|fail|hold "<reason>"\`, adding \`--visible\` if a user can see the change. If no review is needed, record \`hos review <box> skip "<why>"\`.
10. A verdict covers the exact commit in your checkout; edits and rebases need a new \`hos review\`. \`hos gate install\` once per clone. After merging, \`hos merged <box>\` on the default branch.
11. Behaviors stay true: \`hos behavior-show <name>\`, \`hos behavior-save <name> <file>\`; raise conflicts. Each has one \`mermaid\` flowchart of the journey and the choices the human would argue about, no code; change it only with their yes.`

/** Footer with the prompt's box path filled in. Without one, keeps `<box>`. */
export function reportProtocolFooter(boxPath = '<box>'): string {
  const box = boxPath.trim() || '<box>'
  return REPORT_PROTOCOL_FOOTER.replaceAll('<box>', box)
}

/** Box path the `hos` command expects: lowercase kebab-case titles joined by `/`. */
export function hosBoxPath(titles: readonly string[]): string {
  return titles
    .map((title) => title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'box')
    .join('/')
}

export interface ExistingBox {
  title: string
  note?: string
  parent?: string | null
  x?: number
  y?: number
}

export interface MapDraftBox {
  title: string
  note: string
  parent: string | null
  x: number
  y: number
  status: 'ghost'
  owner?: ''
}

export interface MapDraft {
  boxes: MapDraftBox[]
  links: [string, string][]
}

export interface DraftCheck {
  ok: boolean
  errors: string[]
  /** Present only when ok is true. */
  draft?: MapDraft
}

/** Layout grid shared with the React map: 210 px across, 130 px down, from 40, 40. */
export const GRID_START = 40
export const COL_STEP = 210
export const ROW_STEP = 130

/**
 * One tiny worked example of the exact map-draft.json shape. Kept as data so
 * the prompt and the tests can never drift apart.
 */
export const MAP_DRAFT_EXAMPLE: MapDraft = {
  boxes: [
    {
      title: 'Voice',
      note: 'Student talks out loud and the app hears the question.',
      parent: null,
      x: 40,
      y: 40,
      status: 'ghost',
      owner: '',
    },
    {
      title: 'Quiz brain',
      note: 'Turns your notes into questions and asks follow-ups.',
      parent: null,
      x: 250,
      y: 40,
      status: 'ghost',
      owner: '',
    },
    {
      title: 'Screen',
      note: 'Shows each quiz card and the conversation around it.',
      parent: null,
      x: 460,
      y: 40,
      status: 'ghost',
      owner: '',
    },
    {
      title: 'Progress',
      note: 'Shows what you have mastered and what to revisit.',
      parent: null,
      x: 40,
      y: 170,
      status: 'ghost',
      owner: '',
    },
  ],
  links: [
    ['Voice', 'Quiz brain'],
    ['Quiz brain', 'Screen'],
    ['Quiz brain', 'Progress'],
  ],
}

const exampleJson = () => JSON.stringify(MAP_DRAFT_EXAMPLE, null, 2)

/**
 * Prompt for the Draw my map chat: turns the idea plus whatever boxes
 * already exist into map-draft.json, then imports it with `hos map-import`.
 */
export function drawMapPrompt(
  idea: string,
  existingBoxes: readonly ExistingBox[] = [],
  links: readonly (readonly [string, string])[] = [],
): string {
  const ideaLine = idea.trim() || '(no idea written yet)'
  const boxesBlock = existingBoxes.length
    ? existingBoxes
        .map((b) => {
          const note = b.note?.trim() ? b.note : '(no note yet)'
          const extras: string[] = []
          if (b.parent) extras.push(`parent: "${b.parent}"`)
          if (typeof b.x === 'number' && typeof b.y === 'number') extras.push(`x: ${b.x}, y: ${b.y}`)
          return `- "${b.title}": ${note}${extras.length ? ` (${extras.join('; ')})` : ''}`
        })
        .join('\n')
    : '- (none yet: the map is empty)'
  const linksBlock = links.length
    ? links.map(([a, b]) => `- ["${a}", "${b}"]`).join('\n')
    : '- (none yet)'

  return `${HOMING_TAG}
${RULES_REMINDER}

Draw the map of this app. Write no app code.

IDEA:
${ideaLine}

EXISTING BOXES (keep every one exactly as written; do not rename, remove or replace them):
${boxesBlock}

EXISTING LINKS (keep every one; add links for pairs that pass data):
${linksBlock}

TASK:
Add 3 to 7 top-level boxes that fit this idea. Each box is one system a user would recognise (for example "Voice", "Quiz brain", "Screen"), never a technical layer like "API", "Backend", "Utils" or "Database". Give each box a one- or two-sentence note saying what it does for the user.
Lay the boxes out left to right in the order a user meets them: x starts at 40 and increases by 210 per column; y starts at 40 and increases by 130 per row.

Write map-draft.json in exactly this shape (valid JSON, no comments, no extra fields):
{
  "boxes": [
    { "title": "Box title", "note": "One or two sentences about what it does for the user.", "parent": null, "x": 40, "y": 40, "status": "ghost", "owner": "" }
  ],
  "links": [["Title A", "Title B"]]
}
Field rules: titles are unique; "parent" is null or another box's title; x = 40 + 210 * column, y = 40 + 130 * row; "status" is "ghost" and "owner" is "". Links are pairs of exact titles, with no self-links or repeats.

Tiny worked example of the exact JSON:
${exampleJson()}

FENCE:
Write no app code. Create only map-draft.json. Keep every existing box and link.

FINISH:
Write map-draft.json, run \`hos map-import map-draft.json\` and report its result.

${reportProtocolFooter()}`
}

function slug(title: string): string {
  const s = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return s || 'box'
}

interface FlatBox {
  node: MapNode
  path: MapNode[]
}

function flatten(root: MapNode): FlatBox[] {
  const out: FlatBox[] = []
  const walk = (n: MapNode, path: MapNode[]) => {
    const next = [...path, n]
    if (n.id !== root.id) out.push({ node: n, path: next })
    for (const c of n.children ?? []) walk(c, next)
  }
  walk(root, [])
  return out
}

/**
 * Prompt for the Build slice chat: builds the traced path end to end, leaves a
 * README-only placeholder folder for every box outside the slice, writes
 * AGENTS.md and a "How to run it" README, and reports with `hos done`.
 */
export function buildSlicePrompt(
  root: MapNode,
  links: readonly (readonly [string, string])[],
  slice: readonly string[],
): string {
  const flat = flatten(root)
  const byId = new Map(flat.map((f) => [f.node.id, f]))
  const inSlice = new Set(slice)
  const idea = (root.note ?? '').trim() || root.title || '(idea not written yet)'

  const ordered = slice.map((id, i) => {
    const found = byId.get(id)
    if (!found) return `${i + 1}. "${id}" (missing from the map) — (no note yet)`
    const path = found.path.map((n) => n.title).join(' > ')
    const note = found.node.note?.trim() || '(no note yet)'
    return `${i + 1}. "${found.node.title}" (path: ${path}; folder: ${slug(found.node.title)}/) — ${note}`
  })
  const sliceBlock = ordered.length ? ordered.join('\n') : '- (no slice traced: build the whole map end to end)'

  const placeholders = flat.filter((f) => !inSlice.has(f.node.id))
  const placeholderBlock = placeholders.length
    ? placeholders
        .map((f) => {
          const path = f.path.map((n) => n.title).join(' > ')
          const note = f.node.note?.trim() || '(no note yet)'
          return `- "${f.node.title}" (path: ${path}; folder: ${slug(f.node.title)}/) — ${note}`
        })
        .join('\n')
    : '- (none: the slice covers every box)'

  const title = (id: string) => byId.get(id)?.node.title ?? id
  const linkBlock = links.length
    ? links
        .map(([a, b]) => {
          const aIn = inSlice.has(a)
          const bIn = inSlice.has(b)
          const where = aIn && bIn ? 'both in slice' : aIn || bIn ? 'slice to placeholder' : 'placeholders only'
          return `- "${title(a)}" <-> "${title(b)}" (${where})`
        })
        .join('\n')
    : '- (none yet)'

  return `${HOMING_TAG}
${RULES_REMINDER}

Build the traced slice of our app end to end. Write app code for the slice only.

IDEA:
${idea}

THE SLICE (build this path end to end, in this order):
${sliceBlock}

CONNECTIONS (data that passes between boxes; the slice must honor them):
${linkBlock}

OUTSIDE THE SLICE (every box here gets its own placeholder folder with ONLY a README.md stating what it will do; write no code in it):
${placeholderBlock}

TASK:
1. Build the traced path end to end so the slice runs from one command and shows the idea working.
2. Give every box in the map its own folder at the repo root, named in kebab-case after the box title (for example "Quiz brain" -> quiz-brain/):
   - Each slice box's folder holds its real code.
   - Each box outside the slice is a labelled placeholder: ONLY a README.md that states in plain words what that box will do and how it will plug into the slice. No code.
3. Write AGENTS.md at the repo root with:
   - the stack: languages, frameworks, install and run commands;
   - the folder rule: one folder per box named after the box; slice boxes hold code, placeholder boxes hold only their README.md, and every agent stays inside its own box's folder;
   - the style rules: the slice's stylesheet, components and tokens are the single source of truth; later boxes copy them and never invent a new look; focus is always visible and touch targets are at least 44px;
   - the report protocol: \`hos claim <path>\`, \`hos report <path> "<what you did>"\`, \`hos need "<text>" --box <path>\`, \`hos done <path>\`.
4. Write README.md at the repo root. End it with a short "How to run it" section (install, start, open URL) so a teammate can start the slice on their own laptop without asking.
5. Run the slice and verify the traced path works end to end. Mark every slice box solid with \`hos done <path>\` when its folder and code work.

FENCE:
No code in placeholder folders. Boxes, the traced path, connections, shared data shapes and never-lock files stay as they are unless the task needs them; otherwise \`hos need\`.

FINISH:
Report the run command and what you saw, which folders are real and which are placeholders, and \`hos done <path>\` for each slice box. If a behavior rule changes, update its file in the same change.

${reportProtocolFooter()}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function onGrid(value: number, start: number, step: number): boolean {
  const delta = value - start
  return Number.isInteger(value) && delta >= 0 && delta % step === 0
}

/**
 * Validate a map-draft.json against the exact schema used by drawMapPrompt.
 * Accepts the parsed object or the raw JSON string. `existingTitles` lets a
 * draft link to boxes that are already on the map (not yet in the draft).
 */
export function checkMapDraft(json: unknown, existingTitles: readonly string[] = []): DraftCheck {
  let raw: unknown = json
  if (typeof json === 'string') {
    try {
      raw = JSON.parse(json)
    } catch (error) {
      return { ok: false, errors: [`Invalid JSON: ${error instanceof Error ? error.message : String(error)}`] }
    }
  }
  if (!isRecord(raw)) return { ok: false, errors: ['Draft must be a JSON object with "boxes" and "links".'] }

  const errors: string[] = []
  for (const key of Object.keys(raw)) {
    if (key !== 'boxes' && key !== 'links') errors.push(`Unexpected top-level field "${key}"; only "boxes" and "links" are allowed.`)
  }

  const known = new Set(existingTitles)
  const boxesRaw = raw.boxes
  const draftBoxes: MapDraftBox[] = []

  if (!Array.isArray(boxesRaw)) {
    errors.push('"boxes" must be an array.')
  } else {
    if (boxesRaw.length < 3 || boxesRaw.length > 7) {
      errors.push(`"boxes" must have 3 to 7 entries; found ${boxesRaw.length}.`)
    }
    const titles = new Set<string>()
    const spots = new Set<string>()
    boxesRaw.forEach((value, index) => {
      const at = `boxes[${index}]`
      if (!isRecord(value)) {
        errors.push(`${at} must be an object.`)
        return
      }
      for (const key of Object.keys(value)) {
        if (!['title', 'note', 'parent', 'x', 'y', 'status', 'owner'].includes(key)) {
          errors.push(`${at} has unexpected field "${key}".`)
        }
      }
      const { title, note, parent, x, y, status, owner } = value
      if (typeof title !== 'string' || !title.trim()) {
        errors.push(`${at}.title must be a non-empty string.`)
      } else if (titles.has(title)) {
        errors.push(`${at}.title "${title}" is duplicated.`)
      } else {
        titles.add(title)
        known.add(title)
      }
      if (typeof note !== 'string' || !note.trim()) errors.push(`${at}.note must be a non-empty string.`)
      if (typeof x !== 'number' || !Number.isFinite(x)) {
        errors.push(`${at}.x must be a number.`)
      } else if (!onGrid(x, GRID_START, COL_STEP)) {
        errors.push(`${at}.x must be ${GRID_START} + ${COL_STEP} * column; got ${x}.`)
      }
      if (typeof y !== 'number' || !Number.isFinite(y)) {
        errors.push(`${at}.y must be a number.`)
      } else if (!onGrid(y, GRID_START, ROW_STEP)) {
        errors.push(`${at}.y must be ${GRID_START} + ${ROW_STEP} * row; got ${y}.`)
      }
      if (typeof x === 'number' && typeof y === 'number') {
        const spot = `${x},${y}`
        if (spots.has(spot)) errors.push(`${at} shares position (${spot}) with another box.`)
        spots.add(spot)
      }
      if (status !== 'ghost') errors.push(`${at}.status must be "ghost"; got ${JSON.stringify(status)}.`)
      if (owner !== undefined && owner !== '') errors.push(`${at}.owner must be "" (or left out).`)
      if (parent !== null && (typeof parent !== 'string' || !parent.trim())) {
        errors.push(`${at}.parent must be null or the title of another box.`)
      } else if (typeof parent === 'string' && parent === title) {
        errors.push(`${at}.parent cannot point at itself.`)
      }
      draftBoxes.push({
        title: typeof title === 'string' ? title : '',
        note: typeof note === 'string' ? note : '',
        parent: typeof parent === 'string' ? parent : null,
        x: typeof x === 'number' ? x : NaN,
        y: typeof y === 'number' ? y : NaN,
        status: status === 'ghost' ? 'ghost' : (status as 'ghost'),
        ...(owner === '' ? { owner: '' as const } : {}),
      })
    })
    // Parents must exist among the draft or the existing map.
    const draftTitles = new Set(draftBoxes.map((b) => b.title).filter(Boolean))
    boxesRaw.forEach((value, index) => {
      if (!isRecord(value) || value.parent === null) return
      if (typeof value.parent !== 'string' || !value.parent.trim()) return
      if (value.parent === value.title) return
      if (!draftTitles.has(value.parent) && !existingTitles.includes(value.parent)) {
        errors.push(`boxes[${index}].parent "${value.parent}" does not match any box title.`)
      }
    })
  }

  const linksRaw = raw.links
  const draftLinks: [string, string][] = []
  if (!Array.isArray(linksRaw)) {
    errors.push('"links" must be an array of [titleA, titleB] pairs.')
  } else {
    const seen = new Set<string>()
    linksRaw.forEach((value, index) => {
      const at = `links[${index}]`
      if (!Array.isArray(value) || value.length !== 2 || typeof value[0] !== 'string' || typeof value[1] !== 'string') {
        errors.push(`${at} must be a [titleA, titleB] pair of box titles.`)
        return
      }
      const [a, b] = value as [string, string]
      if (!a.trim() || !b.trim()) {
        errors.push(`${at} must use non-empty box titles.`)
        return
      }
      if (a === b) errors.push(`${at} cannot link "${a}" to itself.`)
      if (!known.has(a)) errors.push(`${at} links unknown box "${a}".`)
      if (!known.has(b)) errors.push(`${at} links unknown box "${b}".`)
      const key = [a, b].sort().join('\u0000')
      if (seen.has(key)) errors.push(`${at} repeats a link between "${a}" and "${b}".`)
      seen.add(key)
      draftLinks.push([a, b])
    })
  }

  if (errors.length) return { ok: false, errors }
  return { ok: true, errors: [], draft: { boxes: draftBoxes, links: draftLinks } }
}

// ---- git-scanner: git pull reminder for a laptop behind origin/main ---------

/** First line added to a copied prompt when the viewer's laptop is behind. */
export function pullFirstLine(behind: number): string {
  const n = Math.max(1, Math.floor(behind))
  return `Your laptop is ${n} commit${n === 1 ? '' : 's'} behind origin/main. Run \`git pull\` first before you start.`
}

/** Prepend the git pull reminder as the first line when behind > 0; otherwise leave the prompt alone. */
export function withPullFirst(prompt: string, behind?: number | null): string {
  if (typeof behind !== 'number' || !Number.isFinite(behind) || behind <= 0) return prompt
  return `${pullFirstLine(behind)}\n\n${prompt}`
}
