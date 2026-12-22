// Plain-node check for War Room's never-lock and protected pattern lists.
// Covers tools/lists.js defaults and validation, the `lists` op, the `hos` commands,
// and protected-check's git diff fallbacks. Run with: node scripts/test_never_lock_list.js
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');
const HOS_JS = path.join(ROOT, 'tools', 'hos.js');
const HOS_COPY = path.join(ROOT, 'tools', 'hos');
const listsTool = require(path.join(ROOT, 'tools', 'lists.js'));

const DEFAULTS = ['index.html', 'package.json', 'package-lock.json', '*.css', '*.lock'];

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
      if (r.ok) return { base, child };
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

async function call(base, method, pathname, body, name = 'Tester') {
  const headers = { 'x-hos': '1', 'x-hos-name': name };
  const init = { method, headers };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res;
  // Node's fetch pool can hand back a socket the server just closed after a blocking CLI run; retry once on reset.
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetch(base + pathname, init);
      break;
    } catch (e) {
      if (attempt >= 1) throw e;
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, body: json };
}

const post = (base, body, name) => call(base, 'POST', '/api/op', body, name);
const getMap = async (base) => (await call(base, 'GET', '/api/map')).body;

function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function runHos(args, opts) {
  const env = {
    ...process.env,
    HOME: opts.home,
    USERPROFILE: opts.home,
    HOS_URL: opts.url,
    HOS_KEY: '1',
    HOS_WHO: 'Tester',
    HOS_AGENT: 'Tester-Agent-1',
  };
  delete env.HOS_MAP;
  const res = spawnSync(process.execPath, [HOS_JS, ...args], {
    cwd: opts.cwd || ROOT,
    env,
    encoding: 'utf8',
    timeout: 15000,
  });
  if (res.error) throw res.error;
  return res;
}

function git(cwd, args) {
  const res = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' },
  });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(`git ${args.join(' ')} failed in ${cwd}: ${res.stderr || res.stdout}`);
  return res;
}

function writeFile(dir, rel, content) {
  const file = path.join(dir, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function makeRepo(tmp, name) {
  const dir = path.join(tmp, name);
  fs.mkdirSync(dir, { recursive: true });
  git(dir, ['init', '-b', 'main']);
  git(dir, ['config', 'user.email', 'test@example.com']);
  git(dir, ['config', 'user.name', 'Test Person']);
  return dir;
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-never-lock-'));
  const home = path.join(tmp, 'home');
  fs.mkdirSync(home, { recursive: true });
  const mapFile = path.join(tmp, 'map.json');
  fs.writeFileSync(mapFile, JSON.stringify({ idea: '', open: true, boxes: [], links: [], slice: [], needs: [] }, null, 2));

  try {
    console.log('1. copy + defaults: tools/hos matches hos.js and missing lists get defaults');
    assert(fs.readFileSync(HOS_COPY).equals(fs.readFileSync(HOS_JS)), 'tools/hos is a byte-for-byte copy of tools/hos.js');
    assert(same(listsTool.effectiveLists({}).neverLock, DEFAULTS) && same(listsTool.effectiveLists({}).protected, []), 'tools/lists defaults match the contract');
    assert(listsTool.classify({}, 'web/package.json').kind === 'never-lock', 'classify uses default never-lock list');
    assert(listsTool.classify({ neverLock: [], protected: ['x/**', 'x/**'] }, 'x/a.js').kind === 'protected', 'classify trusts explicit empty never-lock and trims duplicates');

    const server = await startServer(mapFile);
    const base = server.base;
    const zero = await getMap(base);
    assert(same(zero.neverLock, DEFAULTS), 'GET /api/map returns the default never-lock list');
    assert(same(zero.protected, []), 'GET /api/map returns the default empty protected list');
    const disk0 = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
    assert(!('neverLock' in disk0) && !('protected' in disk0), 'reading defaults does not rewrite map.json on disk');

    console.log('2. hos lists shows both lists');
    let r = runHos(['lists'], { home, url: base });
    assert(r.status === 0, 'hos lists exits 0');
    assert(/never-lock \(5\):/.test(r.stdout) && /index\.html/.test(r.stdout) && /\*\.css/.test(r.stdout), 'hos lists prints never-lock entries');
    assert(/protected \(0\):/.test(r.stdout) && /\(empty\)/.test(r.stdout), 'hos lists prints the empty protected list');
    r = runHos(['lists', 'extra'], { home, url: base });
    assert(r.status !== 0 && /Usage: hos lists/.test(r.stderr), 'hos lists rejects extra arguments as a usage error');

    console.log('3. lists op validates, trims, drops empties/dupes and replaces only the given key');
    const initial = await post(base, { op: 'lists', protected: ['  docs/  ', 'docs/'] });
    assert(initial.status === 200 && same(initial.body.protected, ['docs/']), 'protected-only op trims and dedupes');
    assert(same((await getMap(base)).neverLock, DEFAULTS), 'protected-only op leaves missing neverLock at its default');
    assert(same(initial.body.neverLock, DEFAULTS), 'op response fills in the default neverLock too');

    const normalized = await post(base, {
      op: 'lists',
      neverLock: ['  a/*.js  ', '', 'a/*.js', '   ', 'b.css', 'b.css'],
      protected: ['  src/**  ', '', 'src/**'],
    });
    assert(normalized.status === 200, 'lists op with both arrays returns 200');
    assert(same(normalized.body.neverLock, ['a/*.js', 'b.css']) && same(normalized.body.protected, ['src/**']), 'lists op trims, drops blanks and removes duplicates in order');

    const onlyNever = await post(base, { op: 'lists', neverLock: ['*.md'] });
    assert(onlyNever.status === 200 && same(onlyNever.body.neverLock, ['*.md']) && same(onlyNever.body.protected, ['src/**']), 'neverLock-only op leaves protected unchanged');

    const noop = await post(base, { op: 'lists' });
    assert(noop.status === 200 && same(noop.body.neverLock, ['*.md']) && same(noop.body.protected, ['src/**']), 'lists op with neither key changes nothing');

    const disk1 = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
    assert(same(disk1.neverLock, ['*.md']) && same(disk1.protected, ['src/**']), 'lists are saved in map.json');

    const badInputs = [
      ['neverLock not an array', { op: 'lists', neverLock: 'package.json' }, /neverLock must be an array/],
      ['protected not an array', { op: 'lists', protected: null }, /protected must be an array/],
      ['non-string entry', { op: 'lists', protected: ['ok', 5] }, /protected entries must be strings/],
      ['pattern too long', { op: 'lists', neverLock: ['x'.repeat(201)] }, /neverLock pattern is too long/],
      ['too many entries', { op: 'lists', protected: Array.from({ length: 101 }, (_, i) => `p${i}`) }, /protected has too many patterns/],
    ];
    for (const [label, op, pattern] of badInputs) {
      const res = await post(base, op);
      assert(res.status === 400 && res.body && typeof res.body.error === 'string' && pattern.test(res.body.error), `${label} returns 400 (${res.body && res.body.error})`);
    }
    const afterBad = await getMap(base);
    assert(same(afterBad.neverLock, ['*.md']) && same(afterBad.protected, ['src/**']), 'rejected lists ops leave both lists unchanged');
    const boundary = await post(base, { op: 'lists', neverLock: Array.from({ length: 100 }, (_, i) => `p${i}`), protected: ['y'.repeat(200)] });
    assert(boundary.status === 200 && boundary.body.neverLock.length === 100 && boundary.body.protected[0].length === 200, '100 entries and 200-character patterns are allowed');

    const emptied = await post(base, { op: 'lists', neverLock: [], protected: [] });
    assert(emptied.status === 200 && same(emptied.body.neverLock, []) && same(emptied.body.protected, []), 'explicit empty arrays replace the lists instead of falling back to defaults');
    assert(same((await getMap(base)).neverLock, []), 'GET /api/map keeps an explicit empty neverLock as empty');

    console.log('4. hos never-lock / protect add and rm edit one list at a time');
    await post(base, { op: 'lists', neverLock: DEFAULTS.slice(), protected: [] });
    r = runHos(['never-lock', 'add', 'docs/**'], { home, url: base });
    assert(r.status === 0 && /Added "docs\/\*\*" to never-lock\./.test(r.stdout), `hos never-lock add succeeds (${r.stdout.trim()})`);
    let m = await getMap(base);
    assert(same(m.neverLock, [...DEFAULTS, 'docs/**']) && same(m.protected, []), 'hos never-lock add appends one pattern and leaves protected alone');
    r = runHos(['never-lock', 'add', 'docs/**'], { home, url: base });
    assert(r.status === 0 && /already on never-lock/.test(r.stdout), 'adding an existing pattern is a friendly no-op');
    r = runHos(['protect', 'add', 'src/**'], { home, url: base });
    assert(r.status === 0 && /Added "src\/\*\*" to protected\./.test(r.stdout), 'hos protect add succeeds');
    r = runHos(['protect', 'add', 'package.json'], { home, url: base });
    assert(r.status === 0, 'hos protect add supports a pattern that is also never-lock');
    m = await getMap(base);
    assert(same(m.protected, ['src/**', 'package.json']) && m.neverLock.includes('docs/**'), 'protect edits protected only');
    r = runHos(['protect', 'rm', 'package.json'], { home, url: base });
    assert(r.status === 0 && /Removed "package\.json" from protected\./.test(r.stdout), 'hos protect rm removes a pattern');
    r = runHos(['never-lock', 'rm', 'docs/**'], { home, url: base });
    assert(r.status === 0 && /Removed "docs\/\*\*" from never-lock\./.test(r.stdout), 'hos never-lock rm removes a pattern');
    r = runHos(['protect', 'rm', 'never-there'], { home, url: base });
    assert(r.status === 0 && /is not on protected/.test(r.stdout), 'removing an absent pattern is a friendly no-op');
    m = await getMap(base);
    assert(same(m.neverLock, DEFAULTS) && same(m.protected, ['src/**']), 'list edits survive in GET /api/map');
    r = runHos(['lists'], { home, url: base });
    assert(r.status === 0 && /protected \(1\):/.test(r.stdout) && /src\/\*\*/.test(r.stdout), 'hos lists shows the edited protected list');

    r = runHos(['never-lock'], { home, url: base });
    assert(r.status !== 0 && /Usage: hos never-lock add\|rm <pattern>/.test(r.stderr), 'hos never-lock without action is a usage error');
    r = runHos(['never-lock', 'bogus', 'x'], { home, url: base });
    assert(r.status !== 0 && /Usage: hos never-lock add\|rm <pattern>/.test(r.stderr), 'unknown list action is a usage error');
    r = runHos(['protect', 'add'], { home, url: base });
    assert(r.status !== 0 && /Usage: hos protect add\|rm <pattern>/.test(r.stderr), 'hos protect add without a pattern is a usage error');
    r = runHos(['protect', 'add', ''], { home, url: base });
    assert(r.status !== 0 && /Pattern cannot be empty/.test(r.stderr), 'empty pattern is a usage error');
    r = runHos(['protect', 'add', 'x'.repeat(201)], { home, url: base });
    assert(r.status !== 0 && /too long/.test(r.stderr), 'overlong pattern is rejected before contacting the server');

    console.log('5. hos protected-check classifies explicit files and counts overlap as protected');
    r = runHos(['protected-check', 'package.json', 'src/main.tsx', 'README.md'], { home, url: base });
    assert(r.status === 0, 'hos protected-check exits 0');
    const explicitLines = r.stdout.trim().split(/\r?\n/);
    assert(explicitLines.includes('package.json: never-lock (matches "package.json")'), 'explicit file on never-lock prints never-lock');
    assert(explicitLines.includes('src/main.tsx: protected (matches "src/**")'), 'explicit file on protected prints protected');
    assert(explicitLines.includes('README.md: ordinary'), 'explicit ordinary file prints ordinary');
    assert(explicitLines.length === 3, 'explicit check prints one line per file');

    r = runHos(['protect', 'add', 'package.json'], { home, url: base });
    assert(r.status === 0, 'add package.json to protected for overlap test');
    r = runHos(['protected-check', 'package.json'], { home, url: base });
    assert(r.status === 0, 'overlap check exits 0');
    assert(/^package\.json: protected \(matches "package\.json"; also matches never-lock "package\.json"\)$/m.test(r.stdout), 'a file on both lists counts as protected and says so');

    console.log('6. offline: list edits fail loudly and never queue; read-only checks still inform with exit 0');
    const deadPort = await freePort();
    const deadUrl = `http://127.0.0.1:${deadPort}`;
    const outbox = path.join(home, '.hos-outbox.jsonl');
    try { fs.unlinkSync(outbox); } catch {}
    r = runHos(['never-lock', 'add', 'offline.md'], { home, url: deadUrl });
    assert(r.status !== 0 && /NOT changed/.test(r.stderr) && /never queued|never queue/.test(r.stderr), `offline never-lock add fails loudly (${(r.stderr || '').trim()})`);
    r = runHos(['protect', 'rm', 'src/**'], { home, url: deadUrl });
    assert(r.status !== 0 && /NOT changed/.test(r.stderr), 'offline protect rm fails loudly');
    assert(!fs.existsSync(outbox), 'offline list edits write nothing to the outbox');
    r = runHos(['lists'], { home, url: deadUrl });
    assert(r.status === 0 && /protected \(0\):/.test(r.stdout) && /Server unreachable; showing the built-in default lists/.test(r.stderr), 'hos lists offline warns and shows built-in defaults with exit 0');
    r = runHos(['protected-check', 'package.json', 'src/main.tsx'], { home, url: deadUrl });
    assert(r.status === 0 && /package\.json: never-lock/.test(r.stdout) && /src\/main\.tsx: ordinary/.test(r.stdout) && /Server unreachable; using built-in default lists/.test(r.stderr), 'protected-check offline warns, uses defaults and exits 0');

    console.log('7. protected-check with no files: origin/main, then HEAD~1, then working tree');
    await post(base, { op: 'lists', neverLock: DEFAULTS.slice(), protected: ['src/**', 'server.js'] });

    // Repo A: origin/main exists. Committed branch work + uncommitted edits + untracked file are listed.
    const repoA = makeRepo(tmp, 'repo-a');
    writeFile(repoA, 'keep.txt', 'unchanged\n');
    writeFile(repoA, 'package.json', '{"name":"a"}\n');
    writeFile(repoA, 'README.md', 'hello\n');
    git(repoA, ['add', '-A']);
    git(repoA, ['commit', '-m', 'base']);
    git(repoA, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
    writeFile(repoA, 'package.json', '{"name":"a","version":"2"}\n');
    writeFile(repoA, 'src/new.ts', 'export const a = 1\n');
    git(repoA, ['add', '-A']);
    git(repoA, ['commit', '-m', 'branch work']);
    writeFile(repoA, 'README.md', 'hello again\n');
    writeFile(repoA, 'notes.md', 'untracked\n');

    r = runHos(['protected-check'], { home, url: base, cwd: repoA });
    assert(r.status === 0, 'protected-check against origin/main exits 0');
    const outA = r.stdout.trim().split(/\r?\n/);
    assert(outA.includes('package.json: never-lock (matches "package.json")'), 'origin/main diff lists modified package.json as never-lock');
    assert(outA.includes('src/new.ts: protected (matches "src/**")'), 'origin/main diff lists committed branch file as protected');
    assert(outA.includes('README.md: ordinary'), 'origin/main diff includes modified tracked working-tree file');
    assert(outA.includes('notes.md: ordinary'), 'origin/main diff includes untracked working-tree file');
    assert(!outA.some((l) => l.startsWith('keep.txt:')), 'origin/main diff excludes unchanged files');

    // Repo B: no origin/main, two commits; falls back to HEAD~1 (plus working tree and untracked files).
    const repoB = makeRepo(tmp, 'repo-b');
    writeFile(repoB, 'keep.txt', 'stay\n');
    writeFile(repoB, 'base.txt', 'one\n');
    writeFile(repoB, 'README.md', 'first\n');
    git(repoB, ['add', '-A']);
    git(repoB, ['commit', '-m', 'first']);
    writeFile(repoB, 'base.txt', 'two\n');
    writeFile(repoB, 'second.ts', 'export const b = 2\n');
    git(repoB, ['add', '-A']);
    git(repoB, ['commit', '-m', 'second']);
    writeFile(repoB, 'README.md', 'working change\n');
    writeFile(repoB, 'package.json', '{"name":"b"}\n');

    r = runHos(['protected-check'], { home, url: base, cwd: repoB });
    assert(r.status === 0, 'protected-check with no origin/main exits 0');
    const outB = r.stdout.trim().split(/\r?\n/);
    assert(outB.includes('base.txt: ordinary'), 'HEAD~1 fallback lists a file changed in the last commit');
    assert(outB.includes('second.ts: ordinary'), 'HEAD~1 fallback lists a file added in the last commit');
    assert(outB.includes('README.md: ordinary'), 'HEAD~1 fallback includes uncommitted changes');
    assert(outB.includes('package.json: never-lock (matches "package.json")'), 'HEAD~1 fallback includes untracked never-lock files');
    assert(!outB.some((l) => l.startsWith('keep.txt:')), 'HEAD~1 fallback excludes files unchanged since HEAD~1');

    // Repo C: single commit, no origin/main and no HEAD~1; falls back to the working tree.
    const repoC = makeRepo(tmp, 'repo-c');
    writeFile(repoC, 'stay.txt', 'committed\n');
    writeFile(repoC, 'package.json', '{"name":"c"}\n');
    git(repoC, ['add', '-A']);
    git(repoC, ['commit', '-m', 'only']);
    writeFile(repoC, 'package.json', '{"name":"c","changed":true}\n');
    writeFile(repoC, 'fresh.md', 'new\n');

    r = runHos(['protected-check'], { home, url: base, cwd: repoC });
    assert(r.status === 0, 'protected-check working-tree fallback exits 0');
    const outC = r.stdout.trim().split(/\r?\n/);
    assert(outC.includes('package.json: never-lock (matches "package.json")'), 'working-tree fallback lists a modified tracked file classified as never-lock');
    assert(outC.includes('fresh.md: ordinary'), 'working-tree fallback lists an untracked file');
    assert(!outC.some((l) => l.startsWith('stay.txt:')), 'working-tree fallback excludes clean committed files');

    // Repo D: unborn branch (no commits at all) still reports working-tree files without failing.
    const repoD = makeRepo(tmp, 'repo-d');
    writeFile(repoD, 'draft.md', 'hello\n');
    r = runHos(['protected-check'], { home, url: base, cwd: repoD });
    assert(r.status === 0 && /draft\.md: ordinary/.test(r.stdout), 'protected-check works in a repo with no commits yet');

    // Explicit relative path from a subfolder resolves against the repo root.
    r = runHos(['protected-check', 'src/new.ts', '../package.json'], { home, url: base, cwd: path.join(repoA, 'src') });
    assert(r.status === 0 && /src\/new\.ts: protected/.test(r.stdout) && /package\.json: never-lock/.test(r.stdout), 'explicit paths resolve to repo-relative paths');

    // Outside git with explicit files: still classifies files, exit 0.
    const noGit = path.join(tmp, 'plain');
    fs.mkdirSync(noGit, { recursive: true });
    r = runHos(['protected-check', 'server.js', 'index.html'], { home, url: base, cwd: noGit });
    assert(r.status === 0 && /server\.js: protected/.test(r.stdout) && /index\.html: never-lock/.test(r.stdout), 'explicit check outside a git repo still classifies files');

    r = runHos(['protected-check', '--help'], { home, url: base });
    assert(r.status === 0 && /Usage: hos protected-check/.test(r.stdout), 'protected-check --help prints usage and exits 0');

    console.log(`\nPASS: ${checks} never-lock-list checks passed.`);
  } finally {
    for (const c of children) if (c.exitCode === null) await stopServer(c);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
