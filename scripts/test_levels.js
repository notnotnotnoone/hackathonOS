// Spin: box traits, levels.json, `hos merged` level counting and behavior unsealing.
// Run with: node scripts/test_levels.js
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');
const HOS = path.join(ROOT, 'tools', 'hos.js');

let checks = 0;
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
  checks += 1;
  console.log(`  ok - ${msg}`);
}

const children = [];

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

async function startServer(mapFile) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const logs = [];
  const env = { ...process.env, PORT: String(port), HOS_MAP: mapFile };
  delete env.HOS_BEHAVIORS;
  delete env.HOS_PEOPLE;
  delete env.HOS_EVENTS;
  delete env.HOS_SESSIONS;
  const child = spawn(process.execPath, [SERVER], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  child.stdout.on('data', (d) => logs.push(d.toString()));
  child.stderr.on('data', (d) => logs.push(d.toString()));
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`server exited early:\n${logs.join('')}`);
    try {
      const r = await fetch(`${base}/api/map`, { headers: { 'x-hos': '1' } });
      if (r.ok) return { base, child, logs };
    } catch {}
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error(`server did not start:\n${logs.join('')}`);
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill();
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    new Promise((resolve) => setTimeout(resolve, 2000)),
  ]);
}

async function call(base, method, pathname, body) {
  // A hos run can outlast the server's keep-alive, so never reuse a connection.
  const headers = { 'x-hos': '1', 'x-hos-name': 'Alice', connection: 'close' };
  const init = { method, headers };
  if (body !== undefined) {
    if (typeof body === 'string') {
      headers['content-type'] = 'text/markdown';
      init.body = body;
    } else {
      headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
  }
  const res = await fetch(base + pathname, init);
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, body: json };
}

const post = (base, body) => call(base, 'POST', '/api/op', { who: 'Alice-Agent-1', ...body });
const getMap = async (base) => (await call(base, 'GET', '/api/map')).body;
const boxNamed = (map, title) => map.boxes.find((b) => b.title === title);

/** Read the first `event: map` frame of /api/stream. */
async function firstStreamMap(base) {
  const controller = new AbortController();
  const res = await fetch(`${base}/api/stream?key=1&name=Alice`, { signal: controller.signal });
  const reader = res.body.getReader();
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      text += Buffer.from(value).toString('utf8');
      const m = /event: map\ndata: (.*)\n\n/.exec(text);
      if (m) return JSON.parse(m[1]);
    }
  } finally {
    controller.abort();
  }
  return null;
}

async function addBox(base, title, parent = null) {
  const r = await post(base, { op: 'add', title, parent, x: 0, y: 0 });
  return boxNamed(r.body, title).id;
}

// ---- git helpers ------------------------------------------------------------

function git(dir, args, env) {
  const r = spawnSync('git', args, { cwd: dir, env, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed in ${dir}: ${r.stderr || r.stdout}`);
  return String(r.stdout || '').trim();
}

/** A repo on `main` with one commit, optionally with a bare `origin` it is pushed to. */
function makeRepo(parent, name, { origin = true } = {}) {
  const repo = path.join(parent, name);
  const home = path.join(parent, `${name}-home`);
  fs.mkdirSync(repo, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home, GIT_CONFIG_NOSYSTEM: '1', GIT_EDITOR: 'true' };
  const g = (...args) => git(repo, args, env);
  g('init', '-q');
  g('symbolic-ref', 'HEAD', 'refs/heads/main');
  g('config', 'user.email', 'test@example.com');
  g('config', 'user.name', 'Test');
  g('config', 'core.autocrlf', 'false');
  const write = (file, content) => fs.writeFileSync(path.join(repo, file), content);
  const commit = (file, content, message) => {
    write(file, content);
    g('add', '-A');
    g('commit', '-q', '-m', message || `change ${file}`);
    return g('rev-parse', 'HEAD');
  };
  commit('shared.txt', lines('base'), 'first');
  if (origin) {
    const bare = path.join(parent, `${name}-origin.git`);
    git(parent, ['init', '-q', '--bare', bare], env);
    g('remote', 'add', 'origin', bare);
    g('push', '-q', '-u', 'origin', 'main');
  }
  return { repo, env, g, write, commit, origin };
}

/** Twenty numbered lines; `edit` maps a line number to new text, so edits can be far apart. */
function lines(tag, edit = {}) {
  const out = [];
  for (let i = 1; i <= 20; i++) out.push(edit[i] !== undefined ? edit[i] : `line ${i}`);
  return out.join('\n') + '\n';
}

// Counting needs a pushed branch, so `merged` pushes main first unless a test says not to.
function hos(r, base, args, { push = true } = {}) {
  if (push && r.origin && args[0] === 'merged' && spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: r.repo, env: r.env, encoding: 'utf8' }).stdout.trim() === 'main') {
    spawnSync('git', ['push', '-q', 'origin', 'main'], { cwd: r.repo, env: r.env });
  }
  const env = { ...r.env, HOS_URL: base, HOS_KEY: '1', HOS_WHO: 'Alice', HOS_AGENT: 'Alice-Agent-1' };
  delete env.CLAUDE_CODE_SESSION_ID;
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [HOS, ...args], { cwd: r.repo, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', (status) => resolve({ status, stdout, stderr, all: stdout + stderr }));
  });
}

async function hosOk(r, base, args) {
  const res = await hos(r, base, args);
  if (res.status !== 0) throw new Error(`hos ${args.join(' ')} failed: ${res.all}`);
  return res;
}

async function levelOf(base, id) {
  const map = await getMap(base);
  return (map.levels && map.levels[id]) || 0;
}

async function refused(r, base, box, id, pattern, message) {
  const before = await levelOf(base, id);
  const res = await hos(r, base, ['merged', box]);
  assert(res.status !== 0 && pattern.test(res.all), `${message} (said: ${res.all.trim()})`);
  assert(await levelOf(base, id) === before, `${message}: level stays ${before}`);
}

/** Branch off main, change one line of shared.txt, commit and review it. */
async function reviewedBranch(r, base, box, branch, edit, verdictArgs = ['pass', 'looks right']) {
  r.g('checkout', '-q', 'main');
  r.g('checkout', '-q', '-b', branch);
  const commit = r.commit('shared.txt', lines('x', edit), `work on ${branch}`);
  await hosOk(r, base, ['review', box, ...verdictArgs]);
  r.g('checkout', '-q', 'main');
  return commit;
}

function squash(r, branch) {
  r.g('merge', '-q', '--squash', branch);
  r.g('commit', '-q', '-m', `squash ${branch}`);
}

// ---- tests ------------------------------------------------------------------

async function testStore(tmp) {
  console.log('1. levels.json store');
  const levels = require('../tools/levels');
  const dir = path.join(tmp, 'store');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'levels.json');

  assert(JSON.stringify(levels.counts(dir)) === '{}', 'a missing levels.json means no levels');
  const one = levels.add(dir, 'box1', { commit: 'aaaa', review: 'r1', tree: 't1', reviewed: 'c1' });
  const two = levels.add(dir, 'box1', { commit: 'bbbb', review: 'r2', tree: 't2', reviewed: 'c2' });
  assert(one.record.n === 1 && two.record.n === 2, 'levels number upwards from 1');
  assert(levels.counts(dir).box1 === 2, 'the count is the highest level');
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert(Array.isArray(saved.box1) && saved.box1[0].commit === 'aaaa' && saved.box1[0].review === 'r1' && saved.box1[0].at, 'levels.json holds { boxId: [{ n, commit, at, review }] }');
  assert(levels.add(dir, 'box1', { commit: 'cccc', review: 'r2', tree: 't3', reviewed: 'c3' }).error, 'the same review never counts twice');
  assert(levels.add(dir, 'box1', { commit: 'cccc', review: 'r3', tree: 't2', reviewed: 'c3' }).error, 'the same reviewed content never counts twice');
  assert(levels.add(dir, 'box1', { commit: 'cccc', review: 'r3', tree: 't3', reviewed: 'c2' }).error, 'the same reviewed commit never counts twice');

  for (const broken of ['{ not json', '[1,2]', 'null']) {
    fs.writeFileSync(file, broken);
    assert(JSON.stringify(levels.counts(dir)) === '{}', `a broken levels.json (${broken}) reads as no levels`);
    assert(levels.add(dir, 'box1', { commit: 'dddd', review: 'r9' }).error, 'a broken levels.json refuses new levels');
    assert(fs.readFileSync(file, 'utf8') === broken, 'a broken levels.json is left as it is');
  }

  const half = JSON.stringify({ box1: [{ n: 3, commit: 'a', at: 'x', review: 'r' }, 'junk', { n: -1 }], box2: 7, __proto__x: [] });
  fs.writeFileSync(file, half);
  assert(levels.counts(dir).box1 === 3 && levels.counts(dir).box2 === undefined, 'good entries survive a hand-edited file');
  assert(levels.add(dir, 'box1', { commit: 'e', review: 'r10' }).error, 'a partly bad levels.json is not rewritten');
  assert(fs.readFileSync(file, 'utf8') === half, 'the hand-edited bytes are kept');
}

async function testTraitsAndPayload(tmp) {
  console.log('2. traits op and levels in the map payload');
  const dir = path.join(tmp, 'traits');
  fs.mkdirSync(dir, { recursive: true });
  const mapFile = path.join(dir, 'map.json');
  let server = await startServer(mapFile);
  let base = server.base;
  const id = await addBox(base, 'Waveform');
  const other = await addBox(base, 'Quiz');

  const map0 = await getMap(base);
  assert(map0.levels && Object.keys(map0.levels).length === 0, 'GET /api/map carries empty levels');
  const stream0 = await firstStreamMap(base);
  assert(stream0 && stream0.levels && typeof stream0.levels === 'object', 'the stream carries levels');

  let r = await post(base, { op: 'traits', id, kind: 'backend', importance: 'hero', category: 'Design', tasteLocked: true, sealed: true });
  let box = boxNamed(r.body, 'Waveform');
  assert(r.status === 200 && box.kind === 'backend' && box.importance === 'hero' && box.category === 'Design' && box.tasteLocked === true && box.sealed === true, 'traits stores all five fields on the box');
  assert(r.body.levels && typeof r.body.levels === 'object', 'op replies carry levels');

  r = await post(base, { op: 'traits', id, importance: 'sidequest' });
  box = boxNamed(r.body, 'Waveform');
  assert(box.importance === 'sidequest' && box.kind === 'backend' && box.category === 'Design' && box.tasteLocked === true && box.sealed === true, 'only the fields present change');
  r = await post(base, { op: 'traits', id, category: null, tasteLocked: false, sealed: false });
  box = boxNamed(r.body, 'Waveform');
  assert(!box.category && !box.tasteLocked && !box.sealed, 'null clears the category; lock and seal turn off');
  await post(base, { op: 'traits', id, category: 'Design' });
  r = await post(base, { op: 'traits', id, category: '' });
  assert(!boxNamed(r.body, 'Waveform').category, "'' clears the category too");

  for (const bad of [{ kind: 'mobile' }, { importance: 'huge' }, { category: 5 }, { tasteLocked: 'yes' }, { sealed: 1 }, { kind: null }]) {
    r = await post(base, { op: 'traits', id, ...bad });
    assert(r.status === 400, `bad traits are rejected: ${JSON.stringify(bad)}`);
  }
  r = await post(base, { op: 'traits', id: 'nope', kind: 'backend' });
  assert(r.status === 400, 'traits on a missing box is rejected');
  r = await post(base, { op: 'traits', id: other, sealed: true });
  assert(r.status === 400 && /backend/i.test(r.body.error), 'a box with no kind is frontend and cannot be sealed');
  r = await post(base, { op: 'traits', id, kind: 'frontend', sealed: true });
  assert(r.status === 400, 'sealing while switching to frontend is rejected');
  r = await post(base, { op: 'traits', id: other, kind: 'backend', sealed: true });
  assert(r.status === 200 && boxNamed(r.body, 'Quiz').sealed === true, 'a backend box can be sealed in the same op that makes it backend');
  r = await post(base, { op: 'traits', id: other, kind: 'frontend' });
  assert(r.status === 200 && !boxNamed(r.body, 'Quiz').sealed, 'a box switched to frontend is no longer sealed');

  // Levels in the payload, a broken store, and undo.
  const revision = (await getMap(base)).revision;
  await post(base, { op: 'idea', text: 'later change' });
  fs.writeFileSync(path.join(dir, 'levels.json'), JSON.stringify({ [id]: [{ n: 2, commit: 'abc', at: new Date().toISOString(), review: 'r1' }] }));
  assert((await getMap(base)).levels[id] === 2, 'GET /api/map reports levels from levels.json next to map.json');
  r = await post(base, { op: 'restore', revision });
  assert(r.status === 200 && r.body.levels[id] === 2, 'restoring an older map does not lose levels');
  assert(!('levels' in JSON.parse(fs.readFileSync(mapFile, 'utf8'))), 'levels are not copied into map.json');
  fs.writeFileSync(path.join(dir, 'levels.json'), '{ broken');
  const broken = await call(base, 'GET', '/api/map');
  assert(broken.status === 200 && Object.keys(broken.body.levels).length === 0, 'a broken levels.json never takes the map down');
  fs.rmSync(path.join(dir, 'levels.json'));

  // A hand-edited map with bad traits loads without them.
  await stopServer(server.child);
  const raw = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
  Object.assign(raw.boxes[0], { kind: 'mobile', importance: 7, category: { a: 1 }, tasteLocked: 'yes', sealed: 'no' });
  fs.writeFileSync(mapFile, JSON.stringify(raw));
  server = await startServer(mapFile);
  base = server.base;
  const loaded = (await getMap(base)).boxes[0];
  assert(!('kind' in loaded) && !('importance' in loaded) && !('category' in loaded) && !loaded.tasteLocked && !loaded.sealed, 'bad hand-edited traits are dropped');
  await stopServer(server.child);
}

async function testReviewFields(tmp) {
  console.log('3. hos review records visible, the commit and where the change started');
  const dir = path.join(tmp, 'review');
  fs.mkdirSync(dir, { recursive: true });
  const mapFile = path.join(dir, 'map.json');
  let server = await startServer(mapFile);
  await addBox(server.base, 'Screen');
  const r = makeRepo(dir, 'repo');
  const fork = r.g('rev-parse', 'HEAD');
  r.g('checkout', '-q', '-b', 'feat');
  const tip = r.commit('shared.txt', lines('x', { 2: 'new' }));
  await hosOk(r, server.base, ['review', 'screen', 'pass', '--visible', 'button', 'moved']);
  let rec = boxNamed(await getMap(server.base), 'Screen').review;
  assert(rec.visible === true && rec.reason === 'button moved', '--visible is stored and kept out of the reason');
  assert(rec.commit === tip && rec.base === fork, 'the review records the commit and the point it left main');
  await hosOk(r, server.base, ['review', 'screen', 'pass', 'plain']);
  rec = boxNamed(await getMap(server.base), 'Screen').review;
  assert(!rec.visible, 'without --visible the review is not visible');
  await hosOk(r, server.base, ['review', 'screen', 'pass', 'again', '--visible']);
  await stopServer(server.child);
  server = await startServer(mapFile);
  const map = await getMap(server.base);
  const last = map.reviews[map.reviews.length - 1];
  assert(last.visible === true && last.commit === tip && last.base === fork, 'the new review fields survive a restart');
  await stopServer(server.child);
  const raw = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
  Object.assign(raw.reviews[raw.reviews.length - 1], { commit: '--upload-pack=x', base: 'main', visible: 'yes' });
  fs.writeFileSync(mapFile, JSON.stringify(raw));
  server = await startServer(mapFile);
  const edited = (await getMap(server.base)).reviews.at(-1);
  assert(!('commit' in edited) && !('base' in edited) && !('visible' in edited), 'hand-edited review fields that are not git hashes are dropped');
  await stopServer(server.child);
}

async function testMergedFlows(tmp) {
  const dir = path.join(tmp, 'merged');
  fs.mkdirSync(dir, { recursive: true });
  const server = await startServer(path.join(dir, 'map.json'));
  const base = server.base;
  const voice = await addBox(base, 'Voice');
  const boxFor = async (title, kind = 'backend') => {
    const id = await addBox(base, title, voice);
    await post(base, { op: 'traits', id, kind });
    return { id, ref: `voice/${title.toLowerCase()}` };
  };

  console.log('4. merge commit');
  {
    const box = await boxFor('Merge');
    const r = makeRepo(dir, 'merge');
    await refused(r, base, box.ref, box.id, /no review/i, 'no review means no level');
    r.g('checkout', '-q', '-b', 'feat');
    r.commit('shared.txt', lines('x', { 2: 'feat' }));
    await hosOk(r, base, ['review', box.ref, 'pass', 'good']);
    await refused(r, base, box.ref, box.id, /default branch/i, 'a feature branch is not the default branch');
    r.g('checkout', '-q', 'main');
    await refused(r, base, box.ref, box.id, /does not contain/i, 'before the merge there is nothing to count');
    r.commit('other.txt', 'main moved\n');
    await refused(r, base, box.ref, box.id, /does not contain/i, 'other work on main is not the reviewed change');
    r.g('merge', '-q', '--no-ff', '-m', 'merge feat', 'feat');
    await fetch(`${base}/api/op`, { method: 'POST', headers: { 'x-hos': '1', 'x-hos-name': 'Alice' }, body: JSON.stringify({ op: 'open' }) });
    await hosOk(r, base, ['claim', box.ref]);
    const unpushed = await hos(r, base, ['merged', box.ref], { push: false });
    assert(unpushed.status !== 0 && /not pushed/.test(unpushed.all), `an unpushed merge does not count (said: ${unpushed.all.trim()})`);
    const revision = (await getMap(base)).revision;
    const res = await hos(r, base, ['merged', box.ref]);
    assert((await getMap(base)).revision === revision + 2, 'the level itself adds no revision; freeing the box adds the release and the built status');
    assert(res.status === 0 && /Lv\. 1/.test(res.all), `a merge commit counts one level (said: ${res.all.trim()})`);
    assert(await levelOf(base, box.id) === 1, 'the level is in the map payload');
    const freed = (await getMap(base)).boxes.find((b) => b.id === box.id);
    assert(!freed.owner && freed.status === 'solid' && /claim was released/.test(res.all), `counting frees the finished box (said: ${res.all.trim()})`);
    await fetch(`${base}/api/op`, { method: 'POST', headers: { 'x-hos': '1', 'x-hos-name': 'Alice' }, body: JSON.stringify({ op: 'open' }) });
    assert(r.g('rev-parse', 'level/voice/merge/1^{commit}') === r.g('rev-parse', 'HEAD'), 'HEAD is tagged level/<box path>/<n>');
    const stored = JSON.parse(fs.readFileSync(path.join(dir, 'levels.json'), 'utf8'))[box.id][0];
    assert(stored.n === 1 && stored.commit === r.g('rev-parse', 'HEAD') && stored.review && stored.at, 'levels.json records the merge commit and review');
    await refused(r, base, box.ref, box.id, /already counted/i, 'running merged again does not count twice');
    r.g('push', '-q', 'origin', 'main');
    await refused(r, base, box.ref, box.id, /already counted/i, 'pushing main changes nothing');
    await hosOk(r, base, ['review', box.ref, 'pass', 'second look on main']);
    await refused(r, base, box.ref, box.id, /nothing new|already/i, 'a second review on main after the merge does not count again');
    r.g('checkout', '-q', 'feat');
    await hosOk(r, base, ['review', box.ref, 'pass', 'second look on the branch']);
    r.g('checkout', '-q', 'main');
    await refused(r, base, box.ref, box.id, /nothing new|already/i, 'a second review of the old branch does not count again');
  }

  console.log('5. squash merge after main moved');
  {
    const box = await boxFor('Squash');
    const r = makeRepo(dir, 'squash');
    await reviewedBranch(r, base, box.ref, 'feat', { 2: 'feat' });
    r.commit('shared.txt', lines('x', { 18: 'someone else' }), 'main moves in the same file');
    await refused(r, base, box.ref, box.id, /does not contain/i, 'not merged yet, though main moved');
    squash(r, 'feat');
    r.g('push', '-q', 'origin', 'main');
    const res = await hos(r, base, ['merged', box.ref]);
    assert(res.status === 0 && await levelOf(base, box.id) === 1, `a squash merge counts after main moved (said: ${res.all.trim()})`);
    await refused(r, base, box.ref, box.id, /already counted/i, 'squash: never twice');
    await hosOk(r, base, ['review', box.ref, 'pass', 'on main']);
    await refused(r, base, box.ref, box.id, /nothing new|already/i, 'squash: a review on main adds nothing');
    r.g('checkout', '-q', 'feat');
    await hosOk(r, base, ['review', box.ref, 'pass', 'old branch again']);
    r.g('checkout', '-q', 'main');
    await refused(r, base, box.ref, box.id, /already counted/i, 'squash: re-reviewing the old branch adds nothing');

    // More work on the same branch after the squash is a new change.
    r.g('checkout', '-q', 'feat');
    r.commit('shared.txt', lines('x', { 2: 'feat', 10: 'more' }), 'more work');
    await hosOk(r, base, ['review', box.ref, 'pass', 'more']);
    r.g('checkout', '-q', 'main');
    await refused(r, base, box.ref, box.id, /does not contain/i, 'new work on an old branch is not merged yet');
    r.g('merge', '-q', '--no-edit', '-X', 'theirs', 'feat');
    const again = await hos(r, base, ['merged', box.ref]);
    assert(again.status === 0 && await levelOf(base, box.id) === 2, `the next merged change is level 2 (said: ${again.all.trim()})`);
    assert(r.g('rev-parse', 'level/voice/squash/2^{commit}') === r.g('rev-parse', 'HEAD'), 'the second tag is level/.../2');
  }

  console.log('6. rebase merge after main moved');
  {
    const box = await boxFor('Rebase');
    const r = makeRepo(dir, 'rebase');
    r.g('checkout', '-q', '-b', 'feat');
    r.commit('shared.txt', lines('x', { 2: 'one' }), 'one');
    const tip = r.commit('shared.txt', lines('x', { 2: 'one', 7: 'two' }), 'two');
    await hosOk(r, base, ['review', box.ref, 'pass', 'two commits']);
    r.g('checkout', '-q', 'main');
    r.commit('shared.txt', lines('x', { 18: 'someone else' }), 'main moves');
    r.g('cherry-pick', `${tip}~1`);
    await refused(r, base, box.ref, box.id, /does not contain/i, 'half a rebase merge is not the reviewed change');
    r.g('cherry-pick', tip);
    r.g('branch', '-q', '-D', 'feat');
    const res = await hos(r, base, ['merged', box.ref]);
    assert(res.status === 0 && await levelOf(base, box.id) === 1, `a rebase merge counts after main moved (said: ${res.all.trim()})`);
    await refused(r, base, box.ref, box.id, /already counted/i, 'rebase: never twice');
  }

  console.log('7. reverted, and failed or skipped reviews');
  {
    const box = await boxFor('Revert');
    const r = makeRepo(dir, 'revert');
    await reviewedBranch(r, base, box.ref, 'feat', { 2: 'feat' });
    r.g('merge', '-q', '--no-ff', '-m', 'merge feat', 'feat');
    r.g('revert', '--no-edit', '-m', '1', 'HEAD');
    await refused(r, base, box.ref, box.id, /does not contain/i, 'a reverted change does not count');

    await reviewedBranch(r, base, box.ref, 'bad', { 5: 'bad' }, ['fail', 'broken']);
    r.g('merge', '-q', '--no-ff', '-m', 'merge bad', 'bad');
    await refused(r, base, box.ref, box.id, /fail/i, 'a failed latest review does not count');
    await reviewedBranch(r, base, box.ref, 'skipped', { 9: 'skipped' }, ['skip', 'typo']);
    r.g('merge', '-q', '--no-ff', '-m', 'merge skipped', 'skipped');
    await refused(r, base, box.ref, box.id, /skip/i, 'a skipped review does not count');
  }

  console.log('8. frontend boxes need a visible change');
  {
    const merged = await boxFor('Front', 'frontend');
    const r = makeRepo(dir, 'front');
    const tip = await reviewedBranch(r, base, merged.ref, 'feat', { 2: 'typo' });
    r.g('merge', '-q', '--no-ff', '-m', 'merge feat', 'feat');
    r.g('push', '-q', 'origin', 'main');
    await refused(r, base, merged.ref, merged.id, /visible/i, 'a frontend change not marked visible does not count');
    r.g('checkout', '-q', tip);
    await hosOk(r, base, ['review', merged.ref, 'pass', 'it is visible', '--visible']);
    r.g('checkout', '-q', 'main');
    const res = await hos(r, base, ['merged', merged.ref]);
    assert(res.status === 0 && await levelOf(base, merged.id) === 1, `a forgotten --visible can be fixed from the reviewed commit after a merge (said: ${res.all.trim()})`);

    const trunk = await boxFor('Trunk', 'frontend');
    r.commit('page.txt', 'new page\n', 'straight on main');
    await hosOk(r, base, ['review', trunk.ref, 'pass', 'new page', '--visible']);
    r.g('push', '-q', 'origin', 'main');
    const direct = await hos(r, base, ['merged', trunk.ref]);
    assert(direct.status === 0 && await levelOf(base, trunk.id) === 1, `a change made on main and reviewed before the push counts (said: ${direct.all.trim()})`);

    const late = await boxFor('Late', 'frontend');
    r.commit('late.txt', 'late\n');
    r.g('push', '-q', 'origin', 'main');
    await hosOk(r, base, ['review', late.ref, 'pass', 'too late', '--visible']);
    await refused(r, base, late.ref, late.id, /nothing new/i, 'a review made after the change is already on origin has nothing to count');
  }

  console.log('9. existing tags, no remote, lost commits and offline');
  {
    const box = await boxFor('Tagged');
    const r = makeRepo(dir, 'tagged', { origin: false });
    const first = r.g('rev-parse', 'HEAD');
    r.g('tag', 'level/voice/tagged/1', first);
    await reviewedBranch(r, base, box.ref, 'feat', { 2: 'feat' });
    squash(r, 'feat');
    const res = await hos(r, base, ['merged', box.ref]);
    assert(res.status === 0 && await levelOf(base, box.id) === 1, `it works with no remote (said: ${res.all.trim()})`);
    assert(r.g('rev-parse', 'level/voice/tagged/1^{commit}') === first, 'an existing tag is never moved');
    assert(/tag/i.test(res.all) && /already exists/i.test(res.all), 'and hos says the tag already exists');

    r.commit('direct.txt', 'direct\n');
    await hosOk(r, base, ['review', box.ref, 'pass', 'on main, no remote']);
    const direct = await hos(r, base, ['merged', box.ref]);
    assert(direct.status === 0 && await levelOf(base, box.id) === 2, `a commit straight on main counts with no remote (said: ${direct.all.trim()})`);

    const other = makeRepo(dir, 'elsewhere', { origin: false });
    await refused(other, base, box.ref, box.id, /does not have|already counted/i, 'a clone without the reviewed commit cannot count it');

    const lost = await boxFor('Lost');
    await reviewedBranch(r, base, lost.ref, 'lost', { 11: 'lost' });
    await refused(other, base, lost.ref, lost.id, /does not have/i, 'and says the commit is missing');

    const down = await hos(r, `http://127.0.0.1:${await freePort()}`, ['merged', lost.ref]);
    assert(down.status !== 0 && /unreachable/i.test(down.all) && /not counted/i.test(down.all), 'offline fails loudly and does not queue');
  }

  console.log('10. the server refuses a duplicate level on its own');
  {
    const map = await getMap(base);
    const stored = JSON.parse(fs.readFileSync(path.join(dir, 'levels.json'), 'utf8'));
    const box = boxNamed(map, 'Merge');
    const record = stored[box.id][0];
    const review = [...map.reviews].reverse().find((x) => x.box === box.id);
    const needs = map.needs.length;
    let res = await post(base, { op: 'level', id: box.id, review: record.review, commit: record.commit, tree: record.tree, reviewed: record.reviewed });
    assert(res.status === 400, 'a level op for an older review is rejected');
    res = await post(base, { op: 'level', id: box.id, review: review.id, commit: record.commit, tree: review.tree, reviewed: review.commit });
    assert(res.status === 400, 'a level op for already counted content is rejected');
    assert((await getMap(base)).needs.length === needs, 'refused level ops add no needs-you noise');
    const recs = (await call(base, 'GET', '/api/levels')).body;
    assert(recs.levels[box.id].length === 1, 'GET /api/levels lists the records');
  }
  await stopServer(server.child);
}

async function testStoreDamage(tmp) {
  console.log('1b. one damaged box does not stop the others');
  const levels = require('../tools/levels');
  const dir = path.join(tmp, 'damage');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'levels.json');
  const good = { n: 1, commit: 'a', at: 'x', review: 'r1' };
  fs.writeFileSync(file, JSON.stringify({ bad: [good, 'junk'], worse: 7, fine: [good] }));

  const added = levels.add(dir, 'fine', { commit: 'b', review: 'r2' });
  assert(added.record && added.record.n === 2, 'a sound box still counts beside damaged ones');
  assert(levels.add(dir, 'new', { commit: 'b', review: 'r3' }).record, 'and so does a new box');
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert(JSON.stringify(saved.bad) === JSON.stringify([good, 'junk']) && saved.worse === 7, 'the damaged entries are written back untouched');
  for (const id of ['bad', 'worse']) {
    const no = levels.add(dir, id, { commit: 'c', review: 'r4' });
    assert(no.error && no.error.includes(id) && !/(fix or delete|delete it)/i.test(no.error), `the damaged box ${id} is refused by name, without advising deletion`);
  }
  fs.writeFileSync(file, '{ not json');
  const whole = levels.add(dir, 'fine', { commit: 'd', review: 'r5' }).error;
  assert(/do not delete/i.test(whole) && !/fix or delete/i.test(whole), `an unreadable file says not to delete it (said: ${whole})`);
}

/** `content` without the line that reads `text`. */
const without = (content, text) => content.split('\n').filter((l) => l !== text).join('\n');

async function testReviewFindings(tmp) {
  const dir = path.join(tmp, 'findings');
  fs.mkdirSync(dir, { recursive: true });
  const server = await startServer(path.join(dir, 'map.json'));
  const base = server.base;
  const boxFor = async (title) => {
    const id = await addBox(base, title);
    await post(base, { op: 'traits', id, kind: 'backend' });
    return { id, ref: title.toLowerCase() };
  };
  const counts = async (r, box, n, message) => {
    const res = await hos(r, base, ['merged', box.ref]);
    assert(res.status === 0 && await levelOf(base, box.id) === n, `${message} (said: ${res.all.trim()})`);
    return res;
  };
  const merge = (r, how, branch) => {
    if (how === 'merge') r.g('merge', '-q', '--no-ff', '-m', `merge ${branch}`, branch);
    else if (how === 'squash') squash(r, branch);
    else r.g('cherry-pick', branch);
  };

  console.log('12. a commit that was never merged adds no level');
  for (const how of ['unchanged', 'amended', 'main merged in']) {
    const box = await boxFor(`Cleanup ${how}`);
    box.ref = `cleanup-${how.replace(/ /g, '-')}`;
    const r = makeRepo(dir, box.ref);
    await reviewedBranch(r, base, box.ref, 'feat', { 2: 'feature', 10: 'debug' });
    squash(r, 'feat');
    r.g('push', '-q', 'origin', 'main');
    await counts(r, box, 1, `${how}: the squashed feature is level 1`);
    r.g('checkout', '-q', 'feat');
    if (how === 'main merged in') r.g('merge', '-q', '--no-edit', 'main');
    r.write('shared.txt', lines('x', { 2: 'feature' }));
    r.g('add', '-A');
    r.g('commit', '-q', ...(how === 'amended' ? ['--amend'] : []), '-m', 'cleanup');
    await hosOk(r, base, ['review', box.ref, 'pass', 'cleanup']);
    r.g('checkout', '-q', 'main');
    await refused(r, base, box.ref, box.id, /does not contain/i, `${how}: an unmerged cleanup is not a level`);
    r.commit('shared.txt', lines('x', { 2: 'feature', 10: 'debug', 11: 'neighbour' }), 'neighbour edit');
    await refused(r, base, box.ref, box.id, /does not contain/i, `${how}: still not after a neighbouring edit`);
    r.commit('shared.txt', lines('x', { 2: 'feature', 11: 'neighbour' }), 'the cleanup lands');
    await counts(r, box, 2, `${how}: once merged, the cleanup is level 2`);
  }

  {
    const box = await boxFor('Sweep');
    const r = makeRepo(dir, 'sweep');
    await reviewedBranch(r, base, box.ref, 'feat', { 2: 'feature' });
    r.commit('other.txt', 'main moved first\n');
    squash(r, 'feat');
    await counts(r, box, 1, 'the feature is level 1');
    r.commit('shared.txt', lines('x', { 2: 'feature', 10: 'debug' }), 'uncounted work');
    r.g('push', '-q', 'origin', 'main');
    await reviewedBranch(r, base, box.ref, 'sweep', { 2: 'feature' });
    await refused(r, base, box.ref, box.id, /does not contain/i, 'removing later leftovers is not merged yet');
    squash(r, 'sweep');
    await counts(r, box, 2, 'once merged, removing what came after level 1 is level 2');
  }

  console.log('13. a later edit on a neighbouring line does not block the level');
  for (const how of ['merge', 'squash', 'rebase']) {
    const box = await boxFor(`Near ${how}`);
    box.ref = `near-${how}`;
    const r = makeRepo(dir, box.ref);
    await reviewedBranch(r, base, box.ref, 'feat', { 2: 'feat' });
    merge(r, how, 'feat');
    r.commit('shared.txt', lines('x', { 2: 'feat', 3: 'neighbour' }), 'neighbour edit');
    r.g('push', '-q', 'origin', 'main');
    await counts(r, box, 1, `${how}: counts although the next line changed`);
  }
  {
    const box = await boxFor('Before');
    const r = makeRepo(dir, 'before');
    await reviewedBranch(r, base, box.ref, 'feat', { 2: 'feat' });
    r.commit('shared.txt', lines('x', { 3: 'neighbour' }), 'main moves next door');
    await refused(r, base, box.ref, box.id, /does not contain.*merge it/is, 'not merged, with an edit next door: refused');
    r.commit('shared.txt', lines('x', { 2: 'feat', 3: 'neighbour' }), 'squash, resolved by hand');
    await counts(r, box, 1, 'a hand-resolved squash next to another edit counts');
  }
  for (const how of ['merge', 'squash']) {
    const box = await boxFor(`Undone ${how}`);
    box.ref = `undone-${how}`;
    const r = makeRepo(dir, box.ref);
    await reviewedBranch(r, base, box.ref, 'feat', { 2: 'feat' });
    merge(r, how, 'feat');
    r.commit('shared.txt', lines('x', { 3: 'neighbour' }), 'revert and edit next door');
    const before = await levelOf(base, box.id);
    const res = await hos(r, base, ['merged', box.ref]);
    assert(res.status !== 0 && await levelOf(base, box.id) === before, `${how}: a revert hidden by a neighbouring edit does not count`);
    assert(/does not contain/i.test(res.all) && /was merged/i.test(res.all) && !/merge it/i.test(res.all), `${how}: it says it was merged and does not ask to merge again (said: ${res.all.trim()})`);
  }

  console.log('14. removed lines');
  {
    const full = lines('x');
    const setup = async (title) => {
      const box = await boxFor(title);
      const r = makeRepo(dir, box.ref);
      r.g('checkout', '-q', '-b', 'feat');
      r.commit('shared.txt', without(full, 'line 5'), 'remove line 5');
      await hosOk(r, base, ['review', box.ref, 'pass', 'less']);
      r.g('checkout', '-q', 'main');
      return { box, r };
    };
    const near = await setup('Gone');
    squash(near.r, 'feat');
    near.r.commit('shared.txt', without(lines('x', { 6: 'six' }), 'line 5'), 'neighbour edit');
    await counts(near.r, near.box, 1, 'a removal counts although the next line changed');

    const back = await setup('Back');
    squash(back.r, 'feat');
    back.r.commit('shared.txt', lines('x', { 6: 'six' }), 'put it back and edit next door');
    await refused(back.r, base, back.box.ref, back.box.id, /does not contain/i, 'a removal that was put back does not count');

    const edited = await setup('Edited');
    edited.r.commit('shared.txt', lines('x', { 5: 'five changed' }), 'main edits the line instead');
    await refused(edited.r, base, edited.box.ref, edited.box.id, /does not contain/i, 'an unmerged removal of a line main rewrote does not count');
  }

  console.log('15. tag names cannot collide or fail');
  {
    const r = makeRepo(dir, 'tags');
    let line = 0;
    const level = async (id, ref) => {
      await post(base, { op: 'traits', id, kind: 'backend' });
      line += 2;
      await reviewedBranch(r, base, id, `feat${line}`, { [line]: `feat${line}` });
      r.commit(`file${line}.txt`, 'x\n');
      r.g('merge', '-q', '--no-ff', '-m', 'merge', '-X', 'theirs', `feat${line}`);
      const res = await hos(r, base, ['merged', id]);
      assert(res.status === 0 && /Tagged level\//i.test(res.all), `${ref}: counted and tagged (said: ${res.all.trim()})`);
      const name = /Tagged (level\/[^\s]+?)\.(\s|$)/.exec(res.all)[1];
      assert(r.g('rev-parse', `${name}^{commit}`) === r.g('rev-parse', 'HEAD'), `${ref}: the tag ${name} is on HEAD`);
      r.g('push', '-q', 'origin', 'main');
      return name;
    };
    const screen = await addBox(base, 'Screen');
    const one = await addBox(base, '1', screen);
    assert(await level(screen, 'screen') === 'level/screen/1', 'an ordinary path keeps level/<box path>/<n>');
    await level(one, 'screen/1');
    for (const reserved of ['nul', 'con']) await level(await addBox(base, reserved, screen), `screen/${reserved}`);
    let deep = screen;
    for (let i = 0; i < 6; i++) deep = await addBox(base, `A rather long box title number ${i} that goes on`, deep);
    assert((await level(deep, 'deep')).length <= 100, 'a very deep path gets a short tag');
    // addBox finds a box by title, so take the newest one here.
    const twin = (await post(base, { op: 'add', title: 'Screen', parent: null, x: 0, y: 0 })).body.boxes.at(-1).id;
    const spare = await level(twin, 'a second box called Screen');
    assert(twin !== screen && spare.startsWith('level/_') && spare.endsWith('/1'), `two boxes with one path get different tags (${spare})`);
  }
  await stopServer(server.child);
}

async function testUnseal(tmp) {
  console.log('11. saving a changed behavior unseals its home box');
  const dir = path.join(tmp, 'unseal');
  fs.mkdirSync(dir, { recursive: true });
  const server = await startServer(path.join(dir, 'map.json'));
  const base = server.base;
  const a = await addBox(base, 'Store');
  const b = await addBox(base, 'Sync');
  const seal = async (id) => post(base, { op: 'traits', id, kind: 'backend', sealed: true });
  const sealed = async (id) => !!(await getMap(base)).boxes.find((x) => x.id === id).sealed;
  const save = (name, text) => call(base, 'PUT', `/api/behaviors/${name}`, text);

  const v1 = `---\nhome: store\n---\n# Keeps data\n\nIt must keep data.\n`;
  await save('keeps-data', v1);
  await seal(a);
  await seal(b);
  await save('keeps-data', v1);
  assert(await sealed(a), 'saving the same content keeps the box sealed');
  await save('keeps-data', v1.replace(/\n/g, '\r\n'));
  assert(await sealed(a), 'line endings alone are not different content');
  await save('keeps-data', v1.replace('must keep data', 'must keep data for a week'));
  assert(!(await sealed(a)), 'saving different content unseals the home box');
  assert(await sealed(b), 'other boxes stay sealed');
  await seal(a);
  await save('keeps-data', v1.replace('home: store', 'home: sync'));
  assert(!(await sealed(a)) && !(await sealed(b)), 'moving a behavior unseals the old home and the new one');
  await seal(b);
  await save('new-rule', `---\nhome: ${b}\n---\nIt must sync.\n`);
  assert(!(await sealed(b)), 'a new behavior homed on a sealed box unseals it');
  await seal(a);
  await save('loose', 'Mentions @Store but has no home.\n');
  assert(await sealed(a), 'a behavior that only mentions a box does not unseal it');
  await stopServer(server.child);
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-levels-'));
  try {
    await testStore(tmp);
    await testStoreDamage(tmp);
    await testTraitsAndPayload(tmp);
    await testReviewFields(tmp);
    await testMergedFlows(tmp);
    await testUnseal(tmp);
    await testReviewFindings(tmp);
    console.log(`\nAll ${checks} checks passed.`);
  } finally {
    for (const child of children) await stopServer(child);
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

main().catch((e) => {
  console.error(e);
  for (const child of children) child.kill();
  process.exitCode = 1;
});
