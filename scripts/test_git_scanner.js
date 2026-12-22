// Plain-node tests for the git-scanner task: read-only snapshot collection,
// the snapshot op / map.laptops, hos claim/update/done sending it, and the
// best-effort/offline rules. Run with: node scripts/test_git_scanner.js
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn, spawnSync, execFileSync } = require('child_process');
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
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    sleep(2000),
  ]);
}

async function call(base, method, pathname, body, name) {
  const headers = { 'x-hos': '1' };
  if (name) headers['x-hos-name'] = name;
  const init = { method, headers };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res;
  // Node's fetch pool can hand back a socket the server just closed after a blocking CLI run; retry once on reset.
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetch(base + pathname, init);
      break;
    } catch (e) {
      if (attempt >= 1) throw e;
      await sleep(50);
    }
  }
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, body: json };
}

const post = (base, op, name) => call(base, 'POST', '/api/op', op, name);
const getMap = async (base) => (await call(base, 'GET', '/api/map')).body;

function hosEnv(home, extra) {
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  for (const k of ['HOS_URL', 'HOS_KEY', 'HOS_AGENT', 'HOS_WHO']) delete env[k];
  return Object.assign(env, extra || {});
}

function runHos(args, opts = {}) {
  return spawnSync(process.execPath, [HOS, ...args], {
    cwd: opts.cwd || ROOT,
    env: hosEnv(opts.home, opts.env),
    encoding: 'utf8',
    input: opts.input,
    timeout: opts.timeout || 15000,
  });
}

function readOutbox(home) {
  const file = path.join(home, '.hos-outbox.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
}

function assertSnapshotShape(snap, label) {
  assert(!!snap && typeof snap === 'object', `${label}: is an object`);
  for (const key of ['branch', 'behind', 'worktrees', 'stray', 'at']) {
    assert(key in snap, `${label}: has ${key}`);
  }
  assert(typeof snap.branch === 'string', `${label}: branch is a string`);
  assert(Number.isInteger(snap.behind) && snap.behind >= 0, `${label}: behind is a non-negative integer`);
  assert(Number.isInteger(snap.worktrees) && snap.worktrees >= 0, `${label}: worktrees is a non-negative integer`);
  assert(Array.isArray(snap.merged), `${label}: merged is an array`);
  assert(Number.isInteger(snap.stray) && snap.stray >= 0, `${label}: stray is a non-negative integer`);
  assert(typeof snap.at === 'string' && !Number.isNaN(Date.parse(snap.at)), `${label}: at is an ISO time`);
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-git-scanner-'));
  try {
    console.log('1. tools/snapshot.js collects read-only facts from temp git repos');
    assert(fs.readFileSync(path.join(ROOT, 'tools', 'hos')).equals(fs.readFileSync(HOS)), 'tools/hos is a byte-for-byte copy of tools/hos.js');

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

    // Clean repo: on main, level with origin/main, no stray files.
    let snap = collect(work);
    assertSnapshotShape(snap, 'clean repo');
    assert(snap.branch === 'main', 'clean repo reports branch main');
    assert(snap.behind === 0, 'clean repo is not behind origin/main');
    assert(snap.worktrees === 1, 'clean repo has one worktree');
    assert(snap.stray === 0, 'clean repo has no stray files');
    assert(Array.isArray(snap.merged) && snap.merged.includes('main'), 'clean repo merged list includes main');

    // Two new commits pushed to origin; fetch manually so the laptop is behind.
    commitFile(seed, 'a.txt', 'two\n', 'second');
    commitFile(seed, 'a.txt', 'three\n', 'third');
    git(seed, ['push']);
    git(work, ['fetch', 'origin']);
    snap = collect(work);
    assert(snap.behind === 2, `behind origin/main counts commits (got ${snap.behind})`);

    // A local branch already merged into origin/main shows up in merged.
    git(work, ['branch', 'feature/done', 'origin/main~1']);
    snap = collect(work);
    assert(snap.merged.includes('feature/done'), 'merged branch appears in merged list');
    assert(snap.merged.includes('main'), 'current branch merged into origin/main stays listed');

    // Stray files count uncommitted/untracked entries.
    writeFile(path.join(work, 'stray.txt'), 'untracked\n');
    snap = collect(work);
    assert(snap.stray === 1, `one untracked file gives stray 1 (got ${snap.stray})`);
    writeFile(path.join(work, 'a.txt'), 'dirty\n');
    snap = collect(work);
    assert(snap.stray === 2, `dirty tracked file adds to stray (got ${snap.stray})`);

    // Extra worktree.
    git(work, ['worktree', 'add', path.join(tmp, 'work-extra'), 'feature/done']);
    snap = collect(work);
    assert(snap.worktrees === 2, `extra worktree is counted (got ${snap.worktrees})`);

    // Never fetches: seed pushes another commit; origin/main in work stays put.
    commitFile(seed, 'a.txt', 'four\n', 'fourth');
    git(seed, ['push']);
    const originBefore = git(work, ['rev-parse', 'origin/main']);
    const headBefore = git(work, ['rev-parse', 'HEAD']);
    snap = collect(work);
    assert(snap.behind === 2, 'collect never fetches (behind stays 2 until a manual fetch)');
    assert(git(work, ['rev-parse', 'origin/main']) === originBefore && git(work, ['rev-parse', 'HEAD']) === headBefore, 'collect changes no refs');

    // No origin/main at all.
    const noOrigin = path.join(tmp, 'no-origin');
    initRepo(noOrigin);
    commitFile(noOrigin, 'b.txt', 'b\n', 'only');
    snap = collect(noOrigin);
    assertSnapshotShape(snap, 'no origin repo');
    assert(snap.branch === 'main' && snap.behind === 0 && snap.worktrees === 1 && snap.merged.length === 0 && snap.stray === 0, 'no origin still reports branch/worktrees/stray with behind 0 and merged []');

    // Not a git repo and missing folder: never throws.
    const plain = path.join(tmp, 'plain');
    fs.mkdirSync(plain, { recursive: true });
    snap = collect(plain);
    assertSnapshotShape(snap, 'plain folder');
    assert(snap.branch === '' && snap.behind === 0 && snap.worktrees === 0 && snap.stray === 0 && snap.merged.length === 0, 'no repo returns empty values with behind 0');
    snap = collect(path.join(tmp, 'does-not-exist'));
    assert(snap && snap.behind === 0 && Array.isArray(snap.merged), 'missing folder still returns a snapshot without throwing');

    // Missing git binary: never throws.
    const savedPath = process.env.PATH;
    try {
      process.env.PATH = path.join(tmp, 'no-bin');
      snap = collect(work);
      assert(snap && snap.behind === 0, 'missing git returns behind 0 and does not throw');
    } finally {
      process.env.PATH = savedPath;
    }

    console.log('2. snapshot op stores map.laptops[person] and GET /api/map returns it');
    const mapFile = path.join(tmp, 'server', 'map.json');
    const srv = await startServer(mapFile);
    let base = srv.base;
    let map = await getMap(base);
    assert(map.laptops && typeof map.laptops === 'object' && !Array.isArray(map.laptops), 'GET /api/map starts with map.laptops {}');

    const at = '2026-12-18T10:00:00.000Z';
    const snapOp = { branch: 'feat/waveform-bars', behind: 4, worktrees: 2, merged: ['main', 'old-slider'], stray: 3, at };
    const saved = await post(base, { op: 'snapshot', snap: snapOp, who: 'ignored' }, 'Alice');
    assert(saved.status === 200, 'snapshot op returns 200');
    const alice = saved.body.laptops.Alice;
    assert(alice && alice.branch === snapOp.branch && alice.behind === 4 && alice.worktrees === 2 && alice.stray === 3 && alice.merged.join(',') === 'main,old-slider' && alice.at === at, 'snapshot stores exact fields under the request person');
    assert(!saved.body.laptops.ignored, 'snapshot person comes from the request actor, not op.who');
    map = await getMap(base);
    assert(map.laptops.Alice && map.laptops.Alice.behind === 4, 'GET /api/map returns the stored laptop snapshot');

    const capped = await post(base, { op: 'snapshot', snap: { ...snapOp, merged: Array.from({ length: 150 }, (_, i) => `branch-${i}`) } }, 'Bob');
    assert(capped.status === 200 && capped.body.laptops.Bob.merged.length === 100, 'merged list is capped at 100 entries');
    assert(capped.body.laptops.Bob.merged[0] === 'branch-0' && capped.body.laptops.Bob.merged[99] === 'branch-99', 'cap keeps the first 100 entries');
    assert(capped.body.laptops.Alice && capped.body.laptops.Alice.behind === 4, 'one person snapshot does not replace another');

    const bad = [
      { op: 'snapshot' },
      { op: 'snapshot', snap: { ...snapOp, behind: -1 } },
      { op: 'snapshot', snap: { ...snapOp, stray: 'many' } },
      { op: 'snapshot', snap: { ...snapOp, merged: 'main' } },
    ];
    for (const op of bad) {
      const r = await post(base, op, 'Alice');
      assert(r.status === 400, `malformed snapshot rejected: ${JSON.stringify(op).slice(0, 60)}`);
    }

    console.log('3. hos claim/update/done send branch and snapshot');
    const cliMapFile = path.join(tmp, 'cli-map', 'map.json');
    const seedMap = {
      idea: 'CLI test map',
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

    const cliRepo = path.join(tmp, 'cli-work');
    git(tmp, ['clone', bare, 'cli-work']);
    git(cliRepo, ['config', 'user.email', 'test@example.com']);
    git(cliRepo, ['config', 'user.name', 'Test']);
    git(cliRepo, ['config', 'commit.gpgsign', 'false']);
    commitFile(seed, 'a.txt', 'five\n', 'fifth');
    commitFile(seed, 'a.txt', 'six\n', 'sixth');
    git(seed, ['push']);
    git(cliRepo, ['fetch', 'origin']);
    const cliBranch = git(cliRepo, ['rev-parse', '--abbrev-ref', 'HEAD']);
    const cliBehind = Number(git(cliRepo, ['rev-list', '--count', 'HEAD..origin/main']));
    assert(cliBehind === 2, `CLI repo is 2 behind origin/main before claim (got ${cliBehind})`);
    writeFile(path.join(cliRepo, 'stray-one.txt'), 'one\n');

    let r = runHos(['init', cliSrv.base, '--who', 'Alice'], { home });
    assert(r.status === 0, `hos init exits 0 (${(r.stderr || '').trim()})`);

    r = runHos(['claim', 'voice'], { home, cwd: cliRepo });
    assert(r.status === 0 && r.stdout.includes('Claimed voice'), `hos claim exits 0 in repo (${(r.stderr || r.stdout).trim()})`);
    map = await getMap(cliSrv.base);
    const claimed = map.boxes.find((b) => b.id === 'b1');
    assert(claimed.owner && claimed.owner !== '', 'claim recorded an owner');
    assert(claimed.branch === cliBranch, `claim stores box.branch (${claimed.branch})`);
    let laptop = map.laptops && map.laptops.Alice;
    assert(!!laptop, 'claim sends a snapshot op stored under the person');
    assert(laptop.branch === cliBranch && laptop.behind === cliBehind && laptop.stray === 1, 'claim snapshot has branch, behind and stray count');
    assert(laptop.worktrees === 1 && Array.isArray(laptop.merged) && typeof laptop.at === 'string', 'claim snapshot has worktrees, merged and at');
    assert(laptop.merged.includes('main'), 'claim snapshot merged list includes main');

    writeFile(path.join(cliRepo, 'stray-two.txt'), 'two\n');
    r = runHos(['update', 'voice', '--pct', '20', 'first step done', 'next step'], { home, cwd: cliRepo });
    assert(r.status === 0 && r.stdout.includes('Updated voice'), `hos update exits 0 (${(r.stderr || r.stdout).trim()})`);
    map = await getMap(cliSrv.base);
    laptop = map.laptops.Alice;
    assert(laptop && laptop.stray === 2, `update sends a fresh snapshot (stray ${laptop && laptop.stray})`);
    assert(map.boxes.find((b) => b.id === 'b1').live.pct === 20, 'update still lands its normal fields');

    writeFile(path.join(cliRepo, 'stray-three.txt'), 'three\n');
    r = runHos(['done', 'voice'], { home, cwd: cliRepo });
    assert(r.status === 0 && r.stdout.includes('Marked voice done'), `hos done exits 0 (${(r.stderr || r.stdout).trim()})`);
    map = await getMap(cliSrv.base);
    laptop = map.laptops.Alice;
    assert(laptop && laptop.stray === 3, `done sends a fresh snapshot (stray ${laptop && laptop.stray})`);
    assert(map.needs.some((n) => String(n.text).startsWith('finished "Voice"')), 'done still adds its check-it need');

    console.log('4. offline update queues its snapshot like update and flushes later');
    writeFile(path.join(cliRepo, 'stray-four.txt'), 'four\n');
    const deadPort = await freePort();
    r = runHos(['update', 'voice', '--pct', '50', 'offline step', 'later'], {
      home,
      cwd: cliRepo,
      env: { HOS_URL: `http://127.0.0.1:${deadPort}` },
    });
    assert(r.status === 0 && r.stdout.includes('queued update for voice'), `offline update still exits 0 and queues (${(r.stderr || r.stdout).trim()})`);
    assert(!/snapshot/i.test(r.stdout + r.stderr), 'offline update says nothing alarming about the snapshot');
    let outbox = readOutbox(home);
    assert(outbox.length === 1 && outbox[0].cmd === 'update' && outbox[0].pct === 50, 'offline update is one queued entry');
    assert(outbox[0].snap && outbox[0].snap.stray === 4, 'the offline update carries the snapshot for later');

    r = runHos(['report', 'voice', 'back online'], { home, cwd: cliRepo });
    assert(r.status === 0 && r.stdout.includes('Flushed 1 queued'), `next online command flushes the update (${(r.stdout || r.stderr).trim()})`);
    assert(readOutbox(home).length === 0, 'outbox is empty after flushing');
    map = await getMap(cliSrv.base);
    assert(map.boxes.find((b) => b.id === 'b1').live.pct === 50, 'queued offline update landed');
    laptop = map.laptops.Alice;
    assert(laptop && laptop.stray === 4, `queued offline update also landed its snapshot (stray ${laptop && laptop.stray})`);

    console.log('5. a failing or hanging snapshot never breaks claim/update or changes exit code');
    const stubPort = await freePort();
    const stubOpsFile = path.join(tmp, 'stub-ops.json');
    const stubScript = path.join(tmp, 'stub-snapshot-server.js');
    writeFile(path.join(tmp, 'stub-map.json'), JSON.stringify({ ...seedMap, revision: 0 }));
    writeFile(stubScript, `'use strict';
const http = require('http');
const fs = require('fs');
const port = Number(process.argv[2]);
const opsFile = process.argv[3];
const map = { revision: 0, idea: '', open: true, links: [], slice: [], needs: [], laptops: {},
  boxes: [{ id: 'b1', parent: null, title: 'Voice', note: '', x: 40, y: 40, status: 'ghost', owner: '' }] };
let ops = [];
http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    if (req.method === 'GET' && req.url === '/api/map') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(map));
    }
    if (req.method === 'POST' && req.url === '/api/op') {
      const op = JSON.parse(body);
      ops.push(op);
      fs.writeFileSync(opsFile, JSON.stringify(ops));
      if (op.op === 'snapshot') {
        if (op.snap && op.snap.stray === 99) { res.writeHead(500, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: 'snapshot refused' })); }
        return; // hang forever to prove the CLI timeout keeps commands quick
      }
      if (op.op === 'claim') { const b = map.boxes.find((x) => x.id === op.id); if (b) { b.owner = op.who; b.status = 'building'; } }
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(map));
    }
    res.writeHead(404); res.end('{}');
  });
}).listen(port, '127.0.0.1', () => console.log('stub ready'));
`);
    const stubChild = spawn(process.execPath, [stubScript, String(stubPort), stubOpsFile], { stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(stubChild);
    await new Promise((resolve, reject) => {
      let out = '';
      const timer = setTimeout(() => reject(new Error(`stub did not start: ${out}`)), 5000);
      stubChild.stdout.on('data', (d) => {
        out += d.toString();
        if (out.includes('stub ready')) { clearTimeout(timer); resolve(); }
      });
      stubChild.on('exit', (code) => { clearTimeout(timer); reject(new Error(`stub exited ${code}`)); });
    });
    const stubHome = path.join(tmp, 'stub-home');
    fs.mkdirSync(stubHome, { recursive: true });
    const stubEnv = { HOS_URL: `http://127.0.0.1:${stubPort}`, HOS_KEY: '1', HOS_WHO: 'Stubber', HOS_AGENT: 'stub-agent' };

    const t0 = Date.now();
    r = runHos(['claim', 'voice'], { home: stubHome, cwd: cliRepo, env: stubEnv, timeout: 8000 });
    const elapsedClaim = Date.now() - t0;
    assert(r.status === 0 && r.stdout.includes('Claimed voice'), `claim exits 0 even when snapshot hangs (${(r.stderr || r.stdout).trim()})`);
    assert(elapsedClaim < 5000, `claim is not delayed by a hanging snapshot (${elapsedClaim} ms)`);

    const t1 = Date.now();
    r = runHos(['update', 'voice', '--pct', '10', 'still fine', 'next'], { home: stubHome, cwd: cliRepo, env: stubEnv, timeout: 8000 });
    const elapsedUpdate = Date.now() - t1;
    assert(r.status === 0 && r.stdout.includes('Updated voice'), `update exits 0 even when snapshot hangs (${(r.stderr || r.stdout).trim()})`);
    assert(elapsedUpdate < 5000, `update is not delayed by a hanging snapshot (${elapsedUpdate} ms)`);
    const stubOps = JSON.parse(fs.readFileSync(stubOpsFile, 'utf8'));
    assert(stubOps.some((op) => op.op === 'snapshot'), 'the snapshot op was attempted as a separate op');
    const claimIdx = stubOps.findIndex((op) => op.op === 'claim');
    assert(claimIdx >= 0 && stubOps[claimIdx].branch === cliBranch, 'stub claim received the branch');

    console.log(`\nPASS: ${checks} git-scanner checks passed.`);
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
