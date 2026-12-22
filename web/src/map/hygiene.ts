// Repo hygiene rows and copyable Sweep/Triage prompts (0.5.0).
// Pure display logic with no runtime imports, so plain Node can load this file in tests.
import type { LaptopSnapshot } from './api'

/** Same freshness window as the behind-main tag: a laptop quiet for 15 minutes fades. */
export const HYGIENE_QUIET_MS = 15 * 60_000

export interface HygieneCounts {
  /** Extra worktrees (not the main checkout) whose branch is already merged. */
  zombieWorktrees: number
  /** Local branches already merged into origin/main, except the main branch itself. */
  staleBranches: number
  /** Untracked files left on the floor (dirty tracked files are counted separately). */
  trash: number
  /** Commits behind origin/main (drift). */
  drift: number
}

export interface HygieneRow extends HygieneCounts {
  name: string
  at: string
  quiet: boolean
}

export interface HygieneHint extends Partial<HygieneCounts> {
  name?: string
}

function wholeCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

/** Normalise any snapshot-shaped row into the four hygiene counts. */
export function hygieneCounts(laptop: Partial<LaptopSnapshot> | null | undefined): HygieneCounts {
  const row = laptop ?? {}
  return {
    zombieWorktrees: wholeCount(row.zombieWorktrees),
    staleBranches: wholeCount(row.staleBranches),
    trash: wholeCount(row.trash),
    drift: wholeCount(row.behind),
  }
}

/** One row per person, sorted by name. Missing or old report times fade the row. */
export function hygieneRows(
  laptops: Record<string, LaptopSnapshot> | null | undefined,
  now: number,
): HygieneRow[] {
  if (!laptops || typeof laptops !== 'object' || Array.isArray(laptops)) return []
  const rows: HygieneRow[] = []
  for (const [rawName, laptop] of Object.entries(laptops)) {
    const name = String(rawName ?? '').trim()
    if (!name || !laptop || typeof laptop !== 'object') continue
    const at = typeof laptop.at === 'string' ? laptop.at : ''
    const when = at ? Date.parse(at) : NaN
    const quiet = !Number.isFinite(when) || (Number.isFinite(now) && now - when > HYGIENE_QUIET_MS)
    rows.push({ name, at: at || '', quiet, ...hygieneCounts(laptop) })
  }
  rows.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.name.localeCompare(b.name))
  return rows
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Plain text for one person's row, e.g. "2 zombie worktrees · 1 stale branch · 3 trash · 4 behind main". */
export function countsText(counts: HygieneCounts): string {
  const c = {
    zombieWorktrees: wholeCount(counts?.zombieWorktrees),
    staleBranches: wholeCount(counts?.staleBranches),
    trash: wholeCount(counts?.trash),
    drift: wholeCount(counts?.drift),
  }
  return [
    plural(c.zombieWorktrees, 'zombie worktree', 'zombie worktrees'),
    plural(c.staleBranches, 'stale branch', 'stale branches'),
    `${c.trash} trash`,
    `${c.drift} behind main`,
  ].join(' · ')
}

function boardHint(hint?: HygieneHint): string {
  if (!hint) return ''
  const counts = hygieneCounts({
    zombieWorktrees: hint.zombieWorktrees,
    staleBranches: hint.staleBranches,
    trash: hint.trash,
    behind: hint.drift,
  } as Partial<LaptopSnapshot>)
  const who = typeof hint.name === 'string' && hint.name.trim() ? `${hint.name.trim()}'s laptop` : 'this laptop'
  return `The board last saw ${who}: ${countsText(counts)}. Check the live repo and tell me if the numbers differ.\n`
}

/**
 * Copy prompt for cleaning only the safe leftovers: merged branches and clean
 * merged worktrees. It never touches untracked files, dirty worktrees or unmerged branches.
 */
export function sweepPrompt(hint?: HygieneHint): string {
  const lines = [
    'Clean up only the safe Git leftovers on this laptop. Work in the repo in the current folder.',
    '',
    'Rules:',
    '- Delete only items that are merged into origin/main and clean.',
    '- Never delete untracked files, never discard uncommitted changes and never delete an unmerged branch.',
    '- Remove worktrees only with a plain `git worktree remove <path>`; never force-remove one.',
    '- Delete branches only with `git branch -d`; never use the forced branch delete.',
    '- Never commit, push, reset, rebase, stash or switch branches.',
    '',
    'Steps:',
    '1. Run `git fetch origin` if the remote is reachable, so origin/main is current.',
    '2. Run `git worktree list --porcelain` and `git branch --merged origin/main`.',
    '3. For each linked worktree (not the main checkout) whose branch is in the merged list, check `git -C <worktree-path> status --porcelain --untracked-files=all`. Remove it with `git worktree remove <worktree-path>` only when that status is empty. If anything is listed, skip it and report it as not clean.',
    '4. Delete local branches listed by `git branch --merged origin/main` with `git branch -d <branch>`, except the main branch (main or master) and any branch still checked out in a worktree you skipped.',
    '5. Report what you removed and what you skipped. Stop and ask me if anything looks unexpected.',
  ]
  const hintLine = boardHint(hint)
  if (hintLine) lines.splice(1, 0, '', hintLine.trimEnd())
  return lines.join('\n')
}

/**
 * Copy prompt for investigating mystery leftovers (dirty files, untracked files,
 * unmerged branches, extra worktrees). Read-only; it deletes nothing without asking.
 */
export function triagePrompt(hint?: HygieneHint): string {
  const lines = [
    'Investigate the mystery Git leftovers on this laptop. This is a read-only check: do not delete, move, overwrite, commit, push, reset, stash or switch anything, and delete nothing without asking me first.',
    '',
    'Steps:',
    '1. Run `git status --porcelain --untracked-files=all`, `git worktree list --porcelain`, `git branch -vv` and `git branch --merged origin/main`.',
    '2. For each extra worktree (not the main checkout), report its path, its branch, whether the branch is merged into origin/main, and whether `git -C <worktree-path> status --porcelain --untracked-files=all` is empty.',
    '3. For each local branch not merged into origin/main, run `git log --oneline -5 origin/main..<branch>` and note its last commit date and whether it looks abandoned.',
    '4. For each untracked or modified file, say what it is, how old it is and which box or recent work might own it. Read files if useful, but change nothing.',
    '5. Give me a short triage list: safe to Sweep, worth keeping or committing, and unclear. Then ask which items, if any, I want changed or deleted. Delete nothing without my explicit yes.',
  ]
  const hintLine = boardHint(hint)
  if (hintLine) lines.splice(1, 0, '', hintLine.trimEnd())
  return lines.join('\n')
}
