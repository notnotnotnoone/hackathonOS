// Plain-node check for live push: SSE stream, ordering, cleanup, bad file safety.
// Run with: node scripts/test_live.js
'use strict';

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
const streams = [];

async function startServer({ port, mapFile, keysFile }) {
  const logs = [];
  const child = spawn(process.execPath, [SERVER, '--share'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOS_MAP: mapFile, HOS_KEYS: keysFile },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  child.stdout.on('data', (d) => logs.push(d.toString()));
  child.stderr.on('data', (d) => logs.push(d.toString()));
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error(`server exited early:\n${logs.join('')}`);
    if (logs.join('').includes(`HackathonOS: http://localhost:${port}`) && fs.existsSync(keysFile)) {
      return { base: `http://127.0.0.1:${port}`, child, logs };
    }
    await new Promise((r) => setTimeout(r, 50));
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

async function call(base, method, pathname, { key, name, body } = {}) {
  const headers = {};
  if (key) headers['x-hos'] = key;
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

async function openStream(base, key, name) {
  const ac = new AbortController();
  const params = new URLSearchParams();
  if (key !== undefined) params.set('key', key);
  if (name !== undefined) params.set('name', name);
  const query = params.toString();
  const url = `${base}/api/stream${query ? `?${query}` : ''}`;
  const res = await fetch(url, { signal: ac.signal, headers: { accept: 'text/event-stream' } });
  if (res.status !== 200) {
    let body = null;
    try { body = await res.json(); } catch {}
    return { status: res.status, body, contentType: res.headers.get('content-type'), close() { try { ac.abort(); } catch {} } };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const client = {
    status: res.status,
    contentType: res.headers.get('content-type'),
    events: [],
    all: [],
    waiters: [],
    closed: false,
    seq: 0,
  };

  const dispatch = (entry) => {
    client.all.push(entry);
    const i = client.waiters.findIndex((w) => w.pred(entry.map));
    if (i >= 0) {
      const w = client.waiters.splice(i, 1)[0];
      clearTimeout(w.timer);
      w.resolve(entry);
    } else {
      client.events.push(entry);
    }
  };

  const parseFrame = (frame) => {
    let event = 'message';
    const data = [];
    for (const line of frame.split(/\r?\n/)) {
      if (!line || line.startsWith(':')) continue;
      const idx = line.indexOf(':');
      const field = idx < 0 ? line : line.slice(0, idx);
      let value = idx < 0 ? '' : line.slice(idx + 1);
      if (value.startsWith(' ')) value = value.slice(1);
      if (field === 'event') event = value;
      else if (field === 'data') data.push(value);
    }
    if (event === 'map') {
      try { dispatch({ map: JSON.parse(data.join('\n')), at: Date.now(), seq: ++client.seq }); } catch {}
    }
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
          parseFrame(frame);
        }
      }
    } catch (e) {
      if (e.name !== 'AbortError') client.error = e;
    }
    client.closed = true;
  })();

  client.waitFor = (pred, ms = 3000) => {
    const i = client.events.findIndex((e) => pred(e.map));
    if (i >= 0) return Promise.resolve(client.events.splice(i, 1)[0]);
    return new Promise((resolve, reject) => {
      const w = { pred, resolve, reject };
      w.timer = setTimeout(() => {
        const k = client.waiters.indexOf(w);
        if (k >= 0) client.waiters.splice(k, 1);
        reject(new Error(`timed out after ${ms} ms waiting for a stream map event`));
      }, ms);
      client.waiters.push(w);
    });
  };
  client.close = () => { try { ac.abort(); } catch {} };
  streams.push(client);
  return client;
}

async function waitForStreamCount(base, key, want, ms = 3000) {
  const start = Date.now();
  let last = -1;
  while (Date.now() - start < ms) {
    const r = await call(base, 'GET', '/api/me', { key, name: 'Alice' });
    if (r.status === 200 && typeof r.body.streams === 'number') {
      last = r.body.streams;
      if (last === want) return last;
    }
    await new Promise((r2) => setTimeout(r2, 40));
  }
  return last;
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-live-'));
  const mapFile = path.join(tmp, 'map.json');
  const keysFile = path.join(tmp, 'keys.json');
  let srv = null;
  let child = null;

  try {
    const port = await freePort();
    srv = await startServer({ port, mapFile, keysFile });
    child = srv.child;
    const { base } = srv;
    const keys = JSON.parse(fs.readFileSync(keysFile, 'utf8'));
    const key = keys.team;
    const post = (person, body) => call(base, 'POST', '/api/op', { key, name: person, body });
    const getMap = async () => (await call(base, 'GET', '/api/map', { key, name: 'Alice' })).body;

    console.log('1. stream sends the full map on connect; bad key is 401; bad key check on stream');
    const a = await openStream(base, key, 'Alice');
    const b = await openStream(base, key, 'Bob');
    assert(a.status === 200 && b.status === 200, 'two stream clients connect with 200');
    assert(/text\/event-stream/.test(a.contentType || ''), 'stream content-type is text/event-stream');
    const initA = await a.waitFor((m) => m.revision === 0);
    const initB = await b.waitFor((m) => m.revision === 0);
    assert(Array.isArray(initA.map.boxes) && initA.map.revision === 0, 'client A receives the full map (revision 0) on connect');
    assert(Array.isArray(initB.map.boxes) && initB.map.revision === 0, 'client B receives the full map (revision 0) on connect');
    assert((await call(base, 'GET', '/api/me', { key, name: 'Alice' })).body.streams === 2, '/api/me reports 2 open streams');

    const badKeyStream = await openStream(base, 'deadbeef');
    assert(badKeyStream.status === 401 && badKeyStream.body && badKeyStream.body.error === 'bad key', 'stream with wrong key is 401 {error:"bad key"}');
    const noKeyStream = await openStream(base, undefined);
    assert(noKeyStream.status === 401 && noKeyStream.body && noKeyStream.body.error === 'bad key', 'stream with no key is 401 {error:"bad key"}');

    console.log('2. op posted by a third client reaches both streams fast');
    const t0 = Date.now();
    const op = await post('Alice', { op: 'add', parent: null, title: 'Latency box', x: 40, y: 40 });
    assert(op.status === 200 && op.body.revision === 1, 'Alice op saved as revision 1');
    const [gotA, gotB] = await Promise.all([
      a.waitFor((m) => m.revision === 1, 2000),
      b.waitFor((m) => m.revision === 1, 2000),
    ]);
    const msA = gotA.at - t0;
    const msB = gotB.at - t0;
    console.log(`  measured push latency: client A ${msA} ms, client B ${msB} ms (limit 300 ms)`);
    assert(msA < 300 && msB < 300, `both clients receive the new revision in under 300 ms (${msA} ms, ${msB} ms)`);
    assert(gotA.map.boxes.some((x) => x.title === 'Latency box'), 'client A receives the new box content');
    assert(gotB.map.boxes.some((x) => x.title === 'Latency box'), 'client B receives the new box content');

    console.log('3. history of 20 rapid ops arrives in order');
    const rapid = await Promise.all(
      Array.from({ length: 20 }, (_, i) => post('Alice', { op: 'add', parent: null, title: `Rapid ${i}`, x: 40 + i * 10, y: 0 })),
    );
    assert(rapid.every((r) => r.status === 200), 'all 20 rapid ops return 200');
    const rapidRevs = rapid.map((r) => r.body.revision).sort((x, y) => x - y);
    assert(rapidRevs.length === 20 && rapidRevs.every((v, i) => v === i + 2), 'rapid ops got revisions 2..21');
    await Promise.all([
      a.waitFor((m) => m.revision === 21, 3000),
      b.waitFor((m) => m.revision === 21, 3000),
    ]);
    const seqA = a.all.filter((e) => e.map.revision >= 2 && e.map.revision <= 21).map((e) => e.map.revision);
    const seqB = b.all.filter((e) => e.map.revision >= 2 && e.map.revision <= 21).map((e) => e.map.revision);
    assert(seqA.length === 20 && seqA.every((v, i) => v === i + 2), 'client A receives the 20 rapid ops in order 2..21');
    assert(seqB.length === 20 && seqB.every((v, i) => v === i + 2), 'client B receives the 20 rapid ops in order 2..21');
    const history = (await call(base, 'GET', '/api/history', { key })).body;
    const histRevs = history.slice(0, 20).map((h) => h.revision);
    assert(histRevs.every((v, i) => v === 21 - i), 'history lists the 20 rapid ops newest first in order 21..2');

    console.log('4. a dropped client is cleaned up');
    const c = await openStream(base, key, 'Alice');
    await c.waitFor((m) => m.revision === 21, 2000);
    assert((await call(base, 'GET', '/api/me', { key, name: 'Alice' })).body.streams === 3, 'opening a third stream makes 3');
    c.close();
    const afterDrop = await waitForStreamCount(base, key, 2);
    assert(afterDrop === 2, `dropping a client lowers the stream count back to 2 (got ${afterDrop})`);

    console.log('5. stream survives a broken map.json and pushes again after the fix');
    const lastGood = await getMap();
    const lastRev = lastGood.revision;
    assert(lastRev === 21, 'last good revision is 21 before breaking the file');
    fs.writeFileSync(mapFile, '{ this is definitely not valid json', 'utf8');
    const brokenRead = await call(base, 'GET', '/api/map', { key });
    assert(brokenRead.status === 200 && brokenRead.body.revision === lastRev, 'GET /api/map stays 200 with last good revision while broken');
    assert(brokenRead.body.needs.some((n) => String(n.text).includes('map.json was broken')), 'broken-file notice appears in needs');
    const noticeEv = await a.waitFor(
      (m) => Array.isArray(m.needs) && m.needs.some((n) => String(n.text).includes('map.json was broken')),
      2000,
    );
    assert(noticeEv.map.revision === lastRev, 'stream pushes the broken-file notice with the last good map');
    assert(!a.closed && !b.closed, 'stream connections stay open while map.json is broken');

    fs.writeFileSync(mapFile, JSON.stringify({ ...lastGood, idea: 'Fixed by hand', needs: [] }, null, 2), 'utf8');
    const fixedRead = await call(base, 'GET', '/api/map', { key });
    assert(fixedRead.status === 200 && fixedRead.body.idea === 'Fixed by hand', 'fixed map.json is adopted again');
    const fixedEv = await a.waitFor((m) => m.idea === 'Fixed by hand', 2000);
    assert(fixedEv.map.revision === lastRev, 'stream pushes the fixed map even without a new revision');

    const afterFix = await post('Alice', { op: 'idea', text: 'After fix' });
    assert(afterFix.status === 200 && afterFix.body.revision === lastRev + 1, 'new op after fix saves revision 22');
    const [fixA, fixB] = await Promise.all([
      a.waitFor((m) => m.revision === lastRev + 1, 2000),
      b.waitFor((m) => m.revision === lastRev + 1, 2000),
    ]);
    assert(fixA.map.idea === 'After fix' && fixB.map.idea === 'After fix', 'both streams still push after the map is fixed');

    console.log('6. closing remaining streams reports zero');
    a.close();
    b.close();
    const zero = await waitForStreamCount(base, key, 0);
    assert(zero === 0, `stream count returns to 0 after closing (got ${zero})`);
    const finalMe = await call(base, 'GET', '/api/me', { key });
    assert(finalMe.status === 200 && finalMe.body.streams === 0, '/api/me still answers and reports 0 streams');

    console.log(`\nPASS: ${checks} live-push checks passed.`);
  } finally {
    for (const s of streams) s.close();
    if (child && child.exitCode === null) await stopServer(child);
    for (const c of children) if (c.exitCode === null) await stopServer(c);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
