// Plain-node check for stale claims: quiet flag, keep, sweeper and auto-release.
// Uses seconds-scale clocks via env: QUIET=1.5 s, RELEASE=3 s, sweep every 100 ms.
// Run with: node scripts/test_claims.js
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');

const QUIET_MIN = 0.025; // 1.5 s
const RELEASE_MIN = 0.05; // 3 s
const QUIET_MS = QUIET_MIN * 60000;
const RELEASE_MS = RELEASE_MIN * 60000;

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
const streams = [];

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
      HOS_SWEEP_MS: '100',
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

async function call(base, method, pathname, body) {
  const headers = { 'x-hos': '1' };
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

const post = (base, body) => call(base, 'POST', '/api/op', body);
const getMap = async (base) => (await call(base, 'GET', '/api/map')).body;
const getHistory = async (base) => (await call(base, 'GET', '/api/history')).body;
const boxOf = (map, id) => map.boxes.find((b) => b.id === id);

async function waitForMap(base, pred, ms = 6000) {
  const start = Date.now();
  let last = null;
  while (Date.now() - start < ms) {
    last = await getMap(base);
    if (pred(last)) return last;
    await sleep(60);
  }
  throw new Error(`timed out waiting for map condition; last revision ${last && last.revision}`);
}

async function openStream(base) {
  const ac = new AbortController();
  const res = await fetch(`${base}/api/stream?key=1&name=You`, {
    signal: ac.signal,
    headers: { accept: 'text/event-stream' },
  });
  if (res.status !== 200) throw new Error(`stream failed with ${res.status}`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const client = { events: [], waiters: [], closed: false };
  const dispatch = (entry) => {
    const i = client.waiters.findIndex((w) => w.pred(entry));
    if (i >= 0) client.waiters.splice(i, 1)[0].resolve(entry);
    else client.events.push(entry);
  };
  (async () => {
    let buf = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const frame = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          let event = 'message';
          const data = [];
          for (const line of frame.split(/\r?\n/)) {
            if (!line || line.startsWith(':')) continue;
            const at = line.indexOf(':');
            const field = at < 0 ? line : line.slice(0, at);
            let val = at < 0 ? '' : line.slice(at + 1);
            if (val.startsWith(' ')) val = val.slice(1);
            if (field === 'event') event = val;
            else if (field === 'data') data.push(val);
          }
          if (event === 'map') {
            try { dispatch(JSON.parse(data.join('\n'))); } catch {}
          }
        }
      }
    } catch {}
    client.closed = true;
  })();
  client.waitFor = (pred, ms = 5000) => {
    const i = client.events.findIndex(pred);
    if (i >= 0) return Promise.resolve(client.events.splice(i, 1)[0]);
    return new Promise((resolve, reject) => {
      const w = { pred, resolve };
      w.timer = setTimeout(() => {
        const k = client.waiters.indexOf(w);
        if (k >= 0) client.waiters.splice(k, 1);
        reject(new Error(`timed out after ${ms} ms waiting for stream map event`));
      }, ms);
      client.waiters.push(w);
    });
  };
  client.close = () => { try { ac.abort(); } catch {} };
  streams.push(client);
  return client;
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-claims-'));
  let child = null;

  try {
    console.log('1. claim sets lastSignal; quiet flag at threshold; keep resets clock');
    const mapFile = path.join(tmp, 'map.json');
    const first = await startServer(mapFile);
    child = first.child;
    const base = first.base;
    const stream = await openStream(base);
    await stream.waitFor((m) => m.revision === 0);

    const added = await post(base, { op: 'add', title: 'Waveform', x: 40, y: 40 });
    const boxId = added.body.boxes[0].id;
    await post(base, { op: 'open' });
    const claimed = await post(base, { op: 'claim', id: boxId, who: 'Wave' });
    assert(claimed.status === 200, 'claim returns 200');
    const cbox = boxOf(claimed.body, boxId);
    assert(typeof cbox.lastSignal === 'string' && !Number.isNaN(Date.parse(cbox.lastSignal)), 'claim sets box.lastSignal to an ISO time');
    assert(!cbox.quiet && cbox.releaseAt === undefined, 'a fresh claim is not quiet and has no releaseAt');
    const signal1 = Date.parse(cbox.lastSignal);

    // Quiet threshold: after 1.5 s silent (plus sweep) the box is flagged quiet.
    const quietMap = await waitForMap(base, (m) => boxOf(m, boxId)?.quiet === true, QUIET_MS + 2500);
    const qbox = boxOf(quietMap, boxId);
    assert(qbox.quiet === true, 'box is flagged quiet after the quiet threshold');
    assert(typeof qbox.releaseAt === 'string' && !Number.isNaN(Date.parse(qbox.releaseAt)), 'quiet box has a planned releaseAt ISO time');
    const expectedRelease = signal1 + RELEASE_MS;
    assert(Math.abs(Date.parse(qbox.releaseAt) - expectedRelease) < 250, 'releaseAt is lastSignal + release window');

    // A flag (need) from the work is a signal: clears quiet and resets lastSignal.
    const flagged = await post(base, { op: 'flag', id: boxId, who: 'Wave', text: 'Blocked on the mic API' });
    assert(flagged.status === 200, 'flag on a claimed box returns 200');
    const fbox = boxOf(flagged.body, boxId);
    assert(fbox.quiet === undefined || fbox.quiet === false, 'flag clears the quiet marker');
    assert(fbox.releaseAt === undefined, 'flag clears releaseAt');
    assert(typeof fbox.lastSignal === 'string' && Date.parse(fbox.lastSignal) >= signal1, 'flag refreshes lastSignal');
    const signal2 = Date.parse(fbox.lastSignal);
    assert(!Number.isNaN(signal2) && signal2 >= signal1, 'signal2 is at or after signal1');

    // Quiet again, then keep ("Still working") clears quiet and restarts the release clock.
    await waitForMap(base, (m) => boxOf(m, boxId)?.quiet === true, QUIET_MS + 2500);
    const kept = await post(base, { op: 'keep', id: boxId });
    assert(kept.status === 200, 'keep returns 200');
    const kbox = boxOf(kept.body, boxId);
    assert(kbox.quiet === undefined || kbox.quiet === false, 'keep clears quiet');
    assert(kbox.releaseAt === undefined, 'keep clears releaseAt');
    assert(kbox.owner === 'Wave', 'keep does not release the claim');
    assert(typeof kbox.lastSignal === 'string' && Date.parse(kbox.lastSignal) >= signal2, 'keep refreshes lastSignal');
    const signal3 = Date.parse(kbox.lastSignal);

    // Stay silent past the old release deadline but before the new one: still claimed.
    const untilOldDeadline = expectedRelease - Date.now() + 150;
    if (untilOldDeadline > 0) await sleep(untilOldDeadline);
    const mid = await getMap(base);
    assert(boxOf(mid, boxId).owner === 'Wave', 'keep prevented release at the old deadline');

    // Validating keep without id.
    const badKeep = await post(base, { op: 'keep' });
    assert(badKeep.status === 400, 'keep without id returns 400');

    // Wait for the new release deadline: sweeper releases, adds a need, history credits system.
    const releasedMap = await waitForMap(base, (m) => boxOf(m, boxId)?.owner === '', RELEASE_MS + 2500);
    const rbox = boxOf(releasedMap, boxId);
    assert(rbox.owner === '' && rbox.status === 'ghost', 'at the release threshold the box is released to ghost');
    assert(rbox.by === undefined, 'released box drops by');
    assert(!rbox.quiet && rbox.releaseAt === undefined, 'released box clears quiet and releaseAt');
    const relNeed = releasedMap.needs.find((n) => String(n.text).startsWith('released:') && String(n.text).includes('Waveform'));
    assert(!!relNeed, 'release adds a need-style note mentioning the box');
    assert(relNeed.from === 'system' && String(relNeed.text).includes(`${RELEASE_MIN} minutes silent`), 'release note is from system and names the silent window');

    const history = await getHistory(base);
    assert(history[0] && history[0].who === 'system', 'history credits the release revision to system');
    assert(history[0].revision === releasedMap.revision, 'history newest revision matches the released map');

    const pushed = await stream.waitFor(
      (m) => boxOf(m, boxId)?.owner === '' && m.needs.some((n) => String(n.text).startsWith('released:')),
      3000,
    );
    assert(pushed.revision === releasedMap.revision, 'stream receives the sweeper release as a live push');

    // A signal after release does not bring the claim back or keep lastSignal noise.
    const afterRelease = await post(base, { op: 'report', id: boxId, who: 'Wave', text: 'late' });
    assert(afterRelease.status === 200, 'report on released box still returns 200');
    assert(boxOf(afterRelease.body, boxId).owner === '', 'a report on an unclaimed box does not reclaim it');
    stream.close();
    await stopServer(child);
    child = null;

    console.log('2. old claims without lastSignal use claimedAt; unclaimed boxes drop stale quiet state');
    const oldMapFile = path.join(tmp, 'old', 'map.json');
    const now = Date.now();
    const oldClaimAt = new Date(now - 200).toISOString();
    const oldLongAgo = new Date(now - 10 * 60000).toISOString();
    const seed = {
      revision: 5,
      idea: '',
      open: true,
      links: [],
      slice: [],
      needs: [],
      boxes: [
        { id: 'recent', parent: null, title: 'Recent claim', note: '', x: 0, y: 0, status: 'building', owner: 'Wave', claimedAt: oldClaimAt },
        { id: 'stale', parent: null, title: 'Stale claim', note: '', x: 100, y: 0, status: 'building', owner: 'Priya', claimedAt: oldLongAgo },
        { id: 'ghosty', parent: null, title: 'Free box', note: '', x: 200, y: 0, status: 'ghost', owner: '', quiet: true, releaseAt: new Date(now + 60000).toISOString() },
      ],
    };
    fs.mkdirSync(path.dirname(oldMapFile), { recursive: true });
    fs.writeFileSync(oldMapFile, JSON.stringify(seed, null, 2), 'utf8');
    const second = await startServer(oldMapFile);
    child = second.child;
    const base2 = second.base;

    const swept = await waitForMap(base2, (m) => m.revision > 5 && boxOf(m, 'stale')?.owner === '', 4000);
    const recent = boxOf(swept, 'recent');
    assert(recent.lastSignal === oldClaimAt, 'old claim without lastSignal gets lastSignal = claimedAt');
    assert(!recent.quiet && recent.releaseAt === undefined, 'recent old claim stays active until its threshold');
    const stale = boxOf(swept, 'stale');
    assert(stale.owner === '' && stale.status === 'ghost', 'old silent claim is released by the sweeper');
    assert(!stale.quiet && stale.releaseAt === undefined, 'released old claim clears quiet and releaseAt');
    assert(swept.needs.some((n) => String(n.text).includes('released: Stale claim')), 'old silent claim release adds a need note');
    const ghosty = boxOf(swept, 'ghosty');
    assert(!ghosty.quiet && ghosty.releaseAt === undefined, 'unclaimed box never keeps quiet or releaseAt');
    const history2 = await getHistory(base2);
    assert(history2[0].revision === swept.revision && history2[0].who === 'system', 'sweeper history entry for old data credits system');

    console.log(`\nPASS: ${checks} stale-claim checks passed.`);
  } finally {
    for (const s of streams) s.close();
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
