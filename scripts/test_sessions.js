#!/usr/bin/env node
// Command Center: log readers, hos watch and the server session store.
// Plain node, temp folders and fake logs only: never the real home or .canvas/data.
'use strict';

const fs = require('fs');
const http = require('http');
const os = require('os');
const net = require('net');
const path = require('path');
const { spawn, spawnSync, execFileSync } = require('child_process');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
const HOS = path.join(ROOT, 'tools', 'hos.js');
const SERVER = path.join(ROOT, 'server.js');
const { createReader } = require('../tools/sessions.js');

let failures = 0;
const assert = (ok, message) => {
  console.log(`  ${ok ? 'ok' : 'FAIL'} - ${message}`);
  if (!ok) failures += 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (check, ms = 10000) => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check().catch(() => null);
    if (value || Date.now() > end) return value;
    await sleep(100);
  }
};

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hos-sessions-')));
const home = path.join(tmp, 'home');
const repo = path.join(tmp, 'proj');
const worktree = path.join(tmp, 'proj-wt');
const nested = path.join(repo, 'vendor');
const elsewhere = path.join(tmp, 'proj-other');
const SECRET = 'SECRET-DO-NOT-SEND';
const NOW = Date.now();
const at = (secondsAgo) => new Date(NOW - secondsAgo * 1000).toISOString();

const env = { ...process.env, HOME: home, USERPROFILE: home };
for (const key of ['CLAUDE_CONFIG_DIR', 'XDG_DATA_HOME', 'CLAUDE_CODE_SESSION_ID', 'HOS_URL', 'HOS_KEY', 'HOS_WHO', 'HOS_AGENT']) delete env[key];

const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: 'ignore' });

function setupRepos() {
  for (const dir of [home, repo, elsewhere]) fs.mkdirSync(dir, { recursive: true });
  for (const dir of [repo, elsewhere]) {
    git(dir, 'init', '-b', 'main');
    git(dir, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--allow-empty', '-m', 'x');
  }
  git(repo, 'worktree', 'add', '-b', 'feature', worktree);
  fs.mkdirSync(nested);
  git(nested, 'init', '-b', 'main');
}

// ---- fake Claude Code logs ----
const claudeDir = (cwd) => path.join(home, '.claude', 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'));
const userLine = (cwd, branch, secondsAgo) => ({
  type: 'user', cwd, gitBranch: branch, timestamp: at(secondsAgo),
  message: { role: 'user', content: SECRET }, toolUseResult: SECRET,
});
const replyLine = (cwd, branch, secondsAgo, id, output, model = 'claude-test-1') => ({
  type: 'assistant', cwd, gitBranch: branch, timestamp: at(secondsAgo),
  message: {
    id, model, role: 'assistant', content: [{ type: 'text', text: SECRET }],
    usage: { input_tokens: 10, cache_creation_input_tokens: 5, cache_read_input_tokens: 9000, output_tokens: output },
  },
});
const jsonl = (lines) => lines.map((l) => JSON.stringify(l) + '\n').join('');
function writeClaude(cwd, id, lines, sub) {
  const dir = claudeDir(cwd);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${id}.jsonl`), jsonl(lines));
  if (sub) {
    fs.mkdirSync(path.join(dir, id, 'subagents'), { recursive: true });
    fs.writeFileSync(path.join(dir, id, 'subagents', 'agent-1.jsonl'), jsonl(sub));
  }
  return path.join(dir, `${id}.jsonl`);
}

function sqlite() {
  const warn = process.emitWarning;
  process.emitWarning = () => {};
  try { return require('node:sqlite').DatabaseSync; } finally { process.emitWarning = warn; }
}

function setupLogs() {
  const main = writeClaude(repo, 'main-session', [
    { type: 'custom-title', customTitle: SECRET },
    userLine(repo, 'main', 300),
    replyLine(repo, 'main', 290, 'm1', 20),
    replyLine(repo, 'main', 289, 'm1', 30), // same message again: counted once, latest usage
    replyLine(repo, 'main', 280, 'm2', 7),
    { ...replyLine(repo, 'main', 279, 'err', 0, '<synthetic>'), message: { id: 'err', model: '<synthetic>', usage: { input_tokens: 0, output_tokens: 0 } } },
  ], [{ ...replyLine(repo, 'main', 100, 'sub1', 3, 'claude-small'), isSidechain: true }]);
  writeClaude(worktree, 'wt-session', [userLine(worktree, 'feature', 60)]);
  writeClaude(nested, 'nested-session', [userLine(nested, 'main', 60)]);
  writeClaude(elsewhere, 'other-session', [userLine(elsewhere, 'main', 60)]);

  const Db = sqlite();
  const openDir = path.join(home, '.local', 'share', 'opencode');
  fs.mkdirSync(openDir, { recursive: true });
  const db = new Db(path.join(openDir, 'opencode.db'));
  db.exec(`CREATE TABLE session_v2 (id text, parent_id text, directory text, title text, model text, tokens_input int,
    tokens_output int, tokens_reasoning int, tokens_cache_write int, time_created int, time_updated int);
    CREATE TABLE session_message (session_id text, data text, time_updated int);`);
  const add = db.prepare('INSERT INTO session_v2 VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  const msg = db.prepare('INSERT INTO session_message VALUES (?,?,?)');
  const model = JSON.stringify({ id: 'open-model', providerID: 'p' });
  add.run('ses_a', null, worktree, SECRET, model, 100, 40, 2, 1, NOW - 500000, NOW);
  add.run('ses_child', 'ses_a', worktree, SECRET, model, 10, 5, 0, 0, NOW - 400000, NOW);
  add.run('ses_far', null, elsewhere, SECRET, model, 1, 1, 0, 0, NOW - 400000, NOW);
  msg.run('ses_a', SECRET, NOW - 200000);
  msg.run('ses_child', SECRET, NOW - 150000);
  db.close();

  const agDir = path.join(home, '.gemini', 'antigravity');
  fs.mkdirSync(agDir, { recursive: true });
  const ag = new Db(path.join(agDir, 'conversation_summaries.db'));
  ag.exec('CREATE TABLE conversation_summaries (conversation_id text, title text, preview text, last_modified_time datetime, workspace_uris text, parent_conversation_id text)');
  const conv = ag.prepare('INSERT INTO conversation_summaries VALUES (?,?,?,?,?,?)');
  const sqlStamp = at(30).replace('T', ' ').replace('Z', '1234+00:00');
  conv.run('conv-1', SECRET, SECRET, sqlStamp, JSON.stringify([pathToFileURL(repo).href]), '');
  conv.run('conv-2', SECRET, SECRET, sqlStamp, JSON.stringify([pathToFileURL(elsewhere).href]), '');
  ag.close();
  return main;
}

function testReaders(mainLog) {
  console.log('1. readers report only this repo, compact summaries only');
  const collect = createReader({ home, env: {} });
  let list = collect(repo);
  const byId = Object.fromEntries(list.map((s) => [s.id, s]));
  assert(Object.keys(byId).sort().join() === 'antigravity:conv-1,claude:main-session,claude:wt-session,opencode:ses_a', `repo and worktree sessions only (${Object.keys(byId).sort().join()})`);
  const c = byId['claude:main-session'];
  assert(c && c.tokens.input === 45 && c.tokens.output === 40, `repeated usage counted once, subagent added (${JSON.stringify(c && c.tokens)})`);
  assert(c && c.model === 'claude-test-1' && c.branch === 'main', 'model ignores subagents and error rows; branch read');
  assert(c && c.startedAt === at(300) && c.lastActivityAt === at(100), 'start and latest activity, subagent included');
  const o = byId['opencode:ses_a'];
  assert(o && o.tokens.input === 111 && o.tokens.output === 47 && o.model === 'open-model', `OpenCode child folded in (${JSON.stringify(o && o.tokens)})`);
  assert(o && o.branch === 'feature' && Date.parse(o.lastActivityAt) === NOW - 150000, 'OpenCode branch from the folder, time from the newest message');
  const a = byId['antigravity:conv-1'];
  assert(a && a.lastActivityAt === at(30) && a.branch === 'main' && a.model === null, 'Antigravity time and folder read');
  assert(!JSON.stringify(list).includes(SECRET), 'no prompt, reply, title or tool text in any summary');
  assert(createReader({ home, env: {} })(worktree).length === list.length, 'running from a worktree sees the same sessions');

  console.log('2. a half-written last line waits for the next read');
  const next = JSON.stringify(replyLine(repo, 'main', 10, 'm3', 100)) + '\n';
  fs.appendFileSync(mainLog, next.slice(0, 40));
  list = collect(repo);
  assert(list.find((s) => s.id === 'claude:main-session').tokens.output === 40, 'partial line ignored, no crash');
  fs.appendFileSync(mainLog, next.slice(40));
  const after = collect(repo).find((s) => s.id === 'claude:main-session');
  assert(after.tokens.output === 140 && after.lastActivityAt === at(10), `appended line picked up (${after.tokens.output})`);
  fs.writeFileSync(path.join(home, '.gemini', 'antigravity', 'conversation_summaries.db'), 'not a database');
  assert(collect(repo).length === 3, 'a broken database hides only its own harness');
}

// ---- server helpers ----
const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => resolve(port));
  });
});

const children = new Set();
function run(args, extra, cwd = repo) {
  const child = spawn(process.execPath, args, { cwd, env: { ...env, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.output = '';
  child.stdout.on('data', (d) => { child.output += d; });
  child.stderr.on('data', (d) => { child.output += d; });
  child.done = new Promise((r) => child.on('exit', r));
  children.add(child);
  child.on('exit', () => children.delete(child));
  return child;
}

function api(port, name = 'Ada') {
  const call = async (method, url, body) => {
    const res = await fetch(`http://127.0.0.1:${port}${url}`, {
      method, headers: { 'x-hos': '1', 'x-hos-name': name }, body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  };
  return {
    op: (op) => call('POST', '/api/op', op),
    map: async () => (await call('GET', '/api/map')).data,
    sessions: async () => (await call('GET', '/api/sessions')).data,
    send: (body) => call('POST', '/api/sessions', body),
  };
}

async function startServer(port, data, extra = {}) {
  const server = run([SERVER], { PORT: String(port), HOS_MAP: path.join(data, 'map.json'), ...extra }, tmp);
  if (!(await until(() => api(port).map()))) throw new Error(`server did not start: ${server.output}`);
  return server;
}
const stop = async (child) => { child.kill(); await child.done; };

const session = (id, extra = {}) => ({
  id: `claude:${id}`, harness: 'claude', box: null, branch: 'main', startedAt: new Date().toISOString(),
  lastActivityAt: new Date().toISOString(), model: 'm', tokens: { input: 1, output: 2 }, ...extra,
});
const report = (list, extra = {}) => ({ now: new Date().toISOString(), laptop: 'laptop-1', sessions: list, ...extra });

async function addBox(client, title, claim = {}) {
  const added = await client.op({ op: 'add', title });
  const box = added.data.boxes.find((b) => b.title === title);
  await client.op({ op: 'claim', id: box.id, who: 'Ada-agent', branch: 'main', ...claim });
  return box.id;
}

async function testServer() {
  console.log('3. hos watch --once sends summaries; the server serves and streams them');
  const data = path.join(tmp, 'data');
  const port = await freePort();
  let server = await startServer(port, data);
  const client = api(port);
  const settings = { HOS_URL: `http://127.0.0.1:${port}`, HOS_KEY: '1', HOS_WHO: 'Ada' };

  const stream = await fetch(`http://127.0.0.1:${port}/api/stream?key=1&name=Viewer`);
  const reader = stream.body.getReader();
  let seen = '';
  const pump = (async () => {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      seen += Buffer.from(value).toString('utf8');
    }
  })().catch(() => {});

  const once = spawnSync(process.execPath, [HOS, 'watch', '--once'], { cwd: repo, env: { ...env, ...settings }, encoding: 'utf8' });
  assert(once.status === 0 && /Sent 3 session summaries/.test(once.stdout), `watch --once exits 0 (${once.stdout.trim()} ${once.stderr.trim()})`);
  let got = await client.sessions();
  const c = got.sessions.find((s) => s.id === 'claude:main-session');
  assert(!Number.isNaN(Date.parse(got.now)) && got.sessions.length === 3, 'GET /api/sessions returns now and the sessions');
  assert(c && Object.keys(c).sort().join() === 'box,branch,harness,id,laptop,lastActivityAt,model,person,startedAt,tokens', 'sessions match the contract fields');
  assert(c && c.person === 'Ada' && c.laptop === os.hostname() && c.harness === 'claude' && c.box === null, 'person, laptop and harness set');
  assert(await until(async () => seen.includes('event: sessions') && seen.includes('claude:main-session')), 'the stream emits a sessions event');
  const events = () => seen.split('event: sessions').length - 1;
  const before = events();
  spawnSync(process.execPath, [HOS, 'watch', '--once'], { cwd: repo, env: { ...env, ...settings } });
  await sleep(300);
  assert(events() === before, 'an unchanged report emits nothing');
  const saved = fs.readFileSync(path.join(data, 'sessions.json'), 'utf8');
  assert(!saved.includes(SECRET) && !JSON.stringify(got).includes(SECRET), 'no secret text is sent or stored');

  console.log('4. the server keeps only known fields, fixes skewed clocks and bounds size');
  const skewed = new Date(Date.now() - 3600000).toISOString();
  await client.send(report([session('skew', { startedAt: skewed, lastActivityAt: skewed, prompt: SECRET, person: 'Mallory' })], { now: skewed }));
  got = await client.sessions();
  const k = got.sessions.find((s) => s.id === 'claude:skew');
  assert(k && Math.abs(Date.now() - Date.parse(k.lastActivityAt)) < 10000, 'a laptop one hour slow still reads as just now');
  assert(k && k.person === 'Ada' && !('prompt' in k) && !fs.readFileSync(path.join(data, 'sessions.json'), 'utf8').includes(SECRET), 'extra fields dropped; person comes from the caller');
  assert((await client.send({ sessions: 'no' })).status === 400, 'a malformed report is refused');
  await client.send(report([session('bad id !'), session('old', { lastActivityAt: '2020-01-01T00:00:00Z' })]));
  for (let i = 0; i < 4; i++) await client.send(report(Array.from({ length: 100 }, (_, n) => session(`bulk-${i}-${n}`))));
  got = await client.sessions();
  assert(got.sessions.length === 300 && !got.sessions.some((s) => /old|bad/.test(s.id)), `bounded to 300 (${got.sessions.length})`);
  await reader.cancel().catch(() => {});
  await pump;

  console.log('5. sessions survive a server restart');
  await stop(server);
  server = await startServer(port, data);
  assert((await client.sessions()).sessions.length === 300, 'sessions reloaded from disk');
  await stop(server);
}

const watchers = new Set(); // detached watchers: every one must be stopped by the test
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function startWatcher(extra, script = HOS) {
  const child = run([script, 'watch'], extra);
  const code = await Promise.race([child.done, sleep(10000).then(() => 'running')]);
  const pid = Number((/\(process (\d+)\)/.exec(child.output) || [])[1]) || 0;
  if (pid) watchers.add(pid);
  return { code, pid, output: child.output };
}
async function stopWatcher(pid) {
  try { process.kill(pid); } catch {}
  await until(async () => !alive(pid), 5000);
  watchers.delete(pid);
}

async function testWatchLoop() {
  console.log('6. one watcher per laptop, and it survives the server being down');
  const data = path.join(tmp, 'data-loop');
  const port = await freePort();
  const settings = { HOS_URL: `http://127.0.0.1:${port}`, HOS_KEY: '1', HOS_WHO: 'Ada', HOS_WATCH_MS: '200' };
  const first = await startWatcher(settings);
  assert(first.code === 0 && first.pid && first.output.trim().split('\n').length === 1, `watch returns at once with one line, server down (${first.code}, ${first.output.trim()})`);
  const second = await startWatcher(settings);
  assert(second.code === 0 && second.output === '', `a second watcher exits quietly (${second.code}, ${second.output})`);
  await sleep(500);
  assert(alive(first.pid), 'the background watcher keeps running after the command returned and with the server down');
  const server = await startServer(port, data);
  const got = await until(async () => {
    const r = await api(port).sessions();
    return r.sessions.length ? r : null;
  });
  assert(!!got, 'sessions arrive once the server is up');
  await stopWatcher(first.pid);
  const third = await startWatcher(settings);
  assert(third.pid && third.pid !== first.pid && alive(third.pid), 'a new watcher starts after the old one died');
  await stopWatcher(third.pid);
  await stop(server);
}

async function testWatchPinned() {
  console.log('6b. a watcher never follows the laptop to another server, or outlives its script');
  const hits = [0, 0];
  const servers = hits.map((_, i) => http.createServer((req, res) => {
    if (req.method === 'POST') hits[i] += 1;
    req.resume();
    res.end('{}');
  }));
  const urls = [];
  for (const s of servers) {
    await new Promise((resolve) => s.listen(0, '127.0.0.1', resolve));
    urls.push(`http://127.0.0.1:${s.address().port}`);
  }
  const config = path.join(home, '.hos.json');
  const init = (url) => fs.writeFileSync(config, JSON.stringify({ url, key: '1', who: 'Ada', agent: 'Ada-agent' }));
  const fast = { HOS_WATCH_MS: '200' };
  try {
    init(urls[0]);
    const a = await startWatcher(fast);
    assert(a.pid && await until(async () => hits[0] > 0), 'the watcher reports to the configured server');
    init(urls[1]);
    assert(await until(async () => !alive(a.pid), 5000), 'it exits when the server URL changes');
    assert(hits[1] === 0, 'nothing is sent to the new server');

    const slow = await startWatcher({ HOS_WATCH_MS: '60000' });
    init(urls[0]);
    const next = await startWatcher(fast);
    assert(slow.pid && next.pid && alive(slow.pid), 'a watcher for the old server does not block a new one');
    for (const w of [slow, next]) await stopWatcher(w.pid);

    const copy = path.join(tmp, 'tools-copy');
    fs.cpSync(path.dirname(HOS), copy, { recursive: true });
    const gone = await startWatcher(fast, path.join(copy, path.basename(HOS)));
    assert(gone.pid && alive(gone.pid), 'a copied watcher starts');
    fs.rmSync(path.join(copy, path.basename(HOS)));
    assert(await until(async () => !alive(gone.pid), 5000), 'it exits when its script is gone');
  } finally {
    fs.rmSync(config, { force: true });
    for (const s of servers) { s.closeAllConnections(); s.close(); }
  }
}

async function testClocks() {
  console.log('7. log activity keeps a claim alive; without it the clocks are unchanged');
  const data = path.join(tmp, 'data-clocks');
  const port = await freePort();
  // quiet after 3 s, released after 6 s
  const server = await startServer(port, data, { HOS_QUIET_MINUTES: '0.05', HOS_RELEASE_MINUTES: '0.1', HOS_SWEEP_MS: '250' });
  const client = api(port);
  const bo = api(port, 'Bo');
  const cy = api(port, 'Cy');
  await client.op({ op: 'open' });
  const bound = await addBox(client, 'bound', { session: 'claude:s1' });
  const dead = await addBox(client, 'dead', { session: 'claude:gone' });
  const single = await addBox(bo, 'single', { who: 'Bo-agent' });
  const two = await addBox(cy, 'two', { who: 'Cy-agent' });
  const three = await addBox(cy, 'three', { who: 'Cy-agent' });
  const quietBox = await addBox(client, 'late', { session: 'claude:s2' });
  const beat = async () => {
    await client.send(report([session('s1')]));
    await bo.send(report([session('s-bo')]));
    await cy.send(report([session('s-cy')]));
  };
  const box = async (id) => (await client.map()).boxes.find((b) => b.id === id);

  await beat();
  const early = (await client.sessions()).sessions;
  assert(early.find((s) => s.id === 'claude:s-cy').box === null, 'a session that fits two claims shows no box');
  assert(await until(async () => {
    await beat();
    return (await box(quietBox)).quiet && (await box(two)).quiet && (await box(three)).quiet;
  }, 8000), 'silent claims are marked quiet; ambiguous ones are not kept alive by a guess');
  await client.send(report([session('s2')]));
  assert(await until(async () => !(await box(quietBox)).quiet && (await box(quietBox)).owner, 2000), 'log activity clears the quiet mark');

  const revision = (await client.map()).revision;
  const end = Date.now() + 5000;
  while (Date.now() < end) { await beat(); await client.send(report([session('s2')])); await sleep(400); }
  assert((await box(bound)).owner && !(await box(bound)).quiet, 'the bound session keeps its box past the release time');
  assert((await box(single)).owner && !(await box(single)).quiet, 'a person with one claim and one session keeps it');
  assert(!(await box(dead)).owner && !(await box(dead)).session, 'a box bound to another session is still released');
  assert((await client.map()).revision - revision <= 8, 'activity alone does not keep writing new map revisions');
  const list = (await client.sessions()).sessions;
  assert(list.find((s) => s.id === 'claude:s1').box === bound && list.find((s) => s.id === 'claude:s-bo').box === single, 'sessions show their box');

  console.log('8. a finished box stops counting; a later unrelated chat keeps nothing alive');
  const fay = api(port, 'Fay');
  const gus = api(port, 'Gus');
  const hal = api(port, 'Hal');
  const ivy = api(port, 'Ivy');
  const first = await addBox(fay, 'first', { who: 'Fay-agent', session: 'claude:s-fay' });
  await fay.op({ op: 'done', id: first });
  const next = await addBox(fay, 'next', { who: 'Fay-agent', session: 'claude:s-fay' });
  const openFirst = await addBox(gus, 'open-first', { who: 'Gus-agent' });
  await gus.op({ op: 'done', id: openFirst });
  const openNext = await addBox(gus, 'open-next', { who: 'Gus-agent' });
  const stale = await addBox(hal, 'stale', { who: 'Hal-agent' });
  const running = await addBox(ivy, 'running', { who: 'Ivy-agent' });
  // Age Hal's and Ivy's claims by ten minutes, keeping their clocks fresh.
  const mapFile = path.join(data, 'map.json');
  const saved = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
  const old = new Date(Date.now() - 600000).toISOString();
  for (const b of saved.boxes) if (b.id === stale || b.id === running) Object.assign(b, { claimedAt: old, lastSignal: new Date().toISOString() });
  fs.writeFileSync(mapFile, JSON.stringify(saved));
  const laterStart = new Date().toISOString();
  const work = async () => {
    await fay.send(report([session('s-fay', { startedAt: old })]));
    await gus.send(report([session('s-gus', { startedAt: old })]));
    await hal.send(report([session('s-hal', { startedAt: laterStart })]));
    await ivy.send(report([session('s-ivy', { startedAt: old })]));
  };
  await work();
  const tied = (await client.sessions()).sessions;
  const boxOf = (id) => tied.find((s) => s.id === `claude:${id}`).box;
  assert(boxOf('s-fay') === next && boxOf('s-gus') === openNext, 'after claim, done, claim the session is on the new box');
  assert(boxOf('s-hal') === null && boxOf('s-ivy') === running, 'only a session running at claim time is tied to an unbound claim');
  const stopAt = Date.now() + 8000;
  while (Date.now() < stopAt) { await work(); await sleep(400); }
  assert(!(await box(first)).owner && !(await box(openFirst)).owner, 'finished boxes are released, not held by the next task');
  assert((await box(next)).owner && (await box(openNext)).owner, 'the new claim stays alive');
  assert(!(await box(stale)).owner, 'a later unrelated session does not keep a dead claim alive');
  assert(!!(await box(running)).owner, 'a session running since before the claim keeps it');

  console.log('9. with no log data the clocks behave as before');
  assert(await until(async () => !(await box(bound)).owner, 9000), 'once the log goes silent the box is released');
  await stop(server);
}

(async () => {
  try {
    setupRepos();
    testReaders(setupLogs());
    fs.rmSync(path.join(home, '.gemini'), { recursive: true, force: true });
    const Db = sqlite();
    fs.mkdirSync(path.join(home, '.gemini', 'antigravity'), { recursive: true });
    new Db(path.join(home, '.gemini', 'antigravity', 'conversation_summaries.db')).close();
    await testServer();
    await testWatchLoop();
    await testWatchPinned();
    await testClocks();
  } catch (e) {
    failures += 1;
    console.error(e);
  } finally {
    for (const pid of [...watchers]) await stopWatcher(pid);
    for (const child of [...children]) await stop(child);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
  console.log(failures ? `${failures} failure(s)` : 'sessions tests passed');
  process.exitCode = failures ? 1 : 0;
})();
