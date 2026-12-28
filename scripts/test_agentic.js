// Agent-driven map: hos adds, ranks, suggests and finishes features; done frees them again.
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PORT = 4300 + Math.floor(Math.random() * 500);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-agentic-'));
fs.copyFileSync(path.join(ROOT, 'server.js'), path.join(tmp, 'server.js'));
fs.cpSync(path.join(ROOT, 'tools'), path.join(tmp, 'tools'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'qr.js'), path.join(tmp, 'qr.js'));

(async () => {
  const server = spawn(process.execPath, ['server.js'], { cwd: tmp, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  const env = { ...process.env, HOME: tmp, USERPROFILE: tmp, HOS_URL: `http://127.0.0.1:${PORT}`, HOS_KEY: '1', HOS_WHO: 'Sam', HOS_AGENT: 'Sam-1' };
  const hos = (...args) => {
    const r = spawnSync(process.execPath, [path.join(tmp, 'tools', 'hos.js'), ...args], { cwd: tmp, env, encoding: 'utf8' });
    assert.equal(r.status, 0, `hos ${args.join(' ')}: ${r.stderr}`);
    return r.stdout;
  };
  const map = async () => (await fetch(`http://127.0.0.1:${PORT}/api/map`, { headers: { 'x-hos': '1', 'x-hos-name': 'Sam' } })).json();
  try {
    for (let i = 0; ; i++) {
      try { await map(); break; } catch (e) { if (i > 50) throw e; await new Promise((r) => setTimeout(r, 100)); }
    }
    hos('idea', 'A shared fridge app');
    hos('add', 'Timers', '--importance', 'hero', '--note', 'Warn before food expires');
    hos('add', 'Sharing', '--importance', 'core');
    hos('open');
    hos('open');
    assert.equal((await map()).open, true, 'open never closes the map again');
    assert.match(hos('next'), /timers[\s\S]*sharing/, 'the hero feature ranks first');

    hos('claim', 'timers');
    hos('done', 'timers');
    const after = await map();
    const timers = after.boxes.find((b) => b.title === 'Timers');
    assert.equal(timers.owner, '', 'done frees the feature');
    assert.equal(after.levels[timers.id], 1, 'done counts one improvement');
    assert.match(hos('next'), /sharing[\s\S]*timers/, 'hero 3/2 now ranks under core 2/1');

    hos('suggest', 'sharing', 'one tap to share');
    assert.match(hos('claim', 'sharing'), /one tap to share/, 'claiming shows suggestions');
    assert.match(hos('status'), /sharing {2}core, improved 0x, Sam-1 is on it/);
    hos('done', 'sharing');
    assert.match(hos('claim', 'sharing'), /Claimed/, 'a finished feature can be claimed again');
    console.log('PASS: agent-driven map checks passed.');
  } finally {
    const gone = new Promise((r) => server.once("exit", r));
    server.kill();
    await gone;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
