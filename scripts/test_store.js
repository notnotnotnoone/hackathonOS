// Plain-node check for the shared map store (no dependencies; uses built-in fetch).
// Run with: node scripts/test_store.js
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
  if (child.exitCode !== null) return;
  child.kill();
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    new Promise((resolve) => setTimeout(resolve, 2000)),
  ]);
}

async function call(base, method, pathname, body) {
  const headers = { 'x-hos': '1' };
  const init = { method, headers };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(base + pathname, init);
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, body: json };
}

const post = (base, body) => call(base, 'POST', '/api/op', body);
const getMap = async (base) => (await call(base, 'GET', '/api/map')).body;
const getHistory = async (base) => (await call(base, 'GET', '/api/history')).body;

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-store-'));
  const mapFile = path.join(tmp, 'map.json');
  const historyDir = path.join(tmp, 'history');
  let child = null;

  try {
    console.log('1. start empty and send 20 concurrent adds');
    const first = await startServer(mapFile);
    child = first.child;
    const base = first.base;
    const zero = await getMap(base);
    assert(zero.revision === 0 && zero.boxes.length === 0, 'empty map starts at revision 0');

    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        post(base, { op: 'add', title: `Box ${i}`, x: i * 10, y: 0, who: 'Tester' }),
      ),
    );
    assert(results.every((r) => r.status === 200), 'all 20 concurrent POSTs return 200');
    const afterConcurrent = await getMap(base);
    assert(afterConcurrent.revision === 20, `revision increments to 20 (got ${afterConcurrent.revision})`);
    assert(afterConcurrent.boxes.length === 20, `all 20 boxes land (got ${afterConcurrent.boxes.length})`);
    assert(new Set(afterConcurrent.boxes.map((b) => b.title)).size === 20, 'all 20 box titles are present');
    const revs = results.map((r) => r.body.revision).sort((a, b) => a - b);
    assert(revs.every((v, i) => v === i + 1), 'each concurrent save got its own 1..20 revision');

    console.log('2. baseRevision rebased flag');
    const rebased = await post(base, { op: 'idea', text: 'Study app', baseRevision: 5, who: 'Tester' });
    assert(rebased.status === 200 && rebased.body.rebased === true, 'stale baseRevision applies and returns rebased:true');
    assert(rebased.body.revision === 21 && rebased.body.idea === 'Study app', 'rebased op saved at revision 21');
    const currentBase = await post(base, { op: 'idea', text: 'Study app v2', baseRevision: 21, who: 'Tester' });
    assert(currentBase.status === 200 && currentBase.body.rebased === undefined, 'current baseRevision has no rebased flag');
    assert(currentBase.body.revision === 22, 'saved at revision 22');

    console.log('3. history cap at 50 and restore');
    for (let i = 0; i < 38; i++) {
      const r = await post(base, { op: 'add', title: `Extra ${i}`, x: 0, y: i * 10, who: 'Tester' });
      assert(r.status === 200, `extra add ${i} saved`);
    }
    const beforeRestore = await getMap(base);
    assert(beforeRestore.revision === 60 && beforeRestore.boxes.length === 58, 'reached revision 60 with 58 boxes');
    let history = await getHistory(base);
    assert(Array.isArray(history) && history.length === 50, `history is capped at 50 (got ${history.length})`);
    assert(history[0].revision === 60 && history[49].revision === 11, `history keeps newest 50 revisions 11..60 (got ${history[0].revision}..${history[49].revision})`);
    assert(history.every((h) => Number.isInteger(h.revision) && !Number.isNaN(Date.parse(h.at))), 'history entries carry revision and valid ISO at');
    assert(history[0].who === 'Tester', 'history entry carries who when known');
    assert(fs.readdirSync(historyDir).filter((f) => f.endsWith('.json')).length === 50, 'history directory holds 50 snapshot files');

    const restored = await post(base, { op: 'restore', revision: 12, who: 'Tester2' });
    assert(restored.status === 200, 'restore returns 200');
    assert(restored.body.revision === 61, `restore creates a new revision 61 (got ${restored.body.revision})`);
    assert(restored.body.boxes.length === 12, `restore brings back the 12-box snapshot (got ${restored.body.boxes.length})`);
    assert(restored.body.idea === '', 'restore brings back the older idea text');
    const afterRestore = await getMap(base);
    assert(afterRestore.revision === 61 && afterRestore.boxes.length === 12, 'GET /api/map serves the restored revision');
    history = await getHistory(base);
    assert(history.length === 50 && history[0].revision === 61 && history[0].who === 'Tester2', 'history records the restore as newest');
    const badRestore = await post(base, { op: 'restore', revision: 9999 });
    assert(badRestore.status === 400 && typeof badRestore.body.error === 'string', 'restoring unknown revision returns 400 JSON');
    assert((await getMap(base)).revision === 61, 'failed restore does not change revision');

    console.log('4. corrupt file safety');
    const good = await getMap(base);
    fs.writeFileSync(mapFile, '{ this is not valid json', 'utf8');
    for (let i = 0; i < 3; i++) {
      const r = await call(base, 'GET', '/api/map');
      assert(r.status === 200, `GET /api/map stays 200 while file is corrupt (try ${i + 1})`);
      const notice = `map.json was broken; serving last good version (rev ${good.revision})`;
      const hits = r.body.needs.filter((n) => n.text === notice);
      assert(hits.length === 1, `exactly one broken-map needs entry on try ${i + 1}`);
      assert(r.body.revision === good.revision && r.body.boxes.length === 12, 'last good map is still served');
    }
    const warnLines = first.logs.join('').split(/\r?\n/).filter((l) => l.includes('[hos] map.json was broken'));
    assert(warnLines.length === 1, `broken file logs exactly one warning line (got ${warnLines.length})`);
    fs.writeFileSync(mapFile, '{"boxes":"not an array"}', 'utf8');
    const wrongTypes = await call(base, 'GET', '/api/map');
    assert(wrongTypes.status === 200 && wrongTypes.body.revision === good.revision, 'wrong-type JSON keeps last good map');
    assert(wrongTypes.body.needs.filter((n) => n.text.includes('map.json was broken')).length === 1, 'wrong-type JSON in same episode adds no second notice');

    const fixed = { ...good, idea: 'Fixed by hand', needs: [] };
    fs.writeFileSync(mapFile, JSON.stringify(fixed, null, 2), 'utf8');
    const adopted = await getMap(base);
    assert(adopted.idea === 'Fixed by hand' && adopted.revision === good.revision, 'valid hand-fixed file is adopted again');
    assert(adopted.needs.length === 0, 'adopted map uses the fixed file contents');

    const id0 = fixed.boxes[0].id;
    const id1 = fixed.boxes[1].id;
    const messy = {
      ...fixed,
      boxes: fixed.boxes.map((b, i) =>
        i === 0 ? { ...b, parent: id1, title: 'T'.repeat(200) } : i === 1 ? { ...b, parent: id0 } : b,
      ),
      links: [['ghost-a', 'ghost-b'], [id0, id1]],
      slice: ['ghost-a', id0],
      needs: [
        { id: 'ghost-need', from: 'x', box: 'ghost-a', text: 'points at nothing' },
        { id: 'long-need', from: 'o'.repeat(100), box: null, text: 'z'.repeat(900) },
      ],
    };
    fs.writeFileSync(mapFile, JSON.stringify(messy, null, 2), 'utf8');
    const cleaned = await getMap(base);
    assert(cleaned.boxes.length === 12, 'normalise keeps valid boxes');
    assert(cleaned.boxes[0].title.length === 60, 'normalise clamps long box titles to 60 chars');
    let cycle = false;
    for (const b of cleaned.boxes) {
      const seen = new Set();
      let cur = b;
      while (cur) {
        if (seen.has(cur.id)) { cycle = true; break; }
        seen.add(cur.id);
        cur = cur.parent ? cleaned.boxes.find((x) => x.id === cur.parent) : null;
      }
    }
    assert(!cycle, 'normalise breaks parent cycles');
    assert(cleaned.links.length === 1 && cleaned.links[0][0] === id0, 'normalise drops links to unknown boxes');
    assert(cleaned.slice.length === 1 && cleaned.slice[0] === id0, 'normalise drops slice ids for unknown boxes');
    assert(cleaned.needs.length === 1 && cleaned.needs[0].id === 'long-need', 'normalise drops needs for unknown boxes');
    assert(cleaned.needs[0].from.length === 40 && cleaned.needs[0].text.length === 500, 'normalise clamps need strings');
    fs.writeFileSync(mapFile, JSON.stringify(fixed, null, 2), 'utf8');
    const readopted = await getMap(base);
    assert(readopted.needs.length === 0 && readopted.boxes[0].title === fixed.boxes[0].title, 'clean file re-adopted after messy one');

    console.log('5. garbage and malformed ops');
    const garbage = await post(base, { op: 'garbage' });
    assert(garbage.status === 400 && garbage.body && typeof garbage.body.error === 'string', 'unknown op returns 400 JSON');
    assert((await getMap(base)).revision === good.revision, 'unknown op without who does not change the map');
    const garbageWho = await post(base, { op: 'garbage', who: 'Tester3' });
    assert(garbageWho.status === 400, 'unknown op with who still returns 400 JSON');
    const afterWho = await getMap(base);
    assert(afterWho.revision === good.revision + 1, 'unknown op with who adds a needs entry as new revision');
    assert(afterWho.needs.some((n) => n.from === 'Tester3' && n.text.includes('Could not apply op')), 'needs entry records who and failure');
    const malformed = await post(base, { op: 'edit' });
    assert(malformed.status === 400, 'malformed known op missing id returns 400 JSON');
    assert((await getMap(base)).revision === afterWho.revision, 'malformed op without who does not change revision');
    const malformedWho = await post(base, { op: 'link', a: 'only-one', who: 'Tester4' });
    assert(malformedWho.status === 400, 'malformed link with who returns 400 JSON');
    assert((await getMap(base)).needs.length === afterWho.needs.length + 1, 'malformed op with who adds one needs entry');
    const badJson = await post(base, '{bad json');
    assert(badJson.status === 400 && badJson.body && typeof badJson.body.error === 'string', 'invalid JSON body returns 400 JSON');
    const afterBad = await getMap(base);
    assert(afterBad.revision === afterWho.revision + 1, 'revision moved once for the malformed-with-who op');
    assert(afterBad.boxes.length === 12 && afterBad.idea === 'Fixed by hand', 'server state still intact and alive after bad ops');

    console.log('6. deleted map file recovers from history');
    fs.unlinkSync(mapFile);
    const recovered = await call(base, 'GET', '/api/map');
    assert(recovered.status === 200, 'GET /api/map stays 200 when file is deleted');
    assert(recovered.body.revision === afterBad.revision, `recovered newest history revision ${afterBad.revision}`);
    assert(recovered.body.boxes.length === 12 && recovered.body.idea === 'Fixed by hand', 'recovered state matches newest history snapshot');
    const afterDelete = await post(base, { op: 'add', title: 'After delete', who: 'Tester3' });
    assert(afterDelete.status === 200 && afterDelete.body.revision === afterBad.revision + 1, 'new op after delete saves a newer revision');
    assert(fs.existsSync(mapFile), 'map file is recreated on save');
    assert((await getMap(base)).boxes.length === 13, 'new box persisted after delete recovery');

    console.log('7. startup with missing map file recovers newest snapshot');
    const savedRev = afterDelete.body.revision;
    await stopServer(child);
    child = null;
    fs.unlinkSync(mapFile);
    const second = await startServer(mapFile);
    child = second.child;
    const cold = await getMap(second.base);
    assert(cold.revision === savedRev, `cold start recovered revision ${savedRev} (got ${cold.revision})`);
    assert(cold.boxes.length === 13 && cold.boxes.some((b) => b.title === 'After delete' || b.title === 'New box'), 'cold start recovered newest boxes');
    const hist2 = await getHistory(second.base);
    assert(hist2.length === 50, 'history still capped at 50 after restart');

    console.log(`\nPASS: ${checks} canvas-data-store + bad-file-safety checks passed.`);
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
