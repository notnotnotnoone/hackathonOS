// Plain-node check for prepush-review-check: review ops, review-status, the
// gate script against a temp git repo with a fake server, and hos CLI + hook install.
// Run with: node scripts/test_prepush_review_check.js
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');
const HOS = path.join(ROOT, 'tools', 'hos.js');
const PREPUSH = path.join(ROOT, 'tools', 'pre-push.js');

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

const post = (base, body, name) => call(base, 'POST', '/api/op', body, name);
const getMap = async (base) => (await call(base, 'GET', '/api/map')).body;
const reviewStatus = async (base, tree) => (await call(base, 'GET', `/api/review-status?tree=${encodeURIComponent(tree)}`)).body;

function git(cwd, args, env = {}, input) {
  return spawnSync('git', args, { cwd, env, input, encoding: 'utf8' });
}

function gitOk(cwd, args, env = {}) {
  const r = git(cwd, args, env);
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr || r.stdout}`);
  return String(r.stdout || '').trim();
}

function makeRepo(parent, name) {
  const repo = path.join(parent, name);
  fs.mkdirSync(repo, { recursive: true });
  const home = path.join(parent, `${name}-home`);
  fs.mkdirSync(home, { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home, GIT_CONFIG_NOSYSTEM: '1', GIT_EDITOR: 'true' };
  gitOk(repo, ['init'], env);
  gitOk(repo, ['config', 'user.email', 'test@example.com'], env);
  gitOk(repo, ['config', 'user.name', 'Test'], env);
  return { repo, home, env };
}

function stopFake(server) {
  return new Promise((resolve) => server.close(resolve));
}

// Async run so an in-process fake HTTP server can answer while the child runs.
function runAsync(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: opts.cwd, env: opts.env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (e) => resolve({ status: -1, stdout, stderr: `${stderr}${e.message}` }));
    child.on('close', (code) => resolve({ status: code === null ? 1 : code, stdout, stderr }));
    child.stdin.end(opts.input || '');
  });
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-prepush-'));
  const mapFile = path.join(tmp, 'map.json');
  let fakeServer = null;

  try {
    console.log('1. setup: box, claim, validation errors leave the map untouched');
    const first = await startServer(mapFile);
    let base = first.base;
    const added = await post(base, { op: 'add', title: 'Waveform', x: 40, y: 40, who: 'Alice-Agent-1' }, 'Alice');
    const boxId = added.body.boxes[0].id;
    const added2 = await post(base, { op: 'add', title: 'Quiz brain', x: 240, y: 40, who: 'Bob-Agent-1' }, 'Bob');
    const box2 = added2.body.boxes.find((b) => b.title === 'Quiz brain').id;
    const added3 = await post(base, { op: 'add', title: 'Voice capture', x: 440, y: 40, who: 'Alice-Agent-1' }, 'Alice');
    const box3 = added3.body.boxes.find((b) => b.title === 'Voice capture').id;
    await post(base, { op: 'open', who: 'Alice-Agent-1' }, 'Alice');
    const claimed = await post(base, { op: 'claim', id: boxId, who: 'Alice-Agent-1' }, 'Alice');
    const claimedBox = claimed.body.boxes.find((b) => b.id === boxId);
    assert(claimedBox.owner === 'Alice-Agent-1', 'box is claimed before reviews');

    const badOps = [
      ['missing id', { op: 'review', who: 'Alice-Agent-1', verdict: 'pass', reason: '', tree: 'a'.repeat(40) }, /review needs id/],
      ['missing who', { op: 'review', id: boxId, verdict: 'pass', reason: '', tree: 'a'.repeat(40) }, /review needs who/],
      ['bad verdict', { op: 'review', id: boxId, who: 'Alice-Agent-1', verdict: 'maybe', reason: 'x', tree: 'a'.repeat(40) }, /verdict must be pass, skip, fail or hold/],
      ['missing reason', { op: 'review', id: boxId, who: 'Alice-Agent-1', verdict: 'skip', tree: 'a'.repeat(40) }, /review needs reason/],
      ['blank skip reason', { op: 'review', id: boxId, who: 'Alice-Agent-1', verdict: 'skip', reason: '  ', tree: 'a'.repeat(40) }, /needs a reason/],
      ['bad tree', { op: 'review', id: boxId, who: 'Alice-Agent-1', verdict: 'pass', reason: '', tree: 'not-a-hash!' }, /git tree hash/],
      ['approve missing id', { op: 'approve' }, /approve needs id/],
    ];
    for (const [label, op, pattern] of badOps) {
      const r = await post(base, op, 'Alice');
      assert(r.status === 400 && r.body && pattern.test(r.body.error), `${label} returns 400 (${r.body && r.body.error})`);
    }
    const afterBad = await getMap(base);
    assert((afterBad.reviews || []).length === 0 && !afterBad.boxes.find((b) => b.id === boxId).review, 'failed review ops record no verdict');

    console.log('2. pass and skip are recorded, mirrored on the box, and served by review-status');
    const treePass = 'a'.repeat(40);
    const passRes = await post(base, { op: 'review', id: boxId, who: 'Alice-Agent-1', verdict: 'pass', reason: 'looked at the diff', tree: treePass }, 'Alice');
    assert(passRes.status === 200, 'review pass returns 200');
    const mapPass = passRes.body;
    assert(mapPass.reviews.length === 1, 'map.reviews has one record');
    const rec = mapPass.reviews[0];
    assert(typeof rec.id === 'string' && rec.id.length > 0 && rec.box === boxId && rec.verdict === 'pass' && rec.reason === 'looked at the diff', 'review record has id, box, verdict and reason');
    assert(rec.who === 'Alice-Agent-1' && rec.by === 'Alice' && rec.tree === treePass && !Number.isNaN(Date.parse(rec.at)), 'review record has who, by, tree and ISO at');
    const boxAfterPass = mapPass.boxes.find((b) => b.id === boxId);
    assert(boxAfterPass.review && boxAfterPass.review.id === rec.id && boxAfterPass.review.verdict === 'pass', 'box.review mirrors the latest record');
    assert(typeof boxAfterPass.lastSignal === 'string' && !Number.isNaN(Date.parse(boxAfterPass.lastSignal)), 'review is a signal op for the claim clock');

    const stPass = await reviewStatus(base, treePass);
    assert(stPass.ok === true && stPass.verdict === 'pass' && stPass.reason === 'looked at the diff' && stPass.box === boxId && stPass.at === rec.at, 'review-status returns pass details for the tree');
    const stNone = await reviewStatus(base, 'f'.repeat(40));
    assert(stNone.ok === false, 'review-status returns ok:false for an unknown tree');

    const treeSkip = 'b'.repeat(40);
    const skipRes = await post(base, { op: 'review', id: boxId, who: 'Alice-Agent-1', verdict: 'skip', reason: 'comments only', tree: treeSkip }, 'Alice');
    assert(skipRes.status === 200 && skipRes.body.reviews.length === 2, 'review skip is appended newest last');
    const lastRec = skipRes.body.reviews[1];
    assert(lastRec.verdict === 'skip' && lastRec.reason === 'comments only', 'skip record keeps its reason');
    const stSkip = await reviewStatus(base, treeSkip);
    assert(stSkip.ok === true && stSkip.verdict === 'skip' && stSkip.reason === 'comments only', 'review-status returns skip for the tree');

    console.log('3. second consecutive fail creates a needs-you item naming both reasons');
    const needsBeforeFails = (await getMap(base)).needs.length;
    const fail1 = await post(base, { op: 'review', id: box2, who: 'Bob-Agent-1', verdict: 'fail', reason: 'null deref on start', tree: 'c'.repeat(40) }, 'Bob');
    let b2 = fail1.body.boxes.find((b) => b.id === box2);
    let mapNow = fail1.body;
    assert(b2.failRounds === 1 && mapNow.needs.length === needsBeforeFails, 'first fail sets failRounds 1 and asks no one yet');
    const fail2 = await post(base, { op: 'review', id: box2, who: 'Bob-Agent-1', verdict: 'fail', reason: 'race on save', tree: 'd'.repeat(40) }, 'Bob');
    b2 = fail2.body.boxes.find((b) => b.id === box2);
    mapNow = fail2.body;
    assert(b2.failRounds === 2, 'second consecutive fail sets failRounds 2');
    assert(mapNow.needs.length === needsBeforeFails + 1, 'second consecutive fail adds one needs-you item');
    const needEntry = mapNow.needs[mapNow.needs.length - 1];
    assert(needEntry.box === box2 && needEntry.text.includes('null deref on start') && needEntry.text.includes('race on save'), 'needs-you item names both fail reasons');
    assert((await reviewStatus(base, 'c'.repeat(40))).ok === false && (await reviewStatus(base, 'd'.repeat(40))).ok === false, 'fail verdicts do not satisfy review-status');

    const fail3 = await post(base, { op: 'review', id: box2, who: 'Bob-Agent-1', verdict: 'fail', reason: 'third issue', tree: 'e'.repeat(40) }, 'Bob');
    b2 = fail3.body.boxes.find((b) => b.id === box2);
    assert(b2.failRounds === 3 && fail3.body.needs.length === needsBeforeFails + 1, 'third fail does not add another needs-you item');
    const passClear = await post(base, { op: 'review', id: box2, who: 'Bob-Agent-1', verdict: 'pass', reason: 'all fixed', tree: 'e'.repeat(40) }, 'Bob');
    b2 = passClear.body.boxes.find((b) => b.id === box2);
    assert(b2.failRounds === 0, 'pass resets failRounds to 0');
    const failAgain = await post(base, { op: 'review', id: box2, who: 'Bob-Agent-1', verdict: 'fail', reason: 'new bug', tree: 'f'.repeat(40) }, 'Bob');
    b2 = failAgain.body.boxes.find((b) => b.id === box2);
    assert(b2.failRounds === 1 && failAgain.body.needs.length === needsBeforeFails + 1, 'a fail after a pass starts again at 1');
    const skipClear = await post(base, { op: 'review', id: box2, who: 'Bob-Agent-1', verdict: 'skip', reason: 'not worth fixing', tree: 'f'.repeat(40) }, 'Bob');
    b2 = skipClear.body.boxes.find((b) => b.id === box2);
    assert(b2.failRounds === 0, 'skip resets failRounds to 0');

    console.log('4. hold asks any teammate to approve; approve turns the latest hold into a pass');
    const needsBeforeHold = (await getMap(base)).needs.length;
    const treeHold = '9'.repeat(40);
    const holdRes = await post(base, { op: 'review', id: box3, who: 'Alice-Agent-1', verdict: 'hold', reason: 'touches package.json', tree: treeHold }, 'Alice');
    assert(holdRes.status === 200, 'review hold returns 200');
    const b3 = holdRes.body.boxes.find((b) => b.id === box3);
    assert(b3.review.verdict === 'hold' && b3.review.reason === 'touches package.json', 'box.review mirrors the hold');
    assert(holdRes.body.needs.length === needsBeforeHold + 1, 'hold adds one needs-you item');
    const holdNeed = holdRes.body.needs[holdRes.body.needs.length - 1];
    assert(holdNeed.box === box3 && /hold/i.test(holdNeed.text) && /approve/i.test(holdNeed.text), 'hold need asks a teammate to approve');
    assert((await reviewStatus(base, treeHold)).ok === false, 'a hold alone does not satisfy review-status');

    const approveRes = await post(base, { op: 'approve', id: box3 }, 'Bob');
    assert(approveRes.status === 200, 'approve returns 200 for any teammate');
    const approvedRec = approveRes.body.reviews.find((r) => r.box === box3 && r.tree === treeHold);
    assert(approvedRec.verdict === 'pass' && approvedRec.reason === 'approved by Bob', 'approve turns the latest hold into a pass with approved-by reason');
    const b3After = approveRes.body.boxes.find((b) => b.id === box3);
    assert(b3After.review.verdict === 'pass' && b3After.review.reason === 'approved by Bob', 'box.review mirrors the approval');
    const stApproved = await reviewStatus(base, treeHold);
    assert(stApproved.ok === true && stApproved.verdict === 'pass' && stApproved.reason === 'approved by Bob', 'review-status allows the approved tree');
    const approveAgain = await post(base, { op: 'approve', id: box3 }, 'Alice');
    assert(approveAgain.status === 200, 'approving an already approved hold is harmless');
    const approveNone = await post(base, { op: 'approve', id: boxId }, 'Alice');
    assert(approveNone.status === 400 && /no hold/.test(approveNone.body.error), 'approve without any hold returns 400');

    console.log('5. hos review, hos review-status and hos approve work from a git checkout');
    const cli = makeRepo(tmp, 'cli-repo');
    fs.writeFileSync(path.join(cli.repo, 'app.js'), 'console.log(1);\n');
    gitOk(cli.repo, ['add', 'app.js'], cli.env);
    gitOk(cli.repo, ['commit', '-m', 'first'], cli.env);
    const cliTree = gitOk(cli.repo, ['rev-parse', 'HEAD^{tree}'], cli.env).toLowerCase();
    const cliEnv = { ...cli.env, HOS_URL: base, HOS_KEY: '1', HOS_WHO: 'Alice', HOS_AGENT: 'Alice-Agent-1', HOS_GATE_TIMEOUT_MS: '1500' };
    const runHos = (args, env = cliEnv) => spawnSync(process.execPath, [HOS, ...args], { cwd: cli.repo, env, encoding: 'utf8' });

    const rsBefore = runHos(['review-status']);
    assert(rsBefore.status === 1 && rsBefore.stdout.trim() === 'none', 'hos review-status prints none and exits 1 before a verdict');
    const revCli = runHos(['review', 'waveform', 'skip', 'docs only']);
    assert(revCli.status === 0, `hos review records a verdict (${revCli.stderr.trim()})`);
    const mapCli = await getMap(base);
    const cliRec = mapCli.reviews[mapCli.reviews.length - 1];
    assert(cliRec.verdict === 'skip' && cliRec.reason === 'docs only' && cliRec.tree === cliTree && cliRec.who === 'Alice-Agent-1' && cliRec.by === 'Alice', 'hos review computed the checkout tree hash and resolved the box');
    const rsAfter = runHos(['review-status']);
    assert(rsAfter.status === 0 && rsAfter.stdout.trim() === 'skip', 'hos review-status prints skip and exits 0 after a verdict');
    const unknownBox = runHos(['review', 'wavefrm', 'pass', 'looked']);
    assert(unknownBox.status !== 0 && /Did you mean: waveform/.test(unknownBox.stderr), 'hos review suggests near box names and does not guess');
    fs.writeFileSync(path.join(cli.repo, 'app.js'), 'console.log(2);\n');
    gitOk(cli.repo, ['add', 'app.js'], cli.env);
    gitOk(cli.repo, ['commit', '-m', 'second'], cli.env);
    const rsNew = runHos(['review-status']);
    assert(rsNew.status === 1 && rsNew.stdout.trim() === 'none', 'hos review-status prints none after an edit changes the tree');

    const treeCliHold = '8'.repeat(40);
    await post(base, { op: 'review', id: box3, who: 'Alice-Agent-1', verdict: 'hold', reason: 'needs a second pair of eyes', tree: treeCliHold }, 'Alice');
    const bobEnv = { ...cli.env, HOS_URL: base, HOS_KEY: '1', HOS_WHO: 'Bob', HOS_AGENT: 'Bob-Agent-1' };
    const approveCli = runHos(['approve', 'voice-capture'], bobEnv);
    assert(approveCli.status === 0, `hos approve approves a hold (${approveCli.stderr.trim()})`);
    const stCliApprove = await reviewStatus(base, treeCliHold);
    assert(stCliApprove.ok === true && stCliApprove.verdict === 'pass' && stCliApprove.reason === 'approved by Bob', 'hos approve records approved by Bob');

    console.log('6. verdicts survive a server restart');
    await stopServer(first.child);
    const second = await startServer(mapFile);
    base = second.base;
    const stRestart = await reviewStatus(base, treePass);
    assert(stRestart.ok === true && stRestart.verdict === 'pass', 'review-status still finds an older pass after restart');
    const mapRestart = await getMap(base);
    assert(mapRestart.boxes.find((b) => b.id === boxId).review.verdict === 'skip', 'box.review survives restart');

    console.log('7. reviews are capped at 200 newest last');
    for (let i = 0; i < 205; i++) {
      const r = await post(base, { op: 'review', id: boxId, who: 'Alice-Agent-1', verdict: 'skip', reason: `bulk ${i}`, tree: '7'.repeat(40) }, 'Alice');
      if (i === 204) assert(r.status === 200, 'bulk review requests succeed');
    }
    const capped = await getMap(base);
    assert(capped.reviews.length === 200, 'map.reviews is capped at 200');
    assert(capped.reviews[capped.reviews.length - 1].reason === 'bulk 204' && capped.reviews[0].reason === 'bulk 5', 'cap drops oldest and keeps newest last');
    const onDisk = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
    assert(onDisk.reviews.length === 200, 'capped reviews are saved on disk');

    console.log('8. pre-push gate in a temp git repo with a fake server');
    const fakeState = { map: new Map(), requests: [] };
    const fakePort = await freePort();
    fakeServer = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      if (req.method === 'GET' && u.pathname === '/api/review-status') {
        const tree = String(u.searchParams.get('tree') || '').toLowerCase();
        fakeState.requests.push(tree);
        const rec = fakeState.map.get(tree);
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(rec ? { ok: true, ...rec } : { ok: false }));
        return;
      }
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'not found' }));
    });
    await new Promise((resolve) => fakeServer.listen(fakePort, '127.0.0.1', resolve));
    const fakeBase = `http://127.0.0.1:${fakePort}`;

    const gate = makeRepo(tmp, 'gate-repo');
    fs.writeFileSync(path.join(gate.repo, 'a.txt'), 'base\n');
    gitOk(gate.repo, ['add', 'a.txt'], gate.env);
    gitOk(gate.repo, ['commit', '-m', 'base'], gate.env);
    const baseSha = gitOk(gate.repo, ['rev-parse', 'HEAD'], gate.env);
    const masterBranch = gitOk(gate.repo, ['rev-parse', '--abbrev-ref', 'HEAD'], gate.env);
    gitOk(gate.repo, ['checkout', '-b', 'feature'], gate.env);
    fs.writeFileSync(path.join(gate.repo, 'b.txt'), 'feature one\n');
    gitOk(gate.repo, ['add', 'b.txt'], gate.env);
    gitOk(gate.repo, ['commit', '-m', 'feature'], gate.env);
    const sha1 = gitOk(gate.repo, ['rev-parse', 'HEAD'], gate.env);
    const tree1 = gitOk(gate.repo, ['rev-parse', 'HEAD^{tree}'], gate.env).toLowerCase();
    const gateEnv = (url = fakeBase) => ({
      ...gate.env,
      HOS_URL: url,
      HOS_KEY: '1',
      HOS_WHO: 'Test',
      HOS_AGENT: 'Test-agent',
      HOS_GATE_TIMEOUT_MS: '1500',
    });
    const runGate = (sha, env = gateEnv(), ref = 'refs/heads/feature') => runAsync(process.execPath, [PREPUSH], {
      cwd: gate.repo,
      env,
      input: `${ref} ${sha} ${ref} ${'1'.repeat(40)}\n`,
    });

    fakeState.requests.length = 0;
    const gNone = await runGate(sha1);
    assert(gNone.status !== 0, 'gate refuses a push with no verdict');
    assert(fakeState.requests.includes(tree1), 'gate asks the server about the pushed tree hash');
    assert(gNone.stderr.includes('No review recorded for this change.'), 'gate prints the plain no-review refusal');
    assert(gNone.stderr.includes('hos review') && gNone.stderr.includes('skip'), 'refusal names the hos review skip escape hatch');

    fakeState.map.set(tree1, { verdict: 'pass', reason: 'reviewed by red team', box: 'waveform', at: new Date().toISOString() });
    const gPass = await runGate(sha1);
    assert(gPass.status === 0, `gate allows a pass verdict (${gPass.stderr.trim()})`);

    fakeState.map.set(tree1, { verdict: 'skip', reason: 'docs only', box: 'waveform', at: new Date().toISOString() });
    const gSkip = await runGate(sha1);
    assert(gSkip.status === 0, 'gate allows a skip verdict');
    fakeState.map.set(tree1, { verdict: 'pass', reason: 'reviewed by red team', box: 'waveform', at: new Date().toISOString() });

    const deadPort = await freePort();
    const deadBase = `http://127.0.0.1:${deadPort}`;
    const gDelete = await runGate('0'.repeat(40), gateEnv(deadBase), 'refs/heads/old-branch');
    assert(gDelete.status === 0, 'deleting a remote branch (zero sha) is allowed even when the server is unreachable');

    const gUnreachable = await runGate(sha1, gateEnv(deadBase));
    assert(gUnreachable.status !== 0, 'gate blocks when the team server cannot be reached');
    assert(/cannot be reached|unreachable/i.test(gUnreachable.stderr), 'unreachable message says the server cannot be reached');
    assert(gUnreachable.stderr.includes('git push --no-verify'), 'unreachable message names the emergency escape');

    console.log('9. rebase/reword keeps the pass; a new edit loses it');
    gitOk(gate.repo, ['commit', '--amend', '-m', 'feature reworded'], gate.env);
    const shaReword = gitOk(gate.repo, ['rev-parse', 'HEAD'], gate.env);
    const treeReword = gitOk(gate.repo, ['rev-parse', 'HEAD^{tree}'], gate.env).toLowerCase();
    assert(shaReword !== sha1 && treeReword === tree1, 'reworded commit gets a new hash but the same tree');
    const gReword = await runGate(shaReword);
    assert(gReword.status === 0, 'gate keeps the pass after a reworded commit (same tree)');

    gitOk(gate.repo, ['checkout', '-b', 'main2', masterBranch], gate.env);
    gitOk(gate.repo, ['commit', '--allow-empty', '-m', 'new base, same tree'], gate.env);
    gitOk(gate.repo, ['checkout', 'feature'], gate.env);
    gitOk(gate.repo, ['rebase', 'main2'], gate.env);
    const shaRebased = gitOk(gate.repo, ['rev-parse', 'HEAD'], gate.env);
    const treeRebased = gitOk(gate.repo, ['rev-parse', 'HEAD^{tree}'], gate.env).toLowerCase();
    assert(shaRebased !== shaReword && treeRebased === tree1, 'rebased commit gets a new hash but the same tree');
    const gRebased = await runGate(shaRebased);
    assert(gRebased.status === 0, 'gate keeps the pass after a rebase (same tree)');

    fs.writeFileSync(path.join(gate.repo, 'b.txt'), 'feature edited\n');
    gitOk(gate.repo, ['add', 'b.txt'], gate.env);
    gitOk(gate.repo, ['commit', '-m', 'new edit'], gate.env);
    const shaEdited = gitOk(gate.repo, ['rev-parse', 'HEAD'], gate.env);
    const treeEdited = gitOk(gate.repo, ['rev-parse', 'HEAD^{tree}'], gate.env).toLowerCase();
    assert(treeEdited !== tree1, 'a real edit produces a new tree hash');
    const gEdited = await runGate(shaEdited);
    assert(gEdited.status !== 0 && gEdited.stderr.includes('No review recorded for this change.'), 'gate refuses after a new edit loses the old pass');
    fakeState.map.set(treeEdited, { verdict: 'pass', reason: 'second review', box: 'waveform', at: new Date().toISOString() });
    const gEditedPass = await runGate(shaEdited);
    assert(gEditedPass.status === 0, 'gate allows once the new tree has its own verdict');

    const gMulti = await runAsync(process.execPath, [PREPUSH], {
      cwd: gate.repo,
      env: gateEnv(),
      input: `refs/heads/feature ${shaEdited} refs/heads/feature ${'1'.repeat(40)}\nrefs/heads/other ${baseSha} refs/heads/other ${'1'.repeat(40)}\n`,
    });
    assert(gMulti.status !== 0 && gMulti.stderr.includes('No review recorded for this change.'), 'gate checks every pushed ref and refuses if any lacks a verdict');

    console.log('10. hos gate install writes, protects and backs up the pre-push hook');
    const gateEnvCli = { ...gate.env };
    const hooksPath = path.resolve(gate.repo, gitOk(gate.repo, ['rev-parse', '--git-path', 'hooks'], gate.env));
    const hookFile = path.join(hooksPath, 'pre-push');
    const install1 = spawnSync(process.execPath, [HOS, 'gate', 'install'], { cwd: gate.repo, env: gateEnvCli, encoding: 'utf8' });
    assert(install1.status === 0, `hos gate install succeeds (${install1.stderr.trim()})`);
    assert(fs.existsSync(hookFile), 'pre-push hook file exists in the git hooks folder');
    const hookText = fs.readFileSync(hookFile, 'utf8');
    assert(hookText.includes('# hos-gate') && hookText.includes('exec "$NODE"') && hookText.includes('hos-pre-push.js'), 'hook runs the gate with the installing node');
    assert(fs.existsSync(path.join(path.dirname(hookFile), 'hos-pre-push.js')), 'the gate script is copied beside the hook, so it survives a deleted worktree');
    const installAgain = spawnSync(process.execPath, [HOS, 'gate', 'install'], { cwd: gate.repo, env: gateEnvCli, encoding: 'utf8' });
    assert(installAgain.status === 0 && fs.readFileSync(hookFile, 'utf8') === hookText, 'installing over our own gate is allowed');

    fs.writeFileSync(hookFile, '#!/bin/sh\necho custom hook\n');
    const refused = spawnSync(process.execPath, [HOS, 'gate', 'install'], { cwd: gate.repo, env: gateEnvCli, encoding: 'utf8' });
    assert(refused.status !== 0 && /--force/.test(refused.stderr), 'install refuses to overwrite a different hook without --force');
    assert(fs.readFileSync(hookFile, 'utf8').includes('custom hook'), 'refused install leaves the old hook untouched');
    const forced = spawnSync(process.execPath, [HOS, 'gate', 'install', '--force'], { cwd: gate.repo, env: gateEnvCli, encoding: 'utf8' });
    assert(forced.status === 0, 'hos gate install --force replaces a different hook');
    const backupFile = `${hookFile}.bak`;
    assert(fs.existsSync(backupFile) && fs.readFileSync(backupFile, 'utf8').includes('custom hook'), 'replaced hook is backed up');
    assert(fs.readFileSync(hookFile, 'utf8').includes('# hos-gate'), 'installed hook is the HackathonOS gate after --force');

    console.log('11. installed hook runs on a real git push');
    const bare = path.join(tmp, 'remote.git');
    gitOk(tmp, ['init', '--bare', bare], gate.env);
    gitOk(gate.repo, ['remote', 'add', 'origin', bare], gate.env);
    const pushPass = await runAsync('git', ['push', 'origin', 'feature'], { cwd: gate.repo, env: gateEnv() });
    assert(pushPass.status === 0, `real git push passes with a recorded verdict (${(pushPass.stderr || '').trim()})`);
    fs.writeFileSync(path.join(gate.repo, 'b.txt'), 'another edit\n');
    gitOk(gate.repo, ['add', 'b.txt'], gate.env);
    gitOk(gate.repo, ['commit', '-m', 'unreviewed edit'], gate.env);
    const pushRefused = await runAsync('git', ['push', 'origin', 'feature'], { cwd: gate.repo, env: gateEnv() });
    assert(pushRefused.status !== 0 && (pushRefused.stderr || '').includes('No review recorded for this change.'), 'real git push is refused without a verdict');
    const pushEmergency = await runAsync('git', ['push', '--no-verify', 'origin', 'feature'], { cwd: gate.repo, env: gateEnv() });
    assert(pushEmergency.status === 0, 'git push --no-verify is the working emergency escape');
    fs.writeFileSync(path.join(gate.repo, 'b.txt'), 'third edit\n');
    gitOk(gate.repo, ['add', 'b.txt'], gate.env);
    gitOk(gate.repo, ['commit', '-m', 'unreachable edit'], gate.env);
    const pushDown = await runAsync('git', ['push', 'origin', 'feature'], { cwd: gate.repo, env: gateEnv(deadBase) });
    assert(pushDown.status !== 0 && /cannot be reached/i.test(pushDown.stderr || '') && (pushDown.stderr || '').includes('--no-verify'), 'real git push blocks and prints the unreachable message when the server is down');

    await stopFake(fakeServer);
    fakeServer = null;
    console.log(`\nAll ${checks} checks passed.`);
  } finally {
    if (fakeServer) await stopFake(fakeServer);
    for (const c of children) await stopServer(c);
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : String(e));
  process.exitCode = 1;
});
