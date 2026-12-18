// Regression checks for problems the round-1 reviews found in War Room.
// Run with: node scripts/test_war_room_fixes.js
'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');
const PREPUSH = path.join(ROOT, 'tools', 'pre-push.js');
const { match } = require('../tools/globs');
const { ownerOf } = require('../tools/ownership');

let checks = 0;
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
  checks += 1;
  console.log(`  ok - ${msg}`);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = http.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

const children = [];
async function startServer(mapFile) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOS_MAP: mapFile },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(`${base}/api/map`, { headers: { 'x-hos': '1' } }); if (r.ok) return { base, child }; } catch {}
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error('server did not start');
}

async function op(base, body, name = 'Alice') {
  const res = await fetch(`${base}/api/op`, {
    method: 'POST',
    headers: { 'x-hos': '1', 'x-hos-name': name, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, body: json };
}
const getMap = async (base) => (await fetch(`${base}/api/map`, { headers: { 'x-hos': '1' } })).json();

const TREE = 'abcdef0123456789abcdef0123456789abcdef01';
const SNAP = (extra = {}) => ({ branch: 'main', behind: 0, worktrees: 1, merged: [], stray: 0, at: new Date().toISOString(), ...extra });

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-fixes-'));
  const mapFile = path.join(dir, 'map.json');
  fs.writeFileSync(mapFile, JSON.stringify({
    revision: 0, idea: 'x', open: true,
    boxes: [{ id: 'b1', parent: null, title: 'Voice Capture', note: '', x: 0, y: 0, status: 'ghost', owner: '' }],
    links: [], slice: [], needs: [],
  }));
  const { base } = await startServer(mapFile);
  const boxOf = (m) => m.boxes.find((b) => b.id === 'b1');

  console.log('1. a new claim never inherits the old branch, so an old merged branch cannot hide a red lock');
  await op(base, { op: 'claim', id: 'b1', who: 'A', branch: 'old-branch' });
  await op(base, { op: 'review', id: 'b1', who: 'A', verdict: 'pass', reason: 'ok', tree: TREE });
  await op(base, { op: 'release', id: 'b1' });
  await op(base, { op: 'snapshot', snap: SNAP({ merged: ['old-branch'] }) });
  await op(base, { op: 'claim', id: 'b1', who: 'B' });
  let m = await getMap(base);
  assert(boxOf(m).owner === 'B' && boxOf(m).branch === undefined, 'the second claim has no branch carried over');
  assert(boxOf(m).lock === 'red', 'the second claim is red even though old-branch is merged');

  console.log('2. a person called __proto__ still gets a laptop row');
  const r = await op(base, { op: 'snapshot', snap: SNAP({ merged: ['feat/x'] }) }, '__proto__');
  assert(r.status === 200, 'snapshot from __proto__ is accepted');
  m = await getMap(base);
  assert(Object.prototype.hasOwnProperty.call(m.laptops, '__proto__') && m.laptops.__proto__.merged[0] === 'feat/x', 'the row survives in map.laptops');

  console.log('3. a hold between two fails resets the streak');
  await op(base, { op: 'release', id: 'b1' });
  await op(base, { op: 'claim', id: 'b1', who: 'C' });
  await op(base, { op: 'review', id: 'b1', who: 'C', verdict: 'fail', reason: 'first', tree: TREE });
  await op(base, { op: 'review', id: 'b1', who: 'C', verdict: 'hold', reason: 'protected shape', tree: TREE });
  await op(base, { op: 'review', id: 'b1', who: 'C', verdict: 'fail', reason: 'second', tree: TREE });
  m = await getMap(base);
  assert(boxOf(m).failRounds === 1, 'fail, hold, fail counts one consecutive fail');
  assert(!m.needs.some((n) => n.text.startsWith('Review failed twice')), 'no failed-twice card for non-consecutive fails');
  assert(m.needs.filter((n) => n.text.startsWith('Review hold on')).length === 1, 'the hold raised exactly one card');
  assert(m.needs.find((n) => n.text.startsWith('Review hold on')).text.includes('hos approve voice-capture'), 'the hold card names the box by its path, as a person would type it');

  console.log('4. approving a hold removes its needs-you card');
  const hold = await op(base, { op: 'review', id: 'b1', who: 'C', verdict: 'hold', reason: 'again', tree: TREE });
  assert(hold.status === 200, 'second hold recorded');
  await op(base, { op: 'approve', id: 'b1' }, 'Dana');
  m = await getMap(base);
  assert(!m.needs.some((n) => n.text.startsWith('Review hold on')), 'approve clears the hold cards');
  assert(boxOf(m).review.verdict === 'pass' && boxOf(m).review.reason === 'approved by Dana', 'the hold became a pass approved by Dana');
  const again = await op(base, { op: 'approve', id: 'b1', who: 'Jeremy-agent' }, 'Jeremy');
  assert(again.status === 200, 'approving twice is harmless');
  assert(!(await getMap(base)).needs.some((n) => n.text.startsWith('Could not apply op')), 'a second approve raises no team-wide card');

  console.log('5. the failed-twice card keeps both reasons even when they are long');
  await op(base, { op: 'review', id: 'b1', who: 'C', verdict: 'pass', reason: 'reset', tree: TREE });
  await op(base, { op: 'review', id: 'b1', who: 'C', verdict: 'fail', reason: 'R1-' + 'x'.repeat(480), tree: TREE });
  await op(base, { op: 'review', id: 'b1', who: 'C', verdict: 'fail', reason: 'R2-' + 'y'.repeat(480), tree: TREE });
  m = await getMap(base);
  const twice = m.needs.filter((n) => n.text.startsWith('Review failed twice'));
  assert(twice.length === 1 && twice[0].text.includes('R1-') && twice[0].text.includes('R2-'), 'one card naming both reasons');

  console.log('6. a push is blocked when the server cuts its reply short');
  const fake = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json', 'content-length': '100' });
    res.write('{"ok":true');
    setTimeout(() => req.socket.destroy(), 30);
  });
  await new Promise((resolve) => fake.listen(0, '127.0.0.1', resolve));
  const fakeUrl = `http://127.0.0.1:${fake.address().port}`;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-fixes-home-'));
  fs.writeFileSync(path.join(home, '.hos.json'), JSON.stringify({ url: fakeUrl, key: '1', who: 'Alice' }));
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-fixes-repo-'));
  const env = { ...process.env, HOME: home, USERPROFILE: home, GIT_CONFIG_NOSYSTEM: '1' };
  for (const a of [['init'], ['config', 'user.email', 't@e.x'], ['config', 'user.name', 'T']]) spawnSync('git', a, { cwd: repo, env });
  fs.writeFileSync(path.join(repo, 'a.txt'), 'one\n');
  spawnSync('git', ['add', '.'], { cwd: repo, env });
  spawnSync('git', ['commit', '-m', 'one'], { cwd: repo, env });
  const sha = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: repo, env, encoding: 'utf8' }).stdout.trim();
  const gate = await new Promise((resolve) => {
    const c = spawn(process.execPath, [PREPUSH, 'origin', 'x'], { cwd: repo, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let err = '';
    c.stderr.on('data', (d) => { err += d.toString(); });
    c.on('close', (code) => resolve({ code, err }));
    c.stdin.end(`refs/heads/main ${sha} refs/heads/main ${'0'.repeat(40)}\n`);
  });
  assert(gate.code !== 0, `the gate refuses when the reply is cut short (exit ${gate.code})`);
  await new Promise((resolve) => fake.close(resolve));

  console.log('7. patterns and paths');
  assert(match('./src/**', 'src/a.ts'), 'a leading ./ in a pattern still matches');
  assert(match('./package.json', 'package.json') && !match('./package.json', 'web/package.json'), 'a leading ./ pins the pattern to the root');
  assert(ownerOf({ boxes: [{ id: 'v', title: 'Voice', files: ['*.js'] }] }, '/outside/evil.js').box === null, 'an absolute path is never treated as repo-relative');

  console.log(`\n${checks} checks passed`);
}

main()
  .then(() => { for (const c of children) c.kill(); process.exit(0); })
  .catch((e) => { console.error(e.stack || e.message); for (const c of children) c.kill(); process.exit(1); });
