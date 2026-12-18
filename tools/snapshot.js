'use strict';
// Read-only git snapshot for the War Room laptop board.
// This module never fetches and never changes the repository. Every git call
// has a short timeout and all failures are swallowed: collect() always
// returns the same shape, with behind: 0 when origin/main cannot be read.

const { execFileSync } = require('child_process');

const GIT_TIMEOUT_MS = 1200;
const MAX_LIST = 100;

// One overall budget for a whole snapshot, so five slow git calls cannot stall a command for seconds.
const TOTAL_BUDGET_MS = 2500;
let deadline = Infinity;

function git(cwd, args) {
  const left = deadline - Date.now();
  if (left < 50) return { ok: false, out: '' };
  try {
    const out = execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: Math.min(GIT_TIMEOUT_MS, left),
      windowsHide: true,
    });
    return { ok: true, out: String(out || '').trim() };
  } catch {
    return { ok: false, out: '' };
  }
}

function collect(cwd = process.cwd()) {
  const at = new Date().toISOString();
  const result = { branch: '', behind: 0, worktrees: 0, merged: [], stray: 0, at };
  let dir = cwd;
  deadline = Date.now() + TOTAL_BUDGET_MS;
  try {
    if (!dir) dir = process.cwd();
    const branch = git(dir, ['rev-parse', '--abbrev-ref', 'HEAD']);
    if (branch.ok && branch.out) result.branch = branch.out.split(/\r?\n/)[0].trim();

    // Never fetch: origin/main is whatever this laptop last saw.
    const behind = git(dir, ['rev-list', '--count', 'HEAD..origin/main']);
    if (behind.ok) {
      const n = Number(behind.out.split(/\r?\n/)[0].trim());
      if (Number.isFinite(n) && n > 0) result.behind = Math.floor(n);
    }
    const merged = git(dir, ['branch', '--no-color', '--merged', 'origin/main']);
    if (merged.ok && merged.out) {
      result.merged = merged.out
        .split(/\r?\n/)
        .map((line) => line.replace(/^[*+]\s*/, '').trim())
        // The branch you are standing on is still in use: a brand-new branch sits on origin/main
        // and would otherwise look merged and wrongly clear its box's lock.
        .filter((name) => name && !name.startsWith('(') && name !== result.branch)
        .slice(0, MAX_LIST);
    }

    const worktrees = git(dir, ['worktree', 'list', '--porcelain']);
    if (worktrees.ok && worktrees.out) {
      result.worktrees = worktrees.out.split(/\r?\n/).filter((line) => line.startsWith('worktree ')).length;
    }

    const status = git(dir, ['status', '--porcelain', '--untracked-files=all']);
    if (status.ok && status.out) {
      result.stray = status.out.split(/\r?\n/).filter((line) => line.trim()).length;
    }
  } catch {
    // keep whatever was collected so far
  }
  return result;
}

module.exports = { collect };
