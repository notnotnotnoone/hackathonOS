// Plain-node check for box file ownership: ownerOf, op files, GET /api/where,
// hos files, hos where and loud offline failures.
// Run with: node scripts/test_box_file_ownership.js
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');
const HOS_JS = path.join(ROOT, 'tools', 'hos.js');
const { ownerOf, cleanFiles } = require(path.join(ROOT, 'tools', 'ownership.js'));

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

async function startServer(mapFile, home) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const logs = [];
  const child = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), HOS_MAP: mapFile, HOME: home, USERPROFILE: home },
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

const post = (base, body, name = 'Tester') => call(base, 'POST', '/api/op', body, name);
const where = async (base, file) => {
  const r = await call(base, 'GET', `/api/where?file=${encodeURIComponent(file)}`);
  return r;
};

function runHos(args, env) {
  return spawnSync(process.execPath, [HOS_JS, ...args], {
    cwd: ROOT,
    env,
    encoding: 'utf8',
  });
}

function seedMap(boxes) {
  return {
    idea: 'Study app',
    open: true,
    boxes: boxes.map((b, i) => ({
      id: b.id, parent: b.parent || null, title: b.title, note: '',
      x: 40 + i * 200, y: 60, status: 'ghost', owner: '',
    })),
    links: [],
    slice: [],
    needs: [],
  };
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-ownership-'));
  const home = path.join(tmp, 'home');
  fs.mkdirSync(home, { recursive: true });
  const mapFile = path.join(tmp, 'map.json');
  const boxes = [
    { id: 'v1', parent: null, title: 'Voice' },
    { id: 'w2', parent: 'v1', title: 'Waveform' },
    { id: 'q3', parent: null, title: 'Quiz' },
    { id: 's4', parent: null, title: 'Screen' },
  ];
  fs.writeFileSync(mapFile, JSON.stringify(seedMap(boxes), null, 2));

  try {
    console.log('0. pure ownerOf and cleanFiles');
    const pureMap = {
      boxes: [
        { id: 'v', parent: null, title: 'Voice' },
        { id: 'w', parent: 'v', title: 'Waveform', files: ['tests/waveform.test.js', 'shared/audio/**', 'voice/legacy.js'] },
        { id: 'q', parent: null, title: 'Quiz', files: ['shared/theme.css'] },
        { id: 's', parent: null, title: 'Screen', files: ['shared/theme.css'] },
      ],
    };
    assert(ownerOf(pureMap, 'voice/waveform/mic.js').path === 'voice/waveform', 'folder default: child box folder owns its files');
    assert(ownerOf(pureMap, 'voice/app.js').path === 'voice', 'folder default: parent box folder owns its files');
    assert(ownerOf(pureMap, 'voice/waveform/mic.js').box === 'w', 'deepest folder wins');
    assert(ownerOf(pureMap, 'voice/legacy.js').box === 'w' && ownerOf(pureMap, 'voice/legacy.js').via === 'declared', 'declared glob beats a folder');
    assert(ownerOf(pureMap, 'tests/waveform.test.js').via === 'declared', 'declared glob matches outside the folder');
    assert(ownerOf(pureMap, 'shared/audio/fft.js').path === 'voice/waveform', 'glob ** crosses folders');
    assert(ownerOf(pureMap, '.\\voice\\app.js').path === 'voice', 'backslashes and ./ are normalised');
    assert(ownerOf(pureMap, 'README.md').path === null && ownerOf(pureMap, 'README.md').tied.length === 0, 'unowned file has no owner');
    assert(ownerOf(pureMap, '../secret.txt').path === null, 'path escaping the repo is unowned');
    const tied = ownerOf(pureMap, 'shared/theme.css');
    assert(tied.path === null && tied.tied.length === 2 && tied.tied.some((t) => t.box === 'q') && tied.tied.some((t) => t.box === 's'), 'two declared globs tie');
    const dupFolder = { boxes: [{ id: 'a', parent: null, title: 'Same' }, { id: 'b', parent: null, title: 'Same' }] };
    assert(ownerOf(dupFolder, 'same/x.js').tied.length === 2, 'two boxes with the same folder tie');
    assert(cleanFiles([' a ', 'a', 'b']).files.join(',') === 'a,b', 'cleanFiles trims and dedupes');
    assert(cleanFiles(['x'.repeat(201)]).error, 'cleanFiles rejects a glob over 200 chars');
    assert(cleanFiles(Array.from({ length: 51 }, (_, i) => `f${i}.js`)).error, 'cleanFiles rejects over 50 globs');

    console.log('1. server starts with fake boxes');
    const first = await startServer(mapFile, home);
    const { base } = first;
    const initial = await where(base, 'voice/waveform/mic.js');
    assert(initial.status === 200 && initial.body.ok === true && initial.body.box === 'w2' && initial.body.path === 'voice/waveform', 'GET /api/where returns the deepest folder box');
    const parentFile = await where(base, 'voice/app.js');
    assert(parentFile.body.box === 'v1' && parentFile.body.path === 'voice', 'folder default covers the parent box');
    const noOwner = await where(base, 'README.md');
    assert(noOwner.status === 200 && noOwner.body.ok === true && noOwner.body.box === null && noOwner.body.path === null, 'unowned file returns null box and path');
    const abs = await where(base, path.join(ROOT, 'voice', 'app.js'));
    assert(abs.body.path === 'voice', 'GET /api/where accepts an absolute path');
    const missing = await call(base, 'GET', '/api/where');
    assert(missing.status === 400 && missing.body.ok === false, 'GET /api/where without file is rejected');

    console.log('2. op files rejects bad input without changing the map');
    const badOps = [
      ['missing id', { op: 'files', files: [] }, /needs id/],
      ['files missing', { op: 'files', id: 'w2' }, /files must be an array/],
      ['files not array', { op: 'files', id: 'w2', files: 'tests/*.js' }, /files must be an array/],
      ['entry not string', { op: 'files', id: 'w2', files: [5] }, /entries must be strings/],
      ['blank entry', { op: 'files', id: 'w2', files: ['   '] }, /must not be blank/],
      ['entry too long', { op: 'files', id: 'w2', files: ['a'.repeat(201)] }, /200 characters or fewer/],
      ['too many entries', { op: 'files', id: 'w2', files: Array.from({ length: 51 }, (_, i) => `f${i}.js`) }, /at most 50 entries/],
    ];
    for (const [label, op, pattern] of badOps) {
      const r = await post(base, op);
      assert(r.status === 400 && pattern.test(r.body.error), `${label} is rejected (${r.body.error})`);
    }
    const afterBad = await call(base, 'GET', '/api/map');
    assert(afterBad.body.boxes.find((b) => b.id === 'w2').files === undefined, 'bad files ops left the box unchanged');

    console.log('3. op files replaces, trims, dedupes and clears; /api/where follows it');
    const setW = await post(base, { op: 'files', id: 'w2', files: ['  tests/waveform.test.js ', 'tests/waveform.test.js', 'shared/audio/**'] });
    const wBox = setW.body.boxes.find((b) => b.id === 'w2');
    assert(setW.status === 200 && wBox.files.length === 2 && wBox.files[0] === 'tests/waveform.test.js' && wBox.files[1] === 'shared/audio/**', 'files op trims and dedupes');
    const declared = await where(base, 'tests/waveform.test.js');
    assert(declared.body.box === 'w2' && declared.body.via === 'declared' && declared.body.matched === 'tests/waveform.test.js', 'declared glob owns a file outside the folder');
    const globstar = await where(base, 'shared/audio/fft.js');
    assert(globstar.body.box === 'w2', 'declared ** glob owns nested files');

    await post(base, { op: 'files', id: 'q3', files: ['voice/legacy-waveform.js'] });
    const beats = await where(base, 'voice/legacy-waveform.js');
    assert(beats.body.box === 'q3' && beats.body.via === 'declared' && beats.body.matched === 'voice/legacy-waveform.js', 'declared glob beats the folder that contains the file');

    await post(base, { op: 'files', id: 'q3', files: ['shared/theme.css'] });
    await post(base, { op: 'files', id: 's4', files: ['shared/theme.css'] });
    const tie = await where(base, 'shared/theme.css');
    assert(tie.body.box === null && tie.body.path === null && tie.body.tied.length === 2, 'two boxes declaring the same glob tie');
    assert(tie.body.tied.some((t) => t.box === 'q3') && tie.body.tied.some((t) => t.box === 's4'), 'tie lists both boxes');

    const added = await post(base, { op: 'add', title: 'Quiz' });
    const dupId = added.body.boxes.find((b) => b.id !== 'q3' && b.title === 'Quiz').id;
    const folderTie = await where(base, 'quiz/notes.js');
    assert(folderTie.body.box === null && folderTie.body.tied.length === 2, 'two boxes with the same folder path tie');
    await post(base, { op: 'delete', id: dupId });

    const cleared = await post(base, { op: 'files', id: 'w2', files: [] });
    const clearedBox = cleared.body.boxes.find((b) => b.id === 'w2');
    assert(cleared.status === 200 && Array.isArray(clearedBox.files) && clearedBox.files.length === 0, 'empty array clears box.files');
    const afterClear = await where(base, 'tests/waveform.test.js');
    assert(afterClear.body.box === null && afterClear.body.path === null, 'unowned after clearing the declared glob');
    await post(base, { op: 'files', id: 'q3', files: [] });
    await post(base, { op: 'files', id: 's4', files: [] });

    console.log('4. hos files and hos where work end to end');
    const env = {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      HOS_URL: base,
      HOS_KEY: '1',
      HOS_WHO: 'Tester',
    };
    delete env.HOS_AGENT;
    let r = runHos(['files', 'voice/waveform'], env);
    assert(r.status === 0 && /No extra files for voice\/waveform/.test(r.stdout), `hos files <box> prints empty extras (${r.stdout.trim()})`);

    r = runHos(['files', 'voice/waveform', ' tests/waveform.test.js ', 'shared/audio/**', 'shared/audio/**'], env);
    assert(r.status === 0 && /voice\/waveform now also owns: tests\/waveform.test.js, shared\/audio\/\*\*/.test(r.stdout), `hos files <box> <globs...> sets and dedupes (${r.stdout.trim()})`);

    r = runHos(['files', 'voice/waveform'], env);
    assert(r.status === 0 && /tests\/waveform\.test\.js/.test(r.stdout) && /shared\/audio\/\*\*/.test(r.stdout), 'hos files <box> with no globs prints the current ones');

    r = runHos(['where', 'tests/waveform.test.js'], env);
    assert(r.status === 0 && r.stdout.trim() === 'voice/waveform', `hos where prints the owning box path (${r.stdout.trim()})`);

    r = runHos(['where', 'voice/app.js'], env);
    assert(r.status === 0 && r.stdout.trim() === 'voice', 'hos where uses the folder default');

    r = runHos(['where', 'voice/waveform/mic.ts'], env);
    assert(r.status === 0 && r.stdout.trim() === 'voice/waveform', 'hos where picks the deepest folder');

    r = runHos(['where', path.join(ROOT, 'tests', 'waveform.test.js')], env);
    assert(r.status === 0 && r.stdout.trim() === 'voice/waveform', 'hos where accepts an absolute path');

    r = runHos(['where', 'README.md'], env);
    assert(r.status === 0 && /Nobody owns README\.md/.test(r.stdout), `hos where says nobody owns it (${r.stdout.trim()})`);

    await post(base, { op: 'files', id: 'q3', files: ['shared/theme.css'] });
    await post(base, { op: 'files', id: 's4', files: ['shared/theme.css'] });
    r = runHos(['where', 'shared/theme.css'], env);
    assert(r.status === 0 && /Tie:/.test(r.stdout) && /quiz/.test(r.stdout) && /screen/.test(r.stdout), `hos where says when two boxes tie (${r.stdout.trim()})`);
    await post(base, { op: 'files', id: 'q3', files: [] });
    await post(base, { op: 'files', id: 's4', files: [] });

    r = runHos(['files', 'voice/waveform', '--clear'], env);
    assert(r.status === 0 && /Cleared extra files for voice\/waveform/.test(r.stdout), 'hos files <box> --clear empties them');
    r = runHos(['files', 'voice/waveform'], env);
    assert(r.status === 0 && /No extra files for voice\/waveform/.test(r.stdout), 'cleared extra files stay cleared');
    r = runHos(['where', 'tests/waveform.test.js'], env);
    assert(r.status === 0 && /Nobody owns/.test(r.stdout), 'where reports unowned after clear');

    console.log('5. bad CLI input fails before changing anything');
    r = runHos(['files', 'voice/waveform', 'a'.repeat(201)], env);
    assert(r.status !== 0 && /200 characters or fewer/.test(r.stderr), 'CLI rejects a glob over 200 chars');
    r = runHos(['files', 'voice/waveform', '--clear', 'tests/a.js'], env);
    assert(r.status !== 0 && /not both/.test(r.stderr), 'CLI rejects --clear together with globs');
    r = runHos(['files', 'voice/waveform', ...Array.from({ length: 51 }, (_, i) => `f${i}.js`)], env);
    assert(r.status !== 0 && /at most 50 entries/.test(r.stderr), 'CLI rejects over 50 globs');
    r = runHos(['where'], env);
    assert(r.status !== 0 && /Usage: hos where/.test(r.stderr), 'hos where requires a file');
    const unchanged = await call(base, 'GET', '/api/map');
    assert(!unchanged.body.boxes.find((b) => b.id === 'w2').files.length, 'bad CLI input did not change the box');

    console.log('6. offline hos files and hos where fail loudly and do not queue');
    await stopServer(first.child);
    const outboxFile = path.join(home, '.hos-outbox.jsonl');
    r = runHos(['files', 'voice/waveform', 'tests/offline.test.js'], env);
    assert(r.status !== 0 && /Server unreachable/.test(r.stderr) && /NOT changed/.test(r.stderr), `offline files fails loudly (${r.stderr.trim()})`);
    assert(!fs.existsSync(outboxFile), 'offline files did not queue an outbox entry');
    r = runHos(['files', 'voice/waveform'], env);
    assert(r.status !== 0 && /Server unreachable/.test(r.stderr), 'offline files read fails loudly');
    r = runHos(['where', 'voice/app.js'], env);
    assert(r.status !== 0 && /Server unreachable/.test(r.stderr), `offline where fails loudly (${r.stderr.trim()})`);
    assert(!fs.existsSync(outboxFile), 'offline where did not queue an outbox entry');

    console.log(`\nbox-file-ownership: ${checks} checks passed`);
  } finally {
    for (const child of children) await stopServer(child);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
