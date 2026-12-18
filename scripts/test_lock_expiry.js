// Plain-node check for lock-expiry: box.lock is computed by the server from
// reviews and merged laptop branches, with a short injected quiet/release clock.
// Run with: node scripts/test_lock_expiry.js
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');
const HOS_JS = path.join(ROOT, 'tools', 'hos.js');

const QUIET_MIN = 0.015; // 0.9 s
const RELEASE_MIN = 0.03; // 1.8 s
const SWEEP_MS = '80';

let checks = 0;
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
  checks += 1;
  console.log(`  ok - ${msg}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const s = http.createServer();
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
    env: {
      ...process.env,
      PORT: String(port),
      HOS_MAP: mapFile,
      HOS_QUIET_MINUTES: String(QUIET_MIN),
      HOS_RELEASE_MINUTES: String(RELEASE_MIN),
      HOS_SWEEP_MS: SWEEP_MS,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  child.stdout.on('data', (d) => logs.push(d.toString()));
  child.stderr.on('data', (d) => logs.push(d.toString()));
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`server exited early:\n${logs.join('')}`);
    try {
      const r = await fetch(`${base}/api/map`, { headers: { 'x-hos': '1' } });
      if (r.ok) return { base, child, logs };
    } catch {}
    await sleep(80);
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
  const res = await fetch(base + pathname, init);
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, body: json };
}

const post = (base, body, name) => call(base, 'POST', '/api/op', body, name);
const getMap = async (base) => (await call(base, 'GET', '/api/map')).body;
const boxOf = (map, id) => map.boxes.find((b) => b.id === id);
const lockOf = (map, id) => {
  const box = boxOf(map, id);
  return box && 'lock' in box ? box.lock : null;
};

async function waitForMap(base, pred, ms, what) {
  const start = Date.now();
  let last = null;
  while (Date.now() - start < ms) {
    last = await getMap(base);
    if (pred(last)) return last;
    await sleep(50);
  }
  throw new Error(`timed out waiting for ${what || 'map condition'}; last revision ${last && last.revision}`);
}

function readDisk(mapFile) {
  return JSON.parse(fs.readFileSync(mapFile, 'utf8'));
}

async function patchDisk(mapFile, fn) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const map = readDisk(mapFile);
    fn(map);
    const raw = JSON.stringify(map, null, 2);
    const tmp = `${mapFile}.${process.pid}.${attempt}.test-tmp`;
    fs.writeFileSync(tmp, raw, 'utf8');
    try {
      fs.renameSync(tmp, mapFile);
      return;
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch {}
      if (e.code !== 'EPERM' && e.code !== 'EBUSY' && e.code !== 'EACCES') throw e;
      await sleep(15);
    }
  }
  throw new Error(`could not patch ${mapFile} after retries`);
}

function addReview(map, review) {
  if (!Array.isArray(map.reviews)) map.reviews = [];
  map.reviews.push({
    id: `rev-${map.reviews.length + 1}`,
    reason: 'test review',
    who: 'Alice-Agent',
    by: 'Alice',
    tree: 'tree-hash',
    ...review,
  });
}

function setMerged(map, person, merged) {
  if (!map.laptops || typeof map.laptops !== 'object' || Array.isArray(map.laptops)) map.laptops = {};
  map.laptops[person] = {
    branch: 'agent/some-branch',
    behind: 0,
    worktrees: 1,
    merged,
    stray: 0,
    at: new Date().toISOString(),
  };
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-lock-'));
  const mapFile = path.join(tmp, 'map.json');
  const homeDir = path.join(tmp, 'home');
  fs.mkdirSync(homeDir, { recursive: true });
  let child = null;

  try {
    console.log('1. claim records box.branch and shows red until a newer review exists');
    const first = await startServer(mapFile);
    child = first.child;
    const base = first.base;

    const titles = ['Voice', 'Free', 'Manual', 'Cli', 'Crash', 'CrashReviewed', 'ReviewSkip', 'ReviewHold', 'Malformed', 'MergedRed'];
    const ids = {};
    for (const title of titles) {
      const res = await post(base, { op: 'add', title, x: 40, y: 40 }, 'Alice');
      assert(res.status === 200, `add box ${title} returns 200`);
      ids[title] = res.body.boxes.find((b) => b.title === title).id;
    }
    const opened = await post(base, { op: 'open' }, 'Alice');
    assert(opened.status === 200 && opened.body.open === true, 'map opens');

    // A never-claimed box has no lock and no branch.
    let map = await getMap(base);
    assert(!('lock' in boxOf(map, ids.Free)), 'never-claimed box has no lock');
    assert(!('branch' in boxOf(map, ids.Free)), 'never-claimed box has no branch');

    const claimed = await post(base, {
      op: 'claim', id: ids.Voice, who: 'Alice-Agent', branch: 'agent/voice', lock: 'amber',
    }, 'Alice');
    assert(claimed.status === 200, 'claim with branch returns 200');
    const voice = boxOf(claimed.body, ids.Voice);
    assert(voice.owner === 'Alice-Agent', 'claim sets the owner');
    assert(voice.branch === 'agent/voice', 'claim stores box.branch from op.branch');
    assert(voice.lock === 'red', 'owned box with no review is red (client-sent lock ignored)');
    const diskVoice = boxOf(readDisk(mapFile), ids.Voice);
    assert(diskVoice.lock === 'red' && diskVoice.branch === 'agent/voice', 'branch and computed lock are persisted in map.json');

    // Bad branch values are rejected before touching the box.
    for (const [label, branch, pattern] of [
      ['non-string branch', 123, /claim branch must be a string/],
      ['branch too long', 'b'.repeat(121), /claim branch is too long/],
    ]) {
      const bad = await post(base, { op: 'claim', id: ids.Voice, who: 'Bob-Agent', branch }, 'Bob');
      assert(bad.status === 400 && pattern.test(bad.body.error), `${label} returns 400`);
    }
    const unchanged = boxOf(await getMap(base), ids.Voice);
    assert(unchanged.owner === 'Alice-Agent' && unchanged.branch === 'agent/voice' && unchanged.lock === 'red', 'failed claims leave owner, branch and lock alone');

    // A review recorded after the claim turns the lock amber.
    await sleep(15);
    await patchDisk(mapFile, (m) => addReview(m, {
      box: ids.Voice, verdict: 'pass', at: new Date(Date.now() + 10).toISOString(),
    }));
    map = await waitForMap(base, (m) => lockOf(m, ids.Voice) === 'amber', 2500, 'Voice amber after review');
    assert(boxOf(map, ids.Voice).owner === 'Alice-Agent' && boxOf(map, ids.Voice).branch === 'agent/voice', 'amber keeps owner and branch');
    assert(boxOf(map, ids.Free).lock === undefined, 'review for one box does not lock another');

    console.log('2. manual release keeps amber only when a verdict exists and the branch is unmerged');
    const released = await post(base, { op: 'release', id: ids.Voice, who: 'Alice-Agent' }, 'Alice');
    assert(released.status === 200, 'release op returns 200');
    let relBox = boxOf(released.body, ids.Voice);
    assert(relBox.owner === '' && relBox.status === 'ghost', 'release frees the owner');
    assert(relBox.lock === 'amber', 'released box with a pass verdict and unmerged branch stays amber');

    // Re-claiming starts a new claim window: the older pass is no longer newer than claimedAt.
    await sleep(35);
    const reclaimed = await post(base, { op: 'claim', id: ids.Voice, who: 'Bob-Agent', branch: 'agent/voice-2' }, 'Bob');
    relBox = boxOf(reclaimed.body, ids.Voice);
    assert(relBox.owner === 'Bob-Agent' && relBox.branch === 'agent/voice-2', 're-claim replaces the branch');
    assert(relBox.lock === 'red', 're-claim turns red because the old review predates the new claim');

    // hold and skip also produce amber (each box sees its own verdict after the claim).
    for (const title of ['ReviewHold', 'ReviewSkip']) {
      const c = await post(base, { op: 'claim', id: ids[title], who: `${title}-Agent`, branch: `agent/${title.toLowerCase()}` }, 'Alice');
      assert(c.status === 200 && boxOf(c.body, ids[title]).lock === 'red', `${title} starts red on claim`);
      await sleep(15);
      const verdict = title === 'ReviewHold' ? 'hold' : 'skip';
      await patchDisk(mapFile, (m) => addReview(m, { box: ids[title], verdict, at: new Date(Date.now() + 10).toISOString() }));
      const seen = await waitForMap(base, (mm) => lockOf(mm, ids[title]) === 'amber', 2500, `${title} amber`);
      assert(lockOf(seen, ids[title]) === 'amber', `verdict ${verdict} turns the lock amber`);
    }

    console.log('3. merged branch on a laptop clears an amber lock; an unreviewed claim on a merged-looking branch stays red');
    await sleep(15);
    await patchDisk(mapFile, (m) => addReview(m, { box: ids.Voice, verdict: 'pass', at: new Date(Date.now() + 10).toISOString() }));
    await waitForMap(base, (m) => lockOf(m, ids.Voice) === 'amber', 2500, 'Voice amber after the second review');
    await patchDisk(mapFile, (m) => setMerged(m, 'Alice', ['agent/merged-recent', 'agent/voice-2']));
    map = await waitForMap(base, (m) => lockOf(m, ids.Voice) === null, 2500, 'Voice cleared by merged branch');
    assert(boxOf(map, ids.Voice).owner === 'Bob-Agent', 'merged clears amber while the owner still holds the box');
    assert(lockOf(map, ids.ReviewHold) === 'amber', 'other unmerged branches keep amber');

    // A brand-new branch sits on origin/main and looks merged; with no verdict yet the claim stays red.
    const mergedClaim = await post(base, { op: 'claim', id: ids.MergedRed, who: 'Carol-Agent', branch: 'agent/merged-recent' }, 'Carol');
    assert(mergedClaim.status === 200 && boxOf(mergedClaim.body, ids.MergedRed).owner === 'Carol-Agent', 'claim on merged branch still records owner');
    assert(boxOf(mergedClaim.body, ids.MergedRed).lock === 'red', 'an unreviewed claim on a merged-looking branch stays red');
    assert(lockOf(mergedClaim.body, ids.ReviewSkip) === 'amber', 'unrelated claim does not affect another amber lock');

    console.log('4. manual release with no verdict clears the lock (op and hos release CLI)');
    const manualClaim = await post(base, { op: 'claim', id: ids.Manual, who: 'Alice-Agent', branch: 'agent/manual' }, 'Alice');
    assert(boxOf(manualClaim.body, ids.Manual).lock === 'red', 'manual box starts red');
    const manualRel = await post(base, { op: 'release', id: ids.Manual, who: 'Alice-Agent' }, 'Alice');
    assert(manualRel.status === 200 && boxOf(manualRel.body, ids.Manual).owner === '' && lockOf(manualRel.body, ids.Manual) === null, 'release op with no verdict clears the lock');

    const cliClaim = await post(base, { op: 'claim', id: ids.Cli, who: 'Alice-Agent', branch: 'agent/cli' }, 'Alice');
    assert(boxOf(cliClaim.body, ids.Cli).lock === 'red', 'CLI test box starts red');
    const cli = spawnSync(process.execPath, [HOS_JS, 'release', 'Cli'], {
      cwd: ROOT,
      env: {
        ...process.env,
        HOME: homeDir,
        USERPROFILE: homeDir,
        HOS_URL: base,
        HOS_KEY: '1',
        HOS_WHO: 'Bob',
        HOS_AGENT: 'Bob-Agent',
      },
      encoding: 'utf8',
    });
    assert(cli.status === 0 && /Released cli\b/i.test(`${cli.stdout || ''}`), `hos release CLI succeeds (${(cli.stdout || cli.stderr || '').trim()})`);
    map = await waitForMap(base, (m) => boxOf(m, ids.Cli).owner === '' && lockOf(m, ids.Cli) === null, 2500, 'CLI release clears lock');
    assert(boxOf(map, ids.Cli).branch === 'agent/cli' && lockOf(map, ids.Cli) === null, 'another teammate can free a claimed box and its lock via hos release');

    console.log('5. missing or malformed reviews and laptops are treated as no data');
    const malClaim = await post(base, { op: 'claim', id: ids.Malformed, who: 'Mallory-Agent', branch: 'agent/malformed' }, 'Mallory');
    assert(boxOf(malClaim.body, ids.Malformed).lock === 'red', 'malformed test box starts red');
    await sleep(15);
    await patchDisk(mapFile, (m) => {
      m.reviews = 'not-an-array';
      m.laptops = { Alice: { merged: 42 }, Bob: null, Carol: { merged: ['agent/other', 7] } };
    });
    map = await waitForMap(base, (m) => boxOf(m, ids.Malformed) && boxOf(m, ids.Malformed).lock === 'red', 2500, 'malformed data keeps red');
    assert(lockOf(map, ids.Malformed) === 'red', 'string reviews and malformed laptops do not break or unlock the box');

    await patchDisk(mapFile, (m) => {
      m.reviews = [
        null,
        'garbage',
        12,
        { box: 'some-other-box', at: new Date().toISOString(), verdict: 'pass' },
        { box: ids.Malformed, at: 'not-a-date', verdict: 'pass' },
        { box: ids.Malformed, at: 12345, verdict: 'pass' },
      ];
    });
    await sleep(120);
    map = await getMap(base);
    assert(lockOf(map, ids.Malformed) === 'red', 'reviews for other boxes or with bad timestamps are ignored');

    await patchDisk(mapFile, (m) => addReview(m, {
      box: ids.Malformed, verdict: 'pass', at: new Date(Date.now() + 10).toISOString(),
    }));
    map = await waitForMap(base, (m) => lockOf(m, ids.Malformed) === 'amber', 2500, 'valid review among malformed laptops');
    assert(lockOf(map, ids.Malformed) === 'amber', 'a valid review still turns amber while laptops is malformed');
    await patchDisk(mapFile, (m) => setMerged(m, 'Alice', ['agent/malformed', 9, '']));
    map = await waitForMap(base, (m) => lockOf(m, ids.Malformed) === null, 2500, 'merged clears malformed box');
    assert(lockOf(map, ids.Malformed) === null, 'merged branch list clears the lock even with junk entries beside it');

    console.log('6. a silent agent is auto-released; lock clears without a verdict, stays amber with one');
    const crashClaim = await post(base, { op: 'claim', id: ids.Crash, who: 'Crash-Agent', branch: 'agent/crash' }, 'Crash');
    const crashVClaim = await post(base, { op: 'claim', id: ids.CrashReviewed, who: 'CrashV-Agent', branch: 'agent/crash-reviewed' }, 'CrashV');
    assert(lockOf(crashClaim.body, ids.Crash) === 'red' && lockOf(crashVClaim.body, ids.CrashReviewed) === 'red', 'both crash boxes start red');
    await sleep(15);
    await patchDisk(mapFile, (m) => addReview(m, {
      box: ids.CrashReviewed, verdict: 'pass', at: new Date(Date.now() + 10).toISOString(),
    }));
    await waitForMap(base, (m) => lockOf(m, ids.CrashReviewed) === 'amber', 2500, 'crash-reviewed amber');
    const quietMap = await waitForMap(base, (m) => boxOf(m, ids.Crash).quiet === true, 2600, 'crash box quiet');
    assert(boxOf(quietMap, ids.Crash).owner === 'Crash-Agent' && lockOf(quietMap, ids.Crash) === 'red', 'quiet claim keeps its red lock while still owned');
    assert(lockOf(quietMap, ids.CrashReviewed) === 'amber', 'reviewed claim stays amber while quiet');
    const autoMap = await waitForMap(
      base,
      (m) => boxOf(m, ids.Crash).owner === '' && boxOf(m, ids.CrashReviewed).owner === '',
      3500,
      'auto-release of silent claims',
    );
    assert(boxOf(autoMap, ids.Crash).status === 'ghost' && boxOf(autoMap, ids.Crash).lock === undefined, 'auto-released box with no verdict clears the lock');
    assert(boxOf(autoMap, ids.CrashReviewed).owner === '' && lockOf(autoMap, ids.CrashReviewed) === 'amber', 'auto-released box with a verdict and unmerged branch stays amber');
    await patchDisk(mapFile, (m) => setMerged(m, 'CrashV', ['agent/crash-reviewed']));
    map = await waitForMap(base, (m) => lockOf(m, ids.CrashReviewed) === null, 2500, 'merged clears auto-released amber');
    assert(lockOf(map, ids.CrashReviewed) === null, 'merging the branch later clears that amber lock');

    await stopServer(child);
    child = null;

    console.log('7. old silent claims are released by the sweeper on startup and stale locks are recomputed');
    const seedDir = path.join(tmp, 'seed');
    fs.mkdirSync(seedDir, { recursive: true });
    const seedFile = path.join(seedDir, 'map.json');
    const nowMs = Date.now();
    const oldClaim = new Date(nowMs - 10 * 60000).toISOString();
    const recentClaim = new Date(nowMs - 1000).toISOString();
    const freshReview = new Date(nowMs - 500).toISOString();
    const seed = {
      revision: 5,
      idea: '',
      open: true,
      links: [],
      slice: [],
      needs: [],
      reviews: [
        null,
        'garbage',
        { id: 'old-pass', box: 'staleV', verdict: 'pass', reason: 'old pass', who: 'Old-Reviewer', tree: 't', at: new Date(nowMs - 9 * 60000).toISOString() },
        { id: 'fresh-pass', box: 'freshV', verdict: 'pass', reason: 'fresh pass', who: 'Fresh-Reviewer', tree: 't2', at: freshReview },
      ],
      laptops: { Alice: { merged: 'not-an-array' }, Bob: null },
      boxes: [
        { id: 'stale1', parent: null, title: 'Stale claim', note: '', x: 0, y: 0, status: 'building', owner: 'Old-Agent', claimedAt: oldClaim, branch: 'agent/stale', lock: 'red' },
        { id: 'staleV', parent: null, title: 'Stale reviewed', note: '', x: 10, y: 0, status: 'building', owner: 'Old-Reviewer', claimedAt: oldClaim, branch: 'agent/stale-v', lock: 'red' },
        { id: 'never1', parent: null, title: 'Never claimed', note: '', x: 20, y: 0, status: 'ghost', owner: '', lock: 'amber' },
        { id: 'freshR', parent: null, title: 'Fresh owned', note: '', x: 30, y: 0, status: 'building', owner: 'Fresh-Agent', claimedAt: recentClaim, lastSignal: new Date(nowMs).toISOString(), branch: 'agent/fresh-r' },
        { id: 'freshV', parent: null, title: 'Fresh reviewed', note: '', x: 40, y: 0, status: 'building', owner: 'Fresh-Agent', claimedAt: recentClaim, lastSignal: new Date(nowMs).toISOString(), branch: 'agent/fresh-v' },
      ],
    };
    fs.writeFileSync(seedFile, JSON.stringify(seed, null, 2), 'utf8');
    const second = await startServer(seedFile);
    child = second.child;
    const base2 = second.base;
    const initial = await getMap(base2);
    assert(lockOf(initial, 'never1') === null, 'client-written lock on a never-claimed box is removed on load');
    assert(lockOf(initial, 'freshR') === 'red', 'seed box owned without a lock computes red on load');
    assert(lockOf(initial, 'freshV') === 'amber', 'seed box with a pass review after claimedAt computes amber on load');
    const swept = await waitForMap(
      base2,
      (m) => boxOf(m, 'stale1').owner === '' && boxOf(m, 'staleV').owner === '',
      3000,
      'sweeper releasing old silent claims',
    );
    assert(boxOf(swept, 'stale1').status === 'ghost' && lockOf(swept, 'stale1') === null, 'old silent claim with no verdict loses its lock on auto-release');
    assert(boxOf(swept, 'staleV').status === 'ghost' && lockOf(swept, 'staleV') === 'amber', 'old silent claim with a verdict keeps amber after auto-release');
    assert(lockOf(swept, 'never1') === null, 'malformed laptop row keeps never-claimed box unlocked');
    const diskSwept = readDisk(seedFile);
    assert(lockOf(diskSwept, 'stale1') === null && lockOf(diskSwept, 'staleV') === 'amber', 'sweeper saves recomputed locks to map.json');

    console.log(`\nPASS: ${checks} lock-expiry checks passed.`);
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
