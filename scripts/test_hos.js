// End-to-end test for tools/hos.js and the server ops it uses.
// Plain Node, no dependencies. Spawns server.js on a spare port with a temp HOS_MAP and temp HOME.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const HOS_JS = path.join(ROOT, 'tools', 'hos.js');
const HOS_CMD = path.join(ROOT, 'tools', 'hos.cmd');

let checks = 0;
const check = (cond, label, detail) => {
  if (!cond) {
    throw new Error(`FAIL: ${label}${detail ? '\n  ' + detail : ''}`);
  }
  checks += 1;
  console.log(`ok ${checks} - ${label}`);
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-minimal-'));
const home = path.join(tmp, 'home');
fs.mkdirSync(home, { recursive: true });
const mapFile = path.join(tmp, 'map.json');
const outboxFile = path.join(home, '.hos-outbox.jsonl');
const configFile = path.join(home, '.hos.json');

const SEED = {
  idea: 'Study app: you talk to it and it quizzes you back.',
  open: true,
  boxes: [
    { id: 'b7f2', parent: null, title: 'Voice', note: 'Hold to talk.', x: 40, y: 60, status: 'solid', owner: '' },
    { id: 'c19a', parent: 'b7f2', title: 'Waveform', note: '', x: 40, y: 190, status: 'ghost', owner: '' },
    { id: 'e044', parent: null, title: 'Quiz', note: '', x: 250, y: 60, status: 'ghost', owner: '' },
    { id: 'a310', parent: null, title: 'Screen', note: '', x: 460, y: 60, status: 'ghost', owner: '' },
  ],
  links: [],
  slice: [],
  needs: [],
};
fs.writeFileSync(mapFile, JSON.stringify(SEED, null, 2));

function hosEnv(extra) {
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  for (const k of ['HOS_URL', 'HOS_KEY', 'HOS_AGENT', 'HOS_WHO']) delete env[k];
  return Object.assign(env, extra || {});
}

function runNode(args, opts = {}) {
  const res = spawnSync(process.execPath, [HOS_JS, ...args], {
    cwd: opts.cwd || ROOT,
    env: hosEnv(opts.env),
    encoding: 'utf8',
    input: opts.input,
  });
  show(args, res, 'node tools/hos.js');
  return res;
}

function show(args, res, how) {
  const out = (res.stdout || '').trim();
  const err = (res.stderr || '').trim();
  console.log(`$ ${how} ${args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' ')}  -> exit ${res.status}`);
  if (out) console.log(`  ${out.split(/\r?\n/).join('\n  ')}`);
  if (err) console.log(`  [stderr] ${err.split(/\r?\n/).join('\n  ')}`);
}

function runCmd(args, opts = {}) {
  const res = spawnSync(HOS_CMD, args, {
    cwd: opts.cwd || ROOT,
    env: hosEnv(opts.env),
    encoding: 'utf8',
    input: opts.input,
    shell: true,
  });
  show(args, res, 'tools\\hos.cmd');
  return res;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function startServer(port) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
      cwd: ROOT,
      env: { ...process.env, PORT: String(port), HOS_MAP: mapFile, USERPROFILE: home, HOME: home },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '', err = '', started = false;
    const timer = setTimeout(() => {
      if (!started) { try { child.kill(); } catch {} reject(new Error('server did not start: ' + out + err)); }
    }, 8000);
    child.stdout.on('data', (d) => {
      out += d.toString();
      if (!started && out.includes('HackathonOS: http://localhost:')) {
        started = true;
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.stderr.on('data', (d) => { err += d.toString(); });
    child.on('exit', (code) => {
      if (!started) { clearTimeout(timer); reject(new Error(`server exited ${code}: ${err}`)); }
    });
  });
}

function stopServer(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null) return resolve();
    const timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} resolve(); }, 2500);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    try { child.kill(); } catch { clearTimeout(timer); resolve(); }
  });
}

function getJson(port, pathname, headers = { 'x-hos': '1' }) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: pathname, headers }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
  });
}

const getMap = (port) => getJson(port, '/api/map');

const readOutbox = () => {
  if (!fs.existsSync(outboxFile)) return [];
  return fs.readFileSync(outboxFile, 'utf8').split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
};

async function main() {
  const port = await getFreePort();
  let server = await startServer(port);
  try {
    // 1. hos init parses a team link with a hash key and writes only to HOME.
    let r = runNode(['init', 'http://192.168.1.5:4000/#a1b2c3d4', '--who', 'Jeremy']);
    check(r.status === 0, 'init exits 0 with example team link');
    check(r.stdout.trim().split(/\r?\n/).length === 1, 'init prints one line');
    let cfg = JSON.parse(fs.readFileSync(configFile, 'utf8'));
    check(cfg.url === 'http://192.168.1.5:4000', 'init saves server url', JSON.stringify(cfg));
    check(cfg.key === 'a1b2c3d4', 'init saves hash key', JSON.stringify(cfg));
    check(cfg.who === 'Jeremy', 'init saves person from --who');
    check(/^Jeremy-[a-z0-9]{4}$/.test(cfg.agent), 'init generates agent <who>-<4 chars> and prints it', String(cfg.agent));
    check(r.stdout.includes(cfg.agent), 'init output includes the generated agent');
    check(!fs.existsSync(path.join(ROOT, '.hos.json')), 'init does not write config into the repo');

    // Point at the test server (no hash -> key defaults to 1 for local non-shared servers).
    r = runNode(['init', `http://127.0.0.1:${port}`, '--who', 'Jeremy']);
    check(r.status === 0, 'init against local test server exits 0');
    cfg = JSON.parse(fs.readFileSync(configFile, 'utf8'));
    check(cfg.key === '1', 'init with plain local link saves key 1');
    const agent = cfg.agent;

    // Local mode person is the x-hos-name header, or You when none is sent.
    let me = await getJson(port, '/api/me');
    check(me.person === 'You' && me.local === true && me.needsName === false, 'local /api/me without a name is person You', JSON.stringify(me));
    check(!('owner' in me) && !('people' in me), 'local /api/me has no owner or people fields');
    me = await getJson(port, '/api/me', { 'x-hos': '1', 'x-hos-name': 'Jeremy' });
    check(me.person === 'Jeremy' && me.needsName === false, 'local /api/me with x-hos-name uses that name', JSON.stringify(me));

    // 2. claim works, sets owner/building/claimedAt.
    r = runNode(['claim', 'voice/waveform']);
    check(r.status === 0, 'claim voice/waveform exits 0');
    let map = await getMap(port);
    let wf = map.boxes.find((b) => b.id === 'c19a');
    check(wf.owner === agent, 'claim sets box.owner to agent', JSON.stringify(wf));
    check(wf.by === 'Jeremy', 'hos sends x-hos-name so claim records the person in by', JSON.stringify(wf));
    check(wf.status === 'building', 'claim sets box.status to building');
    check(typeof wf.claimedAt === 'string' && !Number.isNaN(Date.parse(wf.claimedAt)), 'claim records box.claimedAt');
    const claimedAt = wf.claimedAt;

    // 3. claim of a missing path suggests the closest real path.
    r = runNode(['claim', 'voice/wavform']);
    check(r.status === 1, 'claim of missing path fails with exit 1');
    check(r.stderr.includes('No box named voice/wavform. Did you mean:') && r.stderr.includes('voice/waveform'), 'missing path error suggests voice/waveform', r.stderr);

    // 4. Windows shim works too.
    r = runCmd(['claim', 'quiz']);
    check(r.status === 0, 'tools\\hos.cmd claim quiz exits 0');
    map = await getMap(port);
    const quiz = map.boxes.find((b) => b.id === 'e044');
    check(quiz.owner === agent && quiz.status === 'building' && !!quiz.claimedAt, 'cmd-shim claim landed on Quiz');

    // 5. report changes only the box's report.
    r = runNode(['report', 'voice/waveform', 'built the scrub bar']);
    check(r.status === 0, 'report exits 0');
    check(r.stdout.trim().split(/\r?\n/).length === 1, 'report prints one line');
    map = await getMap(port);
    wf = map.boxes.find((b) => b.id === 'c19a');
    check(wf.report && wf.report.text === 'built the scrub bar', 'report stores text on the box');
    check(wf.report.who === agent, 'report stores agent in report.who');
    check(typeof wf.report.at === 'string' && !Number.isNaN(Date.parse(wf.report.at)), 'report stores report.at');
    check(wf.owner === agent && wf.status === 'building' && wf.claimedAt === claimedAt, 'report refreshes nothing else');

    // 6. need with --box, without box, and text from stdin through the Windows shim.
    r = runNode(['need', 'Need transcript shape', '--box', 'voice/waveform']);
    check(r.status === 0, 'need --box exits 0');
    map = await getMap(port);
    let need = map.needs.find((n) => n.text === 'Need transcript shape');
    check(!!need && need.box === 'c19a' && need.from === agent, 'need stores text, box id and agent', JSON.stringify(map.needs));

    r = runNode(['need', 'Team check colors']);
    check(r.status === 0, 'need without --box exits 0');
    map = await getMap(port);
    need = map.needs.find((n) => n.text === 'Team check colors');
    check(!!need && need.box === null, 'need without --box stores a general item');

    r = runCmd(['need', '--box', 'quiz'], { input: 'Quiz needs a timer\n' });
    check(r.status === 0, 'tools\\hos.cmd need reads text from stdin');
    map = await getMap(port);
    need = map.needs.find((n) => n.text === 'Quiz needs a timer');
    check(!!need && need.box === 'e044' && need.from === agent, 'stdin need landed on Quiz');

    // 7. done adds a check-it need.
    r = runNode(['done', 'voice/waveform']);
    check(r.status === 0, 'done exits 0');
    map = await getMap(port);
    need = map.needs.find((n) => n.text === 'finished "Waveform". Check it.');
    check(!!need && need.box === 'c19a' && need.from === agent, 'done adds check-it item for Waveform');

    // 8. map-import repairs a deliberately bad draft and prints notes.
    const draftFile = path.join(tmp, 'bad-draft.json');
    fs.writeFileSync(draftFile, JSON.stringify({
      boxes: [
        { title: 'Transcript', note: 'turns speech into text' },
        { id: 'e044', title: 'Quiz clone', status: 'building' },
        { id: 'o1', title: 'Orphan', parent: 'missing-parent' },
        { id: 'x1', title: 'Wobbly', status: 'lightspeed' },
        { id: 'x1', title: 'Twin', parent: 'quiz' },
      ],
      links: [
        ['voice/waveform', 'transcript'],
        ['transcript', 'nowhere'],
        ['e044', 'x1'],
      ],
    }, null, 2));
    r = runNode(['map-import', draftFile]);
    check(r.status === 0, 'map-import exits 0 on bad draft');
    check(r.stdout.trim().split(/\r?\n/).length === 1, 'map-import prints one line');
    check(r.stdout.includes('Added 5 boxes, repaired 5:'), 'map-import prints summary with repair count', r.stdout);
    check(!r.stdout.includes("new id for 'Transcript'"), 'a draft box with no id is normal, not a repair', r.stdout);
    check(r.stdout.includes("cleared missing parent on 'Orphan'"), 'map-import notes missing parent repair', r.stdout);
    check(r.stdout.includes("status \"lightspeed\" -> ghost on 'Wobbly'"), 'map-import notes status clamp', r.stdout);
    check(r.stdout.includes('dropped link "transcript" -> "nowhere"'), 'map-import notes dropped link', r.stdout);

    map = await getMap(port);
    check(map.boxes.length === 9, 'map-import added 5 boxes to 4 existing', `got ${map.boxes.length}`);
    check(map.boxes.find((b) => b.id === 'e044').title === 'Quiz', 'map-import never overwrote existing box e044');
    const byTitle = (t) => map.boxes.filter((b) => b.title === t);
    check(byTitle('Transcript').length === 1 && !!byTitle('Transcript')[0].id, 'missing id got a new id');
    check(byTitle('Quiz clone').length === 1 && byTitle('Quiz clone')[0].id !== 'e044', 'duplicate existing id got a new id');

    // 8b. A draft in the exact shape the Draw my map prompt asks for: links by title, no ids.
    const promptDraft = path.join(tmp, 'prompt-draft.json');
    fs.writeFileSync(promptDraft, JSON.stringify({
      boxes: [
        { title: 'Lessons', note: 'Pick a topic.', parent: null, x: 40, y: 400, status: 'ghost', owner: '' },
        { title: 'Progress', note: 'Streaks.', parent: null, x: 250, y: 400, status: 'ghost', owner: '' },
      ],
      links: [['Lessons', 'Progress']],
    }));
    const before = (await getMap(port)).boxes.length;
    r = runNode(['map-import', promptDraft]);
    check(r.status === 0 && r.stdout.includes('Added 2 boxes') && !r.stdout.includes('repaired'), 'prompt-shaped draft imports with no repairs', r.stdout);
    map = await getMap(port);
    const lessons = map.boxes.find((b) => b.title === 'Lessons'), progress = map.boxes.find((b) => b.title === 'Progress');
    check(map.links.some(([a, b]) => a === lessons.id && b === progress.id), 'links written by title are kept');
    r = runNode(['map-import', promptDraft]);
    map = await getMap(port);
    check(r.stdout.includes('Added 0 boxes') && map.boxes.length === before + 2, 're-importing the same draft does not duplicate boxes', r.stdout);
    check(map.links.filter(([a, b]) => a === lessons.id && b === progress.id).length === 1, 're-importing does not duplicate links');
    map = await getMap(port);
    check(byTitle('Twin').length === 1 && byTitle('Twin')[0].id !== 'x1' && byTitle('Twin')[0].parent === 'e044', 'duplicate draft id got a new id; parent path resolved to Quiz');
    check(byTitle('Orphan')[0].parent === null, 'missing parent cleared to root');
    check(byTitle('Wobbly')[0].status === 'ghost' && byTitle('Transcript')[0].status === 'ghost', 'bad status clamped and default status ghost');
    const ids = new Set(map.boxes.map((b) => b.id));
    check(map.boxes.length === ids.size, 'all box ids are unique after import');
    check(map.links.length === 3, 'only valid links were added (2 from the bad draft, 1 from the prompt-shaped draft)', JSON.stringify(map.links));
    check(map.links.every(([a, b]) => ids.has(a) && ids.has(b)), 'links point at known boxes');
    const imported = map.boxes.filter((b) => !SEED.boxes.some((s) => s.id === b.id) && !['Lessons', 'Progress'].includes(b.title)).sort((a, b) => a.x - b.x);
    check(imported.length === 5 && imported.every((b, i) => i === 0 || b.x - imported[i - 1].x === 210), 'imported boxes laid out 210px apart left to right', JSON.stringify(imported.map((b) => [b.title, b.x])));

    // Bad file handling: clear error, server still up.
    const brokenFile = path.join(tmp, 'broken.json');
    fs.writeFileSync(brokenFile, '{ not json');
    r = runNode(['map-import', brokenFile]);
    check(r.status === 1 && r.stderr.includes('is not valid JSON'), 'map-import explains invalid JSON');
    const wrongShape = path.join(tmp, 'wrong-shape.json');
    fs.writeFileSync(wrongShape, JSON.stringify({ boxes: 'nope' }));
    r = runNode(['map-import', wrongShape]);
    check(r.status === 1 && r.stderr.includes('must have a "boxes" array'), 'map-import explains wrong draft shape');
    map = await getMap(port);
    check(map.boxes.length === 11, 'server still serves map after bad drafts');

    // Wrong key gets an actionable error, not a silent queue.
    r = runNode(['report', 'voice/waveform', 'wrong key report'], { env: { HOS_KEY: 'wrong' } });
    check(r.status === 1 && r.stderr.includes('key'), 'wrong key explains how to fix it');

    // 9. Offline: report/need queue; done/claim fail loudly; restart flush lands the queued ones.
    const beforeOffline = fs.readFileSync(mapFile, 'utf8');
    await stopServer(server);
    server = null;

    r = runNode(['report', 'voice/waveform', 'queued while offline']);
    check(r.status === 0 && r.stdout.includes('queued'), 'offline report exits 0 and says it queued');
    check(readOutbox().length === 1, 'outbox has 1 entry after offline report');
    r = runNode(['need', 'offline need for quiz', '--box', 'quiz']);
    check(r.status === 0 && r.stdout.includes('queued'), 'offline need exits 0 and says it queued');
    check(readOutbox().length === 2, 'outbox has 2 entries after offline need');
    r = runNode(['done', 'screen']);
    check(r.status === 1 && r.stderr.includes('done NOT made'), 'offline done fails loudly and says it was not made', r.stderr);
    check(readOutbox().length === 2, 'outbox has 2 entries after offline done (done never queues)');
    r = runNode(['claim', 'screen']);
    check(r.status === 1, 'offline claim fails with exit 1');
    check(r.stderr.includes('Cannot claim screen') && r.stderr.includes('live server'), 'offline claim explains it needs a live server', r.stderr);
    check(readOutbox().length === 2, 'offline claim was not queued');
    check(fs.readFileSync(mapFile, 'utf8') === beforeOffline, 'offline commands changed nothing on disk');

    // Restart server and run one command via the Windows shim: outbox flushes first.
    server = await startServer(port);
    r = runCmd(['report', 'quiz', 'back online']);
    check(r.status === 0, 'report after restart exits 0 via tools\\hos.cmd');
    check(r.stdout.includes('Flushed 2 queued'), 'next successful call flushes the outbox first', r.stdout);
    check(readOutbox().length === 0, 'outbox is empty after flush');

    map = await getMap(port);
    wf = map.boxes.find((b) => b.id === 'c19a');
    check(wf.report && wf.report.text === 'queued while offline', 'queued offline report landed on Waveform');
    check(map.needs.some((n) => n.text === 'offline need for quiz' && n.box === 'e044'), 'queued offline need landed on Quiz');
    check(!map.needs.some((n) => n.text === 'finished "Screen". Check it.'), 'offline done never landed on Screen');
    check(map.boxes.find((b) => b.id === 'e044').report.text === 'back online', 'new report after flush landed on Quiz');
    check(!r.stderr, 'flushing command had no stderr warning');

    console.log(`\nPASS: ${checks} checks passed.`);
  } finally {
    await stopServer(server);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
