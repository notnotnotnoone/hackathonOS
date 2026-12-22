// Plain-node tests for Task 2: per-person hygiene counts in the git snapshot,
// server validation/storage, Sweep/Triage prompts and the visual-only UI wiring.
// Run with: node scripts/test_hygiene.js
'use strict';

const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const { spawn, spawnSync, execFileSync } = require('child_process');
const { pathToFileURL } = require('url');
const { collect } = require('../tools/snapshot.js');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');
const HOS = path.join(ROOT, 'tools', 'hos.js');

let checks = 0;
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
  checks += 1;
  console.log(`  ok - ${msg}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function writeFile(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

function initRepo(dir) {
  fs.mkdirSync(dir, { recursive: true });
  git(dir, ['init', '-b', 'main']);
  git(dir, ['config', 'user.email', 'test@example.com']);
  git(dir, ['config', 'user.name', 'Test']);
  git(dir, ['config', 'commit.gpgsign', 'false']);
}

function commitFile(dir, name, text, message) {
  writeFile(path.join(dir, name), text);
  git(dir, ['add', name]);
  git(dir, ['commit', '-m', message]);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}

const children = [];
async function startServer(mapFile) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const logs = [];
  const child = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOS_MAP: mapFile },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  child.stdout.on('data', (d) => logs.push(d.toString()));
  child.stderr.on('data', (d) => logs.push(d.toString()));
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error(`server exited early:\n${logs.join('')}`);
    try {
      const r = await fetch(`${base}/api/map`, { headers: { 'x-hos': '1' } });
      if (r.ok) return { base, port, child };
    } catch {}
    await sleep(70);
  }
  throw new Error(`server did not start:\n${logs.join('')}`);
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill();
  await Promise.race([new Promise((resolve) => child.once('exit', resolve)), sleep(2000)]);
}

async function call(base, method, pathname, body, name) {
  const headers = { 'x-hos': '1' };
  if (name) headers['x-hos-name'] = name;
  const init = { method, headers };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const res = await fetch(base + pathname, init);
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, body: json };
}
const post = (base, op, name) => call(base, 'POST', '/api/op', op, name);
const getMap = async (base) => (await call(base, 'GET', '/api/map')).body;

function hosEnv(home, extra) {
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  for (const k of ['HOS_URL', 'HOS_KEY', 'HOS_AGENT', 'HOS_WHO', 'CLAUDE_CODE_SESSION_ID']) delete env[k];
  return Object.assign(env, extra || {});
}

function runHos(args, opts = {}) {
  return spawnSync(process.execPath, [HOS, ...args], {
    cwd: opts.cwd || ROOT,
    env: hosEnv(opts.home, opts.env),
    encoding: 'utf8',
    timeout: opts.timeout || 15000,
  });
}

function parseWorktreeBlocks(out) {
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

function rawCounts(repo) {
  const blocks = parseWorktreeBlocks(git(repo, ['worktree', 'list', '--porcelain']));
  const merged = git(repo, ['branch', '--no-color', '--merged', 'origin/main'])
    .split(/\r?\n/)
    .map((line) => line.replace(/^[*+]\s*/, '').trim())
    .filter((name) => name && !name.startsWith('('));
  const mergedSet = new Set(merged);
  const primary = (blocks[0] && blocks[0].branch) || 'main';
  const statusLines = git(repo, ['status', '--porcelain', '--untracked-files=all'])
    .split(/\r?\n/)
    .filter((line) => line.trim());
  const behind = Number(git(repo, ['rev-list', '--count', 'HEAD..origin/main']));
  return {
    worktrees: blocks.length,
    zombieWorktrees: blocks.slice(1).filter((wt) => !wt.bare && wt.branch && mergedSet.has(wt.branch)).length,
    staleBranches: merged.filter((name) => name !== primary).length,
    trash: statusLines.filter((line) => line.startsWith('?? ')).length,
    stray: statusLines.length,
    behind,
    merged,
  };
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-hygiene-'));
  try {
    console.log('1. snapshot counts match git worktree list and git branch --merged on a fixture repo');
    assert(fs.readFileSync(path.join(ROOT, 'tools', 'hos')).equals(fs.readFileSync(HOS)), 'tools/hos is still a byte-for-byte copy of tools/hos.js');

    const bare = path.join(tmp, 'remote.git');
    git(tmp, ['init', '--bare', '-b', 'main', 'remote.git']);
    const seed = path.join(tmp, 'seed');
    initRepo(seed);
    commitFile(seed, 'a.txt', 'one\n', 'first');
    git(seed, ['remote', 'add', 'origin', bare]);
    git(seed, ['push', '-u', 'origin', 'main']);

    const work = path.join(tmp, 'work');
    git(tmp, ['clone', bare, 'work']);
    git(work, ['config', 'user.email', 'test@example.com']);
    git(work, ['config', 'user.name', 'Test']);
    git(work, ['config', 'commit.gpgsign', 'false']);

    // A clean repo has no hygiene problems.
    let snap = collect(work);
    assert(
      snap.zombieWorktrees === 0 && snap.staleBranches === 0 && snap.trash === 0 && snap.behind === 0,
      'clean repo reports zero hygiene counts',
    );

    // One merged branch and one unmerged branch.
    git(work, ['checkout', '-b', 'feature/done']);
    commitFile(work, 'done.txt', 'done\n', 'feature done');
    git(work, ['checkout', 'main']);
    git(work, ['merge', '--no-ff', 'feature/done', '-m', 'merge feature done']);
    git(work, ['push', 'origin', 'main']);
    git(work, ['checkout', '-b', 'feature/wip']);
    commitFile(work, 'wip.txt', 'wip\n', 'wip work');
    git(work, ['checkout', 'main']);

    // Extra worktrees: one on the merged branch, one on the unmerged branch.
    const mergedWt = path.join(tmp, 'wt-merged');
    const wipWt = path.join(tmp, 'wt-wip');
    git(work, ['worktree', 'add', mergedWt, 'feature/done']);
    git(work, ['worktree', 'add', wipWt, 'feature/wip']);

    // Main checkout on another branch: main, master and the checked-out branch are never stale.
    git(work, ['branch', 'master', 'main']);
    git(work, ['checkout', '-b', 'topic/current', 'main']);
    snap = collect(work);
    assert(snap.staleBranches === 1, `staleBranches excludes main, master and the current branch when the checkout is on another branch (got ${snap.staleBranches})`);
    git(work, ['checkout', 'main']);
    git(work, ['branch', '-D', 'topic/current']);
    git(work, ['branch', '-D', 'master']);

    // Floor trash: two untracked files plus one dirty tracked file (stray counts all, trash only untracked).
    writeFile(path.join(work, 'debug_test.py'), 'print(1)\n');
    writeFile(path.join(work, 'notes.tmp'), 'scratch\n');
    writeFile(path.join(work, 'a.txt'), 'dirty\n');

    // Two commits on origin/main that the laptop has not pulled yet (manual fetch only).
    git(seed, ['fetch', 'origin']);
    git(seed, ['reset', '--hard', 'origin/main']);
    commitFile(seed, 'a.txt', 'drift one\n', 'drift one');
    commitFile(seed, 'a.txt', 'drift two\n', 'drift two');
    git(seed, ['push']);
    git(work, ['fetch', 'origin']);

    const raw = rawCounts(work);
    snap = collect(work);
    assert(raw.merged.includes('main') && raw.merged.includes('feature/done'), 'fixture merged list has main and feature/done');
    assert(!raw.merged.includes('feature/wip'), 'fixture unmerged branch is not in --merged');
    assert(raw.zombieWorktrees === 1, `raw worktree list gives 1 zombie worktree (got ${raw.zombieWorktrees})`);
    assert(snap.zombieWorktrees === raw.zombieWorktrees, `snapshot zombieWorktrees matches git worktree list (${snap.zombieWorktrees})`);
    assert(raw.staleBranches === 1, `raw branch --merged gives 1 stale branch (got ${raw.staleBranches})`);
    assert(snap.staleBranches === raw.staleBranches, `snapshot staleBranches matches git branch --merged (${snap.staleBranches})`);
    assert(raw.trash === 2 && snap.trash === raw.trash, `snapshot trash matches untracked files only (${snap.trash})`);
    assert(snap.stray === 3 && raw.stray === 3, `stray still counts dirty tracked files too (${snap.stray})`);
    assert(snap.behind === 2 && raw.behind === 2, `behind (drift) matches rev-list (${snap.behind})`);
    assert(snap.worktrees === 3 && raw.worktrees === 3, `worktrees matches git worktree list (${snap.worktrees})`);
    for (const key of ['zombieWorktrees', 'staleBranches', 'trash']) {
      assert(Number.isInteger(snap[key]) && snap[key] >= 0, `snapshot ${key} is a non-negative integer`);
    }

    // A dirty merged worktree is still a zombie worktree; Sweep must notice it is not clean.
    writeFile(path.join(mergedWt, 'leftover.txt'), 'oops\n');
    snap = collect(work);
    assert(snap.zombieWorktrees === 1, 'dirty merged worktree still counts as a zombie worktree');
    assert(snap.trash === 2, 'untracked file inside another worktree does not change this checkout trash');

    // No origin/main: branch-based counts are unknown (null), never a fake zero; trash still reads status.
    const noOrigin = path.join(tmp, 'no-origin');
    initRepo(noOrigin);
    commitFile(noOrigin, 'b.txt', 'b\n', 'only');
    snap = collect(noOrigin);
    assert(
      snap.zombieWorktrees === null && snap.staleBranches === null && snap.trash === 0 && snap.behind === 0,
      'no origin/main returns unknown (null) branch counts and 0 trash',
    );

    // A failed status check (e.g. a timeout) leaves trash unknown, not 0.
    const brokenStatus = path.join(tmp, 'broken-status');
    git(tmp, ['clone', bare, 'broken-status']);
    git(brokenStatus, ['config', 'user.email', 'test@example.com']);
    git(brokenStatus, ['config', 'user.name', 'Test']);
    git(brokenStatus, ['config', 'commit.gpgsign', 'false']);
    writeFile(path.join(brokenStatus, '.git', 'index'), 'not a git index');
    snap = collect(brokenStatus);
    assert(snap.trash === null, `failed status check leaves trash unknown (got ${snap.trash})`);

    // origin/HEAD that is not main or master is also excluded from staleBranches.
    const bareTrunk = path.join(tmp, 'remote-trunk.git');
    git(tmp, ['init', '--bare', '-b', 'trunk', 'remote-trunk.git']);
    const seedTrunk = path.join(tmp, 'seed-trunk');
    fs.mkdirSync(seedTrunk, { recursive: true });
    git(seedTrunk, ['init', '-b', 'trunk']);
    git(seedTrunk, ['config', 'user.email', 'test@example.com']);
    git(seedTrunk, ['config', 'user.name', 'Test']);
    git(seedTrunk, ['config', 'commit.gpgsign', 'false']);
    commitFile(seedTrunk, 't.txt', 't\n', 'trunk first');
    git(seedTrunk, ['remote', 'add', 'origin', bareTrunk]);
    git(seedTrunk, ['push', '-u', 'origin', 'trunk']);
    git(seedTrunk, ['branch', 'main']);
    git(seedTrunk, ['push', '-u', 'origin', 'main']);
    const workTrunk = path.join(tmp, 'work-trunk');
    git(tmp, ['clone', bareTrunk, 'work-trunk']);
    git(workTrunk, ['config', 'user.email', 'test@example.com']);
    git(workTrunk, ['config', 'user.name', 'Test']);
    git(workTrunk, ['config', 'commit.gpgsign', 'false']);
    git(workTrunk, ['branch', 'main', 'origin/main']);
    git(workTrunk, ['branch', 'master', 'origin/main']);
    git(workTrunk, ['branch', 'old', 'origin/main']);
    git(workTrunk, ['checkout', '-b', 'current', 'origin/main']);
    snap = collect(workTrunk);
    assert(
      snap.staleBranches === 1,
      `staleBranches excludes origin/HEAD trunk, main, master and current branch (got ${snap.staleBranches})`,
    );

    console.log('2. server stores, returns and validates the hygiene counts');
    const mapFile = path.join(tmp, 'server', 'map.json');
    const srv = await startServer(mapFile);
    const base = srv.base;
    let map = await getMap(base);
    assert(map.laptops && typeof map.laptops === 'object', 'GET /api/map has map.laptops');

    const at = '2026-12-22T10:00:00.000Z';
    const fullSnap = {
      branch: 'feat/hygiene',
      behind: 2,
      worktrees: 4,
      merged: ['main', 'feature/done'],
      stray: 3,
      zombieWorktrees: 2,
      staleBranches: 1,
      trash: 3,
      at,
    };
    let res = await post(base, { op: 'snapshot', snap: fullSnap }, 'Maya');
    assert(res.status === 200, 'snapshot with hygiene counts returns 200');
    let row = res.body.laptops.Maya;
    assert(
      row &&
        row.zombieWorktrees === 2 &&
        row.staleBranches === 1 &&
        row.trash === 3 &&
        row.behind === 2 &&
        row.worktrees === 4 &&
        row.stray === 3,
      'server stores the exact hygiene counts',
    );
    map = await getMap(base);
    assert(map.laptops.Maya && map.laptops.Maya.zombieWorktrees === 2 && map.laptops.Maya.trash === 3, 'GET /api/map returns the hygiene counts');

    const oldSnap = { branch: 'main', behind: 0, worktrees: 1, merged: ['main'], stray: 0, at };
    res = await post(base, { op: 'snapshot', snap: oldSnap }, 'Jon');
    assert(
      res.status === 200 && res.body.laptops.Jon.zombieWorktrees === null && res.body.laptops.Jon.staleBranches === null && res.body.laptops.Jon.trash === null,
      'older snapshot without hygiene fields stores unknown (null), not 0',
    );
    map = await getMap(base);
    assert(
      map.laptops.Jon && map.laptops.Jon.zombieWorktrees === null && map.laptops.Jon.trash === null,
      'GET /api/map keeps unknown hygiene counts as null for a dash',
    );

    res = await post(base, { op: 'snapshot', snap: { ...fullSnap, zombieWorktrees: null, staleBranches: null, trash: null } }, 'Older');
    assert(
      res.status === 200 &&
        res.body.laptops.Older.zombieWorktrees === null &&
        res.body.laptops.Older.staleBranches === null &&
        res.body.laptops.Older.trash === null,
      'snapshot accepts null unknown counts and stores them as null',
    );

    for (const [key, value] of [['zombieWorktrees', -1], ['staleBranches', 'one'], ['trash', -2]]) {
      res = await post(base, { op: 'snapshot', snap: { ...fullSnap, [key]: value } }, 'Bad');
      assert(res.status === 400, `malformed snapshot ${key} is rejected`);
    }

    // The op.who fallback in share mode becomes a laptop row key; it must use normalizeName, not raw text.
    assert(
      read('server.js').includes("const who = person || normalizeName(op.who) || 'teammate';"),
      'snapshot op.who fallback is passed through normalizeName',
    );

    console.log('3. hos claim sends the new hygiene counts in its snapshot');
    const cliMapFile = path.join(tmp, 'cli-map', 'map.json');
    const seedMap = {
      idea: 'Hygiene CLI map',
      open: true,
      boxes: [{ id: 'b1', parent: null, title: 'Voice', note: '', x: 40, y: 40, status: 'ghost', owner: '' }],
      links: [],
      slice: [],
      needs: [],
    };
    writeFile(cliMapFile, JSON.stringify(seedMap, null, 2));
    const cliSrv = await startServer(cliMapFile);
    const home = path.join(tmp, 'home');
    fs.mkdirSync(home, { recursive: true });
    let r = runHos(['init', cliSrv.base, '--who', 'Maya'], { home });
    assert(r.status === 0, `hos init exits 0 (${(r.stderr || '').trim()})`);
    r = runHos(['claim', 'voice'], { home, cwd: work });
    assert(r.status === 0 && r.stdout.includes('Claimed voice'), `hos claim exits 0 in fixture repo (${(r.stderr || r.stdout).trim()})`);
    map = await getMap(cliSrv.base);
    row = map.laptops && map.laptops.Maya;
    assert(
      row && row.zombieWorktrees === 1 && row.staleBranches === 1 && row.trash === 2 && row.behind === 2 && row.worktrees === 3,
      `claim snapshot carries zombieWorktrees/staleBranches/trash/behind (${JSON.stringify(row && { z: row.zombieWorktrees, s: row.staleBranches, t: row.trash, b: row.behind })})`,
    );

    console.log('4. hygiene rows and Sweep/Triage prompts');
    const hygiene = await import(pathToFileURL(path.join(ROOT, 'web', 'src', 'map', 'hygiene.ts')).href);
    const now = Date.parse('2026-12-22T12:00:00.000Z');
    const laptops = {
      Maya: {
        branch: 'feat/x',
        behind: 4,
        worktrees: 4,
        merged: ['main'],
        stray: 5,
        zombieWorktrees: 2,
        staleBranches: 1,
        trash: 3,
        at: new Date(now - 60_000).toISOString(),
      },
      Ada: {
        branch: 'main',
        behind: 0,
        worktrees: 1,
        merged: ['main'],
        stray: 0,
        zombieWorktrees: 0,
        staleBranches: 0,
        trash: 0,
        at: new Date(now - 42 * 60_000).toISOString(),
      },
      Jon: { branch: 'main', behind: 0, worktrees: 1, merged: [], stray: 0, at: '' },
    };
    const rows = hygiene.hygieneRows(laptops, now);
    assert(rows.map((r) => r.name).join(',') === 'Ada,Jon,Maya', 'rows are sorted by person name');
    const maya = rows.find((r) => r.name === 'Maya');
    const ada = rows.find((r) => r.name === 'Ada');
    const jon = rows.find((r) => r.name === 'Jon');
    assert(maya && !maya.quiet && maya.zombieWorktrees === 2 && maya.staleBranches === 1 && maya.trash === 3 && maya.drift === 4, 'recent row keeps its four counts');
    assert(ada && ada.quiet, 'a laptop quiet for over 15 minutes is marked faded');
    assert(jon && jon.quiet && jon.zombieWorktrees === null && jon.staleBranches === null && jon.trash === null && jon.drift === 0, 'missing report time is faded and unknown hygiene counts stay null');
    assert(
      hygiene.countsText(maya) === '2 zombie worktrees · 1 stale branch · 3 trash · 4 behind main',
      `countsText reads plainly (${hygiene.countsText(maya)})`,
    );
    assert(hygiene.countsText(ada) === '0 zombie worktrees · 0 stale branches · 0 trash · 0 behind main', 'zero counts still read clearly');

    const oldRow = hygiene.hygieneRows(
      { Old: { branch: 'main', behind: 0, worktrees: 1, merged: ['main'], stray: 0, at: new Date(now - 60_000).toISOString() } },
      now,
    )[0];
    assert(
      oldRow.zombieWorktrees === null && oldRow.staleBranches === null && oldRow.trash === null,
      'older client rows keep missing hygiene counts unknown (null), not 0',
    );
    const oldText = hygiene.countsText(oldRow);
    assert(
      oldText.includes('\u2014 zombie worktrees') &&
        oldText.includes('\u2014 stale branches') &&
        oldText.includes('\u2014 trash') &&
        oldText.includes('0 behind main'),
      `unknown hygiene counts show a dash, not 0 (${oldText})`,
    );
    assert(!oldText.includes('0 zombie') && !oldText.includes('0 stale') && !oldText.includes('0 trash'), 'unknown counts never render as zero');
    const blankRow = hygiene.hygieneRows({ Ghost: { at: new Date(now - 60_000).toISOString() } }, now)[0];
    assert(hygiene.countsText(blankRow).includes('\u2014 behind main'), 'missing drift count also shows a dash');

    assert(hygiene.isOwnRow('Maya', 'maya', 3) && hygiene.isOwnRow('Maya', ' Maya ', 2), 'own row matches the viewer name case-insensitively');
    assert(!hygiene.isOwnRow('Maya', 'Jon', 3) && !hygiene.isOwnRow('Maya', '', 3) && !hygiene.isOwnRow('Maya', 'You', 3), 'another person row or unknown viewer is not own');
    assert(hygiene.isOwnRow('Maya', 'You', 1), 'local mode with a single laptop row treats it as own');

    const sweep = hygiene.sweepPrompt(maya);
    assert(sweep.includes('merged into origin/main') && sweep.includes('clean'), 'Sweep prompt targets only merged and clean items');
    assert(sweep.includes('git worktree list --porcelain') && sweep.includes('git branch --merged origin/main'), 'Sweep prompt names the read-only inventory commands');
    assert(sweep.includes('status --porcelain --untracked-files=all') && sweep.includes('skip it'), 'Sweep prompt checks cleanliness and skips dirty worktrees');
    assert(sweep.includes('status --porcelain --ignored') && sweep.includes('node_modules') && sweep.includes('dist'), 'Sweep prompt checks ignored files and only tolerates regenerable folders');
    assert(sweep.includes('git rev-parse --show-toplevel') && sweep.includes('current folder'), 'Sweep prompt never removes the worktree containing the current folder');
    assert(sweep.includes('Never unlock a worktree') && sweep.includes('never remove a locked worktree') && sweep.includes('locked'), 'Sweep prompt never unlocks or removes locked worktrees');
    assert(sweep.includes('fails, errors or times out') && sweep.includes('NOT clean'), 'Sweep prompt treats a failed or timed-out status check as not clean');
    assert(sweep.includes("git -C '<worktree-path>'") && sweep.includes("git branch -d '<branch>'") && sweep.includes('shell syntax characters'), 'Sweep prompt quotes names and skips shell characters');
    assert(sweep.includes('Ask me before deleting long-lived branches') && sweep.includes('develop') && sweep.includes('release'), 'Sweep prompt asks before deleting long-lived branches');
    assert(sweep.includes('explicit yes before removing any worktree or branch') && sweep.includes('Remove nothing before I answer'), 'Sweep prompt lists candidates and waits for an explicit yes');
    assert(sweep.includes('git worktree remove') && sweep.includes('git branch -d'), 'Sweep prompt uses the safe remove flags only');
    assert(sweep.includes('Never delete untracked files') && sweep.includes('never delete an unmerged branch'), 'Sweep prompt refuses dangerous deletions');
    assert(!sweep.includes('--force') && !/git branch -D/.test(sweep) && !sweep.includes('rm -rf') && !sweep.includes('reset --hard'), 'Sweep prompt contains no force or destructive command');
    assert(sweep.includes('2 zombie worktrees') && sweep.includes('this laptop') && !sweep.includes('Maya'), 'Sweep prompt includes the row counts without pasting a teammate name');

    const triage = hygiene.triagePrompt(maya);
    assert(triage.startsWith('Investigate the mystery Git leftovers'), 'Triage prompt starts by investigating leftovers');
    assert(triage.includes('read-only') && triage.includes('Delete nothing without my explicit yes'), 'Triage prompt is read-only and asks before deleting');
    assert(triage.includes('Ask') || triage.includes('ask which items'), 'Triage prompt asks the owner what to do');
    assert(triage.includes('git worktree list --porcelain') && triage.includes('git status --porcelain --untracked-files=all'), 'Triage prompt inspects worktrees and status');
    assert(!triage.includes('git branch -d') && !triage.includes('git worktree remove') && !triage.includes('rm -rf'), 'Triage prompt contains no delete commands');
    assert(!triage.includes('Maya'), 'Triage prompt never pastes a teammate name');
    assert(triage.includes("git -C '<worktree-path>'") && triage.includes("origin/main..'<branch>'") && triage.includes('shell syntax characters'), 'Triage prompt quotes paths and branches and skips shell characters');

    console.log('5. UI wiring: right column below needs list, faded rows, no animated flies');
    const cardSrc = read('web/src/map/HygieneCard.tsx');
    assert(cardSrc.includes('data-testid="hygiene-list"') && cardSrc.includes('data-testid="hygiene-row"'), 'HygieneCard renders the list and one row per person');
    assert(cardSrc.includes('countsText(row)'), 'HygieneCard shows plain text counts per row');
    assert(cardSrc.includes('sweepPrompt(row)') && cardSrc.includes('triagePrompt(row)'), 'Sweep and Triage buttons copy their prompts');
    assert(cardSrc.includes('isOwnRow(row.name, viewer, rows.length)') && cardSrc.includes('{own && ('), 'HygieneCard offers Sweep and Triage only on the viewer own row');
    assert(cardSrc.includes('opacity-50') && cardSrc.includes('row.quiet'), 'quiet rows are faded');
    assert(!/fly|animate|motion/i.test(cardSrc), 'HygieneCard has no animated flies or motion');
    assert(!/fetch\(/.test(cardSrc), 'HygieneCard never fetches; it only reads the map snapshot');

    const mapSrc = read('web/src/map/Map.tsx');
    const hygieneIdx = mapSrc.indexOf('<HygieneCard laptops={server?.laptops} viewer={who} />');
    const activityIdx = mapSrc.indexOf('<ActivityFeed', hygieneIdx);
    assert(hygieneIdx > 0 && activityIdx > hygieneIdx, 'HygieneCard sits in the right-hand column above Activity');
    const needsIdx = mapSrc.indexOf('<NeedsPanel');
    assert(needsIdx > 0 && needsIdx < hygieneIdx, 'HygieneCard sits below the needs-you list');

    const apiSrc = read('web/src/map/api.ts');
    assert(
      apiSrc.includes('zombieWorktrees') &&
        apiSrc.includes('staleBranches') &&
        apiSrc.includes('trash') &&
        apiSrc.includes('zombieWorktrees: optCount(v.zombieWorktrees)') &&
        apiSrc.includes('staleBranches: optCount(v.staleBranches)') &&
        apiSrc.includes('trash: optCount(v.trash)'),
      'LaptopSnapshot and normLaptops carry nullable hygiene fields without defaulting unknown to 0',
    );

    const pgSrc = read('web/src/playgrounds/hygiene-list.tsx');
    assert(pgSrc.includes('export const meta') && pgSrc.includes('HygieneCard') && !/fetch\(/.test(pgSrc), 'hygiene-list playground exists, uses fake data only');

    console.log(`\nPASS: ${checks} hygiene checks passed.`);
  } finally {
    for (const c of children) {
      if (c && c.exitCode === null) await stopServer(c);
    }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
