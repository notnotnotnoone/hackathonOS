// Plain-node end-to-end check for install.js and the installed .canvas/ layout.
// Run with: node scripts/test_install.js
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const INSTALL = path.join(ROOT, 'install.js');
const DIST = path.join(ROOT, 'web', 'dist');
const RULES = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude', 'settings.json'), 'utf8')).permissions.allow;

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

function makeTarget(tmp, name) {
  const dir = path.join(tmp, name);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function runInstall(target, extra = []) {
  const res = spawnSync(process.execPath, [INSTALL, target, ...extra], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env },
  });
  if (res.error) throw res.error;
  return res;
}

function walk(dir, base = dir, out = {}) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(base, full).replace(/\\/g, '/');
    if (entry.isDirectory()) walk(full, base, out);
    else out[rel] = fs.readFileSync(full).toString('base64');
  }
  return out;
}

const children = [];
const streams = [];

async function startInstalledServer(target, home, port) {
  const logs = [];
  const env = { ...process.env, PORT: String(port), HOME: home, USERPROFILE: home };
  delete env.HOS_MAP;
  delete env.HOS_KEYS;
  const child = spawn(process.execPath, [path.join(target, '.canvas', 'server.js'), '--share'], {
    cwd: target,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  child.stdout.on('data', (d) => logs.push(d.toString()));
  child.stderr.on('data', (d) => logs.push(d.toString()));
  const keysFile = path.join(target, '.canvas', 'data', 'keys.json');
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error(`server exited early:\n${logs.join('')}`);
    if (logs.join('').includes(`HackathonOS: http://localhost:${port}`) && fs.existsSync(keysFile)) {
      return { base: `http://127.0.0.1:${port}`, child, logs, keysFile };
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

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-install-'));
  const home = path.join(tmp, 'home');
  fs.mkdirSync(home, { recursive: true });
  let server = null;

  try {
    if (!fs.existsSync(path.join(DIST, 'index.html'))) {
      console.log('web/dist missing; running install --build on the first target may build it');
    }

    // ---------------------------------------------------------------------
    console.log('1. fresh install creates the expected files and no keys in the project');
    const a = makeTarget(tmp, 'target-a');
    let r = runInstall(a);
    assert(r.status === 0, `install exits 0 (stderr: ${r.stderr.trim()})`);
    assert(r.stdout.split(/\r?\n/).filter(Boolean).length >= 8, 'install prints one line per action');
    for (const rel of [
      '.canvas/server.js',
      '.canvas/qr.js',
      '.canvas/globs.js',
      '.canvas/ownership.js',
      '.canvas/behaviors.js',
      '.canvas/ui/index.html',
      '.canvas/hos.js',
      '.canvas/hos',
      '.canvas/hos.cmd',
      '.canvas/rules.js',
      '.canvas/protocol.md',
      '.canvas/sessions.js',
      '.canvas/goals.js',
      '.canvas/levels.js',
      '.canvas/README.md',
      '.gitignore',
      '.claude/settings.json',
    ]) {
      assert(fs.existsSync(path.join(a, rel)), `fresh install creates ${rel}`);
    }
    assert(fs.readFileSync(path.join(a, '.canvas', 'server.js')).equals(fs.readFileSync(path.join(ROOT, 'server.js'))), '.canvas/server.js is a copy of server.js');
    assert(fs.readFileSync(path.join(a, '.canvas', 'qr.js')).equals(fs.readFileSync(path.join(ROOT, 'qr.js'))), '.canvas/qr.js is a copy of qr.js');
    assert(fs.readFileSync(path.join(a, '.canvas', 'globs.js')).equals(fs.readFileSync(path.join(ROOT, 'tools', 'globs.js'))), '.canvas/globs.js is a copy of tools/globs.js');
    assert(fs.readFileSync(path.join(a, '.canvas', 'ownership.js')).equals(fs.readFileSync(path.join(ROOT, 'tools', 'ownership.js'))), '.canvas/ownership.js is a copy of tools/ownership.js');
    assert(fs.readFileSync(path.join(a, '.canvas', 'behaviors.js')).equals(fs.readFileSync(path.join(ROOT, 'tools', 'behaviors.js'))), '.canvas/behaviors.js is a copy of tools/behaviors.js');
    assert(fs.readFileSync(path.join(a, '.canvas', 'goals.js')).equals(fs.readFileSync(path.join(ROOT, 'tools', 'goals.js'))), '.canvas/goals.js is a copy of tools/goals.js');
    assert(fs.readFileSync(path.join(a, '.canvas', 'levels.js')).equals(fs.readFileSync(path.join(ROOT, 'tools', 'levels.js'))), '.canvas/levels.js is a copy of tools/levels.js');
    assert(fs.readFileSync(path.join(a, '.canvas', 'hos.js')).equals(fs.readFileSync(path.join(ROOT, 'tools', 'hos.js'))), '.canvas/hos.js is a copy of tools/hos.js');
    assert(fs.readFileSync(path.join(a, '.canvas', 'hos')).equals(fs.readFileSync(path.join(ROOT, 'tools', 'hos'))), '.canvas/hos is a copy of tools/hos');
    assert(fs.readFileSync(path.join(a, '.canvas', 'hos.cmd')).equals(fs.readFileSync(path.join(ROOT, 'tools', 'hos.cmd'))), '.canvas/hos.cmd is a copy of tools/hos.cmd');
    assert(fs.readFileSync(path.join(a, '.canvas', 'rules.js')).equals(fs.readFileSync(path.join(ROOT, 'tools', 'rules.js'))), '.canvas/rules.js is a copy of tools/rules.js');
    assert(fs.readFileSync(path.join(a, '.canvas', 'protocol.md')).equals(fs.readFileSync(path.join(ROOT, 'tools', 'protocol.md'))), '.canvas/protocol.md is a copy of tools/protocol.md');
    assert(fs.readFileSync(path.join(a, '.canvas', 'ui', 'index.html')).equals(fs.readFileSync(path.join(DIST, 'index.html'))), '.canvas/ui/index.html matches web/dist/index.html');
    const readme = fs.readFileSync(path.join(a, '.canvas', 'README.md'), 'utf8');
    assert(readme.trimEnd().split(/\r?\n/).length <= 20, `installed README.md is 20 lines or fewer (${readme.trimEnd().split(/\r?\n/).length})`);
    assert(readme.includes('node .canvas/server.js --share') && readme.includes('hos init') && readme.includes('git checkout .canvas/ui/'), 'README explains server start, hos init and UI restore');
    assert(!fs.existsSync(path.join(a, '.canvas', 'data')), 'fresh install does not create .canvas/data (nothing starts the server yet)');
    const freshFiles = Object.keys(walk(a));
    assert(!freshFiles.some((f) => /keys\.json$|\.hos\.json$|\.hos-outbox/.test(f)), 'fresh install writes no keys or home config inside the target');
    const gitignoreA = fs.readFileSync(path.join(a, '.gitignore'), 'utf8').split(/\r?\n/);
    assert(gitignoreA.filter((l) => l.trim() === '.canvas/data/').length === 1, '.gitignore gets .canvas/data/ once');
    assert(gitignoreA.filter((l) => l.trim() === '.inspiration/').length === 1, '.gitignore gets .inspiration/ once');
    const settingsA = JSON.parse(fs.readFileSync(path.join(a, '.claude', 'settings.json'), 'utf8'));
    assert(RULES.every((rule) => settingsA.permissions.allow.includes(rule)), 'fresh .claude/settings.json has every source allow rule');
    assert(new Set(settingsA.permissions.allow).size === settingsA.permissions.allow.length, 'fresh allow rules have no duplicates');
    assert(settingsA.permissions.allow.includes('Bash(./.canvas/hos:*)') && settingsA.permissions.allow.includes('PowerShell(.canvas\\hos.cmd:*)'), 'allow rules cover installed hos script and Windows shim');

    // ---------------------------------------------------------------------
    console.log('2. settings merge keeps unrelated permissions and existing rules without duplicates');
    const b = makeTarget(tmp, 'target-b');
    fs.mkdirSync(path.join(b, '.claude'), { recursive: true });
    fs.writeFileSync(
      path.join(b, '.claude', 'settings.json'),
      JSON.stringify(
        {
          model: 'opus',
          permissions: {
            allow: ['Bash(ls:*)', RULES[0], 'Bash(./.canvas/hos:*)'],
            deny: ['Bash(rm:*)'],
          },
          custom: { keep: true },
        },
        null,
        2,
      ),
    );
    fs.writeFileSync(path.join(b, '.gitignore'), 'dist/\n.canvas/data/\n');
    r = runInstall(b);
    assert(r.status === 0, 'install with existing settings exits 0');
    const settingsB = JSON.parse(fs.readFileSync(path.join(b, '.claude', 'settings.json'), 'utf8'));
    const allowB = settingsB.permissions.allow;
    assert(settingsB.model === 'opus' && settingsB.custom && settingsB.custom.keep === true, 'settings merge keeps unrelated top-level settings');
    assert(settingsB.permissions.deny.join(',') === 'Bash(rm:*)', 'settings merge keeps permissions.deny');
    assert(allowB.includes('Bash(ls:*)'), 'settings merge keeps an existing unrelated allow rule');
    assert(allowB.filter((x) => x === RULES[0]).length === 1, 'existing allow rule kept once (not duplicated)');
    assert(allowB.filter((x) => x === 'Bash(./.canvas/hos:*)').length === 1, 'existing ./.canvas/hos rule kept once');
    assert(RULES.every((rule) => allowB.includes(rule)), 'all source rules present after merge');
    assert(new Set(allowB).size === allowB.length, 'merged allow list has no duplicates');
    const gitignoreB = fs.readFileSync(path.join(b, '.gitignore'), 'utf8').split(/\r?\n/);
    assert(gitignoreB.filter((l) => l.trim() === 'dist/').length === 1, '.gitignore keeps existing lines');
    assert(gitignoreB.filter((l) => l.trim() === '.canvas/data/').length === 1 && gitignoreB.filter((l) => l.trim() === '.inspiration/').length === 1, '.gitignore has each install line once');

    // ---------------------------------------------------------------------
    console.log('3. invalid JSON settings are left untouched and reported');
    const c = makeTarget(tmp, 'target-c');
    fs.mkdirSync(path.join(c, '.claude'), { recursive: true });
    const badJson = '{ this is definitely not json\n';
    fs.writeFileSync(path.join(c, '.claude', 'settings.json'), badJson);
    r = runInstall(c);
    assert(r.status === 0, 'install still succeeds when target settings.json is invalid JSON');
    assert(fs.readFileSync(path.join(c, '.claude', 'settings.json'), 'utf8') === badJson, 'invalid settings.json bytes are untouched');
    assert(/invalid JSON/i.test(r.stdout), 'install says settings.json was invalid JSON and skipped');

    // ---------------------------------------------------------------------
    console.log('4. --dry-run prints planned actions and changes nothing');
    const d = makeTarget(tmp, 'target-d');
    fs.writeFileSync(path.join(d, '.gitignore'), 'node_modules/\n');
    fs.writeFileSync(path.join(d, 'app.js'), 'console.log("project file");\n');
    const beforeD = walk(d);
    r = runInstall(d, ['--dry-run']);
    assert(r.status === 0, 'dry-run exits 0');
    assert(/\[dry-run\]/.test(r.stdout) && /Dry run: nothing was changed/.test(r.stdout), 'dry-run prints planned actions and summary');
    assert(!fs.existsSync(path.join(d, '.canvas')) && !fs.existsSync(path.join(d, '.claude')), 'dry-run creates no .canvas or .claude folders');
    assert(JSON.stringify(walk(d)) === JSON.stringify(beforeD), 'dry-run leaves every file byte-for-byte unchanged');

    // ---------------------------------------------------------------------
    console.log('5. re-install preserves .canvas/data byte-for-byte and restores a rewritten UI');
    const aCanvas = path.join(a, '.canvas');
    fs.mkdirSync(path.join(aCanvas, 'data'), { recursive: true });
    const mapBytes = JSON.stringify({ revision: 3, idea: 'Keep me', open: true, boxes: [], links: [], slice: [], needs: [] }, null, 2) + '\n';
    fs.writeFileSync(path.join(aCanvas, 'data', 'map.json'), mapBytes);
    fs.writeFileSync(path.join(aCanvas, 'data', 'extra.txt'), 'notes in data\n');
    fs.writeFileSync(path.join(aCanvas, 'ui', 'index.html'), 'agents rewrote the UI\n');
    fs.mkdirSync(path.join(aCanvas, 'ui', 'scratch'), { recursive: true });
    fs.writeFileSync(path.join(aCanvas, 'ui', 'scratch', 'junk.txt'), 'junk');
    fs.writeFileSync(path.join(aCanvas, 'server.js'), '// stale server\n');
    fs.writeFileSync(path.join(aCanvas, 'behaviors.js'), '// stale behaviors helper\n');
    const beforeReinstall = walk(a);
    r = runInstall(a, ['--dry-run']);
    assert(JSON.stringify(walk(a)) === JSON.stringify(beforeReinstall), 'dry-run on an installed target changes nothing');
    r = runInstall(a);
    assert(r.status === 0, 're-install exits 0');
    assert(fs.readFileSync(path.join(aCanvas, 'data', 'map.json'), 'utf8') === mapBytes, 're-install keeps .canvas/data/map.json byte-for-byte');
    assert(fs.readFileSync(path.join(aCanvas, 'data', 'extra.txt'), 'utf8') === 'notes in data\n', 're-install keeps extra files in .canvas/data');
    assert(fs.readFileSync(path.join(aCanvas, 'ui', 'index.html')).equals(fs.readFileSync(path.join(DIST, 'index.html'))), 're-install restores .canvas/ui from web/dist');
    assert(!fs.existsSync(path.join(aCanvas, 'ui', 'scratch')), 're-install removes rewritten extra UI files');
    assert(fs.readFileSync(path.join(aCanvas, 'server.js')).equals(fs.readFileSync(path.join(ROOT, 'server.js'))), 're-install replaces server.js');
    assert(fs.readFileSync(path.join(aCanvas, 'behaviors.js')).equals(fs.readFileSync(path.join(ROOT, 'tools', 'behaviors.js'))), 're-install replaces behaviors.js');
    assert(fs.readFileSync(path.join(aCanvas, 'qr.js')).equals(fs.readFileSync(path.join(ROOT, 'qr.js'))), 're-install replaces qr.js');
    const settingsAgain = JSON.parse(fs.readFileSync(path.join(a, '.claude', 'settings.json'), 'utf8'));
    assert(settingsAgain.permissions.allow.length === RULES.length, 're-install does not duplicate allow rules');
    const gitignoreAgain = fs.readFileSync(path.join(a, '.gitignore'), 'utf8').split(/\r?\n/);
    assert(gitignoreAgain.filter((l) => l.trim() === '.canvas/data/').length === 1 && gitignoreAgain.filter((l) => l.trim() === '.inspiration/').length === 1, 're-install does not duplicate .gitignore lines');

    // ---------------------------------------------------------------------
    console.log('6. installed server serves ./ui and ./data; hos adds a box into the project');
    const e = makeTarget(tmp, 'target-e');
    r = runInstall(e);
    assert(r.status === 0, 'fresh target-e install exits 0');
    assert(!fs.existsSync(path.join(e, '.canvas', 'data')), 'target-e has no .canvas/data before server start');
    const port = await freePort();
    server = await startInstalledServer(e, home, port);
    const keys = JSON.parse(fs.readFileSync(server.keysFile, 'utf8'));
    const teamKey = keys.team;
    assert(JSON.stringify(Object.keys(keys)) === JSON.stringify(['team']) && typeof teamKey === 'string' && teamKey.length >= 8, 'server created keys.json with one team key under <target>/.canvas/data');

    const page = await fetch(`${server.base}/`);
    const pageBody = await page.text();
    assert(page.status === 200, 'GET / returns 200');
    assert(/text\/html/.test(page.headers.get('content-type') || ''), 'GET / content-type is text/html');
    assert(pageBody === fs.readFileSync(path.join(DIST, 'index.html'), 'utf8'), 'GET / serves the built UI index.html from .canvas/ui');

    const mapRes = await fetch(`${server.base}/api/map`, { headers: { 'x-hos': teamKey } });
    const mapJson = await mapRes.json();
    assert(mapRes.status === 200 && Array.isArray(mapJson.boxes), '/api/map returns 200 with boxes');
    assert(mapJson.file === path.join(e, '.canvas', 'data', 'map.json'), '/api/map uses <target>/.canvas/data/map.json (not the source repo)');

    const shareRes = await fetch(`${server.base}/api/share`, { headers: { 'x-hos': teamKey, 'x-hos-name': 'Tester' } });
    const shareJson = await shareRes.json();
    assert(shareRes.status === 200 && Array.isArray(shareJson.links) && shareJson.links.length >= 1, 'installed server serves /api/share with the team link');
    assert(shareJson.links.every((l) => l.svg.startsWith('<svg ') && l.url.includes(`#${teamKey}`)), 'installed /api/share builds QR SVGs and links from .canvas/qr.js and data/keys.json');
    assert(!('people' in shareJson), 'installed /api/share has no per-person people list');
    let installedLogs = '';
    for (let i = 0; i < 60 && !installedLogs.includes('Scan a QR code'); i++) {
      installedLogs = server.logs.join('');
      if (!installedLogs.includes('Scan a QR code')) await new Promise((r) => setTimeout(r, 50));
    }
    assert(installedLogs.includes('Scan a QR code') && /[█▀▄]/.test(installedLogs), 'installed --share start prints QR blocks using .canvas/qr.js');
    assert(installedLogs.includes(`Team link: http://`) && installedLogs.includes(`/#${teamKey}`), 'installed --share start prints the one team link with the team key');

    const draftFile = path.join(tmp, 'draft.json');
    fs.writeFileSync(draftFile, JSON.stringify({ boxes: [{ title: 'Install Box', x: 40, y: 60 }], links: [] }));
    const hosEnv = { ...process.env, HOME: home, USERPROFILE: home, HOS_URL: server.base, HOS_KEY: teamKey, HOS_WHO: 'Tester', HOS_AGENT: 'Install-Test-1' };
    const importRes = spawnSync(process.execPath, [path.join(e, '.canvas', 'hos.js'), 'map-import', draftFile], {
      cwd: e,
      env: hosEnv,
      encoding: 'utf8',
    });
    assert(importRes.status === 0 && /Added 1 box/.test(importRes.stdout), `installed hos.js map-import adds a box (${(importRes.stdout || importRes.stderr).trim()})`);
    const diskMap = JSON.parse(fs.readFileSync(path.join(e, '.canvas', 'data', 'map.json'), 'utf8'));
    assert(diskMap.boxes.some((box) => box.title === 'Install Box'), 'the box lands in <target>/.canvas/data/map.json');
    const behPut = await fetch(`${server.base}/api/behaviors/install-smoke`, {
      method: 'PUT',
      headers: { 'x-hos': teamKey, 'x-hos-name': 'Tester', 'content-type': 'text/markdown' },
      body: '# Install smoke\nON @Install Box.ping:\n  RETURN\n',
    });
    const behPutBody = await behPut.json();
    assert(behPut.status === 200 && behPutBody.ok === true && behPutBody.behavior && behPutBody.behavior.name === 'install-smoke', 'installed server saves a behavior through .canvas/behaviors.js');
    assert(fs.readFileSync(path.join(e, '.canvas', 'data', 'behaviors', 'install-smoke.md'), 'utf8').includes('@Install Box.ping'), 'saved behavior lands in <target>/.canvas/data/behaviors/<name>.md');
    const behGet = await fetch(`${server.base}/api/behaviors/install-smoke`, { headers: { 'x-hos': teamKey } });
    const behGetBody = await behGet.json();
    assert(behGet.status === 200 && typeof behGetBody.raw === 'string' && behGetBody.raw.includes('@Install Box.ping'), 'installed server reads the saved behavior back');
    const behIndex = await fetch(`${server.base}/api/behaviors/index`, { headers: { 'x-hos': teamKey } });
    const behIndexBody = await behIndex.json();
    assert(behIndex.status === 200 && behIndexBody.homes && behIndexBody.homes['install-smoke'] === null && behIndexBody.boxes && Object.values(behIndexBody.boxes).some((list) => Array.isArray(list) && list.includes('install-smoke')), 'installed server serves the behaviors index');
    assert(!fs.existsSync(path.join(e, '.hos.json')), 'hos does not write config into the project folder');
    assert(fs.existsSync(path.join(home, '.hos.json')) === false, 'env HOS_AGENT/HOS_URL/HOS_KEY need not write ~/.hos.json');

    const home2 = path.join(tmp, 'home2');
    fs.mkdirSync(home2, { recursive: true });
    const targetFilesBeforeInit = Object.keys(walk(e));
    const initRes = spawnSync(
      process.execPath,
      [path.join(e, '.canvas', 'hos.js'), 'init', `${server.base}/#${teamKey}`, '--who', 'Tester'],
      { cwd: e, env: { ...process.env, HOME: home2, USERPROFILE: home2, HOS_AGENT: '' }, encoding: 'utf8' },
    );
    assert(initRes.status === 0 && /saved in ~\/.hos\.json/.test(initRes.stdout), 'installed hos init succeeds');
    assert(fs.existsSync(path.join(home2, '.hos.json')), 'hos init saves ~/.hos.json in the user home folder');
    const homeCfg = JSON.parse(fs.readFileSync(path.join(home2, '.hos.json'), 'utf8'));
    assert(homeCfg.key === teamKey && homeCfg.who === 'Tester' && homeCfg.url === server.base, '~/.hos.json holds team url, key and person');
    assert(JSON.stringify(Object.keys(walk(e))) === JSON.stringify(targetFilesBeforeInit), 'hos init adds no files to the project folder');

    await stopServer(server.child);
    server = null;

    // ---------------------------------------------------------------------
    console.log('7. Windows hos.cmd shim runs; deleting ui/ and reinstalling restores it without touching data');
    if (process.platform === 'win32') {
      const cmdRes = spawnSync('cmd.exe', ['/d', '/s', '/c', '.canvas\\hos.cmd --help'], {
        cwd: e,
        env: { ...process.env, HOME: home, USERPROFILE: home },
        encoding: 'utf8',
      });
      assert(cmdRes.status === 0 && /Usage: hos <command> \[args\]/.test(cmdRes.stdout), `installed .canvas\\hos.cmd runs on Windows (${(cmdRes.stdout || cmdRes.stderr).trim().split(/\r?\n/)[0]})`);
    } else {
      console.log('  ok - skipped .canvas/hos.cmd check (not Windows)');
    }
    for (const root of ['.claude', '.agents']) {
      const kick = path.join(e, root, 'skills', 'kickoff');
      for (const rel of ['SKILL.md', 'brainstorming/BRAINSTORMING.md', 'brainstorming/LICENSE', 'brainstorming/visual-companion.md', 'brainstorming/scripts/start-server.sh']) {
        assert(fs.existsSync(path.join(kick, rel)), `${root} kickoff skill includes ${rel}`);
      }
    }
    const mapBeforeUiDelete = fs.readFileSync(path.join(e, '.canvas', 'data', 'map.json'), 'utf8');
    fs.rmSync(path.join(e, '.canvas', 'ui'), { recursive: true, force: true });
    assert(!fs.existsSync(path.join(e, '.canvas', 'ui')), 'simulated bad state: .canvas/ui is gone');
    r = runInstall(e);
    assert(r.status === 0, 'install after deleting ui/ exits 0');
    assert(fs.existsSync(path.join(e, '.canvas', 'ui', 'index.html')), 're-install restores .canvas/ui (git checkout-style restore works)');
    assert(fs.readFileSync(path.join(e, '.canvas', 'data', 'map.json'), 'utf8') === mapBeforeUiDelete, 'restoring ui/ leaves the live map untouched');
    const keysAfter = fs.readFileSync(server ? server.keysFile : path.join(e, '.canvas', 'data', 'keys.json'), 'utf8');
    assert(JSON.parse(keysAfter).team === teamKey, 're-install keeps keys.json so the team link still works');

    console.log(`\nPASS: ${checks} install checks passed.`);
  } finally {
    for (const s of streams) s.close();
    if (server && server.child && server.child.exitCode === null) await stopServer(server.child);
    for (const c of children) if (c.exitCode === null) await stopServer(c);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
