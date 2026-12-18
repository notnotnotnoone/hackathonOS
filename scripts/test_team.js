// Plain-node check for LAN team mode: per-person keys, /api/me, and the owner line.
// Run with: node scripts/test_team.js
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

async function startServer({ share = false, port, mapFile, keysFile, people }) {
  const logs = [];
  const args = [SERVER];
  if (share) args.push('--share');
  if (people) args.push('--people', people);
  const env = { ...process.env, PORT: String(port), HOS_MAP: mapFile };
  if (keysFile) env.HOS_KEYS = keysFile;
  else delete env.HOS_KEYS;
  const child = spawn(process.execPath, args, { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  child.stdout.on('data', (d) => logs.push(d.toString()));
  child.stderr.on('data', (d) => logs.push(d.toString()));
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error(`server exited early:\n${logs.join('')}`);
    const out = logs.join('');
    const ready = out.includes(`HackathonOS: http://localhost:${port}`) && (!share || out.includes(`http://localhost:${port}/#`));
    if (ready) return { base: `http://127.0.0.1:${port}`, child, logs };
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

async function call(base, method, pathname, { key, via = 'header', body } = {}) {
  const headers = {};
  let url = base + pathname;
  if (key !== undefined && key !== null) {
    if (via === 'query') url += (url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key);
    else headers['x-hos'] = key;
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

const core = (m) => JSON.stringify({ idea: m.idea, open: m.open, boxes: m.boxes, links: m.links, slice: m.slice });

async function waitFor(fn, label, tries = 100) {
  for (let i = 0; i < tries; i++) {
    const value = fn();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`timed out waiting for ${label}`);
}

function personLinks(logs, names) {
  const out = [];
  const re = new RegExp(`^(${names.join('|')}): (http://\\S+)$`, 'gm');
  let m;
  while ((m = re.exec(logs))) out.push({ person: m[1], url: m[2] });
  return out;
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-team-'));
  const mapFile = path.join(tmp, 'map.json');
  const keysFile = path.join(tmp, 'keys.json');
  fs.writeFileSync(mapFile, JSON.stringify(SEED, null, 2));
  let current = null;

  try {
    const port = await freePort();
    const names = ['Owner', 'Jeremy', 'Gretzky'];

    console.log('1. shared start creates keys once and prints one link per person per address');
    let srv = await startServer({ share: true, port, mapFile, keysFile });
    current = srv.child;
    assert(fs.existsSync(keysFile), 'keys.json is created in HOS_KEYS on --share');
    const keys = JSON.parse(fs.readFileSync(keysFile, 'utf8'));
    assert(names.every((n) => typeof keys[n] === 'string' && keys[n].length >= 8), 'keys.json holds a key for Owner, Jeremy and Gretzky');
    assert(new Set(names.map((n) => keys[n])).size === 3, 'three people get three different keys');
    const links = personLinks(srv.logs.join(''), names);
    for (const name of names) assert(links.some((l) => l.person === name), `${name} gets a printed team link`);
    const byAddr = new Map();
    for (const l of links) {
      const u = new URL(l.url);
      const addr = `${u.hostname}:${u.port}`;
      if (!byAddr.has(addr)) byAddr.set(addr, new Map());
      byAddr.get(addr).set(l.person, u.hash.slice(1));
    }
    for (const [addr, m] of byAddr) {
      assert(names.every((n) => m.has(n)), `address ${addr} prints a link for every person`);
      assert(new Set(names.map((n) => m.get(n))).size === 3, `address ${addr}: three people get three different links`);
      assert(names.every((n) => m.get(n) === keys[n]), `address ${addr}: link keys match keys.json`);
    }

    console.log('1b. share mode prints a scannable QR block for each network link');
    const qrcode = require(path.join(ROOT, 'qr.js'));
    const lanLinks = links.filter((l) => !l.url.includes('localhost'));
    const qrLinks = lanLinks.length ? lanLinks : links;
    const lastQrBlock = qrcode.terminal(qrLinks[qrLinks.length - 1].url);
    const shareLogs = await waitFor(() => {
      const out = srv.logs.join('');
      return out.includes('Scan a QR code') && out.includes(qrcode.terminal(qrLinks[0].url)) && out.includes(lastQrBlock) ? out : '';
    }, 'share banner with QR codes');
    for (const l of qrLinks) assert(shareLogs.includes(qrcode.terminal(l.url)), `QR block is printed for ${l.person} at ${new URL(l.url).host}`);
    assert(!shareLogs.includes('\x1b['), 'piped terminal output stays plain text (no ANSI codes in logs)');

    console.log('1c. /api/share returns every link and QR SVG to Owner only');
    const noShare = await startServer({ share: false, port: await freePort(), mapFile, keysFile: path.join(tmp, 'noshare-keys.json') });
    const localShare = await call(noShare.base, 'GET', '/api/share', { key: '1' });
    assert(localShare.status === 404 && localShare.body.error === 'share mode is off', 'local mode has no /api/share (404)');
    await stopServer(noShare.child);
    const ownerShare = await call(srv.base, 'GET', '/api/share', { key: keys.Owner });
    assert(ownerShare.status === 200 && Array.isArray(ownerShare.body.addresses) && ownerShare.body.addresses.length >= 1, 'Owner gets /api/share with at least one address');
    assert(ownerShare.body.people.length === 3 && ownerShare.body.people[0].owner === true && ownerShare.body.people[1].owner === false, '/api/share lists three people, first is Owner');
    for (const p of ownerShare.body.people) {
      assert(p.links.length === ownerShare.body.addresses.length, `${p.person} has one link per address`);
      for (const link of p.links) {
        const u = new URL(link.url);
        assert(u.hash.slice(1) === keys[p.person] && link.svg.startsWith('<svg ') && link.svg.includes('fill="#000"'), `${p.person} ${link.address}: URL uses their key and includes a QR SVG`);
      }
    }
    const jeremyShare = await call(srv.base, 'GET', '/api/share', { key: keys.Jeremy });
    assert(jeremyShare.status === 403 && jeremyShare.body.error === 'owner only', 'Jeremy calling /api/share gets 403 owner only');
    const badShare = await call(srv.base, 'GET', '/api/share', { key: 'wrong' });
    assert(badShare.status === 401, 'wrong key on /api/share is 401');

    console.log('2. /api/me and key via header or ?key=');
    const meOwner = await call(srv.base, 'GET', '/api/me', { key: keys.Owner });
    assert(meOwner.status === 200 && meOwner.body.person === 'Owner' && meOwner.body.owner === true, '/api/me Owner shows person Owner, owner true');
    assert(Array.isArray(meOwner.body.people) && meOwner.body.people.join(',') === 'Owner,Jeremy,Gretzky', '/api/me lists the three people');
    const meJeremy = await call(srv.base, 'GET', '/api/me', { key: keys.Jeremy, via: 'query' });
    assert(meJeremy.status === 200 && meJeremy.body.person === 'Jeremy' && meJeremy.body.owner === false, '/api/me Jeremy via ?key= shows person Jeremy, owner false');
    const mapQuery = await call(srv.base, 'GET', '/api/map', { key: keys.Gretzky, via: 'query' });
    assert(mapQuery.status === 200 && mapQuery.body.boxes.length === 5, '?key= works on /api/map');

    console.log('3. wrong or missing key is 401 JSON');
    for (const [label, opts] of [
      ['no key', {}],
      ['wrong header key', { key: 'deadbeef' }],
      ['wrong query key', { key: 'deadbeef', via: 'query' }],
      ['Owner key on query? no, Jeremy key as wrong header', { key: 'nope' }],
    ]) {
      const r = await call(srv.base, 'GET', '/api/map', opts);
      assert(r.status === 401 && r.body && r.body.error === 'bad key', `${label} returns 401 {error:'bad key'}`);
    }
    const badMe = await call(srv.base, 'GET', '/api/me', { key: 'wrong' });
    assert(badMe.status === 401 && badMe.body.error === 'bad key', 'wrong key on /api/me is 401');
    const badOp = await call(srv.base, 'POST', '/api/op', { key: 'wrong', body: { op: 'open' } });
    assert(badOp.status === 401 && badOp.body.error === 'bad key', 'wrong key on /api/op is 401');

    console.log('4. keys survive a restart');
    const keyText = fs.readFileSync(keysFile, 'utf8');
    await stopServer(current);
    current = null;
    srv = await startServer({ share: true, port, mapFile, keysFile });
    current = srv.child;
    assert(fs.readFileSync(keysFile, 'utf8') === keyText, 'keys.json is unchanged after restart');
    const meAfter = await call(srv.base, 'GET', '/api/me', { key: keys.Jeremy });
    assert(meAfter.status === 200 && meAfter.body.person === 'Jeremy', 'Jeremy key still maps to Jeremy after restart');

    const getMap = async () => (await call(srv.base, 'GET', '/api/map', { key: keys.Owner })).body;
    const postAs = async (person, body) => call(srv.base, 'POST', '/api/op', { key: keys[person], body });
    const getHistory = async () => (await call(srv.base, 'GET', '/api/history', { key: keys.Owner })).body;

    console.log('5. everyone can open? (no: Owner opens), add child, claim, edit notes');
    const openRes = await postAs('Owner', { op: 'open' });
    assert(openRes.status === 200 && openRes.body.open === true, 'Owner opens the map');

    const addChild = await postAs('Jeremy', { op: 'add', parent: 'voice', title: 'Mic', x: 40, y: 300, who: 'Jeremy' });
    assert(addChild.status === 200 && addChild.body.boxes.some((b) => b.title === 'Mic' && b.parent === 'voice'), 'Jeremy adds a child box under Voice');
    const micId = addChild.body.boxes.find((b) => b.title === 'Mic').id;
    let hist = await getHistory();
    assert(hist[0].by === 'Jeremy', 'history snapshot records the person from the key (by Jeremy)');

    const claimOwn = await postAs('Jeremy', { op: 'claim', id: micId, who: 'Jeremy-agent-1' });
    let mic = claimOwn.body.boxes.find((b) => b.id === micId);
    assert(claimOwn.status === 200 && mic.owner === 'Jeremy-agent-1' && mic.status === 'building', 'Jeremy claims a box; agent label stays in owner');
    assert(mic.by === 'Jeremy' && !!mic.claimedAt, 'box claim records person separately in by');

    const claimSpoof = await postAs('Jeremy', { op: 'claim', id: 'question-card', who: 'Owner' });
    const qc = claimSpoof.body.boxes.find((b) => b.id === 'question-card');
    assert(claimSpoof.status === 200 && qc.owner === 'Owner' && qc.by === 'Jeremy', 'claim records by from the key even if the body claims another who');
    hist = await getHistory();
    assert(hist[0].by === 'Jeremy' && hist[0].who === 'Owner', 'history records by from key and who label from body');

    const editNote = await postAs('Jeremy', { op: 'edit', id: 'voice', note: 'hold to talk', status: 'building', x: 45, y: 42 });
    const voiceAfterEdit = editNote.body.boxes.find((b) => b.id === 'voice');
    assert(editNote.status === 200 && voiceAfterEdit.note === 'hold to talk' && voiceAfterEdit.status === 'building' && voiceAfterEdit.x === 45, 'Jeremy edits note/status/x/y of a top-level box');

    const editChildTitle = await postAs('Jeremy', { op: 'edit', id: micId, title: 'Microphone' });
    assert(editChildTitle.status === 200 && editChildTitle.body.boxes.find((b) => b.id === micId).title === 'Microphone', 'Jeremy can rename a child box');

    console.log('6. owner-only ops from Jeremy become needs entries and leave the map unchanged');
    const expectRefused = async (label, op, expect) => {
      const before = await getMap();
      const r = await postAs('Jeremy', op);
      const after = await getMap();
      assert(r.status === 200 && r.body && r.body.refused === true && r.body.reason === 'owner-only' && typeof r.body.needsId === 'string', `${label}: refused with 200 {refused, reason, needsId}`);
      assert(core(after) === core(before), `${label}: map unchanged`);
      assert(after.revision === before.revision + 1, `${label}: needs entry saved as one new revision`);
      const entry = after.needs.find((n) => n.id === r.body.needsId);
      assert(!!entry, `${label}: needsId points at a real needs entry`);
      assert(entry.by === 'Jeremy', `${label}: needs entry records by Jeremy`);
      assert(entry.text.startsWith('Jeremy asked to '), `${label}: text starts with "Jeremy asked to " (${entry.text})`);
      if (expect.text) assert(entry.text.includes(expect.text), `${label}: text mentions ${expect.text} (${entry.text})`);
      if (expect.box !== undefined) assert(entry.box === expect.box, `${label}: entry carries box ${JSON.stringify(expect.box)}`);
      return entry;
    };

    await expectRefused('rename top-level', { op: 'edit', id: 'voice', title: 'Speech', who: 'Jeremy' }, { text: 'rename "Voice" to "Speech"', box: 'voice' });
    await expectRefused('link change', { op: 'link', a: 'voice', b: 'screen', who: 'Jeremy' }, { text: 'link', box: 'voice' });
    await expectRefused('unlink change', { op: 'link', a: 'voice', b: 'quiz', who: 'Jeremy' }, { text: 'unlink', box: 'voice' });
    await expectRefused('delete top-level', { op: 'delete', id: 'screen', who: 'Jeremy' }, { text: 'delete "Screen"', box: 'screen' });
    await expectRefused('add top-level', { op: 'add', parent: null, title: 'Top', who: 'Jeremy' }, { text: 'add a top-level box "Top"', box: null });
    await expectRefused('idea', { op: 'idea', text: 'New idea', who: 'Jeremy' }, { text: 'change the idea', box: null });
    await expectRefused('trace', { op: 'trace', id: 'quiz', who: 'Jeremy' }, { text: 'trace', box: 'quiz' });
    await expectRefused('build', { op: 'build', who: 'Jeremy' }, { text: 'build', box: null });
    await expectRefused('restore', { op: 'restore', revision: 1, who: 'Jeremy' }, { text: 'restore revision 1', box: null });

    const closeRes = await postAs('Owner', { op: 'open' });
    assert(closeRes.status === 200 && closeRes.body.open === false, 'Owner closes the map');
    await expectRefused('open', { op: 'open', who: 'Jeremy' }, { text: 'open the map', box: null });
    await postAs('Owner', { op: 'open' });

    const beforeImport = await getMap();
    const importRes = await postAs('Jeremy', {
      op: 'import',
      who: 'Jeremy',
      boxes: [{ title: 'Top A', x: 40, y: 400 }, { title: 'Top B', x: 250, y: 400 }],
      links: [['Top A', 'Top B']],
    });
    const afterImport = await getMap();
    assert(importRes.status === 200 && importRes.body.refused === true && importRes.body.reason === 'owner-only' && typeof importRes.body.needsId === 'string', 'Jeremy importing top-level boxes is refused with needsId');
    assert(core(afterImport) === core(beforeImport), 'top-level import leaves boxes and links unchanged');
    const importNeeds = afterImport.needs.filter((n) => n.text.includes('asked to') && (n.text.includes('Top A') || n.text.includes('Top B') || n.text.includes('link')));
    assert(importNeeds.some((n) => n.text === 'Jeremy asked to add top-level box "Top A"' && n.by === 'Jeremy'), 'Top A becomes a needs request');
    assert(importNeeds.some((n) => n.text === 'Jeremy asked to add top-level box "Top B"' && n.by === 'Jeremy'), 'Top B becomes a needs request');
    assert(importNeeds.some((n) => n.text.startsWith('Jeremy asked to link')), 'import link becomes a needs request');
    assert(afterImport.needs.some((n) => n.id === importRes.body.needsId), 'refused import needsId exists');

    console.log('7. Jeremy may import child boxes only');
    const childImport = await postAs('Jeremy', {
      op: 'import',
      who: 'Jeremy',
      boxes: [{ title: 'Child import', parent: 'voice', x: 40, y: 430 }],
      links: [],
    });
    assert(childImport.status === 200 && !childImport.body.refused, 'child-only import returns the map normally');
    assert(childImport.body.boxes.some((b) => b.title === 'Child import' && b.parent === 'voice'), 'child-only import adds the child box');

    console.log('8. resolve rules');
    const ownerFlag = await postAs('Owner', { op: 'flag', id: 'quiz', who: 'Owner', text: 'Owner question' });
    const ownerNeed = ownerFlag.body.needs.find((n) => n.text === 'Owner question');
    assert(ownerNeed && ownerNeed.by === 'Owner', 'Owner flag stored with by Owner');
    const badResolve = await postAs('Jeremy', { op: 'resolve', id: ownerNeed.id });
    assert(badResolve.status === 200 && badResolve.body.refused === true, 'Jeremy cannot resolve an Owner needs entry');
    assert((await getMap()).needs.some((n) => n.id === ownerNeed.id), 'Owner entry survives a refused resolve');

    const myFlag = await postAs('Jeremy', { op: 'flag', id: 'voice', who: 'Jeremy', text: 'Jeremy question' });
    const myNeed = myFlag.body.needs.find((n) => n.text === 'Jeremy question');
    assert(myNeed && myNeed.by === 'Jeremy', 'Jeremy flag stored with by Jeremy');
    const ownResolve = await postAs('Jeremy', { op: 'resolve', id: myNeed.id });
    assert(ownResolve.status === 200 && !ownResolve.body.refused, 'Jeremy resolves his own flag');
    assert(!ownResolve.body.needs.some((n) => n.id === myNeed.id), 'Jeremy flag removed');

    console.log('9. Owner does all of it');
    const ownerRename = await postAs('Owner', { op: 'edit', id: 'voice', title: 'Speech' });
    assert(ownerRename.status === 200 && ownerRename.body.boxes.find((b) => b.id === 'voice').title === 'Speech', 'Owner renames a top-level box');
    const ownerLink = await postAs('Owner', { op: 'link', a: 'quiz', b: 'screen' });
    assert(ownerLink.status === 200 && ownerLink.body.links.some(([a, b]) => (a === 'quiz' && b === 'screen') || (a === 'screen' && b === 'quiz')), 'Owner changes links');
    const ownerAdd = await postAs('Owner', { op: 'add', parent: null, title: 'Temp top', x: 40, y: 520 });
    assert(ownerAdd.status === 200, 'Owner adds a top-level box');
    const tempTop = ownerAdd.body.boxes.find((b) => b.title === 'Temp top');
    const ownerDelete = await postAs('Owner', { op: 'delete', id: tempTop.id });
    assert(ownerDelete.status === 200 && !ownerDelete.body.boxes.some((b) => b.id === tempTop.id), 'Owner deletes a top-level box');
    const ownerIdea = await postAs('Owner', { op: 'idea', text: 'A study app' });
    assert(ownerIdea.status === 200 && ownerIdea.body.idea === 'A study app', 'Owner changes the idea');
    const ownerTrace = await postAs('Owner', { op: 'trace', id: 'quiz' });
    assert(ownerTrace.status === 200 && ownerTrace.body.slice.includes('quiz'), 'Owner traces a box');
    const ownerBuild = await postAs('Owner', { op: 'build' });
    assert(ownerBuild.status === 200 && ownerBuild.body.boxes.find((b) => b.id === 'quiz').status === 'building', 'Owner builds the slice');
    const ownerOpen = await postAs('Owner', { op: 'open' });
    assert(ownerOpen.status === 200 && ownerOpen.body.open === false, 'Owner closes the map');
    const ownerImport = await postAs('Owner', {
      op: 'import',
      who: 'Owner',
      boxes: [{ title: 'Owner top', x: 670, y: 40 }],
      links: [],
    });
    assert(ownerImport.status === 200 && ownerImport.body.boxes.some((b) => b.title === 'Owner top' && b.parent === null), 'Owner imports a top-level box');
    const ownerResolve = await postAs('Owner', { op: 'resolve', id: ownerNeed.id, solid: false });
    assert(ownerResolve.status === 200 && !ownerResolve.body.needs.some((n) => n.id === ownerNeed.id), 'Owner resolves any needs entry');
    const histBeforeRestore = await getHistory();
    const restoreTo = histBeforeRestore[10].revision;
    const ownerRestore = await postAs('Owner', { op: 'restore', revision: restoreTo });
    assert(ownerRestore.status === 200 && ownerRestore.body.revision === histBeforeRestore[0].revision + 1, 'Owner restores an old revision as a new revision');
    hist = await getHistory();
    assert(hist[0].by === 'Owner', 'history records Owner restores with by Owner');

    console.log('10. local mode without --share stays as today (key 1 = Owner)');
    await stopServer(current);
    current = null;
    const localKeys = path.join(tmp, 'local-keys.json');
    const local = await startServer({ share: false, port, mapFile, keysFile: localKeys });
    current = local.child;
    assert(!fs.existsSync(localKeys), 'local mode does not create keys.json');
    const localMe = await call(local.base, 'GET', '/api/me', { key: '1' });
    assert(localMe.status === 200 && localMe.body.person === 'Owner' && localMe.body.owner === true && localMe.body.local === true, 'local /api/me is person Owner, owner true, local true');
    const localWrong = await call(local.base, 'GET', '/api/map', { key: 'nope' });
    assert(localWrong.status === 401 && localWrong.body.error === 'bad key', 'local mode rejects keys other than 1');
    const localOp = await call(local.base, 'POST', '/api/op', { key: '1', body: { op: 'edit', id: 'voice', title: 'Local rename', who: 'Jeremy' } });
    assert(localOp.status === 200 && localOp.body.boxes.find((b) => b.id === 'voice').title === 'Local rename', 'local mode applies an op immediately (no owner line)');
    await stopServer(current);
    current = null;

    console.log('11. --people configures names and the first person is Owner');
    const customKeys = path.join(tmp, 'custom-keys.json');
    const custom = await startServer({ share: true, port, mapFile, keysFile: customKeys, people: 'Alice,Bob,Carol' });
    current = custom.child;
    const ck = JSON.parse(fs.readFileSync(customKeys, 'utf8'));
    assert(JSON.stringify(Object.keys(ck)) === JSON.stringify(['Alice', 'Bob', 'Carol']), '--people creates keys for Alice, Bob, Carol');
    const cLinks = personLinks(custom.logs.join(''), ['Alice', 'Bob', 'Carol']);
    assert(cLinks.some((l) => l.person === 'Alice') && cLinks.some((l) => l.person === 'Bob'), 'custom names are printed with their links');
    const aliceMe = await call(custom.base, 'GET', '/api/me', { key: ck.Alice });
    const bobMe = await call(custom.base, 'GET', '/api/me', { key: ck.Bob });
    assert(aliceMe.body.owner === true && bobMe.body.owner === false && bobMe.body.person === 'Bob', 'first person is owner, second is not');
    const bobRename = await call(custom.base, 'POST', '/api/op', { key: ck.Bob, body: { op: 'edit', id: 'voice', title: 'Bob rename' } });
    assert(bobRename.status === 200 && bobRename.body.refused === true, 'Bob rename becomes a request');
    const cMap = (await call(custom.base, 'GET', '/api/map', { key: ck.Alice })).body;
    const cNeed = cMap.needs.find((n) => n.id === bobRename.body.needsId);
    assert(cNeed && cNeed.text === 'Bob asked to rename "Local rename" to "Bob rename"' && cNeed.by === 'Bob', 'request names Bob and the top-level title');
    const aliceRename = await call(custom.base, 'POST', '/api/op', { key: ck.Alice, body: { op: 'edit', id: 'voice', title: 'Alice rename' } });
    assert(aliceRename.status === 200 && aliceRename.body.boxes.find((b) => b.id === 'voice').title === 'Alice rename', 'Alice (owner) renames directly');

    console.log(`\nPASS: ${checks} team-mode checks passed.`);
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
