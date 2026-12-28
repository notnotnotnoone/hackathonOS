// Plain-node check for the live activity feed (roadmap task kill-feed): no dependencies.
// 1. tools/feed.js unit checks: missing/empty/corrupt file, order, limits, append, eventForOp no-ops.
// 2. A started server records every hos command type in events.jsonl, newest first with the right box id.
// 3. An event appended through an op or straight to events.jsonl reaches GET /api/stream in under 1000 ms.
// 4. The stale-claims sweeper adds quiet and freed events.
// 5. Restart keeps the tail; GET /api/feed is bounded to 50 by default and 100 at most; auth like other endpoints.
// 6. Static wiring: right-hand column, Activity label, pure helpers, fake demo feeds, playground.
// Run with: node scripts/test_kill_feed.js
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');
const HOS = path.join(ROOT, 'tools', 'hos.js');
const feed = require(path.join(ROOT, 'tools', 'feed.js'));

let checks = 0;
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
  checks += 1;
  console.log(`  ok - ${msg}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readFile = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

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

async function startServer(mapFile, extraEnv = {}) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const logs = [];
  const child = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOS_MAP: mapFile, ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  child.stdout.on('data', (d) => logs.push(d.toString()));
  child.stderr.on('data', (d) => logs.push(d.toString()));
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error(`server exited early:\n${logs.join('')}`);
    try {
      const r = await fetch(`${base}/api/feed`, { headers: { 'x-hos': '1' } });
      if (r.ok) return { base, child, logs, port };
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

async function call(base, method, pathname, body, name, key = '1') {
  const headers = {};
  if (key !== null) headers['x-hos'] = key;
  if (name) headers['x-hos-name'] = name;
  const init = { method, headers };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const res = await fetch(base + pathname, init);
  let json = null;
  try {
    json = await res.json();
  } catch {}
  return { status: res.status, body: json };
}

const post = (base, body, name) => call(base, 'POST', '/api/op', body, name);
const getFeed = async (base, query = '') => (await call(base, 'GET', `/api/feed${query}`)).body;

function runHos(base, home, args, opts = {}) {
  return new Promise((resolve) => {
    const who = opts.who || 'Alice';
    const agent = opts.agent || `${who}-Claude-1`;
    const child = spawn(process.execPath, [HOS, ...args], {
      cwd: opts.cwd || ROOT,
      env: {
        ...process.env,
        HOME: home,
        USERPROFILE: home,
        HOS_URL: base,
        HOS_KEY: '1',
        HOS_WHO: who,
        HOS_AGENT: agent,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d.toString()));
    child.stderr.on('data', (d) => (err += d.toString()));
    child.on('exit', (code) => resolve({ code, out: out.trim(), err: err.trim() }));
  });
}

/** Read /api/stream frames over raw HTTP so we can time exactly when a feed frame arrives. */
function openStream(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        resolve({ status: res.statusCode, frames: [], close: () => req.destroy() });
        return;
      }
      res.setEncoding('utf8');
      let buf = '';
      const frames = [];
      const waiters = [];
      const deliver = (item) => {
        frames.push(item);
        for (const w of [...waiters]) {
          if (w.pred(item)) {
            waiters.splice(waiters.indexOf(w), 1);
            w.resolve(item);
          }
        }
      };
      res.on('data', (chunk) => {
        buf += chunk;
        let idx;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const frame = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const ev = /^event: (.+)$/m.exec(frame);
          const dataLine = /^data: (.+)$/m.exec(frame);
          if (!ev || !dataLine) continue;
          let data = null;
          try {
            data = JSON.parse(dataLine[1]);
          } catch {}
          deliver({ event: ev[1].trim(), data, at: Date.now() });
        }
      });
      const api = {
        status: 200,
        frames,
        waitFor(pred, ms = 3000) {
          const existing = frames.find(pred);
          if (existing) return Promise.resolve(existing);
          return new Promise((resolveWait) => {
            const w = { pred, resolve: resolveWait };
            waiters.push(w);
            setTimeout(() => {
              const i = waiters.indexOf(w);
              if (i >= 0) waiters.splice(i, 1);
              resolveWait(null);
            }, ms);
          });
        },
        close() {
          try {
            req.destroy();
          } catch {}
          try {
            res.destroy();
          } catch {}
        },
      };
      resolve(api);
    });
    req.on('error', reject);
  });
}

// =====================================================================================
// A. tools/feed.js unit checks
// =====================================================================================
async function sectionUnit(tmp) {
  console.log('A. tools/feed.js unit checks');
  const dir = path.join(tmp, 'unit');
  const file = path.join(dir, 'events.jsonl');

  assert(JSON.stringify(feed.readTail(file)) === '[]', 'missing events.jsonl reads as an empty list');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, '');
  assert(JSON.stringify(feed.readTail(file)) === '[]', 'empty events.jsonl reads as an empty list');
  fs.writeFileSync(file, '\n\n   \nnot json\n{"kind":""}\n[1,2]\n');
  assert(JSON.stringify(feed.readTail(file)) === '[]', 'blank, corrupt and kindless lines are skipped');

  const t0 = Date.parse('2026-12-20T10:00:00.000Z');
  const line = (i, extra = {}) =>
    JSON.stringify({ id: `e${i}`, at: new Date(t0 + i * 1000).toISOString(), who: 'Ann', kind: 'claim', box: 'b1', boxTitle: 'Box', ...extra });
  fs.writeFileSync(file, [line(1), line(2), 'garbage', '', line(3)].join('\n') + '\n');
  const head = feed.readTail(file);
  assert(head.length === 3, 'three valid events survive one corrupt line');
  assert(head.map((e) => e.id).join(',') === 'e3,e2,e1', 'readTail returns newest first');
  assert(head[0].box === 'b1' && head[0].who === 'Ann' && head[0].kind === 'claim', 'events keep who, kind and box id');

  const big = path.join(dir, 'big.jsonl');
  const rows = [];
  for (let i = 1; i <= 130; i++) rows.push(line(i, { id: `bulk${i}`, kind: i % 2 ? 'update' : 'report' }));
  fs.writeFileSync(big, rows.join('\n') + '\n');
  const dflt = feed.readTail(big);
  assert(dflt.length === 50 && dflt[0].id === 'bulk130' && dflt[49].id === 'bulk81', 'default tail is the newest 50');
  const full = feed.readTail(big, 100);
  assert(full.length === 100 && full[0].id === 'bulk130' && full[99].id === 'bulk31', 'limit 100 returns the newest 100');
  assert(feed.readTail(big, 500).length === 100, 'limit is clamped to 100');
  assert(feed.readTail(big, 0).length === 50 && feed.readTail(big, 'nope').length === 50, 'bad limit falls back to 50');
  assert(feed.clampLimit(100) === 100 && feed.clampLimit(101) === 100 && feed.clampLimit(1) === 1, 'clampLimit bounds to 1..100');

  const noNewline = path.join(dir, 'nonewline.jsonl');
  fs.writeFileSync(noNewline, line(1, { id: 'first' }));
  feed.appendEvent(noNewline, { id: 'second', kind: 'done', who: 'Bo', box: 'b1' });
  const appended = feed.readTail(noNewline);
  assert(appended.length === 2 && appended[0].id === 'second', 'appendEvent adds a newline before a line that lacked one');
  assert(appended[0].at && !Number.isNaN(Date.parse(appended[0].at)), 'appendEvent stamps a missing at');
  const fresh = feed.appendEvent(path.join(dir, 'nested', 'events.jsonl'), { kind: 'claim', who: 'Cy', box: 'b2' });
  assert(!!fresh && fresh.id.length >= 6, 'appendEvent creates the folder and an id');
  assert(feed.readTail(path.join(dir, 'nested', 'events.jsonl'))[0].who === 'Cy', 'appended event reads back');

  // eventForOp no-ops never make feed noise.
  const empty = { boxes: [{ id: 'b1', parent: null, title: 'One', note: '', x: 0, y: 0, status: 'ghost', owner: '' }], needs: [], pings: [] };
  const owned = { boxes: [{ ...empty.boxes[0], owner: 'Ann' }], needs: [], pings: [] };
  assert(feed.eventForOp({ op: 'claim', id: 'b1', who: 'Ann' }, { before: owned, after: owned, person: 'A', who: 'Ann' }) === null, 'a failed claim (already owned) makes no event');
  assert(feed.eventForOp({ op: 'release', id: 'b1' }, { before: empty, after: empty, person: 'A', who: '' }) === null, 'releasing an unclaimed box makes no event');
  assert(feed.eventForOp({ op: 'resolve', id: 'missing' }, { before: empty, after: empty, person: 'A', who: '' }) === null, 'resolving a missing need makes no event');
  assert(feed.eventForOp({ op: 'pingdone', id: 'missing' }, { before: empty, after: empty, person: 'A', who: '' }) === null, 'clearing a missing ping makes no event');
  assert(feed.eventForOp({ op: 'edit', id: 'b1', x: 5 }, { before: empty, after: empty, person: 'A', who: '' }) === null, 'a moved box (edit) makes no event');
  assert(feed.eventForOp({ op: 'snapshot', snap: {} }, { before: empty, after: empty, person: 'A', who: '' }) === null, 'a laptop snapshot makes no event');
  const claim = feed.eventForOp({ op: 'claim', id: 'b1', who: 'Ann-1' }, { before: empty, after: { ...empty, boxes: [{ ...empty.boxes[0], owner: 'Ann-1' }] }, person: 'Ann', who: 'Ann-1' });
  assert(claim && claim.kind === 'claim' && claim.box === 'b1' && claim.boxTitle === 'One' && claim.who === 'Ann-1' && claim.by === 'Ann', 'a successful claim makes a claim event with box id, title, actor and person');
}

// =====================================================================================
// B. Live server: every hos command type, right box ids, SSE under a second
// =====================================================================================
async function sectionCommands(tmp, home) {
  console.log('\nB. A live server records every hos event in order, linked to the right box');
  const mapFile = path.join(tmp, 'data', 'map.json');
  const eventsFile = path.join(tmp, 'data', 'events.jsonl');
  fs.mkdirSync(path.dirname(mapFile), { recursive: true });
  const srv = await startServer(mapFile);
  const base = srv.base;

  const addVoice = await post(base, { op: 'add', title: 'Voice', x: 40, y: 40 }, 'Alice');
  const voiceId = addVoice.body.boxes[0].id;
  const addWave = await post(base, { op: 'add', parent: voiceId, title: 'Waveform', x: 40, y: 200 }, 'Alice');
  const waveId = addWave.body.boxes.find((b) => b.title === 'Waveform').id;
  const addRecipes = await post(base, { op: 'add', title: 'Recipes', x: 320, y: 40 }, 'Alice');
  const recipesId = addRecipes.body.boxes.find((b) => b.title === 'Recipes').id;
  await post(base, { op: 'open', who: 'Alice-Claude-1' }, 'Alice');
  assert((await getFeed(base)).events.length === 0, 'adding boxes and opening the map adds no feed events');

  const latest = async (label) => {
    const ev = (await getFeed(base, '?limit=1')).events[0];
    if (!ev) throw new Error(`no feed event after ${label}`);
    return ev;
  };
  const hos = async (args, opts) => {
    const r = await runHos(base, home, args, opts);
    if (r.code !== 0) throw new Error(`hos ${args.join(' ')} failed (${r.code}): ${r.err || r.out}`);
    return r;
  };

  // claim
  await hos(['claim', 'voice/waveform']);
  let ev = await latest('claim');
  assert(ev.kind === 'claim' && ev.box === waveId && ev.boxTitle === 'Waveform' && ev.boxPath === 'voice/waveform', 'hos claim -> claim event linked to the Waveform box id');
  assert(ev.who === 'Alice-Claude-1' && ev.by === 'Alice', 'claim event names the agent and the person');
  // report
  await hos(['report', 'voice/waveform', 'Recorded a first pass']);
  ev = await latest('report');
  assert(ev.kind === 'report' && ev.box === waveId && ev.text === 'Recorded a first pass', 'hos report -> report event with text on the same box');
  // update
  await hos(['update', 'voice/waveform', '--pct', '40', 'Buttons wired', 'Next: upload']);
  ev = await latest('update');
  assert(ev.kind === 'update' && ev.box === waveId && /40%/.test(ev.text) && /Buttons wired/.test(ev.text), 'hos update -> update event with percent and lines');
  // need
  await hos(['need', 'Need the upload endpoint', '--box', 'voice/waveform']);
  ev = await latest('need');
  assert(ev.kind === 'need' && ev.box === waveId && ev.text === 'Need the upload endpoint', 'hos need -> need event with text');
  // ping (Bob must be on the roster first)
  await call(base, 'GET', '/api/people', undefined, 'Bob');
  await hos(['ping', 'Bob', 'Check the waveform', '--box', 'voice/waveform'], { who: 'Alice', agent: 'Alice-Claude-1' });
  ev = await latest('ping');
  assert(ev.kind === 'ping' && ev.who === 'Alice' && ev.to === 'Bob' && ev.box === waveId && ev.text === 'Check the waveform', 'hos ping -> ping event with recipient, sender and box');
  // review fail / pass / hold
  await hos(['review', 'voice/waveform', 'fail', 'Missing upload']);
  ev = await latest('review fail');
  assert(ev.kind === 'review-fail' && ev.box === waveId && ev.text === 'Missing upload', 'hos review fail -> review-fail event');
  await hos(['review', 'voice/waveform', 'pass', 'Looks good']);
  ev = await latest('review pass');
  assert(ev.kind === 'review-pass' && ev.box === waveId, 'hos review pass -> review-pass event');
  await hos(['review', 'voice/waveform', 'hold', 'Touches the shared shape']);
  ev = await latest('review hold');
  assert(ev.kind === 'review-hold' && ev.box === waveId, 'hos review hold -> review-hold event');
  // approve
  await hos(['approve', 'voice/waveform']);
  ev = await latest('approve');
  assert(ev.kind === 'approved' && ev.box === waveId && ev.who === 'Alice-Claude-1' && ev.by === 'Alice', 'hos approve -> approved event');
  // done
  await hos(['done', 'voice/waveform']);
  ev = await latest('done');
  assert(ev.kind === 'done' && ev.box === waveId, 'hos done -> done event');
  // alias + files
  await hos(['alias', 'voice-wave', 'voice/waveform']);
  ev = await latest('alias');
  assert(ev.kind === 'alias' && ev.box === waveId && ev.text === 'voice-wave', 'hos alias -> alias event');
  await hos(['files', 'voice/waveform', 'src/audio/*.ts']);
  ev = await latest('files');
  assert(ev.kind === 'files' && ev.box === waveId && /src\/audio\/\*\.ts/.test(ev.text), 'hos files -> files event');
  // release (done freed the box, so claim it again first)
  await hos(['claim', 'voice/waveform']);
  await hos(['release', 'voice/waveform']);
  ev = await latest('release');
  assert(ev.kind === 'release' && ev.box === waveId, 'hos release -> release event');
  // map-import
  const draft = path.join(tmp, 'draft.json');
  fs.writeFileSync(draft, JSON.stringify({ boxes: [{ id: 'share', title: 'Share', parent: null }, { id: 'share-link', title: 'Share link', parent: 'share' }], links: [] }));
  await hos(['map-import', draft]);
  ev = await latest('map-import');
  assert(ev.kind === 'import' && !ev.box && ev.text === 'added 2 boxes' && ev.who === 'Alice-Claude-1', 'hos map-import -> import event with the added count and no box link');
  // pingdone
  const map1 = (await call(base, 'GET', '/api/map', undefined, 'Alice')).body;
  const ping = (map1.pings || []).find((p) => p.text === 'Check the waveform');
  assert(!!ping, 'the ping is on the map so pingdone can clear it');
  await hos(['pingdone', ping.id]);
  ev = await latest('pingdone');
  assert(ev.kind === 'pingdone' && ev.box === waveId && ev.text === 'to Bob', 'hos pingdone -> pingdone event linked to the ping box');
  // handoff (server op with the same request shape hos handoff sends)
  const handed = await post(base, { op: 'handoff', id: recipesId, who: 'Alice-Claude-1', note: { done: 'Cards done', next: 'Wire sync', gotchas: 'Keep ticks per item' }, branch: 'alice/recipes', commit: 'abc1234' }, 'Alice');
  assert(handed.status === 200, 'handoff op accepted');
  ev = await latest('handoff');
  assert(ev.kind === 'handoff' && ev.box === recipesId && ev.boxTitle === 'Recipes' && /alice\/recipes/.test(ev.text), 'handoff -> handoff event linked to the Recipes box id');
  // handoffclear
  const cleared = await post(base, { op: 'handoffclear', id: recipesId }, 'Alice');
  assert(cleared.status === 200, 'handoffclear op accepted');
  ev = await latest('handoffclear');
  assert(ev.kind === 'handoffclear' && ev.box === recipesId, 'handoffclear -> handoffclear event');
  // keep (Still working op) after claiming Recipes as Bob
  await post(base, { op: 'claim', id: recipesId, who: 'Bob-Gemini' }, 'Bob');
  ev = await latest('claim');
  assert(ev.kind === 'claim' && ev.box === recipesId && ev.who === 'Bob-Gemini' && ev.by === 'Bob', 'a claim by Bob links to Recipes');
  await sleep(15);
  await post(base, { op: 'keep', id: recipesId }, 'Bob');
  ev = await latest('keep');
  assert(ev.kind === 'keep' && ev.box === recipesId && ev.who === 'Bob-Gemini', 'keep (Still working) -> keep event');
  // resolve need -> cleaned up
  const map2 = (await call(base, 'GET', '/api/map', undefined, 'Alice')).body;
  const finishedNeed = map2.needs.find((n) => n.box === waveId && /^finished/.test(n.text));
  assert(!!finishedNeed, 'the done check-it need is on the map');
  await post(base, { op: 'resolve', id: finishedNeed.id, solid: false }, 'Alice');
  ev = await latest('resolve');
  assert(ev.kind === 'cleaned' && ev.box === waveId && /^finished/.test(ev.text) && ev.who === 'Alice', 'resolving a need -> cleaned up event linked to its box');
  // no-op ops do not add lines
  const beforeNoop = (await getFeed(base, '?limit=100')).events.length;
  await post(base, { op: 'approve', id: waveId }, 'Alice');
  await post(base, { op: 'release', id: recipesId }, 'Bob'); // real release, adds one
  const afterRelease = (await getFeed(base, '?limit=100')).events.length;
  assert(afterRelease === beforeNoop + 1, 'a no-op approve adds nothing and a real release adds one');
  await post(base, { op: 'release', id: recipesId }, 'Bob'); // no-op: already unclaimed
  assert((await getFeed(base, '?limit=100')).events.length === afterRelease, 'releasing an already free box adds no line');
  // read-only hos commands do not post events
  await hos(['where', 'src/app.ts']);
  await hos(['lists']);
  assert((await getFeed(base, '?limit=100')).events.length === afterRelease, 'read-only hos commands add no feed lines');

  const all = (await getFeed(base, '?limit=100')).events;
  const kinds = new Set(all.map((e) => e.kind));
  for (const kind of ['claim', 'report', 'update', 'need', 'ping', 'review-fail', 'review-pass', 'review-hold', 'approved', 'done', 'release', 'handoff', 'handoffclear', 'alias', 'files', 'import', 'pingdone', 'keep', 'cleaned']) {
    assert(kinds.has(kind), `feed contains a ${kind} event`);
  }
  for (const quietKind of ['edit', 'add', 'open', 'snapshot', 'restore']) {
    assert(!kinds.has(quietKind), `feed has no ${quietKind} noise`);
  }
  assert(!all.some((e) => /fail|reject/i.test(e.kind) && e.kind !== 'review-fail'), 'the only failure kind is review-fail');
  assert(all.every((e) => typeof e.id === 'string' && e.id.length > 0 && typeof e.who === 'string' && e.who.length > 0), 'every event has an id and an actor');
  assert(all.every((e) => typeof e.at === 'string' && !Number.isNaN(Date.parse(e.at))), 'every event has a valid ISO time');
  assert(all.every((e) => !e.box || typeof e.box === 'string'), 'box links carry a box id');
  let sorted = true;
  for (let i = 1; i < all.length; i++) {
    if (Date.parse(all[i - 1].at) < Date.parse(all[i].at)) sorted = false;
  }
  assert(sorted, 'GET /api/feed returns newest first');
  assert(new Set(all.map((e) => e.id)).size === all.length, 'event ids are unique');
  const small = await getFeed(base, '?limit=3');
  assert(small.events.length === 3 && small.events[0].id === all[0].id, 'limit=3 returns the three newest events');
  const diskLines = fs.readFileSync(eventsFile, 'utf8').trim().split(/\r?\n/);
  assert(diskLines.length === all.length, 'events.jsonl on disk has one line per feed event');
  assert(diskLines.every((l) => { try { return !!JSON.parse(l).kind; } catch { return false; } }), 'every events.jsonl line is valid JSON with a kind');

  // Auth like the other endpoints.
  const noKey = await call(base, 'GET', '/api/feed', undefined, undefined, null);
  const badKey = await call(base, 'GET', '/api/feed', undefined, undefined, 'wrong');
  assert(noKey.status === 401 && badKey.status === 401, 'GET /api/feed refuses a missing or wrong key (401)');
  assert((await call(base, 'GET', '/api/feed')).status === 200, 'GET /api/feed accepts the local key');
  const badStream = await openStream(`${base}/api/stream?key=wrong&name=Tester`);
  assert(badStream.status === 401, 'GET /api/stream refuses a wrong key');
  badStream.close();

  console.log('\nC. An appended event reaches the event stream within 1000 ms');
  const stream = await openStream(`${base}/api/stream?key=1&name=Tester`);
  streams.push(stream);
  assert(stream.status === 200, 'event stream opens');
  const initialMap = await stream.waitFor((f) => f.event === 'map', 2500);
  assert(!!initialMap, 'stream sends the initial map frame');

  // 1) Through a real op (direct POST so the clock starts before the request).
  const t1 = Date.now();
  const reportRes = await post(base, { op: 'report', id: waveId, who: 'Tester-Claude', text: 'ping through the stream' }, 'Tester');
  assert(reportRes.status === 200, 'report op accepted');
  const f1 = await stream.waitFor((f) => f.event === 'feed' && f.data && f.data.kind === 'report' && f.data.text === 'ping through the stream', 3000);
  const dt1 = f1 ? f1.at - t1 : Infinity;
  assert(!!f1 && f1.data.box === waveId, 'the report event arrives on the stream linked to the box');
  assert(dt1 < 1000, `op append reached the stream in ${dt1} ms (< 1000 ms)`);

  // 2) Straight to events.jsonl (proves it is the file tail, not only the op hook).
  const ext = { id: 'ext-hand-1', at: new Date().toISOString(), who: 'Hand-Writer', by: 'Tester', kind: 'need', box: waveId, boxTitle: 'Waveform', boxPath: 'voice/waveform', text: 'appended straight to the file' };
  const t2 = Date.now();
  fs.appendFileSync(eventsFile, `${JSON.stringify(ext)}\n`);
  const f2 = await stream.waitFor((f) => f.event === 'feed' && f.data && f.data.id === 'ext-hand-1', 3000);
  const dt2 = f2 ? f2.at - t2 : Infinity;
  assert(!!f2 && f2.data.kind === 'need' && f2.data.box === waveId, 'an event appended to events.jsonl arrives on the stream');
  assert(dt2 < 1000, `file append reached the stream in ${dt2} ms (< 1000 ms)`);
  const extTail = await getFeed(base, '?limit=5');
  assert(extTail.events.some((e) => e.id === 'ext-hand-1' && e.text === 'appended straight to the file'), 'GET /api/feed includes the externally appended event');
  const dupeCheck = stream.frames.filter((f) => f.event === 'feed' && f.data && f.data.id === 'ext-hand-1');
  assert(dupeCheck.length === 1, 'an appended event is pushed exactly once');
  stream.close();

  // 3) Quiet + freed from the sweeper on a fast-clock server.
  console.log('\nD. Sweeper quiet and freed events');
  const quietMap = path.join(tmp, 'quiet', 'map.json');
  fs.mkdirSync(path.dirname(quietMap), { recursive: true });
  const quick = await startServer(quietMap, {
    HOS_QUIET_MINUTES: '0.025',
    HOS_RELEASE_MINUTES: '0.05',
    HOS_SWEEP_MS: '100',
  });
  try {
    const qAdd = await post(quick.base, { op: 'add', title: 'Timers', x: 40, y: 40 }, 'Lee');
    const timerId = qAdd.body.boxes[0].id;
    await post(quick.base, { op: 'open' }, 'Lee');
    await post(quick.base, { op: 'claim', id: timerId, who: 'Lee-OpenCode' }, 'Lee');
    let qEv = (await getFeed(quick.base, '?limit=1')).events[0];
    assert(qEv && qEv.kind === 'claim' && qEv.box === timerId, 'claim event appears before the sweep');
    const deadline = Date.now() + 9000;
    let seenQuiet = null;
    let seenFreed = null;
    while (Date.now() < deadline && !(seenQuiet && seenFreed)) {
      const list = (await getFeed(quick.base, '?limit=100')).events;
      seenQuiet = seenQuiet || list.find((e) => e.kind === 'quiet' && e.box === timerId);
      seenFreed = seenFreed || list.find((e) => e.kind === 'freed' && e.box === timerId);
      if (!(seenQuiet && seenFreed)) await sleep(120);
    }
    assert(!!seenQuiet && seenQuiet.who === 'system' && seenQuiet.boxTitle === 'Timers', 'sweeper quiet -> quiet event linked to the box');
    assert(!!seenFreed && seenFreed.who === 'system' && seenFreed.boxTitle === 'Timers', 'sweeper auto-release -> freed event linked to the box');
    const qAll = (await getFeed(quick.base, '?limit=100')).events;
    const iFreed = qAll.findIndex((e) => e.id === seenFreed.id);
    const iQuiet = qAll.findIndex((e) => e.id === seenQuiet.id);
    assert(iFreed >= 0 && iQuiet >= 0 && iFreed < iQuiet, 'freed appears above quiet (newest first)');
  } finally {
    await stopServer(quick.child);
  }

  return { srv, mapFile, eventsFile, waveId, recipesId, base, countBeforeBulk: all.length + 2 };
}

// =====================================================================================
// E. Restart, bounded initial load, cap
// =====================================================================================
async function sectionBounds(tmp, home, ctx) {
  console.log('\nE. Restart keeps the tail and bounds the initial load');
  const { srv, mapFile, eventsFile, waveId, countBeforeBulk } = ctx;
  await stopServer(srv.child);
  const again = await startServer(mapFile);
  const kept = (await getFeed(again.base, '?limit=100')).events;
  assert(kept.some((e) => e.kind === 'review-fail' && e.box === waveId), 'events written before a restart are still served after it');
  const nowLines = fs.readFileSync(eventsFile, 'utf8').trim().split(/\r?\n/).length;
  assert(nowLines === countBeforeBulk, `events.jsonl kept all ${countBeforeBulk} lines across the restart`);
  await stopServer(again.child);

  const extra = [];
  const t0 = Date.now() + 60_000;
  for (let i = 0; i < 130; i++) {
    extra.push(JSON.stringify({ id: `bulk-${i}`, at: new Date(t0 + i * 1000).toISOString(), who: 'Bulk', kind: 'update', box: waveId, boxTitle: 'Waveform' }));
  }
  fs.appendFileSync(eventsFile, `${extra.join('\n')}\n`);
  const base = (await startServer(mapFile)).base;
  const dflt = (await getFeed(base)).events;
  assert(dflt.length === 50, 'GET /api/feed returns the last 50 events by default');
  assert(dflt[0].id === 'bulk-129' && dflt[49].id === 'bulk-80', 'default tail is the newest 50 in newest-first order');
  const full = (await getFeed(base, '?limit=100')).events;
  assert(full.length === 100 && full[0].id === 'bulk-129' && full[99].id === 'bulk-30', 'limit=100 returns the newest 100');
  assert((await getFeed(base, '?limit=500')).events.length === 100, 'limit=500 is clamped to 100');
  assert((await getFeed(base, '?limit=abc')).events.length === 50, 'a non-numeric limit falls back to 50');

  // The web helpers: merge, cap at 100, dedupe, terse descriptions and relative time.
  const url = (rel) => pathToFileURL(path.join(ROOT, rel)).href;
  const activity = await import(url('web/src/map/activity.ts'));
  assert(activity.FEED_CAP === 100, 'the in-memory cap is 100');
  const batch = [];
  for (let i = 0; i < 130; i++) batch.push({ id: `m-${i}`, at: new Date(t0 + i * 1000).toISOString(), who: 'W', kind: 'update', box: 'b' });
  const merged = activity.mergeFeed([], [...batch].reverse());
  assert(merged.length === 100 && merged[0].id === 'm-129' && merged[99].id === 'm-30', 'mergeFeed keeps the newest 100');
  const same = activity.mergeFeed(merged, [merged[0], ...batch.slice(-2)]);
  assert(same === merged, 'mergeFeed ignores duplicates and leaves the list untouched');
  const grown = activity.mergeFeed(merged, [{ id: 'fresh', at: new Date(t0 + 999_000).toISOString(), who: 'New', kind: 'claim', box: 'b' }]);
  assert(grown.length === 100 && grown[0].id === 'fresh', 'mergeFeed prepends a newer event and drops the oldest past 100');
  const described = (ev, title) => activity.describeEvent(ev, title);
  let d = described({ id: '1', at: new Date().toISOString(), who: 'Priya-Claude-2', by: 'Priya', kind: 'claim', box: 'use-by-timers', boxTitle: 'Old title' }, 'Use-by timers');
  assert(d.who === 'Priya-Claude-2' && d.tone === 'normal', 'claim description keeps the actor and has no highlight');
  assert(d.parts[0] === 'claimed' && d.parts[1] && d.parts[1].box === 'use-by-timers' && d.parts[1].title === 'Use-by timers', 'claim description links the box using the current map title');
  d = described({ id: '2', at: new Date().toISOString(), who: 'red-team', kind: 'review-fail', box: 'b', boxTitle: 'Waveform', text: 'Still broken' });
  assert(d.tone === 'fail' && d.parts[0] === 'failed review' && d.detail === 'Still broken', 'review-fail is the only failure highlight and keeps its reason in detail');
  d = described({ id: '3', at: new Date().toISOString(), who: 'Priya-Claude-2', kind: 'need', box: 'b', boxTitle: 'Waveform' });
  assert(d.tone === 'need' && d.parts[0] === 'needed help' && d.parts[1] === 'on', 'need gets the quiet highlight');
  d = described({ id: '4', at: new Date().toISOString(), who: 'Priya', kind: 'ping', to: 'Sam', box: 'b', boxTitle: 'Use-by timers' });
  assert(d.parts[0] === 'pinged Sam' && d.parts[1] === 'on' && d.parts[2].box === 'b', 'ping names the recipient and links the box');
  d = described({ id: '5', at: new Date().toISOString(), who: 'Priya', kind: 'ping', to: 'Sam' });
  assert(d.parts.length === 1 && d.parts[0] === 'pinged Sam', 'a ping with no box is a plain line');
  d = described({ id: '6', at: new Date().toISOString(), who: 'system', kind: 'quiet', box: 'b', boxTitle: "Who's cooking" });
  assert(d.parts[0] === 'flagged' && d.parts[1].box === 'b' && d.parts[2] === 'quiet', 'quiet reads "flagged <box> quiet"');
  d = described({ id: '7', at: new Date().toISOString(), who: 'system', kind: 'freed', box: 'b', boxTitle: "Who's cooking" });
  assert(d.parts[0] === 'freed' && d.parts[1].box === 'b', 'freed reads "freed <box>"');
  assert(activity.relativeTime(new Date(t0).toISOString(), t0 + 2000) === 'now', 'under 10 seconds reads now');
  assert(activity.relativeTime(new Date(t0).toISOString(), t0 + 45_000) === '45s ago', 'seconds read 45s ago');
  assert(activity.relativeTime(new Date(t0).toISOString(), t0 + 180_000) === '3m ago', 'minutes read 3m ago');
  assert(activity.relativeTime(new Date(t0).toISOString(), t0 + 2 * 3600_000) === '2h ago', 'hours read 2h ago');
  assert(activity.relativeTime(new Date(t0).toISOString(), t0 + 3 * 86400_000) === '3d ago', 'days read 3d ago');
  assert(activity.relativeTime('not-a-date', t0) === '', 'a bad time renders empty instead of NaN');
  void home;
}

// =====================================================================================
// F. Static wiring checks
// =====================================================================================
function sectionWiring() {
  console.log('\nF. Wiring, wording and fake demo feeds');
  const map = readFile('web/src/map/Map.tsx');
  const component = readFile('web/src/map/ActivityFeed.tsx');
  const team = readFile('web/src/map/TeamUI.tsx');
  const api = readFile('web/src/map/api.ts');
  const peak = readFile('web/src/peak/api.ts');
  const engine = readFile('web/src/live/engine.ts');
  const playground = readFile('web/src/playgrounds/kill-feed.tsx');
  const server = readFile('server.js');
  const install = readFile('install.js');

  assert(map.includes("import ActivityFeed from './ActivityFeed'"), 'Map.tsx imports ActivityFeed');
  assert(map.includes('<ActivityFeed') && map.includes('onPick={show}'), 'Map.tsx renders ActivityFeed in the right-hand column with the existing fly-to');
  assert(map.includes('data-right-column') && map.includes('<NeedsPanel') && map.includes('stacked'), 'Needs attention stacks above Activity inside the right-hand column');
  assert(map.includes('api.feed') && map.includes('onFeed:'), 'Map.tsx loads the tail and merges pushed events');
  assert(component.includes('aria-label="Activity"') && component.includes('>Activity<'), 'the section is labelled Activity');
  assert(!/kill/i.test(component) && !/kill/i.test(playground) && !/game over|eliminat|slay|snipe/i.test(component + playground), 'no game words in the feed UI');
  assert(component.includes('aria-expanded') && component.includes('useReducedMotion'), 'the list is collapsible and respects reduced motion');
  assert(component.includes('data-box-id={boxPart.box}') && component.includes('onClick={() => onPick(boxPart.box)}'), 'every linked line carries its box id and calls onPick');
  assert(!/gradient|purple|violet|emoji/i.test(component), 'the component adds no gradients or off-palette colours');
  assert(team.includes('data-map-panel'), 'TeamUI keeps its data-map-panel marker');
  assert(api.includes('async feed()') && api.includes("addEventListener('feed'") && api.includes('onFeed?.'), 'the HTTP api fetches /api/feed and listens for feed frames on the stream');
  assert(peak.includes('async feed()') && peak.includes('onFeed?.('), 'the peak demo API serves and pushes a fake feed');
  assert(engine.includes('feed: async () => this.feedEvents()') && engine.includes('handlers.onFeed?.('), 'the live demo API serves and pushes a fake feed');
  assert(playground.includes('export const meta') && playground.includes('export default function Playground'), 'the playground exports meta and Playground');
  assert(!/fetch\s*\(|XMLHttpRequest|EventSource|localStorage|\/api\//.test(playground), 'the playground uses fake data only (no network, storage or server writes)');
  assert(playground.includes('<ActivityFeed'), 'the playground renders the real ActivityFeed component');
  assert(server.includes("'/api/feed'") && server.includes('feed.eventForOp') && server.includes('broadcastFeed') && server.includes('new feed.FeedTail'), 'server.js exposes /api/feed, records ops and tails events.jsonl');
  assert(install.includes("'feed.js'"), 'install.js copies tools/feed.js for installed layouts');
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-feed-'));
  const home = path.join(tmp, 'home');
  fs.mkdirSync(home, { recursive: true });
  try {
    await sectionUnit(tmp);
    const ctx = await sectionCommands(tmp, home);
    await sectionBounds(tmp, home, ctx);
    sectionWiring();
    console.log(`\nPASS: ${checks} activity-feed checks passed.`);
  } finally {
    for (const s of streams) s.close();
    for (const c of children) {
      if (c && c.exitCode === null) await stopServer(c);
    }
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
