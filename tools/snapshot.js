'use strict';
// Read-only git snapshot for the War Room laptop board and the hygiene rows.
// This module never fetches and never changes the repository. Every git call
// has a short timeout and all failures are swallowed: collect() always
// returns the same shape, with behind: 0 when origin/main cannot be read and
// hygiene counts null when their checks could not be read.

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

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

function parseWorktrees(out) {
  const blocks = [];
  let cur = null;
  for (const raw of String(out || '').split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line) {
      if (cur) blocks.push(cur);
      cur = null;
      continue;
    }
    if (line.startsWith('worktree ')) {
      if (cur) blocks.push(cur);
      cur = { path: line.slice('worktree '.length), branch: '', bare: false };
      continue;
    }
    if (!cur) continue;
    if (line.startsWith('branch ')) cur.branch = line.slice('branch '.length).replace(/^refs\/heads\//, '');
    else if (line === 'bare') cur.bare = true;
  }
  if (cur) blocks.push(cur);
  return blocks;
}

/** Branch name behind origin/HEAD, read straight from the repo files when possible. */
function originHeadFromFiles(cwd) {
  let dir = path.resolve(cwd);
  let dotgit = null;
  for (let i = 0; i < 40; i++) {
    const candidate = path.join(dir, '.git');
    if (fs.existsSync(candidate)) { dotgit = candidate; break; }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  if (!dotgit) return '';
  let gitDir = dotgit;
  try {
    if (!fs.statSync(dotgit).isDirectory()) {
      const pointer = fs.readFileSync(dotgit, 'utf8').match(/^gitdir:\s*(.+)$/m);
      if (!pointer) return '';
      gitDir = path.resolve(dir, pointer[1].trim());
    }
  } catch { return ''; }
  let commonDir = gitDir;
  try {
    const common = fs.readFileSync(path.join(gitDir, 'commondir'), 'utf8').trim();
    if (common) commonDir = path.resolve(gitDir, common);
  } catch {}
  try {
    const ref = fs.readFileSync(path.join(commonDir, 'refs', 'remotes', 'origin', 'HEAD'), 'utf8');
    const match = ref.match(/^ref:\s*refs\/remotes\/origin\/(.+)$/m);
    if (match) return match[1].trim();
  } catch {}
  return '';
}

function collect(cwd = process.cwd()) {
  const at = new Date().toISOString();
  const result = {
    branch: '',
    behind: 0,
    worktrees: 0,
    merged: [],
    stray: 0,
    zombieWorktrees: null,
    staleBranches: null,
    trash: null,
    at,
  };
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
    let mergedNames = [];
    const merged = git(dir, ['branch', '--no-color', '--merged', 'origin/main']);
    const mergedOk = merged.ok;
    if (merged.ok && merged.out) {
      mergedNames = merged.out
        .split(/\r?\n/)
        .map((line) => line.replace(/^[*+]\s*/, '').trim())
        .filter((name) => name && !name.startsWith('('));
      result.merged = mergedNames.slice(0, MAX_LIST);
    }

    const worktrees = git(dir, ['worktree', 'list', '--porcelain']);
    const worktreesOk = worktrees.ok;
    let blocks = [];
    if (worktrees.ok && worktrees.out) {
      blocks = parseWorktrees(worktrees.out);
      result.worktrees = blocks.length;
    }

    // The origin/HEAD branch is whatever origin's default branch is; never count it as stale.
    // A symbolic ref lives as a loose ref file, so reading it avoids another git process.
    let originHeadBranch = '';
    try { originHeadBranch = originHeadFromFiles(dir); } catch {}

    // Hygiene counts, all derived from the same read-only commands above:
    // - stale branches: merged into origin/main, except main, master, origin/HEAD and the checked-out branch
    // - zombie worktrees: extra worktrees (not the main checkout) on a merged branch
    // - trash: untracked files only (dirty tracked files stay in stray)
    // Failed checks stay null (unknown) rather than pretending the count is zero.
    const mergedSet = new Set(mergedNames);
    const checkoutBranch =
      (blocks[0] && blocks[0].branch) || (result.branch && result.branch !== 'HEAD' ? result.branch : '') || 'main';
    const keptBranches = new Set(['main', 'master', checkoutBranch]);
    if (originHeadBranch) keptBranches.add(originHeadBranch);
    if (mergedOk) {
      result.staleBranches = mergedNames.filter((name) => !keptBranches.has(name)).length;
    }
    if (mergedOk && worktreesOk) {
      result.zombieWorktrees = blocks
        .slice(1)
        .filter((wt) => !wt.bare && wt.branch && mergedSet.has(wt.branch)).length;
    }

    const status = git(dir, ['status', '--porcelain', '--untracked-files=all']);
    if (status.ok) {
      const lines = status.out ? status.out.split(/\r?\n/).filter((line) => line.trim()) : [];
      result.stray = lines.length;
      result.trash = lines.filter((line) => line.startsWith('?? ')).length;
    }
  } catch {
    // keep whatever was collected so far
  }
  return result;
}

module.exports = { collect };
