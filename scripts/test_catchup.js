// Plain-node checks for GET /api/catchup (roadmap task catch-me-up).
// 1. Events since the requested window, capped at 100, in file order; corrupt lines skipped.
// 2. Commits since the window from git through execFile, with hash/at/author/subject.
// 3. Minutes default 30 and clamp to 5..720.
// 4. No git repo means an empty commit list and still 200.
// 5. Auth behaves like the other /api endpoints.
// Run with: node scripts/test_catchup.js
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');

let checks = 0;
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
  checks += 1;
  console.log(`  ok - ${msg}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hos-catchup-')));
const data = path.join(tmp, 'data');
const repo = path.join(tmp, 'repo');
const noGit = path.join(tmp, 'no-git');
fs.mkdirSync(data, { recursive: true });
fs.mkdirSync(repo, { recursive: true });
fs.mkdirSync(noGit, { recursive: true });
const mapFile = path.join(data, 'map.json');
const eventsFile = path.join(data, 'events.jsonl');
fs.writeFileSync(mapFile, JSON.stringify({ idea: 'Study app', open: true, boxes: [], links: [] }, null, 2));

function git(args, env = {}) {
  execFileSync('git', args, {
    cwd: repo,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function commit(file, subject, ms) {
  fs.writeFileSync(path.join(repo, file), `${subject}\n`);
  git(['add', file]);
  const date = new Date(ms).toISOString();
  git(['commit', '-q', '-m', subject], { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
}

const now = Date.now();
const oldMs = now - 90 * 60_000;
const midMs = now - 10 * 60_000;
const newMs = now - 1_000;

git(['init', '-q']);
git(['config', 'user.email', 'test@example.com']);
git(['config', 'user.name', 'Test Bot']);
commit('old.txt', 'Old work', oldMs);
commit('mid.txt', 'Middle work', midMs);
commit('new.txt', 'Fresh work', newMs);

function eventLine(obj) {
  return `${JSON.stringify(obj)}\n`;
}
const seedEvents = [
  eventLine({ id: 'old', at: new Date(oldMs).toISOString(), who: 'Old', kind: 'claim', text: 'too old' }),
  'not json at all\n',
  'null\n',
  '[]\n',
  eventLine({ id: 'no-at', who: 'Nobody', kind: 'claim', text: 'no timestamp' }),
  eventLine({ id: 'bad-at', at: 'not a date', who: 'Bad', kind: 'claim', text: 'bad timestamp' }),
  eventLine({ id: 'mid', at: new Date(midMs).toISOString(), who: 'Ada', kind: 'report', text: 'middle event', extra: 'kept' }),
  eventLine({ id: 'new', at: new Date(newMs).toISOString(), who: 'Sam', kind: 'done', boxTitle: 'Voice', text: 'fresh event' }),
].join('');
fs.writeFileSync(eventsFile, seedEvents);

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
const logs = [];

async function startServer(extraEnv = {}) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      HOS_MAP: mapFile,
      HOS_EVENTS: eventsFile,
      HOS_REPO: repo,
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  child.stdout.on('data', (d) => logs.push(d.toString()));
  child.stderr.on('data', (d) => logs.push(d.toString()));
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error(`server exited early:\n${logs.join('')}`);
    try {
      const r = await fetch(`${base}/api/catchup`, { headers: { 'x-hos': '1' } });
      if (r.ok) return { base, child, port };
    } catch {}
    await sleep(70);
  }
  throw new Error(`server did not start:\n${logs.join('')}`);
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill();
  await Promise.race([new Promise((resolve) => child.once('exit', resolve)), sleep(2500)]);
}

async function get(base, query = '', key = '1') {
  const headers = {};
  if (key !== null) headers['x-hos'] = key;
  const res = await fetch(`${base}/api/catchup${query}`, { headers });
  let body = null;
  try {
    body = await res.json();
  } catch {}
  return { status: res.status, body };
}

async function main() {
  const { base, child } = await startServer();

  const def = await get(base);
  assert(def.status === 200, 'GET /api/catchup answers 200 with the local key');
  assert(def.body.minutes === 30, 'minutes defaults to 30');
  assert(Array.isArray(def.body.events) && Array.isArray(def.body.commits), 'payload has events and commits arrays');
  assert(def.body.events.map((e) => e.id).join(',') === 'mid,new', 'events keep only entries since the cutoff, in file order, skipping corrupt lines');
  assert(def.body.events[0].extra === 'kept', 'events keep the events.jsonl entry fields');
  assert(def.body.commits.length === 2, `commits keep only commits since the cutoff; got ${def.body.commits.length}`);
  const [first, second] = def.body.commits;
  assert(first.subject === 'Fresh work' && second.subject === 'Middle work', 'commits are newest first from git log');
  assert(/^[0-9a-f]{40}$/.test(first.hash), 'commit hash is a full git hash');
  assert(first.author === 'Test Bot', 'commit author name is included');
  assert(typeof first.at === 'string' && Number.isFinite(Date.parse(first.at)), 'commit time is an ISO timestamp');
  console.log('  ok - commits include hash, at, author and subject');

  const short = await get(base, '?minutes=5');
  assert(short.body.minutes === 5, 'minutes=5 is kept');
  assert(short.body.events.map((e) => e.id).join(',') === 'new', '5 minute window drops the 10 minute old event');
  assert(short.body.commits.length === 1 && short.body.commits[0].subject === 'Fresh work', '5 minute window drops the 10 minute old commit');

  const clampedLow = await get(base, '?minutes=1');
  assert(clampedLow.body.minutes === 5, 'minutes below 5 clamp to 5');
  assert(clampedLow.body.events.map((e) => e.id).join(',') === 'new', 'clamped low window uses 5 minutes');

  const clampedHigh = await get(base, '?minutes=99999');
  assert(clampedHigh.body.minutes === 720, 'minutes above 720 clamp to 720');
  assert(clampedHigh.body.events.map((e) => e.id).join(',') === 'old,mid,new', '720 minute window includes the 90 minute old event');

  const bad = await get(base, '?minutes=abc');
  assert(bad.body.minutes === 30, 'non-numeric minutes fall back to 30');
  assert(bad.body.events.map((e) => e.id).join(',') === 'mid,new', 'fallback window uses 30 minutes');

  const blank = await get(base, '?minutes=');
  assert(blank.body.minutes === 30, 'blank minutes falls back to 30');

  // Cap both lists at 100.
  const many = [];
  for (let i = 0; i < 105; i++) {
    many.push(eventLine({ id: `e${i}`, at: new Date(newMs + i).toISOString(), who: 'Ada', kind: 'report', text: `event ${i}` }));
  }
  const deep = '['.repeat(20000) + ']'.repeat(20000);
  many.push(`{"at":"${new Date(newMs).toISOString()}","x":${deep}}
`);
  fs.writeFileSync(eventsFile, many.join(''));
  const capped = await get(base, '?minutes=30');
  assert(capped.body.events.length === 100, `events are capped at 100; got ${capped.body.events.length}`);
  assert(capped.body.events[0].id === 'e5' && capped.body.events[99].id === 'e104', 'event cap keeps the newest 100 entries in file order');

  const auth = await get(base, '', null);
  assert(auth.status === 401, 'GET /api/catchup refuses a missing key (401)');
  const authBad = await get(base, '', 'wrong');
  assert(authBad.status === 401, 'GET /api/catchup refuses a wrong key (401)');

  await stopServer(child);

  const noRepo = await startServer({ HOS_REPO: noGit });
  const none = await get(noRepo.base);
  assert(none.status === 200, 'no git repo still answers 200');
  assert(Array.isArray(none.body.commits) && none.body.commits.length === 0, 'no git repo means an empty commit list');
  assert(Array.isArray(none.body.events) && none.body.events.length === 100, 'events still work without a git repo');
  await stopServer(noRepo.child);

  const missingRepo = await startServer({ HOS_REPO: path.join(tmp, 'missing-repo') });
  const missing = await get(missingRepo.base);
  assert(missing.status === 200 && missing.body.commits.length === 0, 'missing repo folder means an empty commit list');
  await stopServer(missingRepo.child);

  // Static guard: git must be called through execFile, never a shell.
  const serverSrc = fs.readFileSync(SERVER, 'utf8');
  assert(serverSrc.includes("'/api/catchup'"), 'server.js exposes GET /api/catchup');
  assert(serverSrc.includes('execFile'), 'catch-up runs git through execFile');
  assert(!/\bexecFileSync\s*\(/.test(serverSrc) && !/shell\s*:\s*true/.test(serverSrc), 'catch-up never uses a shell');
  assert(!/child_process[^\n]*\.exec\s*\(/.test(serverSrc), 'catch-up never calls exec directly');

  console.log(`\ncatchup ok (${checks} checks)`);
}

main()
  .catch((err) => {
    console.error(err && err.stack ? err.stack : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const child of children) await stopServer(child);
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {}
  });
