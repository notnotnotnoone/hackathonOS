// End-to-end tests for the hos-command task: update/progress, pings, aliases,
// suggestions/--yes, release, handoff (git checks + mocked server op), and offline rules.
// Plain Node, no dependencies. Spawns server.js on a spare port with a temp HOS_MAP and temp HOME.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const { spawn, spawnSync, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const HOS_JS = path.join(ROOT, 'tools', 'hos.js');

let checks = 0;
const check = (cond, label, detail) => {
  if (!cond) throw new Error(`FAIL: ${label}${detail ? '\n  ' + detail : ''}`);
  checks += 1;
  console.log(`ok ${checks} - ${label}`);
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-command-'));
const home = path.join(tmp, 'home');
fs.mkdirSync(home, { recursive: true });
const mapFile = path.join(tmp, 'map.json');
const outboxFile = path.join(home, '.hos-outbox.jsonl');

const SEED = {
  idea: 'Test map for hos command.',
  open: true,
  boxes: [
    { id: 'b7f2', parent: null, title: 'Voice', note: '', x: 40, y: 60, status: 'solid', owner: '' },
    { id: 'c19a', parent: 'b7f2', title: 'Waveform', note: '', x: 40, y: 190, status: 'ghost', owner: '' },
    { id: 'e044', parent: null, title: 'Quiz', note: '', x: 250, y: 60, status: 'ghost', owner: '' },
    { id: 'a310', parent: null, title: 'Screen', note: '', x: 460, y: 60, status: 'ghost', owner: '' },
    { id: 'd902', parent: 'e044', title: 'Timer', note: '', x: 250, y: 190, status: 'ghost', owner: '' },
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

function show(args, res, how) {
  const out = (res.stdout || '').trim();
  const err = (res.stderr || '').trim();
  console.log(`$ ${how} ${args.map((a) => (/\s/.test(a) ? JSON.stringify(a.slice(0, 60)) : a)).join(' ')}  -> exit ${res.status}`);
  if (out) console.log(`  ${out.split(/\r?\n/).join('\n  ')}`);
  if (err) console.log(`  [stderr] ${err.split(/\r?\n/).join('\n  ')}`);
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

function requestJson(method, port, pathname, body, headers = { 'x-hos': '1' }) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const h = { ...headers };
    if (payload) {
      h['content-type'] = 'application/json';
      h['content-length'] = payload.length;
    }
    const req = http.request({ host: '127.0.0.1', port, path: pathname, method, headers: h, agent: false }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, data: json });
        } catch (e) {
          reject(new Error(`bad JSON (${res.statusCode}): ${data}`));
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

const getMap = async (port) => (await requestJson('GET', port, '/api/map')).data;
const postOp = async (port, op) => {
  const r = await requestJson('POST', port, '/api/op', op, { 'x-hos': '1', 'x-hos-name': 'Sam', 'content-type': 'application/json' });
  if (r.status !== 200) throw new Error(`op ${op.op} failed: ${JSON.stringify(r.data)}`);
  return r.data;
};

const readOutbox = () => {
  if (!fs.existsSync(outboxFile)) return [];
  return fs.readFileSync(outboxFile, 'utf8').split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
};

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

async function main() {
  const port = await getFreePort();
  let server = await startServer(port);
  let stub = null;
  try {
    let r = runNode(['init', `http://127.0.0.1:${port}`, '--who', 'Sam']);
    check(r.status === 0, 'init against test server exits 0');
    const cfg = JSON.parse(fs.readFileSync(path.join(home, '.hos.json'), 'utf8'));
    const agent = cfg.agent;

    // Register known people for ping.
    await requestJson('GET', port, '/api/me', undefined, { 'x-hos': '1', 'x-hos-name': 'Jeremy' });
    await requestJson('GET', port, '/api/me', undefined, { 'x-hos': '1', 'x-hos-name': 'Alice' });

    // ---- 1. update: pct validation, lines, report sync, status untouched ----
    r = runNode(['claim', 'voice/waveform']);
    check(r.status === 0, 'claim voice/waveform exits 0');
    let map = await getMap(port);
    let wf = map.boxes.find((b) => b.id === 'c19a');
    const claimedAt = wf.claimedAt;

    for (const bad of ['150', '-1', '40.5', 'abc', '']) {
      r = runNode(['update', 'voice/waveform', ...(bad ? ['--pct', bad] : ['--pct']), 'line one', 'line two']);
      check(r.status === 1 && /--pct must be an integer from 0 to 100/.test(r.stderr), `update rejects --pct ${JSON.stringify(bad)}`, r.stderr);
    }
    map = await getMap(port);
    check(!map.boxes.find((b) => b.id === 'c19a').live, 'rejected pct updates wrote nothing');

    r = runNode(['update', 'voice/waveform', '--pct', '40', 'built the scrub bar', 'wiring range colors']);
    check(r.status === 0, 'update with pct exits 0');
    check(r.stdout.trim().split(/\r?\n/).length === 1, 'update prints one short line');
    map = await getMap(port);
    wf = map.boxes.find((b) => b.id === 'c19a');
    check(wf.live && wf.live.lines[0] === 'built the scrub bar' && wf.live.lines[1] === 'wiring range colors', 'update stores two lines in box.live', JSON.stringify(wf.live));
    check(wf.live.pct === 40 && wf.live.who === agent && typeof wf.live.at === 'string' && !Number.isNaN(Date.parse(wf.live.at)), 'update stores pct, who and ISO at in box.live', JSON.stringify(wf.live));
    check(wf.report && wf.report.text === 'built the scrub bar\nwiring range colors' && wf.report.who === agent, 'update also updates box.report with the joined lines', JSON.stringify(wf.report));
    check(wf.status === 'building' && wf.owner === agent && wf.claimedAt === claimedAt, 'update changes nothing about the claim');

    r = runNode(['update', 'voice/waveform', 'second step done', 'next step']);
    check(r.status === 0, 'update without --pct exits 0');
    map = await getMap(port);
    wf = map.boxes.find((b) => b.id === 'c19a');
    check(wf.live.pct === 40 && wf.live.lines[0] === 'second step done', 'update without pct keeps the last percent', JSON.stringify(wf.live));

    r = runNode(['update', 'voice/waveform', '--pct', '100', 'all coded', 'please check']);
    check(r.status === 0, 'update to 100 percent exits 0');
    map = await getMap(port);
    wf = map.boxes.find((b) => b.id === 'c19a');
    check(wf.live.pct === 100 && wf.status === 'building' && wf.owner === agent, 'pct 100 never changes status or finishes the box');
    check(!map.needs.some((n) => n.text && n.text.includes('finished')), 'pct 100 adds no check-it item');

    r = runNode(['report', 'voice/waveform', 'plain report line']);
    check(r.status === 0, 'report still exits 0');
    map = await getMap(port);
    wf = map.boxes.find((b) => b.id === 'c19a');
    check(wf.report.text === 'plain report line', 'report updates box.report');
    check(wf.live && wf.live.pct === 100 && wf.live.lines[0] === 'plain report line' && wf.live.lines[1] === '', 'report keeps the last percent in box.live', JSON.stringify(wf.live));

    r = runNode(['update', 'voice/waveform', 'x'.repeat(121), 'y']);
    check(r.status === 1 && r.stderr.includes('120 characters or fewer'), 'update rejects a line longer than 120 chars', r.stderr);

    // ---- 2. alias ----
    r = runNode(['alias', 'wf', 'voice/waveform']);
    check(r.status === 0 && r.stdout.includes('Alias wf now points to voice/waveform'), 'alias sets a box alias', r.stdout);
    map = await getMap(port);
    check(map.boxes.find((b) => b.id === 'c19a').alias === 'wf', 'alias is stored as box.alias');
    r = runNode(['update', 'wf', '--pct', '55', 'via alias', 'next']);
    check(r.status === 0, 'box alias works in update');
    map = await getMap(port);
    check(map.boxes.find((b) => b.id === 'c19a').live.pct === 55, 'alias update landed on the right box');
    r = runNode(['report', 'WF', 'case insensitive alias']);
    check(r.status === 0, 'box alias resolves case-insensitively');
    r = runNode(['alias', 'Bad_Alias', 'quiz']);
    check(r.status === 1 && r.stderr.includes('lowercase slug'), 'invalid alias is refused with a plain message', r.stderr);
    r = runNode(['alias', 'wf', 'quiz']);
    check(r.status === 1 && r.stderr.includes('already used by voice/waveform'), 'duplicate alias is refused', r.stderr);
    map = await getMap(port);
    check(map.boxes.find((b) => b.id === 'e044').alias === undefined, 'failed alias did not change the box');

    // ---- 3. suggestions and --yes ----
    const beforeSuggest = fs.readFileSync(mapFile, 'utf8');
    r = runNode(['update', 'volce-wave', 'should not land']);
    check(r.status === 1 && r.stderr.includes('No box named volce-wave. Did you mean:'), 'unknown box prints Did you mean', r.stderr);
    check(r.stderr.includes('voice/waveform'), 'volce-wave suggests voice/waveform', r.stderr);
    check(fs.readFileSync(mapFile, 'utf8') === beforeSuggest, 'a missing box acts on nothing');
    r = runNode(['update', 'scren', 'typo update']);
    check(r.status === 1 && r.stderr.includes('Did you mean: screen'), 'scren suggests screen', r.stderr);
    r = runNode(['update', 'scren', '--yes', 'typo update', 'second line']);
    check(r.status === 0, '--yes acts on the only near match');
    map = await getMap(port);
    check(map.boxes.find((b) => b.id === 'a310').live && map.boxes.find((b) => b.id === 'a310').live.lines[0] === 'typo update', '--yes landed the update on Screen');
    r = runNode(['claim', 'zzzzzz']);
    check(r.status === 1 && r.stderr.includes('No box named zzzzzz'), 'a totally unknown box fails without a guess', r.stderr);
    check(map.boxes.find((b) => b.id === 'a310').owner === '', 'Screen was not auto-claimed by a bad name');
    r = runNode(['update', 'zzzzzz', '--yes', 'nope']);
    check(r.status === 1, '--yes still refuses when there is no near match');

    // ---- 4. ping / pingdone / cap ----
    r = runNode(['ping', 'jeremy', 'need your call on the login flow']);
    check(r.status === 0 && r.stdout.includes('Pinged Jeremy'), 'ping matches a known person case-insensitively', r.stdout);
    map = await getMap(port);
    check(Array.isArray(map.pings) && map.pings.length === 1, 'ping creates map.pings');
    const p1 = map.pings[0];
    check(p1.to === 'Jeremy' && p1.from === 'Sam' && p1.box === null && p1.text === 'need your call on the login flow', 'ping stores to, from, box null, text', JSON.stringify(p1));
    check(typeof p1.id === 'string' && p1.id && typeof p1.at === 'string' && !Number.isNaN(Date.parse(p1.at)), 'ping stores id and at');

    r = runNode(['ping', 'Jeremy', 'about the waveform', '--box', 'voice/waveform']);
    check(r.status === 0, 'ping with --box exits 0');
    map = await getMap(port);
    const p2 = map.pings.find((p) => p.text === 'about the waveform');
    check(p2 && p2.box === 'c19a' && p2.to === 'Jeremy', 'ping --box stores the box id', JSON.stringify(p2));

    const pingCount = map.pings.length;
    r = runNode(['ping', 'Nobody', 'hello']);
    check(r.status === 1, 'ping to an unknown person fails');
    check(r.stderr.includes('Jeremy') && r.stderr.includes('Alice'), 'unknown person lists known people', r.stderr);
    map = await getMap(port);
    check(map.pings.length === pingCount, 'unknown person sends nothing');

    r = runNode(['pingdone', p2.id]);
    check(r.status === 0, 'pingdone exits 0');
    map = await getMap(port);
    check(!map.pings.some((p) => p.id === p2.id) && map.pings.some((p) => p.id === p1.id), 'pingdone removes only that ping');

    // Cap at 100 via direct ops.
    for (let i = 0; i < 105; i++) {
      await postOp(port, { op: 'ping', to: 'Jeremy', from: 'Sam', whos: 'x', text: `bulk ping ${i}` });
    }
    map = await getMap(port);
    check(map.pings.length === 100, 'map.pings is capped at 100', `got ${map.pings.length}`);
    check(map.pings[99].text === 'bulk ping 104' && !map.pings.some((p) => p.text === 'bulk ping 0'), 'cap keeps the newest pings');

    // ---- 5. release ----
    r = runNode(['claim', 'quiz']);
    check(r.status === 0, 'claim quiz exits 0');
    r = runNode(['release', 'quiz']);
    check(r.status === 0 && r.stdout.includes('Released quiz'), 'release exits 0', r.stdout);
    map = await getMap(port);
    const quiz = map.boxes.find((b) => b.id === 'e044');
    check(quiz.owner === '' && quiz.status === 'ghost' && !quiz.by, 'release frees the box back to ghost');
    r = runNode(['release', 'scren']);
    check(r.status === 1 && r.stderr.includes('No box named scren'), 'release uses suggestions too');

    // ---- 6. handoff git refusals and success against a stub server ----
    const repoOk = path.join(tmp, 'repo-ok');
    fs.mkdirSync(repoOk, { recursive: true });
    git(repoOk, ['init']);
    git(repoOk, ['config', 'user.email', 'test@example.com']);
    git(repoOk, ['config', 'user.name', 'Test']);
    git(repoOk, ['config', 'commit.gpgsign', 'false']);
    fs.writeFileSync(path.join(repoOk, 'work.txt'), 'one\n');
    git(repoOk, ['add', 'work.txt']);
    git(repoOk, ['commit', '-m', 'first']);
    const bare = path.join(tmp, 'bare.git');
    git(tmp, ['init', '--bare', bare]);
    git(repoOk, ['remote', 'add', 'origin', bare.replace(/\\/g, '/')]);
    git(repoOk, ['push', '-u', 'origin', 'HEAD']);
    let branch = git(repoOk, ['rev-parse', '--abbrev-ref', 'HEAD']);

    // Uncommitted change refuses.
    fs.writeFileSync(path.join(repoOk, 'work.txt'), 'two\n');
    r = runNode(['handoff', 'screen', 'built the screen'], { cwd: repoOk });
    check(r.status === 1 && r.stderr.includes('uncommitted changes'), 'handoff refuses with uncommitted changes', r.stderr);
    check(r.stderr.includes('Commit and push first, then run this again'), 'uncommitted refusal says to commit and push first', r.stderr);
    check(git(repoOk, ['status', '--porcelain']) !== '', 'handoff never commits for the agent');

    // Unpushed commit refuses.
    git(repoOk, ['add', 'work.txt']);
    git(repoOk, ['commit', '-m', 'second']);
    const headSha = git(repoOk, ['rev-parse', 'HEAD']);
    r = runNode(['handoff', 'screen', 'built the screen'], { cwd: repoOk });
    check(r.status === 1 && r.stderr.includes('unpushed commit'), 'handoff refuses with unpushed commits', r.stderr);
    check(r.stderr.includes('Commit and push first, then run this again'), 'unpushed refusal says to commit and push first', r.stderr);

    // No upstream refuses.
    const repoNoUp = path.join(tmp, 'repo-no-upstream');
    fs.mkdirSync(repoNoUp, { recursive: true });
    git(repoNoUp, ['init']);
    git(repoNoUp, ['config', 'user.email', 'test@example.com']);
    git(repoNoUp, ['config', 'user.name', 'Test']);
    git(repoNoUp, ['config', 'commit.gpgsign', 'false']);
    fs.writeFileSync(path.join(repoNoUp, 'a.txt'), 'a\n');
    git(repoNoUp, ['add', 'a.txt']);
    git(repoNoUp, ['commit', '-m', 'only']);
    r = runNode(['handoff', 'screen', 'note'], { cwd: repoNoUp });
    check(r.status === 1 && r.stderr.includes('no upstream'), 'handoff refuses without an upstream', r.stderr);
    check(r.stderr.includes('Commit and push first, then run this again'), 'no-upstream refusal says to commit and push first', r.stderr);

    // Push the repo so handoff passes git checks, then use a stub server in its own process
    // (spawnSync blocks this process's event loop, so an in-process server could not answer).
    git(repoOk, ['push']);
    const stubMapFile = path.join(tmp, 'stub-map.json');
    const stubOpsFile = path.join(tmp, 'stub-ops.json');
    const stubScript = path.join(tmp, 'stub-server.js');
    const stubMapSeed = JSON.parse(JSON.stringify(SEED));
    stubMapSeed.boxes.find((b) => b.id === 'a310').handoff = {
      note: { done: 'built screen', next: 'test colors', gotchas: 'watch the edges' },
      branch: 'feature/screen', commit: 'abcdef1234567890', who: 'Sam', at: new Date().toISOString(),
    };
    fs.writeFileSync(stubMapFile, JSON.stringify(stubMapSeed));
    fs.writeFileSync(stubOpsFile, '[]');
    fs.writeFileSync(stubScript, `
'use strict';
const http = require('http'), fs = require('fs');
const port = Number(process.argv[2]), mapFile = process.argv[3], opsFile = process.argv[4];
const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
let ops = [];
http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    if (req.method === 'GET' && req.url === '/api/map') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(map));
    }
    if (req.method === 'POST' && req.url === '/api/op') {
      const op = JSON.parse(body);
      ops.push(op);
      fs.writeFileSync(opsFile, JSON.stringify(ops));
      if (op.op === 'claim') {
        const b = map.boxes.find((x) => x.id === op.id);
        if (b) { b.owner = op.who; b.status = 'building'; }
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(map));
    }
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'not found' }));
  });
}).listen(port, '127.0.0.1', () => console.log('stub ready'));
`);
    const stubPort = await getFreePort();
    const stubChild = spawn(process.execPath, [stubScript, String(stubPort), stubMapFile, stubOpsFile], { stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise((resolve, reject) => {
      let out = '';
      const timer = setTimeout(() => reject(new Error('stub did not start: ' + out)), 5000);
      stubChild.stdout.on('data', (d) => {
        out += d.toString();
        if (out.includes('stub ready')) { clearTimeout(timer); resolve(); }
      });
      stubChild.on('exit', (code) => { clearTimeout(timer); reject(new Error('stub exited ' + code)); });
    });
    stub = stubChild;
    const readOps = () => JSON.parse(fs.readFileSync(stubOpsFile, 'utf8'));
    const stubEnv = { HOS_URL: `http://127.0.0.1:${stubPort}` };

    r = runNode(['handoff', 'screen', '--done', 'built screen', '--next', 'test colors', '--gotchas', 'watch the edges'], { cwd: repoOk, env: stubEnv });
    check(r.status === 0 && r.stdout.includes('Handed off screen'), 'handoff succeeds when clean, pushed and the server op accepts it', r.stdout);
    let hop = readOps().pop();
    check(hop && hop.op === 'handoff', 'handoff sends op handoff');
    check(hop.id === 'a310' && hop.who === agent, 'handoff sends box id and agent who', JSON.stringify(hop));
    check(hop.note && hop.note.done === 'built screen' && hop.note.next === 'test colors' && hop.note.gotchas === 'watch the edges', 'handoff sends --done/--next/--gotchas note', JSON.stringify(hop.note));
    check(hop.branch === branch && hop.commit === headSha, 'handoff sends branch and last commit', JSON.stringify({ branch: hop.branch, commit: hop.commit }));

    r = runNode(['baton', 'screen', 'plain done note'], { cwd: repoOk, env: stubEnv });
    check(r.status === 0, 'hos baton is an alias for handoff');
    hop = readOps().pop();
    check(hop.op === 'handoff' && hop.note.done === 'plain done note' && hop.note.next === '' && hop.note.gotchas === '', 'plain handoff text becomes note.done', JSON.stringify(hop.note));

    // Claiming a box with a handoff prints the note, branch and commit.
    r = runNode(['claim', 'screen'], { env: stubEnv });
    check(r.status === 0, 'claim on stub box exits 0');
    check(r.stdout.includes('built screen') && r.stdout.includes('test colors') && r.stdout.includes('watch the edges'), 'claim prints the handoff note', r.stdout);
    check(r.stdout.includes('feature/screen') && r.stdout.includes('abcdef123456'), 'claim prints handoff branch and commit', r.stdout);

    await stopServer(stub);
    stub = null;

    // ---- 7. offline rules ----
    await stopServer(server);
    server = null;
    const beforeOffline = fs.readFileSync(mapFile, 'utf8');

    r = runNode(['update', 'quiz', '--pct', '30', 'offline progress', 'still wiring']);
    check(r.status === 0 && r.stdout.includes('queued'), 'offline update queues and exits 0', r.stdout);
    r = runNode(['ping', 'Jeremy', 'offline ping', '--box', 'quiz']);
    check(r.status === 0 && r.stdout.includes('queued'), 'offline ping queues and exits 0', r.stdout);
    check(readOutbox().length === 2, 'outbox holds the queued update and ping');
    check(readOutbox()[0].cmd === 'update' && readOutbox()[0].pct === 30 && readOutbox()[1].cmd === 'ping', 'queued entries remember pct and ping', JSON.stringify(readOutbox()));

    r = runNode(['release', 'quiz']);
    check(r.status === 1 && r.stderr.includes('release NOT made'), 'offline release fails loudly', r.stderr);
    r = runNode(['done', 'quiz']);
    check(r.status === 1 && r.stderr.includes('done NOT made'), 'offline done fails loudly', r.stderr);
    r = runNode(['alias', 'qq', 'quiz']);
    check(r.status === 1 && r.stderr.includes('alias NOT set'), 'offline alias fails loudly', r.stderr);
    check(readOutbox().length === 2, 'release/done/alias never queue');
    check(fs.readFileSync(mapFile, 'utf8') === beforeOffline, 'offline commands changed nothing on disk');

    // Offline handoff with passing git checks fails loudly and does not queue.
    r = runNode(['handoff', 'screen', 'offline handoff'], { cwd: repoOk });
    check(r.status === 1 && r.stderr.includes('handoff NOT made'), 'offline handoff fails loudly and says it was not made', r.stderr);
    check(readOutbox().length === 2, 'handoff never queues');

    // Restart and flush.
    server = await startServer(port);
    r = runNode(['report', 'screen', 'back online']);
    check(r.status === 0 && r.stdout.includes('Flushed 2 queued'), 'next online command flushes the queued update and ping', r.stdout);
    check(readOutbox().length === 0, 'outbox is empty after flush');
    map = await getMap(port);
    const quizAfter = map.boxes.find((b) => b.id === 'e044');
    check(quizAfter.live && quizAfter.live.pct === 30 && quizAfter.live.lines[0] === 'offline progress' && quizAfter.live.lines[1] === 'still wiring', 'queued update landed with its pct', JSON.stringify(quizAfter.live));
    check(map.pings.some((p) => p.text === 'offline ping' && p.to === 'Jeremy' && p.box === 'e044'), 'queued ping landed on its box', JSON.stringify(map.pings.slice(-2)));

    console.log(`\nPASS: ${checks} checks passed.`);
  } finally {
    await stopServer(stub);
    await stopServer(server);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
