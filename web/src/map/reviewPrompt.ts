// Copyable fallback prompt for running a red-team review by hand in a brand-new
// chat when the writing agent skipped the reviewer sub-agent or the harness has
// no sub-agents. No runtime imports, so plain Node can import this file in tests.

import type { ServerBox } from './api'

type BoxWithReviewFields = Omit<Partial<ServerBox>, 'handoff' | 'title'> & {
  title?: string
  note?: string
  /** Branch recorded at claim time, if the server supplies it. */
  branch?: string
  /** Optional precomputed box path, if the page ever supplies one. */
  path?: string
  handoff?: { branch?: string; commit?: string; note?: { done?: string; next?: string; gotchas?: string } } | null
}

const RULES_REMINDER = 'Read AGENTS.md. Report with hos. Stay inside your box.'
const NOT_STATED = '(not stated)'

/** Collapse whitespace (including newlines) so a title or note stays on one line. */
function oneLine(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

/** Same slug rule as `hos`: lowercase words joined by hyphens. */
function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'box'
}

/**
 * Plain-text prompt to paste into a brand-new chat to run the red-team review by
 * hand. `hosPath` is the full box path `hos` expects; without it the title is
 * slugified. The reviewer never edits code and never pushes.
 */
export function reviewPrompt(box: BoxWithReviewFields, hosPath?: string): string {
  const title = oneLine(box.title) || 'Untitled'
  const explicitPath = oneLine(hosPath) || oneLine(box.path)
  const path = explicitPath || slugify(title)
  const description = oneLine(box.note)
  const branch = oneLine(box.branch) || oneLine(box.handoff?.branch)
  const reason = `"<short reason>"`

  const lines = [
    `[hos:${path}]`,
    RULES_REMINDER,
    '',
    `You are a fresh reviewer sub-agent for the box "${title}" (box path: ${path}).`,
    'You did not write this change. Do not edit code, do not commit and do not push.',
    '',
    'Follow the red-team skill at .canvas/skills/red-team/SKILL.md and AGENTS.md.',
    'Review the change on the current branch before it is pushed:',
    '1. Build and tests pass: run the commands documented in AGENTS.md.',
    `2. Files stayed inside the claimed box: for every file in \`git diff --name-only origin/main...HEAD\` and \`git status --short\`, run \`hos where <file>\` and check \`hos files ${path}\`. Files on the never-lock list are allowed.`,
    '3. No protected file changed without approval: run `hos protected-check`. If one did, record `hold` and name the files.',
  ]
  if (description) lines.push(`4. The box's behaviours and notes still match the code: ${description}`)
  else lines.push("4. The box's behaviours and notes still match the code (the box has no note; trust the code and updates).")
  lines.push(
    '5. The style rules in AGENTS.md hold.',
    '',
    `Box note: ${description || NOT_STATED}`,
    `Branch: ${branch || NOT_STATED}`,
    '',
    "Run hos review from the writing agent's own checkout, at the exact commit being pushed, not from a separate clone: the verdict is tied to the content of the checkout you run it in.",
    'Record one verdict with hos review:',
    `- Pass (silent): run \`hos review ${path} pass ${reason}\` once, then reply with one line: "pass: <reason>". Do not narrate.`,
    `- Fail: give the smallest fix instruction and run \`hos review ${path} fail "<smallest fix>"\`. Do not edit the code. After two consecutive fails the server escalates to Needs you; tell the writing agent to stop after the second fail and wait for the human.`,
    `- Hold: if a protected file changed, run \`hos review ${path} hold "<reason naming the protected files>"\`. A teammate must approve.`,
    `- If no review is needed, the writing agent records \`hos review ${path} skip "<why>"\`.`,
    'If hos cannot find the box or the server is unreachable, stop and tell the human; do not guess or silently pass.',
  )
  return lines.join('\n')
}
