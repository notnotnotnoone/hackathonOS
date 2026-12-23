// Prompt builders for the roulette's one-card roll: a quick hit or an
// open-ended improvement of one box. No DOM or network access, so plain Node
// can import this file in tests without a build step.

import { RULES_REMINDER, reportProtocolFooter } from '../prompts.ts'

export type RollAppetite = 'quick' | 'open'
export type RollBoxKind = 'frontend' | 'backend'

export type RollPromptItem =
  | string
  | {
      name?: string
      title?: string
      text?: string
      id?: string
    }

export interface RollPromptInput {
  appetite: RollAppetite
  path: string
  level?: number
  why?: string
  behaviors?: string | readonly RollPromptItem[]
  goals?: string | readonly RollPromptItem[]
  kind?: RollBoxKind
}

/** Collapse whitespace (including newlines) so a field stays on one line. */
function oneLine(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function cleanPath(value: unknown): string {
  const path = oneLine(value).replace(/\s+/g, '')
  return path || 'box'
}

function cleanLevel(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return Math.max(0, Math.floor(value))
}

function itemLabel(item: RollPromptItem): string {
  if (typeof item === 'string') return oneLine(item)
  if (!item || typeof item !== 'object') return ''
  return oneLine(item.name) || oneLine(item.title) || oneLine(item.text) || oneLine(item.id)
}

function listLines(value: string | readonly RollPromptItem[] | undefined): string[] {
  const raw = typeof value === 'string' ? [value] : Array.isArray(value) ? value : []
  const items = raw.map(itemLabel).filter(Boolean)
  return items.length ? items.map((item) => `- ${item}`) : ['- (none recorded yet)']
}

/**
 * One copyable prompt for the box the roulette picked. Quick hit asks for one
 * small, scoped pass; open-ended asks for the single biggest weakness and one
 * well-made improvement. Both claim first, report as they go, get a red-team
 * review, and record the merge with `hos merged`.
 */
export function rollPrompt(input: RollPromptInput): string {
  const appeal = input && input.appetite === 'quick' ? 'quick' : 'open'
  const path = cleanPath(input?.path)
  const level = cleanLevel(input?.level)
  const kind: RollBoxKind = input?.kind === 'backend' ? 'backend' : 'frontend'
  const why = oneLine(input?.why) || '(no reason given)'
  const review = `hos review ${path} pass "<reason>"${kind === 'frontend' ? ' --visible' : ''}`
  const lines = [
    `[hos:${path}]`,
    RULES_REMINDER,
    '',
    appeal === 'quick'
      ? `Quick hit. Current level: ${level}. Why this was picked: ${why}`
      : `Open-ended improvement. Current level: ${level}. Why this was picked: ${why}`,
    `Box path: ${path}. Kind: ${kind}.`,
    '',
    'Behaviors for this box:',
    ...listLines(input?.behaviors),
    '',
    'Goals that touch it:',
    ...listLines(input?.goals),
    '',
    'Start of work:',
    `1. Claim the box first: \`hos claim ${path}\`. If the claim fails because the box is held or the server is unreachable, stop and tell the human.`,
    '2. Read AGENTS.md, the behaviors above and the code for this box before editing anything.',
  ]

  if (appeal === 'quick') {
    lines.push(
      `3. Make one small, scoped pass on this box. Keep it tight: one focused improvement a user or judge will notice, done cleanly. Don't spread thin or start unrelated work.`,
    )
  } else {
    lines.push(
      `3. Audit this part against its behaviors, the goals that touch it and AGENTS.md. Find its single biggest weakness for a judge seeing it for the first time. Improve that one thing well. Don't spread thin.`,
    )
  }

  lines.push(
    '',
    'Report as you go:',
    `After every major step run \`hos update ${path} --pct <0-100> "<what is done>" "<what is next>"\`. Two short lines and an honest percent.`,
    '',
    'When the change is ready:',
    `- Spawn a separate reviewer agent. It records its own verdict with \`${review}\` (or skip, fail or hold); do not pass your own work.${kind === 'frontend' ? ' It keeps \`--visible\` only if a user can see the change.' : ''}`,
    `- After merging, switch to the default branch, pull, and run \`hos merged ${path}\`. That is what raises the box's level.`,
    '',
    reportProtocolFooter(path),
  )

  return lines.join('\n')
}
