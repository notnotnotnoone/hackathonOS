// Plain-node check for the equal-rights team model:
// one shared team key, names, equal rights, roster/SSE people event, port fallback.
// Run with: node scripts/test_team.js
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const qrcode = require(path.join(__dirname, '..', 'qr.js'));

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

async function startServer({ share = false, port, mapFile, keysFile, extraArgs = [] }) {
  const logs = [];
  const args = [SERVER];
  if (share) args.push('--share');
  args.push(...extraArgs);
  const env = { ...process.env, PORT: String(port), HOS_MAP: mapFile };
  if (keysFile) env.HOS_KEYS = keysFile;
  else delete env.HOS_KEYS;
  delete env.HOS_PEOPLE;
  const child = spawn(process.execPath, args, { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  child.stdout.on('data', (d) => logs.push(d.toString()));
  child.stderr.on('data', (d) => logs.push(d.toString()));
  for (let i = 0; i < 160; i++) {
    if (child.exitCode !== null) throw new Error(`server exited early:\n${logs.join('')}`);
    const out = logs.join('');
    const m = /HackathonOS: http:\/\/localhost:(\d+)/.exec(out);
    const ready = !!m && (!share || out.includes('Team link:'));
    if (ready) {
      const actual = Number(m[1]);
      return { base: `http://127.0.0.1:${actual}`, port: actual, child, logs };
    }
    await new Promise((r) => setTimeout(r, 40));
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

async function call(base, method, pathname, { key, name, via = 'header', body } = {}) {
  const headers = {};
  let url = base + pathname;
  if (key !== undefined && key !== null) {
    if (via === 'query') url += (url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key);
    else headers['x-hos'] = key;
  }
  if (name !== undefined && name !== null) {
    if (via === 'query') url += (url.includes('?') ? '&' : '?') + 'name=' + encodeURIComponent(name);
    else headers['x-hos-name'] = name;
  }
  const init = { method, headers };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(url, init);
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, body: json };
}

const SEED = {
  revision: 0,
  idea: 'Study app',
  open: false,
  boxes: [
    { id: 'voice', parent: null, title: 'Voice', note: '', x: 40, y: 40, status: 'ghost', owner: '' },
    { id: 'waveform', parent: 'voice', title: 'Waveform', note: '', x: 40, y: 170, status: 'ghost', owner: '' },
    { id: 'quiz', parent: null, title: 'Quiz', note: '', x: 250, y: 40, status: 'ghost', owner: '' },
    { id: 'screen', parent: null, title: 'Screen', note: '', x: 460, y: 40, status: 'ghost', owner: '' },
    { id: 'question-card', parent: 'screen', title: 'Question card', note: '', x: 460, y: 170, status: 'ghost', owner: '' },
  ],
  links: [['voice', 'quiz']],
  slice: [],
  needs: [],
};

async function waitFor(fn, label, tries = 120) {
  for (let i = 0; i < tries; i++) {
    const value = fn();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`timed out waiting for ${label}`);
}

function makeDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'hos-team-'));
}

async function openStream(base, key, name) {
  const ac = new AbortController();
  const params = new URLSearchParams();
  if (key !== undefined) params.set('key', key);
  if (name !== undefined) params.set('name', name);
  const url = `${base}/api/stream${params.toString() ? `?${params}` : ''}`;
  const res = await fetch(url, { signal: ac.signal, headers: { accept: 'text/event-stream' } });
  if (res.status !== 200) {
    let body = null;
    try { body = await res.json(); } catch {}
    return { status: res.status, body, close() { try { ac.abort(); } catch {} } };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const client = {
    status: res.status,
    contentType: res.headers.get('content-type'),
    events: [],
    all: [],
    waiters: [],
    seq: 0,
  };
  const dispatch = (entry) => {
    client.all.push(entry);
    const i = client.waiters.findIndex((w) => w.type === entry.type && w.pred(entry.data));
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
    if (event === 'map' || event === 'people') {
      try { dispatch({ type: event, data: JSON.parse(data.join('\n')), at: Date.now(), seq: ++client.seq }); } catch {}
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
  })();
  client.waitFor = (type, pred, ms = 3000) => {
    const i = client.events.findIndex((e) => e.type === type && pred(e.data));
    if (i >= 0) return Promise.resolve(client.events.splice(i, 1)[0]);
    return new Promise((resolve, reject) => {
      const w = { type, pred, resolve, reject };
      w.timer = setTimeout(() => {
        const k = client.waiters.indexOf(w);
        if (k >= 0) client.waiters.splice(k, 1);
        reject(new Error(`timed out after ${ms} ms waiting for a stream ${type} event`));
      }, ms);
      client.waiters.push(w);
    });
  };
  client.close = () => { try { ac.abort(); } catch {} };
  streams.push(client);
  return client;
}

async function waitForStreamCount(base, key, name, want, ms = 3000) {
  const start = Date.now();
  let last = -1;
  while (Date.now() - start < ms) {
    const r = await call(base, 'GET', '/api/me', { key, name });
    if (r.status === 200 && typeof r.body.streams === 'number') {
      last = r.body.streams;
      if (last === want) return last;
    }
    await new Promise((r2) => setTimeout(r2, 40));
  }
  return last;
}

async function main() {
  const tmp = makeDir();
  const cleanupDirs = [tmp];
  const seedMap = (dir) => {
    const file = path.join(dir, 'map.json');
    fs.writeFileSync(file, JSON.stringify(SEED, null, 2));
    return file;
  };

  try {
    // ---------------------------------------------------------------------
    console.log('1. one shared team key, one printed team link and one QR code');
    const d1 = makeDir(); cleanupDirs.push(d1);
    const map1 = seedMap(d1);
    const keys1 = path.join(d1, 'keys.json');
    const port1 = await freePort();
    let srv = await startServer({ share: true, port: port1, mapFile: map1, keysFile: keys1 });
    let current = srv.child;
    assert(fs.existsSync(keys1), 'keys.json is created in HOS_KEYS on --share');
    const keys = JSON.parse(fs.readFileSync(keys1, 'utf8'));
    assert(JSON.stringify(Object.keys(keys)) === JSON.stringify(['team']), 'keys.json holds only { "team": "<key>" }');
    assert(typeof keys.team === 'string' && keys.team.length >= 8, 'team key is a non-empty random string');
    const out1 = srv.logs.join('');
    const linkLines = [...out1.matchAll(/^Team link: (http:\/\/\S+)$/gm)].map((m) => m[1]);
    assert(linkLines.length === 1, 'share start prints exactly ONE team link line');
    const teamLink = linkLines[0];
    const teamUrl = new URL(teamLink);
    assert(teamUrl.hash.slice(1) === keys.team, 'printed team link carries the team key in its hash');
    assert(Number(teamUrl.port) === srv.port, 'printed team link uses the real port');
    assert(!/^(Owner|Jeremy|Gretzky):/m.test(out1), 'no per-person link lines are printed');
    await waitFor(() => srv.logs.join('').includes(qrcode.terminal(teamLink)), 'team QR code');
    const fullOut1 = srv.logs.join('');
    assert(fullOut1.includes(qrcode.terminal(teamLink)), 'one QR block is printed for the team link');
    assert(fullOut1.split('Scan a QR code').length - 1 === 1, 'exactly one QR banner is printed');
    assert(!fullOut1.includes('\x1b['), 'piped terminal output stays plain text (no ANSI codes in logs)');

    console.log('1b. --people is gone; extra unknown flags do not create people or keys');
    const d1b = makeDir(); cleanupDirs.push(d1b);
    const map1b = seedMap(d1b);
    const keys1b = path.join(d1b, 'keys.json');
    const people1b = await startServer({ share: true, port: await freePort(), mapFile: map1b, keysFile: keys1b, extraArgs: ['--people', 'Alice,Bob'] });
    const keysB = JSON.parse(fs.readFileSync(keys1b, 'utf8'));
    assert(Object.keys(keysB).join(',') === 'team', '--people does not create per-person keys');
    const peopleResB = await call(people1b.base, 'GET', '/api/people', { key: keysB.team });
    assert(peopleResB.status === 200 && peopleResB.body.people.length === 0, '--people does not prefill the roster');
    assert(!people1b.logs.join('').includes('Alice: http'), '--people names are not printed as links');
    await stopServer(people1b.child);

    console.log('2. /api/share is open to everyone and returns the one team link');
    const shareRes = await call(srv.base, 'GET', '/api/share', { key: keys.team, name: 'Alice' });
    assert(shareRes.status === 200 && Array.isArray(shareRes.body.addresses) && shareRes.body.addresses.length >= 1, '/api/share returns addresses for any teammate');
    assert(Array.isArray(shareRes.body.links) && shareRes.body.links.length === shareRes.body.addresses.length, '/api/share returns one team link per address');
    for (const link of shareRes.body.links) {
      assert(link.url.endsWith(`/#${keys.team}`) && link.svg.startsWith('<svg ') && link.svg.includes('fill="#000"'), `share link ${link.address} uses the team key and has a QR SVG`);
    }
    const noNameShare = await call(srv.base, 'GET', '/api/share', { key: keys.team });
    assert(noNameShare.status === 200 && !('people' in noNameShare.body), '/api/share works without a name and has no per-person people list');
    const badShare = await call(srv.base, 'GET', '/api/share', { key: 'wrong' });
    assert(badShare.status === 401, 'wrong key on /api/share is 401');

    console.log('3. /api/me: person, local, needsName, streams (no owner or people)');
    const meNoName = await call(srv.base, 'GET', '/api/me', { key: keys.team });
    assert(meNoName.status === 200 && meNoName.body.person === '' && meNoName.body.local === false && meNoName.body.needsName === true && meNoName.body.streams === 0, 'share /api/me with no name is person "", needsName true');
    assert(JSON.stringify(Object.keys(meNoName.body).sort()) === JSON.stringify(['local', 'needsName', 'person', 'streams']), '/api/me has exactly person, local, needsName, streams');
    const meNamed = await call(srv.base, 'GET', '/api/me', { key: keys.team, name: '  Ada   Lovelace  ' });
    assert(meNamed.status === 200 && meNamed.body.person === 'Ada Lovelace' && meNamed.body.needsName === false, 'name header is trimmed and whitespace-collapsed');
    const meQuery = await call(srv.base, 'GET', '/api/me', { key: keys.team, name: 'Carol Lee', via: 'query' });
    assert(meQuery.status === 200 && meQuery.body.person === 'Carol Lee' && meQuery.body.needsName === false, '?key=&name= works for /api/me');
    const meLong = await call(srv.base, 'GET', '/api/me', { key: keys.team, name: 'N'.repeat(80) });
    assert(meLong.body.person.length === 40, 'names are capped at 40 characters');
    const meHeaderKey = await call(srv.base, 'GET', '/api/me', { key: keys.team, name: 'Bob' });
    assert(meHeaderKey.status === 200, 'team key via x-hos header works');
    for (const [label, opts] of [
      ['no key', {}],
      ['wrong header key', { key: 'deadbeef' }],
      ['wrong query key', { key: 'deadbeef', via: 'query' }],
    ]) {
      const r = await call(srv.base, 'GET', '/api/map', opts);
      assert(r.status === 401 && r.body && r.body.error === 'bad key', `${label} returns 401 {error:'bad key'}`);
    }
    const badOp = await call(srv.base, 'POST', '/api/op', { key: 'wrong', name: 'Alice', body: { op: 'open' } });
    assert(badOp.status === 401 && badOp.body.error === 'bad key', 'wrong key on /api/op is 401');

    console.log('4. ops in share mode need a name');
    const beforeNoName = await call(srv.base, 'GET', '/api/map', { key: keys.team });
    const noNameOp = await call(srv.base, 'POST', '/api/op', { key: keys.team, body: { op: 'open' } });
    assert(noNameOp.status === 400 && noNameOp.body && noNameOp.body.error === 'name required', 'op with no name gets 400 {error:"name required"}');
    const blankNameOp = await call(srv.base, 'POST', '/api/op', { key: keys.team, name: '   ', body: { op: 'open' } });
    assert(blankNameOp.status === 400 && blankNameOp.body.error === 'name required', 'op with a blank name gets 400 name required');
    const afterNoName = await call(srv.base, 'GET', '/api/map', { key: keys.team });
    assert(afterNoName.body.revision === beforeNoName.body.revision, 'name-less ops do not change the map');
    const namedOp = await call(srv.base, 'POST', '/api/op', { key: keys.team, name: 'Alice', body: { op: 'open', who: 'Alice-agent-1' } });
    assert(namedOp.status === 200 && namedOp.body.open === true && !('refused' in namedOp.body), 'op with a name applies directly');

    console.log('5. equal rights: anyone can do every op and resolve any needs item');
    const postAs = async (name, body) => {
      const r = await call(srv.base, 'POST', '/api/op', { key: keys.team, name, body });
      assert(r.status === 200 && r.body && !r.body.refused, `${name} ${body.op} applies with 200 (no refused)`);
      return r.body;
    };
    const getMap = async () => (await call(srv.base, 'GET', '/api/map', { key: keys.team })).body;
    const getHistory = async () => (await call(srv.base, 'GET', '/api/history', { key: keys.team })).body;

    const added = await postAs('Bob', { op: 'add', parent: null, title: 'Top Bob', x: 40, y: 300, who: 'Bob-agent-1' });
    assert(added.boxes.some((b) => b.title === 'Top Bob' && b.parent === null), 'Bob adds a top-level box');
    const addedChild = await postAs('Bob', { op: 'add', parent: 'voice', title: 'Mic', x: 40, y: 360 });
    const micId = addedChild.boxes.find((b) => b.title === 'Mic').id;
    assert(!!micId && addedChild.boxes.find((b) => b.id === micId).parent === 'voice', 'Bob adds a child box');
    const renamed = await postAs('Bob', { op: 'edit', id: 'voice', title: 'Speech', note: 'hold to talk', status: 'building', x: 45, y: 42 });
    const voiceEdited = renamed.boxes.find((b) => b.id === 'voice');
    assert(voiceEdited.title === 'Speech' && voiceEdited.note === 'hold to talk' && voiceEdited.status === 'building' && voiceEdited.x === 45, 'Bob renames and edits a top-level box');
    const linked = await postAs('Bob', { op: 'link', a: 'quiz', b: 'screen' });
    assert(linked.links.some(([a, b]) => (a === 'quiz' && b === 'screen') || (a === 'screen' && b === 'quiz')), 'Bob links two boxes');
    const unlinked = await postAs('Bob', { op: 'link', a: 'quiz', b: 'screen' });
    assert(!unlinked.links.some(([a, b]) => (a === 'quiz' && b === 'screen') || (a === 'screen' && b === 'quiz')), 'Bob unlinks two boxes');
    const ideaRes = await postAs('Bob', { op: 'idea', text: 'A better study app' });
    assert(ideaRes.idea === 'A better study app', 'Bob changes the idea');
    const traceRes = await postAs('Bob', { op: 'trace', id: 'quiz' });
    assert(traceRes.slice.includes('quiz'), 'Bob traces a box');
    const buildRes = await postAs('Bob', { op: 'build' });
    assert(buildRes.boxes.find((b) => b.id === 'quiz').status === 'building', 'Bob builds the traced slice');
    const tempAdd = await postAs('Bob', { op: 'add', parent: null, title: 'Temp top', x: 40, y: 460 });
    const tempId = tempAdd.boxes.find((b) => b.title === 'Temp top').id;
    const delRes = await postAs('Bob', { op: 'delete', id: tempId });
    assert(!delRes.boxes.some((b) => b.id === tempId), 'Bob deletes a top-level box');
    const importRes = await postAs('Bob', {
      op: 'import', who: 'Bob-agent-1',
      boxes: [{ title: 'Import A', x: 40, y: 520 }, { title: 'Import B', x: 250, y: 520 }],
      links: [['Import A', 'Import B']],
    });
    assert(importRes.boxes.some((b) => b.title === 'Import A' && b.parent === null) && importRes.boxes.some((b) => b.title === 'Import B' && b.parent === null), 'Bob imports top-level boxes directly');
    const impA = importRes.boxes.find((b) => b.title === 'Import A').id;
    const impB = importRes.boxes.find((b) => b.title === 'Import B').id;
    assert(importRes.links.some(([a, b]) => (a === impA && b === impB) || (a === impB && b === impA)), 'Bob import links are applied directly');
    const closed = await postAs('Bob', { op: 'open' });
    assert(closed.open === false, 'Bob closes the map');
    const reopened = await postAs('Carol', { op: 'open' });
    assert(reopened.open === true, 'Carol opens the map');

    const claimRes = await postAs('Bob', { op: 'claim', id: micId, who: 'Bob-agent-1' });
    const mic = claimRes.boxes.find((b) => b.id === micId);
    assert(mic.owner === 'Bob-agent-1' && mic.by === 'Bob' && mic.status === 'building' && !!mic.claimedAt, 'Bob claims a box; person is recorded in by');
    let hist = await getHistory();
    assert(hist[0].by === 'Bob' && hist[0].who === 'Bob-agent-1', 'history snapshot records the person name and agent label');
    const histBeforeRestore = hist;
    const restoreTo = histBeforeRestore[2].revision;
    const restored = await postAs('Carol', { op: 'restore', revision: restoreTo });
    assert(restored.revision === histBeforeRestore[0].revision + 1, 'Carol restores an old revision as a new revision');
    hist = await getHistory();
    assert(hist[0].by === 'Carol', 'history records Carol as the restorer');

    const aliceFlag = await postAs('Alice', { op: 'flag', id: 'quiz', who: 'Alice-agent-1', text: 'Alice question' });
    const aliceNeed = aliceFlag.needs.find((n) => n.text === 'Alice question');
    assert(!!aliceNeed && aliceNeed.by === 'Alice' && aliceNeed.from === 'Alice-agent-1', 'Alice flag stores person in by and agent in from');
    const bobResolve = await postAs('Bob', { op: 'resolve', id: aliceNeed.id, solid: false });
    assert(!bobResolve.needs.some((n) => n.id === aliceNeed.id), 'Bob resolves Alice\'s needs item');
    const carolFlag = await postAs('Carol', { op: 'flag', id: 'voice', who: 'Carol-agent-1', text: 'Carol question' });
    const carolNeed = carolFlag.needs.find((n) => n.text === 'Carol question');
    const solidResolve = await postAs('Bob', { op: 'resolve', id: carolNeed.id, solid: true });
    assert(!solidResolve.needs.some((n) => n.id === carolNeed.id) && solidResolve.boxes.find((b) => b.id === 'voice').status === 'solid', 'resolve with solid marks the box solid');

    console.log('6. roster: people.json, /api/people, SSE people event, same name on two devices, claimed');
    const d6 = makeDir(); cleanupDirs.push(d6);
    const map6 = seedMap(d6);
    const keys6 = path.join(d6, 'keys.json');
    const peopleFile = path.join(d6, 'people.json');
    srv = await startServer({ share: true, port: await freePort(), mapFile: map6, keysFile: keys6 });
    current = srv.child;
    const key6 = JSON.parse(fs.readFileSync(keys6, 'utf8')).team;

    const emptyPeople = await call(srv.base, 'GET', '/api/people', { key: key6 });
    assert(emptyPeople.status === 200 && Array.isArray(emptyPeople.body.people) && emptyPeople.body.people.length === 0, 'GET /api/people starts empty before anyone has a name');

    const a1 = await openStream(srv.base, key6, 'Alice');
    assert(a1.status === 200 && /text\/event-stream/.test(a1.contentType || ''), 'stream connects with the team key and a name');
    const initMapA1 = await a1.waitFor('map', () => true);
    assert(initMapA1.data.revision === 0 && Array.isArray(initMapA1.data.boxes), 'stream still sends the full map on connect');
    const a1People1 = await a1.waitFor('people', () => true);
    assert(Array.isArray(a1People1.data.people), 'stream sends a people event on connect carrying { people: [...] }');
    let aliceRow = a1People1.data.people.find((p) => p.name === 'Alice');
    assert(!!aliceRow && aliceRow.online === true && aliceRow.devices === 1 && aliceRow.claimed === 0, 'people event shows Alice online on 1 device');
    assert(typeof aliceRow.lastSeen === 'string' && !Number.isNaN(Date.parse(aliceRow.lastSeen)), 'people row has an ISO lastSeen');
    await new Promise((r) => setTimeout(r, 120));
    assert(a1.all.filter((e) => e.type === 'people').length === 1, 'new stream gets the people event once on connect');

    const a2 = await openStream(srv.base, key6, 'Alice');
    await a2.waitFor('map', () => true);
    const aliceSecondConnect = await a1.waitFor('people', (p) => p.people.some((x) => x.name === 'Alice' && x.devices === 2));
    aliceRow = aliceSecondConnect.data.people.find((p) => p.name === 'Alice');
    assert(aliceRow.online === true && aliceRow.devices === 2, 'same name from two devices shows one person with 2 devices');
    const a2People = await a2.waitFor('people', (p) => p.people.some((x) => x.name === 'Alice' && x.devices === 2));
    assert(a2People.data.people.filter((p) => p.name === 'Alice').length === 1, 'second device sees Alice once with devices 2');

    const b1 = await openStream(srv.base, key6, 'Bob');
    await b1.waitFor('map', () => true);
    const bothOnline = await a1.waitFor('people', (p) => p.people.some((x) => x.name === 'Bob' && x.online));
    assert(bothOnline.data.people.find((p) => p.name === 'Alice').online && bothOnline.data.people.find((p) => p.name === 'Bob').online, 'people event fires when Bob connects');
    const onlineOrder = bothOnline.data.people.filter((p) => p.online);
    assert(onlineOrder.length === 2 && bothOnline.data.people.slice(0, 2).every((p) => p.online), 'online people sort before offline people');

    // Claims counted for a name and for its agents named "<name>-...".
    const open6 = await call(srv.base, 'POST', '/api/op', { key: key6, name: 'Alice', body: { op: 'open' } });
    assert(open6.status === 200 && open6.body.open === true, 'roster map opened');
    for (const [name, box, who] of [
      ['Alice', 'question-card', 'Alice-agent-1'],
      ['Alice', 'quiz', 'Alice-2'],
      ['Bob', 'waveform', 'Bob'],
      ['Carol', 'screen', 'Carol-agent-1'],
    ]) {
      const r = await call(srv.base, 'POST', '/api/op', { key: key6, name, body: { op: 'claim', id: box, who } });
      assert(r.status === 200, `${name} claimed ${box}`);
    }
    // A short name must not match another name's agents: "Al" does not own "Alice-agent-1".
    const alMe = await call(srv.base, 'GET', '/api/me', { key: key6, name: 'Al' });
    assert(alMe.status === 200 && alMe.body.person === 'Al', 'name Al recorded');

    const peopleNow = await call(srv.base, 'GET', '/api/people', { key: key6 });
    const rows = peopleNow.body.people;
    assert(peopleNow.status === 200 && rows.length === 4, 'GET /api/people lists Alice, Bob, Carol and Al');
    assert(rows.slice(0, 2).every((p) => p.online) && rows.slice(2).every((p) => !p.online), 'online people come first in /api/people');
    assert(rows.find((p) => p.name === 'Alice').claimed === 2, 'claimed counts boxes owned by Alice or Alice-<agent>');
    assert(rows.find((p) => p.name === 'Bob').claimed === 1, 'claimed counts a box claimed directly by Bob');
    assert(rows.find((p) => p.name === 'Al').claimed === 0, 'claimed does not match another name that merely starts with the same letters');
    assert(rows.find((p) => p.name === 'Carol').claimed === 1, 'claimed counts Carol-agent-1 claim');
    const rowKeys = Object.keys(rows[0]).sort().join(',');
    assert(rowKeys === 'claimed,devices,fuel,lastSeen,name,online', 'people rows have name, online, devices, lastSeen, claimed and the fuel placeholder only');
    assert(rows.every((p) => p.fuel === null), 'people rows carry fuel: null as a reserved placeholder');

    const claimedStream = await openStream(srv.base, key6, 'Alice');
    await claimedStream.waitFor('map', () => true);
    const claimedPeople = await claimedStream.waitFor('people', (p) => p.people.some((x) => x.name === 'Alice' && x.devices === 3));
    assert(claimedPeople.data.people.find((x) => x.name === 'Alice').claimed === 2, 'SSE people event carries the same claimed count');
    await a1.waitFor('people', (p) => p.people.some((x) => x.name === 'Alice' && x.devices === 3));
    claimedStream.close();
    await a1.waitFor('people', (p) => p.people.some((x) => x.name === 'Alice' && x.devices === 2), 3000);

    // Roster file persisted as an array of { name, lastSeen }.
    assert(fs.existsSync(peopleFile), 'people.json is created next to map.json');
    const rosterDisk = JSON.parse(fs.readFileSync(peopleFile, 'utf8'));
    assert(Array.isArray(rosterDisk), 'people.json holds an array');
    assert(rosterDisk.every((r) => r && typeof r.name === 'string' && typeof r.lastSeen === 'string' && !Number.isNaN(Date.parse(r.lastSeen)) && Object.keys(r).sort().join(',') === 'lastSeen,name'), 'people.json entries are { name, lastSeen }');
    assert(['Alice', 'Bob', 'Carol', 'Al'].every((n) => rosterDisk.some((r) => r.name === n)), 'people.json lists every name ever seen');

    // Disconnects update devices, online state and ordering through the people event.
    b1.close();
    const bobGone = await a1.waitFor('people', (p) => p.people.some((x) => x.name === 'Bob' && x.online === false));
    assert(bobGone.data.people.find((x) => x.name === 'Bob').devices === 0 && bobGone.data.people.find((x) => x.name === 'Alice').online === true, 'closing Bob\'s stream marks Bob offline and keeps Alice online');
    assert(bobGone.data.people.findIndex((x) => x.name === 'Alice') < bobGone.data.people.findIndex((x) => x.name === 'Bob'), 'online Alice sorts before offline Bob');
    a2.close();
    const aliceOneDevice = await a1.waitFor('people', (p) => p.people.some((x) => x.name === 'Alice' && x.devices === 1));
    assert(aliceOneDevice.data.people.find((x) => x.name === 'Alice').online === true, 'closing one of two Alice devices leaves Alice online on 1 device');
    a1.close();
    const zeroStreams = await waitForStreamCount(srv.base, key6, undefined, 0);
    assert(zeroStreams === 0, 'closing all streams reports 0 streams');

    const offlinePeople = await call(srv.base, 'GET', '/api/people', { key: key6 });
    assert(offlinePeople.body.people.every((p) => p.online === false && p.devices === 0), 'with no streams everyone is offline with 0 devices');
    const bobRecent = await call(srv.base, 'GET', '/api/people', { key: key6, name: 'Bob' });
    assert(bobRecent.body.people[0].name === 'Bob', 'most recently seen name sorts first among offline people');
    const aliceRecent = await call(srv.base, 'GET', '/api/people', { key: key6, name: 'Alice' });
    const aliceIdx = aliceRecent.body.people.findIndex((p) => p.name === 'Alice');
    const bobIdx = aliceRecent.body.people.findIndex((p) => p.name === 'Bob');
    assert(aliceIdx === 0 && aliceIdx < bobIdx, 'oldest online-first ordering becomes most recent lastSeen first when offline');

    console.log('6b. roster and map survive a restart');
    await stopServer(current);
    current = null;
    const keyText6 = fs.readFileSync(keys6, 'utf8');
    srv = await startServer({ share: true, port: await freePort(), mapFile: map6, keysFile: keys6 });
    current = srv.child;
    assert(fs.readFileSync(keys6, 'utf8') === keyText6, 'keys.json is unchanged after restart');
    const afterRestartPeople = await call(srv.base, 'GET', '/api/people', { key: key6 });
    assert(['Alice', 'Bob', 'Carol', 'Al'].every((n) => afterRestartPeople.body.people.some((p) => p.name === n)), 'roster names survive a server restart');
    assert(afterRestartPeople.body.people.every((p) => p.online === false && p.devices === 0), 'stream counts reset to offline after restart');
    assert(afterRestartPeople.body.people.find((p) => p.name === 'Alice').claimed === 2, 'claimed box counts survive a restart');
    await stopServer(current);
    current = null;

    console.log('7. old per-person keys.json migrates to one fresh team key');
    const d7 = makeDir(); cleanupDirs.push(d7);
    const map7 = seedMap(d7);
    const keys7 = path.join(d7, 'keys.json');
    fs.writeFileSync(keys7, JSON.stringify({ Owner: 'aaaa1111', Jeremy: 'bbbb2222', Gretzky: 'cccc3333' }, null, 2));
    srv = await startServer({ share: true, port: await freePort(), mapFile: map7, keysFile: keys7 });
    current = srv.child;
    const migrated = JSON.parse(fs.readFileSync(keys7, 'utf8'));
    assert(JSON.stringify(Object.keys(migrated)) === JSON.stringify(['team']), 'old per-person keys.json becomes { "team": "<key>" }');
    assert(typeof migrated.team === 'string' && migrated.team.length >= 8 && !['aaaa1111', 'bbbb2222', 'cccc3333'].includes(migrated.team), 'migration creates a fresh team key');
    const oldKey = await call(srv.base, 'GET', '/api/map', { key: 'aaaa1111' });
    assert(oldKey.status === 401 && oldKey.body.error === 'bad key', 'old per-person key is refused after migration');
    const newKeyMap = await call(srv.base, 'GET', '/api/map', { key: migrated.team });
    assert(newKeyMap.status === 200 && newKeyMap.body.boxes.length === 5, 'new team key opens the map');
    const migratedText = fs.readFileSync(keys7, 'utf8');
    await stopServer(current);
    current = null;
    srv = await startServer({ share: true, port: await freePort(), mapFile: map7, keysFile: keys7 });
    current = srv.child;
    assert(fs.readFileSync(keys7, 'utf8') === migratedText, 'migrated team key is kept across restarts');
    const stillWorks = await call(srv.base, 'GET', '/api/map', { key: migrated.team });
    assert(stillWorks.status === 200, 'migrated team key still opens the map after restart');
    await stopServer(current);
    current = null;

    console.log('8. local mode (no --share): key 1, person from x-hos-name or You');
    const d8 = makeDir(); cleanupDirs.push(d8);
    const map8 = seedMap(d8);
    const keys8 = path.join(d8, 'keys.json');
    const local = await startServer({ share: false, port: await freePort(), mapFile: map8, keysFile: keys8 });
    current = local.child;
    assert(!fs.existsSync(keys8), 'local mode does not create keys.json');
    const lMe = await call(local.base, 'GET', '/api/me', { key: '1' });
    assert(lMe.status === 200 && lMe.body.person === 'You' && lMe.body.local === true && lMe.body.needsName === false && lMe.body.streams === 0, 'local /api/me default person is You');
    assert(!('owner' in lMe.body) && !('people' in lMe.body), 'local /api/me has no owner or people fields');
    const lNamed = await call(local.base, 'GET', '/api/me', { key: '1', name: '  Alice   Smith ' });
    assert(lNamed.body.person === 'Alice Smith', 'local person comes from x-hos-name');
    const lQuery = await call(local.base, 'GET', '/api/me', { key: '1', name: 'Bob', via: 'query' });
    assert(lQuery.body.person === 'Bob', 'local person comes from ?name= too');
    const lShare = await call(local.base, 'GET', '/api/share', { key: '1' });
    assert(lShare.status === 404 && lShare.body.error === 'share mode is off', 'local /api/share is 404 share mode is off');
    const lWrong = await call(local.base, 'GET', '/api/map', { key: 'nope' });
    assert(lWrong.status === 401 && lWrong.body.error === 'bad key', 'local mode rejects keys other than 1');
    const lOp = await call(local.base, 'POST', '/api/op', { key: '1', body: { op: 'edit', id: 'voice', title: 'Local rename', who: 'Some Agent' } });
    assert(lOp.status === 200 && lOp.body.boxes.find((b) => b.id === 'voice').title === 'Local rename', 'local op without a name applies immediately');
    const lHist = (await call(local.base, 'GET', '/api/history', { key: '1' })).body;
    assert(lHist[0].by === 'You' && lHist[0].who === 'Some Agent', 'local history records You by default and who from the op');
    await stopServer(current);
    current = null;

    console.log('9. port fallback when the port is taken, including an explicit PORT');
    const d9 = makeDir(); cleanupDirs.push(d9);
    const map9 = seedMap(d9);
    const keys9 = path.join(d9, 'keys.json');
    let busyPort = await freePort();
    while (busyPort > 65400) busyPort = await freePort();
    const blocker = http.createServer((req, res) => res.end('busy'));
    await new Promise((resolve, reject) => {
      blocker.once('error', reject);
      blocker.listen(busyPort, '0.0.0.0', resolve);
    });
    try {
      const fallback = await startServer({ share: true, port: busyPort, mapFile: map9, keysFile: keys9 });
      current = fallback.child;
      assert(fallback.port > busyPort && fallback.port <= busyPort + 20, `server falls back to the next free port (${busyPort} -> ${fallback.port})`);
      const out9 = fallback.logs.join('');
      assert(out9.includes(`PORT=${busyPort} is busy; using port ${fallback.port} instead.`), 'explicit busy PORT fallback is explained in the output');
      const link9 = [...out9.matchAll(/^Team link: (http:\/\/\S+)$/gm)].map((m) => m[1]);
      assert(link9.length === 1, 'fallback start prints one team link');
      assert(new URL(link9[0]).port === String(fallback.port), 'fallback team link uses the real port');
      const keys9Read = JSON.parse(fs.readFileSync(keys9, 'utf8')).team;
      assert(new URL(link9[0]).hash.slice(1) === keys9Read, 'fallback team link carries the team key');
      const map9Res = await call(fallback.base, 'GET', '/api/map', { key: keys9Read });
      assert(map9Res.status === 200 && map9Res.body.boxes.length === 5, 'fallback server answers on the real port');
      const blockerPage = await new Promise((resolve, reject) => {
        http.get({ host: '127.0.0.1', port: busyPort, path: '/' }, (res) => {
          let body = '';
          res.on('data', (c) => { body += c; });
          res.on('end', () => resolve(body));
        }).on('error', reject);
      });
      assert(blockerPage === 'busy', 'the original port stays with the other program');
      await stopServer(current);
      current = null;
    } finally {
      await new Promise((resolve) => blocker.close(resolve));
    }

    console.log(`\nPASS: ${checks} team-mode checks passed.`);
  } finally {
    for (const s of streams) { try { s.close(); } catch {} }
    for (const c of children) {
      if (c.exitCode === null) await stopServer(c);
    }
    for (const d of cleanupDirs) {
      try { fs.rmSync(d, { recursive: true, force: true }); } catch {}
    }
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
