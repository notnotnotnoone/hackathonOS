// Plain-node end-to-end test for behavior-store (0.4.0 Laws): tools/behaviors.js,
// the behavior read/save/index endpoints, conflict needs-you items, live events,
// and the hos behavior-show / behavior-save commands.
// Run with: node scripts/test_behavior_store.js
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');
const HOS_JS = path.join(ROOT, 'tools', 'hos.js');
const behaviors = require(path.join(ROOT, 'tools', 'behaviors.js'));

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
      s.close(() => (p === 4000 || p === 5173 || p === 4102 ? freePort().then(resolve, reject) : resolve(p)));
    });
  });
}

const children = [];

async function startServer(port, mapFile, home) {
  const base = `http://127.0.0.1:${port}`;
  const logs = [];
  const env = {
    ...process.env,
    PORT: String(port),
    HOS_MAP: mapFile,
    HOME: home,
    USERPROFILE: home,
  };
  for (const k of ['HOS_BEHAVIORS', 'HOS_KEYS', 'HOS_PEOPLE']) delete env[k];
  const child = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    env,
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

async function call(base, method, pathname, { body, headers = { 'x-hos': '1' } } = {}) {
  const init = { method, headers: { ...headers } };
  if (body !== undefined) {
    init.body = body;
    if (!('content-type' in init.headers)) init.headers['content-type'] = 'text/markdown; charset=utf-8';
  }
  const res = await fetch(base + pathname, init);
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, body: json };
}

const putBehavior = (base, name, markdown, headers) =>
  call(base, 'PUT', `/api/behaviors/${encodeURIComponent(name)}`, { body: markdown, headers });
const getBehavior = (base, name) => call(base, 'GET', `/api/behaviors/${encodeURIComponent(name)}`);
const getIndex = (base) => call(base, 'GET', '/api/behaviors/index');
const getMap = (base) => call(base, 'GET', '/api/map');
const conflictNeeds = (map) => (Array.isArray(map.needs) ? map.needs : []).filter((n) => n && n.kind === 'behavior-conflict');

function openSse(url) {
  const ac = new AbortController();
  const events = [];
  let buffer = '';
  const waiters = [];
  const push = (event) => {
    let data = null;
    try { data = JSON.parse(event.data); } catch {}
    const parsed = { event: event.event, data };
    events.push(parsed);
    for (let i = waiters.length - 1; i >= 0; i--) {
      if (waiters[i].pred(parsed)) {
        const w = waiters.splice(i, 1)[0];
        clearTimeout(w.timer);
        w.resolve(parsed);
      }
    }
  };
  const parseFrame = (frame) => {
    let name = 'message';
    const data = [];
    for (const line of frame.split(/\r?\n/)) {
      if (!line || line.startsWith(':')) continue;
      const idx = line.indexOf(':');
      const field = idx < 0 ? line : line.slice(0, idx);
      let value = idx < 0 ? '' : line.slice(idx + 1);
      if (value.startsWith(' ')) value = value.slice(1);
      if (field === 'event') name = value;
      else if (field === 'data') data.push(value);
    }
    push({ event: name, data: data.join('\n') });
  };
  const started = fetch(url, { signal: ac.signal, headers: { accept: 'text/event-stream' } }).then(async (res) => {
    if (!res.ok) throw new Error(`SSE HTTP ${res.status}`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buffer.indexOf('\n\n')) >= 0) {
          const frame = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          parseFrame(frame);
        }
      }
    } catch (e) {
      if (e.name !== 'AbortError') throw e;
    }
  });
  started.catch(() => {});
  return {
    events,
    waitFor(pred, ms = 4000) {
      const hit = events.find(pred);
      if (hit) return Promise.resolve(hit);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const i = waiters.findIndex((w) => w.timer === timer);
          if (i >= 0) waiters.splice(i, 1);
          reject(new Error('timed out waiting for SSE event'));
        }, ms);
        waiters.push({ pred, resolve, timer });
      });
    },
    close() { try { ac.abort(); } catch {} },
  };
}

const hosEnv = (home) => {
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  for (const k of ['HOS_URL', 'HOS_KEY', 'HOS_AGENT', 'HOS_WHO']) delete env[k];
  return env;
};

function runHos(home, args, opts = {}) {
  return spawnSync(process.execPath, [HOS_JS, ...args], {
    cwd: opts.cwd || ROOT,
    env: hosEnv(home),
    encoding: 'utf8',
    input: opts.input,
    timeout: 15000,
  });
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-behavior-store-'));
  const home = path.join(tmp, 'home');
  fs.mkdirSync(home, { recursive: true });
  const mapFile = path.join(tmp, 'map.json');
  const behaviorsDir = path.join(tmp, 'behaviors');
  const seed = {
    revision: 0,
    idea: 'Study app',
    open: true,
    boxes: [
      { id: 'b-voice', parent: null, title: 'Voice', note: '', x: 0, y: 0, status: 'solid', owner: '' },
      { id: 'b-wave', parent: 'b-voice', title: 'Waveform', note: '', x: 0, y: 100, status: 'building', owner: '' },
      { id: 'b-quiz', parent: null, title: 'Quiz', note: '', x: 200, y: 0, status: 'ghost', owner: '' },
      { id: 'b-screen', parent: null, title: 'Screen', note: '', x: 400, y: 0, status: 'ghost', owner: '' },
      { id: 'b-user', parent: null, title: 'User Profile', note: '', x: 600, y: 0, status: 'ghost', owner: '' },
    ],
    links: [],
    slice: [],
    needs: [],
  };
  fs.writeFileSync(mapFile, JSON.stringify(seed, null, 2));
  const port = await freePort();
  let server = null;

  try {
    server = await startServer(port, mapFile, home);
    const base = server.base;

    // ------------------------------------------------------------------
    console.log('1. module helpers: name validation, reference grammar, conflict rule');
    assert(behaviors.validateName('voice-submit') === '', 'validateName accepts lowercase slug');
    assert(behaviors.validateName('a1-b2') === '', 'validateName accepts digits and dashes');
    for (const bad of ['', ' voice', 'voice ', 'Voice', 'has space', 'under_score', 'a/b', '../x', 'a--b', 'x'.repeat(61)]) {
      assert(behaviors.validateName(bad) !== '', `validateName rejects ${JSON.stringify(bad)}`);
    }
    const toks = behaviors.findRefTokens('ON @Voice.release(audio): @user/waveform.paint and @User Profile.speak(a, (b))');
    assert(toks.length === 3, 'findRefTokens finds all three references');
    assert(toks[0].boxName === 'Voice' && toks[0].member === 'release' && toks[0].args === 'audio', 'findRefTokens parses @Voice.release(audio)');
    assert(toks[1].boxName === 'user/waveform' && toks[1].member === 'paint', 'findRefTokens parses a path reference');
    assert(toks[2].boxName === 'User Profile' && toks[2].member === 'speak' && toks[2].args === 'a, (b)', 'findRefTokens allows spaced box titles and nested args');
    const pureMap = { boxes: seed.boxes };
    const pureConflicts = behaviors.findConflicts(pureMap, [
      { name: 'a-require', text: 'ON @Voice.mute:\n  @Voice.mute must happen' },
      { name: 'b-forbid', text: 'ON @voice.MUTE:\n  @voice.MUTE must not happen' },
    ]);
    assert(pureConflicts.length === 1 && pureConflicts[0].a === 'a-require' && pureConflicts[0].b === 'b-forbid', 'findConflicts matches box/member case-insensitively across two behaviors');
    assert(pureConflicts[0].box === 'b-voice' && pureConflicts[0].refs.length === 1, 'findConflicts resolves the referenced box and keeps one ref per conflict');
    const selfConflict = behaviors.findConflicts(pureMap, [
      { name: 'c-self', text: 'ON @Voice.mute:\n  @Voice.mute must happen\n  @Voice.mute must not happen' },
    ]);
    assert(selfConflict.length === 0, 'one behavior disagreeing with itself is not a two-file conflict');
    const ghostConflicts = behaviors.findConflicts(null, [
      { name: 'g1', text: 'ON @Ghost One.mute:\n  @Ghost One.mute must happen' },
      { name: 'g2', text: 'ON @ghost one.mute:\n  never @ghost one.mute' },
    ]);
    assert(ghostConflicts.length === 1 && ghostConflicts[0].files.join(',') === 'g1.md,g2.md', 'ghost references still conflict by lowercased name');

    // ------------------------------------------------------------------
    console.log('2. auth and empty state');
    const noAuth = await call(base, 'GET', '/api/behaviors', { headers: {} });
    assert(noAuth.status === 401 && noAuth.body && noAuth.body.error === 'bad key', 'GET /api/behaviors without a key is 401');
    const badAuth = await call(base, 'GET', '/api/behaviors/index', { headers: { 'x-hos': 'wrong' } });
    assert(badAuth.status === 401 && badAuth.body && badAuth.body.error === 'bad key', 'GET /api/behaviors/index with a wrong key is 401');
    const emptyList = await call(base, 'GET', '/api/behaviors');
    assert(emptyList.status === 200 && Array.isArray(emptyList.body.behaviors) && emptyList.body.behaviors.length === 0, 'empty behaviors list is 200 with []');
    const emptyIndex = await getIndex(base);
    assert(emptyIndex.status === 200 && Array.isArray(emptyIndex.body.conflicts) && emptyIndex.body.conflicts.length === 0, 'empty index has no conflicts');
    assert(emptyIndex.body.boxes['b-voice'] && emptyIndex.body.boxes['b-voice'].length === 0, 'index includes every box with an empty list');
    assert(emptyIndex.body.homes && Object.keys(emptyIndex.body.homes).length === 0, 'index homes start empty');
    const missing = await getBehavior(base, 'voice-submit');
    assert(missing.status === 404 && missing.body && missing.body.error === 'No behavior named voice-submit.', 'missing behavior is 404 with a clear error');

    // ------------------------------------------------------------------
    console.log('3. save and read round trip, atomic file and history');
    const voiceMd = '---\nhome: Voice\n---\n# Voice submit\nON @Voice.release(audio):\n  @Voice.transcript must happen before RETURN.\n  RETURN\n';
    const savedVoice = await putBehavior(base, 'voice-submit', voiceMd);
    assert(savedVoice.status === 200 && savedVoice.body.ok === true && savedVoice.body.name === 'voice-submit', 'PUT /api/behaviors/:name saves and returns ok/name');
    assert(savedVoice.body.text === voiceMd, 'PUT returns the saved text');
    assert(savedVoice.body.behavior && savedVoice.body.behavior.title === 'Voice submit' && savedVoice.body.behavior.home === 'Voice', 'PUT returns parsed behavior title and home');
    assert(savedVoice.body.index && Array.isArray(savedVoice.body.index.boxes['b-voice']) && savedVoice.body.index.boxes['b-voice'].includes('voice-submit'), 'PUT response includes the updated mentions index');
    const filePath = path.join(behaviorsDir, 'voice-submit.md');
    assert(fs.existsSync(filePath) && fs.readFileSync(filePath, 'utf8') === voiceMd, 'behavior is written to .canvas/data/behaviors/<name>.md');
    const leftovers = fs.readdirSync(behaviorsDir).filter((n) => n.includes('.tmp'));
    assert(leftovers.length === 0, 'atomic save leaves no temp files behind');
    const readVoice = await getBehavior(base, 'voice-submit');
    assert(readVoice.status === 200 && readVoice.body.raw === voiceMd, 'GET /api/behaviors/:name returns the raw markdown');
    assert(readVoice.body.name === 'voice-submit' && readVoice.body.title === 'Voice submit' && readVoice.body.text.includes('ON @Voice.release(audio):'), 'GET returns parsed behavior fields next to raw');
    const listed = await call(base, 'GET', '/api/behaviors');
    assert(listed.status === 200 && listed.body.behaviors.length === 1 && listed.body.behaviors[0].name === 'voice-submit', 'GET /api/behaviors lists the saved behavior');

    const savedCrlf = await putBehavior(base, 'crlf-note', '# CRLF\r\nON @Voice.ping:\r\n  RETURN\r\n');
    assert(savedCrlf.status === 200 && savedCrlf.body.text === '# CRLF\nON @Voice.ping:\n  RETURN\n', 'CRLF input is normalized to LF');
    assert(fs.readFileSync(path.join(behaviorsDir, 'crlf-note.md'), 'utf8') === savedCrlf.body.text, 'normalized LF bytes are saved to disk');

    const voiceV2 = voiceMd.replace('before RETURN', 'before play');
    const savedV2 = await putBehavior(base, 'voice-submit', voiceV2);
    assert(savedV2.status === 200 && savedV2.body.text === voiceV2, 'overwriting a behavior saves the new text');
    const histDir = path.join(behaviorsDir, '.history', 'voice-submit');
    const histFiles = fs.existsSync(histDir) ? fs.readdirSync(histDir).filter((n) => n.endsWith('.md')) : [];
    assert(histFiles.length === 1, `previous version is kept in .history/voice-submit (got ${histFiles.length})`);
    assert(fs.readFileSync(path.join(histDir, histFiles[0]), 'utf8') === voiceMd, 'history snapshot holds the previous behavior text');
    const listedAgain = await call(base, 'GET', '/api/behaviors');
    assert(!listedAgain.body.behaviors.some((b) => b.name === '.history' || b.name.includes('history')), 'history folder is not listed as a behavior');

    // ------------------------------------------------------------------
    console.log('4. bad names are rejected without writing files');
    const beforeBad = fs.readdirSync(behaviorsDir).filter((n) => n.endsWith('.md')).sort().join(',');
    for (const bad of ['Bad_Name', 'UPPER', 'has space', 'a..b', 'a--b', '..%2Fescape', 'Bad/Path', 'x'.repeat(61)]) {
      const res = await call(base, 'PUT', `/api/behaviors/${bad.startsWith('..%2F') ? bad : encodeURIComponent(bad)}`, { body: '# Bad\nRETURN\n' });
      assert(res.status === 400 && res.body && typeof res.body.error === 'string', `PUT rejects bad name ${JSON.stringify(bad)} with 400`);
    }
    const afterBad = fs.readdirSync(behaviorsDir).filter((n) => n.endsWith('.md')).sort().join(',');
    assert(afterBad === beforeBad, 'rejected names create no behavior files');
    const tooBig = await putBehavior(base, 'too-big', 'x'.repeat(behaviors.MAX_BYTES + 10));
    assert(tooBig.status === 413 && typeof tooBig.body.error === 'string', 'oversized behavior body returns 413');

    // ------------------------------------------------------------------
    console.log('5. mentions index both directions, case-insensitive names and ghosts');
    await putBehavior(base, 'voice-submit', voiceMd);
    const quietMd = '---\nhome: screen\n---\n# Quiet mode\nON @Screen.sleep:\n  @Voice.mute must not happen\n  @GhostWidget.ping must happen\n';
    const savedQuiet = await putBehavior(base, 'quiet-mode', quietMd);
    assert(savedQuiet.status === 200 && savedQuiet.body.behavior.home === 'screen', 'front-matter home is preserved on save');
    const userMd = '---\nhome: User Profile\n---\n# Profile greeting\nON @user profile.wave:\n  @voice/waveform.paint always happens\n  @Nowhere.thing must happen\n';
    await putBehavior(base, 'profile-greeting', userMd);
    const idx = await getIndex(base);
    assert(idx.status === 200, 'GET /api/behaviors/index returns 200');
    const index = idx.body;
    assert(index.boxes['b-voice'].includes('voice-submit') && index.boxes['b-voice'].includes('quiet-mode'), 'index.boxes maps a box id to every behavior mentioning it');
    assert(index.boxes['b-wave'].includes('profile-greeting'), 'a path reference matches a child box by kebab-case path');
    assert(!index.boxes['b-wave'].includes('voice-submit'), 'a box title reference does not attach to child boxes');
    assert(index.boxes['b-screen'].includes('quiet-mode'), 'box title matching is case-insensitive (@Screen / @Voice)');
    assert(index.boxes['b-user'].includes('profile-greeting'), 'spaced box title matches ignoring case (@user profile)');
    assert(index.names['voice'].includes('voice-submit') && index.names['voice/waveform'].includes('profile-greeting'), 'index.names maps lowercased box names and paths to behaviors');
    assert(index.homes['voice-submit'] === 'b-voice' && index.homes['quiet-mode'] === 'b-screen' && index.homes['profile-greeting'] === 'b-user', 'index.homes maps each behavior to its home box id');
    assert(index.behaviors['quiet-mode'].home === 'b-screen' && index.behaviors['quiet-mode'].mentions.includes('b-voice'), 'index.behaviors gives per-behavior home and mentions');
    assert(!index.behaviors['quiet-mode'].mentions.some((id) => !seed.boxes.some((b) => b.id === id)), 'unknown/ghost box names are not attached to real boxes');
    assert(!index.behaviors['profile-greeting'].mentions.includes('b-quiz'), 'unknown @Nowhere is ignored by the mentions index');
    assert(index.conflicts.length === 0, 'unrelated must/never refs do not raise a conflict');

    // ------------------------------------------------------------------
    console.log('6. conflicts raise ONE needs-you item naming both files, and resolving clears it');
    let map0 = (await getMap(base)).body;
    assert(conflictNeeds(map0).length === 0, 'no conflict need before contradictory behaviors are saved');
    const requireMd = '# Require rules\nON @Quiz.timer:\n  @Quiz.hint must happen before asking\n  @Quiz.timer always runs\n';
    const forbidMd = '# Forbid rules\nON @Quiz.timer:\n  @Quiz.hint must not appear before asking\n  @Quiz.timer never runs\n';
    const savedReq = await putBehavior(base, 'rule-require', requireMd);
    assert(savedReq.status === 200 && savedReq.body.conflicts.length === 0, 'first rule alone has no conflict');
    const savedForbid = await putBehavior(base, 'rule-forbid', forbidMd);
    assert(savedForbid.status === 200, 'second contradictory rule saves');
    const conf = savedForbid.body.conflicts;
    assert(Array.isArray(conf) && conf.length === 1, 'two conflicting refs in the same pair produce one conflict entry');
    assert(conf[0].a === 'rule-forbid' && conf[0].b === 'rule-require', 'conflict pair names are sorted deterministically');
    assert(conf[0].files.join(',') === 'rule-forbid.md,rule-require.md', 'conflict names both behavior files');
    assert(conf[0].refs.join(',') === '@Quiz.hint,@Quiz.timer', 'conflict lists the disagreeing references deterministically');
    let map1 = (await getMap(base)).body;
    let needs1 = conflictNeeds(map1);
    assert(needs1.length === 1, `exactly one behavior-conflict needs-you item is added (got ${needs1.length})`);
    assert(needs1[0].text.includes('rule-forbid.md') && needs1[0].text.includes('rule-require.md'), 'needs-you text names both behavior files');
    assert(needs1[0].text.includes('@Quiz.hint') && needs1[0].from === 'behaviors' && needs1[0].box === 'b-quiz', 'needs-you item carries the ref, from and referenced box');
    assert(typeof needs1[0].id === 'string' && needs1[0].id.startsWith('behavior-conflict:'), 'needs-you item has a stable behavior-conflict id');

    const again = await putBehavior(base, 'rule-forbid', forbidMd);
    assert(again.status === 200 && again.body.conflicts.length === 1, 're-saving the same conflicting rule reports the same one conflict');
    const mapDup = (await getMap(base)).body;
    assert(conflictNeeds(mapDup).length === 1, 're-saving does not duplicate the conflict needs-you item');

    const flag = await call(base, 'POST', '/api/op', {
      body: JSON.stringify({ op: 'flag', who: 'Tester', text: 'keep this unrelated need' }),
      headers: { 'x-hos': '1', 'content-type': 'application/json' },
    });
    assert(flag.status === 200, 'unrelated needs-you flag is accepted');
    const mapWithFlag = (await getMap(base)).body;
    assert(conflictNeeds(mapWithFlag).length === 1 && mapWithFlag.needs.some((n) => n.text === 'keep this unrelated need'), 'conflict need and unrelated need coexist');

    const resolvedMd = '# Forbid rules\nON @Quiz.timer:\n  RETURN\n';
    const resolved = await putBehavior(base, 'rule-forbid', resolvedMd);
    assert(resolved.status === 200 && resolved.body.conflicts.length === 0, 'resolving the contradiction reports no conflicts');
    const map2 = (await getMap(base)).body;
    assert(conflictNeeds(map2).length === 0, 'resolved conflict needs-you item is cleared');
    assert(map2.needs.some((n) => n.text === 'keep this unrelated need'), 'clearing conflicts leaves unrelated needs-you items alone');

    const idxAfterResolve = await getIndex(base);
    assert(idxAfterResolve.body.conflicts.length === 0, 'index also reports the conflict cleared');

    // ------------------------------------------------------------------
    console.log('7. hos behavior-save and behavior-show against a real server');
    let r = runHos(home, ['init', base, '--who', 'Tester']);
    assert(r.status === 0 && /Ready for Tester/.test(r.stdout), `hos init points at the test server (${(r.stderr || r.stdout || '').trim()})`);
    assert(fs.existsSync(path.join(home, '.hos.json')), 'hos init wrote ~/.hos.json');

    const quizMd = '---\nhome: Quiz\n---\n# Quiz flow\nON @Quiz.ask:\n  @Screen.show(question) always happens\n  RETURN\n';
    const quizFile = path.join(tmp, 'quiz-flow.md');
    fs.writeFileSync(quizFile, quizMd, 'utf8');
    r = runHos(home, ['behavior-save', 'quiz-flow', quizFile]);
    assert(r.status === 0 && /Saved behavior quiz-flow\./.test(r.stdout), `behavior-save exits 0 and reports the save (${(r.stderr || r.stdout || '').trim()})`);
    assert(fs.readFileSync(path.join(behaviorsDir, 'quiz-flow.md'), 'utf8') === quizMd, 'behavior-save uploads the file markdown to the server');
    const quizRead = await getBehavior(base, 'quiz-flow');
    assert(quizRead.status === 200 && quizRead.body.raw === quizMd, 'server reads back the CLI-saved behavior');
    const indexAfterCli = await getIndex(base);
    assert(indexAfterCli.body.homes['quiz-flow'] === 'b-quiz' && indexAfterCli.body.boxes['b-quiz'].includes('quiz-flow'), 'saved behavior updates home and mentions index directions');

    r = runHos(home, ['behavior-show', 'quiz-flow']);
    assert(r.status === 0, 'behavior-show exits 0');
    assert(r.stdout === quizMd, 'behavior-show prints the behavior file verbatim');

    r = runHos(home, ['behavior-show', 'voice-submi']);
    assert(r.status === 1 && /No behavior named voice-submi\. Did you mean: voice-submit\?/.test(r.stderr), `behavior-show suggests near behavior names (${(r.stderr || '').trim()})`);
    r = runHos(home, ['behavior-show', 'zzzzzz']);
    assert(r.status === 1 && /Known behaviors:/.test(r.stderr) && r.stderr.includes('quiz-flow'), 'behavior-show lists known behaviors when nothing is near');
    r = runHos(home, ['behavior-show', 'voice-submi', '--yes']);
    assert(r.status === 0 && r.stdout === voiceMd, 'behavior-show --yes uses the only near match');

    r = runHos(home, ['behavior-save', 'Bad_Name', quizFile]);
    assert(r.status === 1 && /lowercase letters, digits and dashes/.test(r.stderr), 'behavior-save rejects an invalid behavior name');
    r = runHos(home, ['behavior-save', 'good-name', path.join(tmp, 'missing.md')]);
    assert(r.status === 1 && /Cannot read/.test(r.stderr), 'behavior-save reports a missing local file');

    const stdinMd = '# Stdin note\nON @Quiz.ask:\n  RETURN\n';
    r = runHos(home, ['behavior-save', 'stdin-note', '-'], { input: stdinMd });
    assert(r.status === 0 && /Saved behavior stdin-note\./.test(r.stdout), 'behavior-save reads markdown from stdin with -');
    assert(fs.readFileSync(path.join(behaviorsDir, 'stdin-note.md'), 'utf8') === stdinMd, 'stdin markdown lands on the server');

    const cliReqFile = path.join(tmp, 'cli-require.md');
    const cliForbidFile = path.join(tmp, 'cli-forbid.md');
    fs.writeFileSync(cliReqFile, '# CLI require\nON @Screen.blink:\n  @Screen.blink must happen\n', 'utf8');
    fs.writeFileSync(cliForbidFile, '# CLI forbid\nON @Screen.blink:\n  @Screen.blink never happens\n', 'utf8');
    r = runHos(home, ['behavior-save', 'cli-require', cliReqFile]);
    assert(r.status === 0 && !/Conflict with/.test(r.stdout), 'first CLI rule saves with no conflict');
    r = runHos(home, ['behavior-save', 'cli-forbid', cliForbidFile]);
    assert(r.status === 0 && /Saved behavior cli-forbid\./.test(r.stdout) && /Conflict with cli-require/.test(r.stdout), `CLI save reports the conflict with the other behavior (${(r.stdout || '').trim()})`);
    let mapCli = (await getMap(base)).body;
    let cliNeeds = conflictNeeds(mapCli);
    assert(cliNeeds.length === 1 && cliNeeds[0].text.includes('cli-forbid.md') && cliNeeds[0].text.includes('cli-require.md'), 'CLI conflict raised one needs-you item naming both files');
    fs.writeFileSync(cliForbidFile, '# CLI forbid\nON @Screen.blink:\n  RETURN\n', 'utf8');
    r = runHos(home, ['behavior-save', 'cli-forbid', cliForbidFile]);
    assert(r.status === 0 && !/Conflict with/.test(r.stdout), 'resolving via behavior-save reports no conflict');
    mapCli = (await getMap(base)).body;
    assert(conflictNeeds(mapCli).length === 0, 'resolving via behavior-save clears the conflict needs-you item');

    // ------------------------------------------------------------------
    console.log('8. saving publishes behavior changes on the live event stream');
    const sse = openSse(`${base}/api/stream?key=1&name=Tester`);
    try {
      const initial = await sse.waitFor((e) => e.event === 'map');
      assert(initial && initial.data && Array.isArray(initial.data.boxes), 'stream sends the initial map event');
      const liveMd = '# Live note\nON @Screen.blink:\n  RETURN\n';
      const livePut = await putBehavior(base, 'live-note', liveMd);
      assert(livePut.status === 200, 'live-note saves');
      const behEvent = await sse.waitFor((e) => e.event === 'behaviors' && e.data && Array.isArray(e.data.behaviors) && e.data.behaviors.some((b) => b.name === 'live-note'));
      assert(!!behEvent && behEvent.data.index && behEvent.data.index.homes && behEvent.data.index.homes['live-note'] === null, 'stream publishes event: behaviors with the fresh list and index');
      assert(Array.isArray(behEvent.data.conflicts), 'behaviors stream payload includes conflicts');
      const refreshed = await sse.waitFor((e) => e.event === 'map' && e !== initial);
      assert(!!refreshed && refreshed.data && refreshed.data.revision === initial.data.revision, 'stream also nudges open map pages without a spurious revision bump');
    } finally {
      sse.close();
    }

    // ------------------------------------------------------------------
    console.log('9. offline rules: reads fail clearly and saves never queue');
    await stopServer(server.child);
    server = null;
    r = runHos(home, ['behavior-show', 'quiz-flow']);
    assert(r.status === 1 && /Server unreachable/.test(r.stderr), 'behavior-show fails clearly when the server is offline');
    r = runHos(home, ['behavior-save', 'offline-test', quizFile]);
    assert(r.status === 1 && /NOT saved/.test(r.stderr) && /does not queue/.test(r.stderr), 'behavior-save fails clearly when the server is offline');
    const outboxFile = path.join(home, '.hos-outbox.jsonl');
    const outbox = fs.existsSync(outboxFile) ? fs.readFileSync(outboxFile, 'utf8') : '';
    assert(!outbox.includes('behavior-save') && !outbox.includes('offline-test'), 'offline behavior-save is not queued in the outbox');

    console.log(`\nPASS: ${checks} behavior store checks passed.`);
  } finally {
    for (const child of children) await stopServer(child);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
