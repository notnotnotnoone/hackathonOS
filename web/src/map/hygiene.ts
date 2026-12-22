// Repo hygiene rows and copyable Sweep/Triage prompts (0.5.0).
// Pure display logic with no runtime imports, so plain Node can load this file in tests.
import type { LaptopSnapshot } from './api'

/** Same freshness window as the behind-main tag: a laptop quiet for 15 minutes fades. */
export const HYGIENE_QUIET_MS = 15 * 60_000

export interface HygieneCounts {
  /** Extra worktrees (not the main checkout) whose branch is already merged; null when unknown. */
  zombieWorktrees: number | null
  /** Local branches already merged into origin/main, except protected branches; null when unknown. */
  staleBranches: number | null
  /** Untracked files left on the floor (dirty tracked files are counted separately); null when unknown. */
  trash: number | null
  /** Commits behind origin/main (drift); null when unknown. */
  drift: number | null
}

export interface HygieneRow extends HygieneCounts {
  name: string
  at: string
  quiet: boolean
}

export type HygieneHint = Partial<HygieneCounts>

/** Keep a known non-negative count, or null when the snapshot could not know it. */
function wholeCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null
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

/** True only for the viewer's own laptop row (mirrors local-mode "You" when there is one row). */
export function isOwnRow(rowName: string, viewer: string | null | undefined, rowCount = 1): boolean {
  const row = String(rowName ?? '').trim().toLowerCase()
  const who = String(viewer ?? '').trim().toLowerCase()
  if (!row || !who) return false
  if (row === who) return true
  return who === 'you' && rowCount === 1
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const DASH = '\u2014'

/** Plain text for one person's row, e.g. "2 zombie worktrees · 1 stale branch · 3 trash · 4 behind main". */
export function countsText(counts: HygieneCounts): string {
  const c = {
    zombieWorktrees: wholeCount(counts?.zombieWorktrees),
    staleBranches: wholeCount(counts?.staleBranches),
    trash: wholeCount(counts?.trash),
    drift: wholeCount(counts?.drift),
  }
  const countLabel = (n: number | null, one: string, many: string) =>
    n === null ? `${DASH} ${many}` : plural(n, one, many)
  const countUnit = (n: number | null, unit: string) => (n === null ? `${DASH} ${unit}` : `${n} ${unit}`)
  return [
    countLabel(c.zombieWorktrees, 'zombie worktree', 'zombie worktrees'),
    countLabel(c.staleBranches, 'stale branch', 'stale branches'),
    countUnit(c.trash, 'trash'),
    countUnit(c.drift, 'behind main'),
  ].join(' \u00b7 ')
}

function boardHint(hint?: HygieneHint): string {
  if (!hint) return ''
  const counts = hygieneCounts({
    zombieWorktrees: hint.zombieWorktrees,
    staleBranches: hint.staleBranches,
    trash: hint.trash,
    behind: hint.drift,
  } as Partial<LaptopSnapshot>)
  return `The board last saw this laptop: ${countsText(counts)}. Check the live repo and tell me if the numbers differ.\n`
}

/**
 * Copy prompt for cleaning only the safe leftovers: merged branches and clean
 * merged worktrees. It never touches untracked or ignored files, dirty or locked
 * worktrees, the current worktree, or unmerged branches, and it asks before removing.
 */
export function sweepPrompt(hint?: HygieneHint): string {
  const lines = [
    'Clean up only the safe Git leftovers on this laptop. Work in the repo in the current folder. Never change anything until I explicitly say yes.',
    '',
    'Rules:',
    '- Remove only items that are merged into origin/main and completely clean.',
    '- First list all candidates and skipped items for me, then wait for my explicit yes before removing any worktree or branch.',
    '- Never delete untracked files, never discard uncommitted changes and never delete an unmerged branch.',
    '- Check untracked and ignored files. Ignored files can hold secrets or local data (.env, databases) and `git worktree remove` deletes them, so treat a worktree with ANY ignored content as not clean and skip it. Only regenerable folders such as node_modules, dist, build, coverage and .next may be ignored safely; skip and report ignored content anywhere else.',
    '- Never remove the worktree that contains the current folder (find it with `git rev-parse --show-toplevel`).',
    '- Never unlock a worktree and never remove a locked worktree (`git worktree list --porcelain` shows `locked`); report it and skip it.',
    '- A failed, errored or timed-out status check means NOT clean: skip the worktree and report the error.',
    "- Quote every branch name and path in every command with single quotes. If any name or path contains shell syntax characters (a single quote, $, backtick, ;, &, |, <, > or a newline), skip it and report it rather than trying to escape it.",
    "- Remove worktrees only with a plain `git worktree remove '<worktree-path>'`; never force-remove one.",
    "- Delete branches only with `git branch -d '<branch>'`; never use the forced branch delete.",
    '- Never commit, push, reset, rebase, stash or switch branches.',
    '- Ask me before deleting long-lived branches such as develop, release, release/*, staging or trunk.',
    '',
    'Steps:',
    '1. Run `git fetch origin` if the remote is reachable, so origin/main is current.',
    '2. Run `git worktree list --porcelain`, `git branch --merged origin/main` and `git rev-parse --show-toplevel` to find the current folder.',
    "3. For each linked worktree (not the main checkout) whose branch is in the merged list, that is not locked and is not the current folder, run both `git -C '<worktree-path>' status --porcelain --untracked-files=all` and `git -C '<worktree-path>' status --porcelain --ignored`. If either command fails, errors or times out, skip the worktree and report it as not clean. If either lists anything other than regenerable folders like node_modules or dist, skip it and report why.",
    '4. For local branches listed by `git branch --merged origin/main`, except main, master, the origin/HEAD branch and any branch checked out in a kept worktree, list each as a candidate. Ask me before deleting long-lived branches such as develop or release/*.',
    '5. Show me the full list of worktrees and branches you plan to remove, plus every skipped item and why, then stop and ask for my explicit yes. Remove nothing before I answer.',
    "6. Only after I say yes, remove the confirmed clean worktrees with `git worktree remove '<worktree-path>'` and the confirmed branches with `git branch -d '<branch>'`, quoting each name. Report what you removed and what you skipped.",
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
    "Quote every branch name and path in every command with single quotes. If any name or path contains shell syntax characters (a single quote, $, backtick, ;, &, |, <, > or a newline), skip it and report it rather than trying to escape it.",
    '',
    'Steps:',
    '1. Run `git status --porcelain --untracked-files=all`, `git worktree list --porcelain`, `git branch -vv` and `git branch --merged origin/main`.',
    "2. For each extra worktree (not the main checkout), report its path, its branch, whether the branch is merged into origin/main, and whether `git -C '<worktree-path>' status --porcelain --untracked-files=all` is empty.",
    "3. For each local branch not merged into origin/main, run `git log --oneline -5 origin/main..'<branch>'` and note its last commit date and whether it looks abandoned.",
    '4. For each untracked or modified file, say what it is, how old it is and which box or recent work might own it. Read files if useful, but change nothing.',
    '5. Give me a short triage list: safe to Sweep, worth keeping or committing, and unclear. Then ask which items, if any, I want changed or deleted. Delete nothing without my explicit yes.',
  ]
  const hintLine = boardHint(hint)
  if (hintLine) lines.splice(1, 0, '', hintLine.trimEnd())
  return lines.join('\n')
}
