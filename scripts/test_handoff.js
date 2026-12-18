// Plain-node check for handoff notes on boxes and the fuel placeholder (no dependencies; built-in fetch).
// Run with: node scripts/test_handoff.js
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');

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

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-handoff-'));
  const mapFile = path.join(tmp, 'map.json');
  const historyDir = path.join(tmp, 'history');

  try {
    console.log('1. setup: add a box, open the map and claim it as Alice');
    const first = await startServer(mapFile);
    let base = first.base;
    const zero = await getMap(base);
    assert(zero.revision === 0 && zero.boxes.length === 0, 'empty map starts at revision 0');

    const added = await post(base, { op: 'add', title: 'Voice capture', x: 40, y: 40, who: 'Alice-Agent-1' }, 'Alice');
    assert(added.status === 200 && added.body.boxes.length === 1, 'box added');
    const boxId = added.body.boxes[0].id;

    const opened = await post(base, { op: 'open', who: 'Alice-Agent-1' }, 'Alice');
    assert(opened.status === 200 && opened.body.open === true, 'map opened');

    const claimed = await post(base, { op: 'claim', id: boxId, who: 'Alice-Agent-1' }, 'Alice');
    const claimedBox = claimed.body.boxes.find((b) => b.id === boxId);
    assert(claimedBox.owner === 'Alice-Agent-1' && claimedBox.by === 'Alice' && claimedBox.status === 'building', 'Alice claims the box');

    console.log('2. validation errors reject handoff and handoffclear without touching the box');
    const validNote = { done: 'Capture works', next: 'Hook quiz brain', gotchas: 'Mic needs HTTPS' };
    const badOps = [
      ['missing id', { op: 'handoff', who: 'Alice-Agent-1', note: validNote, branch: 'b', commit: 'c' }, /needs id/],
      ['missing who', { op: 'handoff', id: boxId, note: validNote, branch: 'b', commit: 'c' }, /needs who/],
      ['missing note', { op: 'handoff', id: boxId, who: 'Alice-Agent-1', branch: 'b', commit: 'c' }, /needs note/],
      ['note.done not a string', { op: 'handoff', id: boxId, who: 'Alice-Agent-1', note: { done: 5, next: 'n', gotchas: 'g' }, branch: 'b', commit: 'c' }, /note done must be a string/],
      ['note.gotchas missing', { op: 'handoff', id: boxId, who: 'Alice-Agent-1', note: { done: 'd', next: 'n' }, branch: 'b', commit: 'c' }, /note gotchas must be a string/],
      ['note.next too long', { op: 'handoff', id: boxId, who: 'Alice-Agent-1', note: { done: 'd', next: 'x'.repeat(801), gotchas: 'g' }, branch: 'b', commit: 'c' }, /note next is too long/],
      ['missing branch', { op: 'handoff', id: boxId, who: 'Alice-Agent-1', note: validNote, branch: '  ', commit: 'c' }, /needs branch/],
      ['branch too long', { op: 'handoff', id: boxId, who: 'Alice-Agent-1', note: validNote, branch: 'b'.repeat(121), commit: 'c' }, /branch is too long/],
      ['missing commit', { op: 'handoff', id: boxId, who: 'Alice-Agent-1', note: validNote, branch: 'b', commit: '' }, /needs commit/],
      ['commit too long', { op: 'handoff', id: boxId, who: 'Alice-Agent-1', note: validNote, branch: 'b', commit: 'c'.repeat(65) }, /commit is too long/],
      ['handoffclear missing id', { op: 'handoffclear' }, /handoffclear needs id/],
    ];
    for (const [label, op, pattern] of badOps) {
      const r = await post(base, op, 'Alice');
      assert(r.status === 400 && r.body && typeof r.body.error === 'string' && pattern.test(r.body.error), `${label} returns 400 (${r.body && r.body.error})`);
    }
    const longWho = await post(base, { op: 'handoff', id: boxId, who: 'x'.repeat(41), note: validNote, branch: 'b', commit: 'c' }, 'Alice');
    assert(longWho.status === 400 && /who is too long/.test(longWho.body.error), 'who over 40 chars returns 400');
    const afterBad = await getMap(base);
    const stillClaimed = afterBad.boxes.find((b) => b.id === boxId);
    assert(stillClaimed.owner === 'Alice-Agent-1' && stillClaimed.status === 'building' && !stillClaimed.handoff, 'failed handoff ops leave the claim and box untouched');

    console.log('3. valid handoff stores note + branch + commit and releases the claim');
    const note1 = { done: 'Voice capture works end to end.', next: 'Hook quiz brain to saved answers.', gotchas: 'Mic permission sticks only on HTTPS.' };
    const h1 = await post(base, { op: 'handoff', id: boxId, who: 'Alice-Agent-1', note: note1, branch: 'agent/voice-capture', commit: 'abc1234' }, 'Alice');
    assert(h1.status === 200, 'valid handoff returns 200');
    const h1Box = h1.body.boxes.find((b) => b.id === boxId);
    assert(h1Box.owner === '' && h1Box.status === 'ghost' && !('by' in h1Box), 'handoff releases the claim like release');
    assert(h1Box.handoff.note.done === note1.done && h1Box.handoff.note.next === note1.next && h1Box.handoff.note.gotchas === note1.gotchas, 'handoff stores all three note fields');
    assert(h1Box.handoff.branch === 'agent/voice-capture' && h1Box.handoff.commit === 'abc1234' && h1Box.handoff.who === 'Alice-Agent-1', 'handoff stores branch, commit and who');
    assert(typeof h1Box.handoff.at === 'string' && !Number.isNaN(Date.parse(h1Box.handoff.at)), 'handoff has a valid ISO at');
    assert(!('takenBy' in h1Box.handoff), 'a fresh handoff has no takenBy');
    const revH1 = h1.body.revision;

    const onDisk = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
    const diskBox = onDisk.boxes.find((b) => b.id === boxId);
    assert(diskBox.handoff && diskBox.handoff.note.done === note1.done && diskBox.handoff.commit === 'abc1234', 'handoff is saved in map.json');

    const snapName = fs.readdirSync(historyDir).find((f) => f.startsWith(`${revH1}-`));
    assert(!!snapName, `history snapshot file exists for revision ${revH1}`);
    const snap = JSON.parse(fs.readFileSync(path.join(historyDir, snapName), 'utf8'));
    assert(snap.boxes.find((b) => b.id === boxId).handoff.note.next === note1.next, 'history snapshot keeps the handoff note');

    console.log('4. a new claim keeps the note and records takenBy');
    const claim2 = await post(base, { op: 'claim', id: boxId, who: 'Bob-Agent-1' }, 'Bob');
    const claim2Box = claim2.body.boxes.find((b) => b.id === boxId);
    assert(claim2Box.owner === 'Bob-Agent-1' && claim2Box.by === 'Bob' && claim2Box.status === 'building', 'another agent claims a box that has a handoff note');
    assert(claim2Box.handoff.takenBy === 'Bob' && claim2Box.handoff.note.done === note1.done && claim2Box.handoff.branch === 'agent/voice-capture', 'claim keeps the handoff note and sets takenBy to the claimer');

    console.log('5. handoff and takenBy survive a server restart');
    await stopServer(first.child);
    const second = await startServer(mapFile);
    base = second.base;
    const afterRestart = await getMap(base);
    const rsBox = afterRestart.boxes.find((b) => b.id === boxId);
    assert(!!rsBox && rsBox.owner === 'Bob-Agent-1', 'claim state survives restart');
    assert(rsBox.handoff && rsBox.handoff.note.next === note1.next && rsBox.handoff.branch === 'agent/voice-capture' && rsBox.handoff.takenBy === 'Bob', 'handoff note and takenBy survive a restart');

    console.log('6. a new handoff replaces the note and clears takenBy');
    const note2 = { done: 'Quiz brain wired to saved answers.', next: 'Add the scoring view.', gotchas: 'Questions are cached per session.' };
    const h2 = await post(base, { op: 'handoff', id: boxId, who: 'Bob-Agent-1', note: note2, branch: 'agent/quiz-brain', commit: 'def5678' }, 'Bob');
    const h2Box = h2.body.boxes.find((b) => b.id === boxId);
    assert(h2.status === 200 && h2Box.owner === '' && h2Box.status === 'ghost' && !('by' in h2Box), 'second handoff releases the box again');
    assert(h2Box.handoff.note.done === note2.done && h2Box.handoff.branch === 'agent/quiz-brain' && h2Box.handoff.commit === 'def5678', 'second handoff replaces the note and branch');
    assert(!('takenBy' in h2Box.handoff), 'a new handoff clears takenBy');
    const revH2 = h2.body.revision;

    const edited = await post(base, { op: 'edit', id: boxId, title: 'Quiz brain v2', who: 'Bob-Agent-1' }, 'Bob');
    assert(edited.status === 200 && edited.body.boxes.find((b) => b.id === boxId).handoff.note.next === note2.next, 'editing the box keeps its handoff note');

    console.log('7. restore brings back the older handoff note from history');
    const restored = await post(base, { op: 'restore', revision: revH1, who: 'Carol' }, 'Carol');
    assert(restored.status === 200, 'restore to the first-handoff revision returns 200');
    const rBox = restored.body.boxes.find((b) => b.id === boxId);
    assert(rBox.owner === '' && rBox.handoff && rBox.handoff.note.done === note1.done && rBox.handoff.branch === 'agent/voice-capture' && !('takenBy' in rBox.handoff), 'restore brings back the handoff note from that snapshot');
    assert(restored.body.revision > revH2, 'restore writes a new revision');
    const afterRestoreMap = await getMap(base);
    assert(afterRestoreMap.boxes.find((b) => b.id === boxId).handoff.note.next === note1.next, 'GET /api/map serves the restored handoff note');

    console.log('8. handoffclear removes the note');
    const cleared = await post(base, { op: 'handoffclear', id: boxId, who: 'Carol' }, 'Carol');
    assert(cleared.status === 200 && !('handoff' in cleared.body.boxes.find((b) => b.id === boxId)), 'handoffclear removes the note');
    const diskCleared = JSON.parse(fs.readFileSync(mapFile, 'utf8')).boxes.find((b) => b.id === boxId);
    assert(!('handoff' in diskCleared), 'cleared handoff is removed from map.json');
    const afterClear = await getMap(base);
    assert(!('handoff' in afterClear.boxes.find((b) => b.id === boxId)), 'GET /api/map no longer shows the cleared handoff');

    console.log('9. fuel placeholder stub appears on /api/people');
    const peopleRes = await call(base, 'GET', '/api/people', undefined, 'Alice');
    assert(peopleRes.status === 200 && Array.isArray(peopleRes.body.people) && peopleRes.body.people.length >= 1, 'GET /api/people returns the roster');
    assert(peopleRes.body.people.every((p) => 'fuel' in p), 'every person row has a fuel key');
    assert(peopleRes.body.people.every((p) => p.fuel === null), 'every person row has fuel: null as the placeholder stub');
    const aliceRow = peopleRes.body.people.find((p) => p.name === 'Alice');
    assert(!!aliceRow && aliceRow.fuel === null, 'a known person row carries fuel: null');

    console.log(`\nPASS: ${checks} handoff-store + fuel-placeholder checks passed.`);
  } finally {
    for (const c of children) {
      if (c.exitCode === null) await stopServer(c);
    }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
