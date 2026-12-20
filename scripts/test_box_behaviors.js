// Plain-node end-to-end test for box-behaviors (0.4.0): ownership helpers,
// home front matter written on create, owned vs mentioned grouping, rule counts
// per box, rename keeps ownership, removed home box warns once, and a real
// server save round trip (with live SSE behavior events).
// Run with: node scripts/test_box_behaviors.js
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server.js');
const behaviorsTool = require(path.join(ROOT, 'tools', 'behaviors.js'));

let checks = 0;
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
  checks += 1;
  console.log(`  ok - ${msg}`);
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

const BOXES = [
  { id: 'b-fridge', parent: null, title: 'Fridge', path: 'fridge', status: 'solid' },
  { id: 'b-add', parent: 'b-fridge', title: 'Add item', path: 'fridge/add-item', status: 'solid' },
  { id: 'b-date', parent: 'b-add', title: 'Date guess', path: 'fridge/add-item/date-guess', status: 'building' },
  { id: 'b-timers', parent: null, title: 'Use-by timers', path: 'use-by-timers', status: 'building' },
  { id: 'b-cook', parent: null, title: 'Cook now', path: 'cook-now', status: 'ghost' },
  { id: 'b-house', parent: null, title: 'House', path: 'house', status: 'ghost' },
];

const BEHAVIORS = [
  {
    name: 'quick-add',
    title: 'One-tap add',
    home: 'b-add',
    text: 'ON @Add item.submit(text):\n  @Date guess.read(text)\n  @Use-by timers.start(date)',
  },
  {
    name: 'dinner',
    title: 'Dinner from what is left',
    home: 'cook-now',
    text: 'ON @Cook now.open():\n  @Add item.hint("Check the fridge")',
  },
  {
    name: 'urgent',
    title: 'Nudge before it goes off',
    home: 'Cook now',
    text: 'ON @Cook now.open():\n  @Add item.offer(urgent)',
  },
  {
    name: 'loose',
    title: 'Loose note',
    text: 'ON @Add item.ping():\n  RETURN',
  },
];

// =====================================================================================
// 1. Pure helpers: front matter, slug, ownership, counts, grouping, rename by id
// =====================================================================================

async function section1(ownership, parse) {
  console.log('\n1. Ownership helpers (front matter, slug, rules vs mentioned, counts, rename)');

  const {
    withHomeFrontMatter,
    slugFromFirstLine,
    suggestBehaviorName,
    partitionBoxBehaviors,
    countOwnedBehaviors,
    groupBehaviorsByHome,
    behaviorHomeBoxId,
    splitBehaviorRaw,
  } = ownership;
  const { renderBehavior, resolveHomeBoxId } = parse;

  // --- home front matter written on create ---
  const body = '# One-tap add\n\nON @Add item.submit(text):\n  @Date guess.read(text)';
  const raw = withHomeFrontMatter(body, 'b-add');
  assert(raw.startsWith('---\nhome: b-add\n---\n# One-tap add'), 'withHomeFrontMatter writes home on create');
  const parsedFile = behaviorsTool.parseBehaviorFile('one-tap-add.md', raw);
  assert(parsedFile && parsedFile.home === 'b-add' && parsedFile.title === 'One-tap add', 'server parser reads the created home and title');
  assert(parsedFile.text === body.trim(), 'front matter is stripped from the saved body');
  assert(!raw.includes('\r'), 'new behavior text is LF only');

  const replaced = withHomeFrontMatter('---\nhome: Old\nnote: keep me\n---\n# Keep\nON @Cook now.open():', 'b-add');
  assert(replaced.includes('home: b-add') && !replaced.includes('home: Old'), 'withHomeFrontMatter replaces an existing home line');
  assert(replaced.includes('note: keep me') && replaced.includes('# Keep'), 'withHomeFrontMatter keeps other front matter and the body');
  const noDup = (replaced.match(/^home\s*:/gim) || []).length;
  assert(noDup === 1, 'home appears once after rewrite');

  // --- slug suggested from the first line ---
  assert(slugFromFirstLine('# One-tap add\n\nON @Add item.submit(text):') === 'one-tap-add', 'slug comes from the first heading line');
  assert(slugFromFirstLine('\n\n  Submit order!!  \nON ...') === 'submit-order', 'slug skips blank lines and cleans punctuation');
  assert(slugFromFirstLine('') === 'behavior', 'empty text falls back to behavior');
  assert(suggestBehaviorName('# One-tap add\n...', []) === 'one-tap-add', 'suggested name is free');
  assert(suggestBehaviorName('# One-tap add\n...', ['one-tap-add']) === 'one-tap-add-2', 'suggested name skips a taken slug');
  assert(
    suggestBehaviorName('# One-tap add\n...', ['one-tap-add', 'one-tap-add-2']) === 'one-tap-add-3',
    'suggested name keeps skipping taken slugs',
  );
  const longSlug = suggestBehaviorName(`# ${'a'.repeat(90)}`, []);
  assert(longSlug.length <= 60 && /^[a-z0-9-]+$/.test(longSlug), 'suggested slug is capped at 60 characters');

  const split = splitBehaviorRaw(raw, 'one-tap-add');
  assert(
    split.home === 'b-add' && split.title === 'One-tap add' && split.body.startsWith('# One-tap add') && split.body.includes('ON @Add item.submit'),
    'splitBehaviorRaw mirrors the server parser',
  );

  // --- owned vs mentioned grouping ---
  assert(resolveHomeBoxId('b-add', BOXES) === 'b-add', 'home resolves by stable box id');
  assert(resolveHomeBoxId('Add item', BOXES) === 'b-add', 'home still resolves by box title for old files');
  assert(resolveHomeBoxId('cook-now', BOXES) === 'b-cook', 'home still resolves by box path for old files');
  assert(behaviorHomeBoxId(BEHAVIORS[1], BOXES) === 'b-cook', 'path-based home resolves to the cook box');

  const add = partitionBoxBehaviors(BEHAVIORS, BOXES, 'b-add');
  assert(deepEqual(add.rules.map((b) => b.name), ['quick-add']), 'Add item owns only its homed rule');
  assert(
    deepEqual(add.mentioned.map((b) => b.name), ['dinner', 'urgent', 'loose']),
    'Add item lists behaviors from other homes (or none) that mention it under Mentioned in',
  );
  assert(!add.rules.some((r) => r.name === 'quick-add' && add.mentioned.some((m) => m.name === 'quick-add')), 'an owned rule is not repeated under Mentioned in');

  const cook = partitionBoxBehaviors(BEHAVIORS, BOXES, 'b-cook');
  assert(deepEqual(cook.rules.map((b) => b.name), ['dinner', 'urgent']), 'Cook now owns both the path-homed and title-homed rules');
  assert(deepEqual(cook.mentioned, []), 'a rule that mentions its own home box stays only in Rules');

  const timers = partitionBoxBehaviors(BEHAVIORS, BOXES, 'b-timers');
  assert(timers.rules.length === 0 && deepEqual(timers.mentioned.map((b) => b.name), ['quick-add']), 'a box with no owned rules shows only Mentioned in');

  const house = partitionBoxBehaviors(BEHAVIORS, BOXES, 'b-house');
  assert(house.rules.length === 0 && house.mentioned.length === 0, 'a quiet box has no rules and no mentions');

  // --- count per box ---
  const counts = countOwnedBehaviors(BEHAVIORS, BOXES);
  assert(deepEqual(counts, { 'b-add': 1, 'b-cook': 2 }), 'rule counts count only owned rules per box');
  assert(!('b-timers' in counts) && !('b-house' in counts), 'boxes without owned rules have no count');

  // --- grouping by home box ---
  const groups = groupBehaviorsByHome(BEHAVIORS, BOXES);
  assert(deepEqual(groups.map((g) => g.boxId), ['b-add', 'b-cook', null]), 'groups follow box order and put unowned last');
  assert(deepEqual(groups[0].behaviors.map((b) => b.name), ['quick-add']), 'Add item group holds its owned rule');
  assert(deepEqual(groups[1].behaviors.map((b) => b.name), ['dinner', 'urgent']), 'Cook now group holds its two rules');
  assert(groups[2].title === 'No home box' && deepEqual(groups[2].behaviors.map((b) => b.name), ['loose']), 'unowned behaviors land in No home box');

  // --- rename keeps ownership (home stays the stable id) ---
  const renamed = BOXES.map((b) =>
    b.id === 'b-add'
      ? { ...b, title: 'Add something', path: 'kitchen/add-something' }
      : b.id === 'b-fridge'
        ? { ...b, title: 'Kitchen', path: 'kitchen' }
        : b,
  );
  const parsedRenamed = renderBehavior(BEHAVIORS[0], renamed);
  assert(parsedRenamed.homeBoxId === 'b-add', 'parser resolves home id after the box title changes');
  assert(partitionBoxBehaviors([BEHAVIORS[0]], renamed, 'b-add').rules.length === 1, 'renamed box still owns its rule');
  assert(countOwnedBehaviors([BEHAVIORS[0]], renamed)['b-add'] === 1, 'renamed box keeps its rule count');
  const legacyRenamed = renderBehavior({ ...BEHAVIORS[0], home: 'Add item' }, renamed);
  assert(legacyRenamed.homeBoxId === undefined, 'old title-based home no longer resolves once the title is gone (server rewrites it to the id)');
}

// =====================================================================================
// 2. Static wiring checks
// =====================================================================================

function section2() {
  console.log('\n2. Static wiring checks');
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

  for (const rel of [
    'web/src/behaviors/BoxBehaviors.tsx',
    'web/src/behaviors/BehaviorEditor.tsx',
    'web/src/behaviors/ownership.ts',
    'web/src/playgrounds/box-behaviors.tsx',
  ]) {
    assert(exists(rel), `${rel} exists`);
  }

  const box = read('web/src/behaviors/BoxBehaviors.tsx');
  for (const needle of ['Rules', 'Mentioned in', 'New behavior', 'BehaviorEditor', 'RuleCountBadge', 'RuleGlyph', 'Saved']) {
    assert(box.includes(needle), `BoxBehaviors.tsx contains ${JSON.stringify(needle)}`);
  }
  const editor = read('web/src/behaviors/BehaviorEditor.tsx');
  for (const needle of ['textarea', '@Box.member', 'renderBehavior', 'withHomeFrontMatter', 'Escape', 'metaKey', 'Save']) {
    assert(editor.includes(needle), `BehaviorEditor.tsx contains ${JSON.stringify(needle)}`);
  }
  const own = read('web/src/behaviors/ownership.ts');
  for (const needle of ['withHomeFrontMatter', 'partitionBoxBehaviors', 'countOwnedBehaviors', 'groupBehaviorsByHome', 'suggestBehaviorName']) {
    assert(own.includes(needle), `ownership.ts contains ${JSON.stringify(needle)}`);
  }
  const map = read('web/src/map/Map.tsx');
  for (const needle of ['BoxBehaviorsSection', 'RuleCountBadge', 'onBehaviors', 'saveBehavior', 'renderBehavior', 'api.behaviors']) {
    assert(map.includes(needle), `Map.tsx contains ${JSON.stringify(needle)}`);
  }
  const api = read('web/src/map/api.ts');
  for (const needle of ["addEventListener('behaviors'", 'saveBehavior', "method: 'PUT'", '/api/behaviors/', 'onBehaviors']) {
    assert(api.includes(needle), `api.ts contains ${JSON.stringify(needle)}`);
  }
  const panel = read('web/src/behaviors/BehaviorsPanel.tsx');
  for (const needle of ['groupBehaviorsByHome', 'filterBoxId', 'data-box-filter', 'data-home-box', 'No home box']) {
    assert(panel.includes(needle), `BehaviorsPanel.tsx contains ${JSON.stringify(needle)}`);
  }
  const server = read('server.js');
  assert(server.includes('rewriteHomes') && server.includes('box-behaviors:'), 'server.js rewrites behavior homes on rename');
  const tool = read('tools/behaviors.js');
  assert(tool.includes('function rewriteHomes') && tool.includes('rewriteHomes,'), 'tools/behaviors.js exports rewriteHomes');

  const pg = read('web/src/playgrounds/box-behaviors.tsx');
  assert(!pg.includes('fetch('), 'box-behaviors playground makes no fetch call');
  assert(!pg.includes("'/api") && !pg.includes('"/api') && !pg.includes('`/api'), 'box-behaviors playground references no /api URL');
  assert(!pg.includes('localStorage'), 'box-behaviors playground does not touch localStorage');
  assert(/export\s+const\s+meta\s*=/.test(pg), 'box-behaviors playground exports meta');
  assert(/export\s+default\s+function\s+Playground/.test(pg), 'box-behaviors playground default-exports Playground');
  for (const needle of ['RuleCountBadge', 'BoxBehaviorsSection', 'defaultEditorOpen']) {
    assert(pg.includes(needle), `box-behaviors playground shows ${JSON.stringify(needle)}`);
  }
  const live = read('web/src/live/world.ts');
  assert(live.includes('LIVE_BEHAVIORS') && live.includes('home:'), 'Live Hackathon fake map defines behaviors with homes');
  const engine = read('web/src/live/engine.ts');
  assert(engine.includes('LIVE_BEHAVIORS') && engine.includes('behaviors:'), 'Live Hackathon api exposes fake behaviors');
  const peak = read('web/src/peak/api.ts');
  assert(peak.includes('PEAK_BEHAVIORS') && peak.includes('onBehaviors'), 'Peak demo api emits its fake behaviors');
}

// =====================================================================================
// 3. Real server: save round trip, SSE, rename keeps ownership, removed home warns once
// =====================================================================================

function freePort() {
  return new Promise((resolve, reject) => {
    const s = http.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => ([4000, 5173, 4105].includes(p) ? freePort().then(resolve, reject) : resolve(p)));
    });
  });
}

const children = [];

async function startServer(port, mapFile, home) {
  const base = `http://127.0.0.1:${port}`;
  const logs = [];
  const env = { ...process.env, PORT: String(port), HOS_MAP: mapFile, HOME: home, USERPROFILE: home };
  for (const k of ['HOS_BEHAVIORS', 'HOS_KEYS', 'HOS_PEOPLE']) delete env[k];
  const child = spawn(process.execPath, [SERVER], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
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

const putBehavior = (base, name, markdown) =>
  call(base, 'PUT', `/api/behaviors/${encodeURIComponent(name)}`, { body: markdown });
const getBehavior = (base, name) => call(base, 'GET', `/api/behaviors/${encodeURIComponent(name)}`);
const getIndex = (base) => call(base, 'GET', '/api/behaviors/index');
const getMap = (base) => call(base, 'GET', '/api/map');
const getBehaviors = (base) => call(base, 'GET', '/api/behaviors');
const postOp = (base, op) => call(base, 'POST', '/api/op', { body: JSON.stringify({ ...op, who: 'Tester' }), headers: { 'x-hos': '1', 'content-type': 'application/json' } });
const autoOf = (map) => ((map && map.needs) || []).filter((n) => n && n.kind === 'behavior-removed-box');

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

function slugify(v) {
  return String(v ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'box';
}

function boxesFromMap(map) {
  const byId = new Map(map.boxes.map((b) => [b.id, b]));
  const pathOf = (b, seen) => {
    if (!b) return '';
    if (seen.has(b.id)) return slugify(b.title);
    seen.add(b.id);
    const parent = b.parent ? byId.get(b.parent) : null;
    return `${parent ? `${pathOf(parent, seen)}/` : ''}${slugify(b.title)}`;
  };
  return map.boxes.map((b) => ({
    id: b.id,
    parent: b.parent || null,
    title: b.title,
    path: pathOf(b, new Set()),
    status: b.status,
    ...(b.note ? { note: b.note } : {}),
  }));
}

async function section3(ownership, parse) {
  console.log('\n3. Real server: save round trip, SSE, rename, removed home box warns once');
  const { withHomeFrontMatter, suggestBehaviorName, partitionBoxBehaviors, countOwnedBehaviors, groupBehaviorsByHome } = ownership;
  const { renderBehavior } = parse;

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-box-behaviors-'));
  const home = path.join(tmp, 'home');
  fs.mkdirSync(home, { recursive: true });
  const mapFile = path.join(tmp, 'map.json');
  const behaviorsDir = path.join(tmp, 'behaviors');
  const seed = {
    revision: 1,
    idea: 'Shared fridge',
    open: true,
    boxes: [
      { id: 'b-fridge', parent: null, title: 'Fridge', note: '', x: 0, y: 0, status: 'solid', owner: '' },
      { id: 'b-add', parent: 'b-fridge', title: 'Add item', note: '', x: 0, y: 100, status: 'solid', owner: '' },
      { id: 'b-date', parent: 'b-add', title: 'Date guess', note: '', x: 0, y: 200, status: 'building', owner: '' },
      { id: 'b-timers', parent: null, title: 'Use-by timers', note: '', x: 300, y: 0, status: 'building', owner: '' },
      { id: 'b-cook', parent: null, title: 'Cook now', note: '', x: 600, y: 0, status: 'ghost', owner: '' },
      { id: 'b-house', parent: null, title: 'House', note: '', x: 900, y: 0, status: 'ghost', owner: '' },
    ],
    links: [],
    slice: [],
    needs: [],
  };
  fs.writeFileSync(mapFile, JSON.stringify(seed, null, 2));
  const port = await freePort();
  let server = null;
  let sse = null;

  try {
    server = await startServer(port, mapFile, home);
    const base = server.base;

    const emptyList = await getBehaviors(base);
    assert(emptyList.status === 200 && Array.isArray(emptyList.body.behaviors) && emptyList.body.behaviors.length === 0, 'behaviors start empty');
    const emptyIndex = await getIndex(base);
    assert(emptyIndex.status === 200 && deepEqual(emptyIndex.body.homes, {}), 'behavior index starts empty');

    sse = openSse(`${base}/api/stream?key=1&name=Tester`);
    const initial = await sse.waitFor((e) => e.event === 'map');
    assert(!!initial && Array.isArray(initial.data.boxes), 'SSE stream sends the initial map');

    // --- create through the same helpers the box panel uses ---
    const body = '# One-tap add\n\nON @Add item.submit(text):\n  @Date guess.read(text)\n  @Use-by timers.start(date)';
    const name = suggestBehaviorName(body, []);
    assert(name === 'one-tap-add', 'new behavior name is the slug from the first line');
    const raw = withHomeFrontMatter(body, 'b-add');
    const created = await putBehavior(base, name, raw);
    assert(created.status === 200 && created.body.ok === true, 'PUT /api/behaviors/one-tap-add saves a new behavior');
    assert(created.body.behavior.home === 'b-add' && created.body.behavior.title === 'One-tap add', 'saved behavior carries home: b-add and its title');
    const filePath = path.join(behaviorsDir, 'one-tap-add.md');
    assert(fs.existsSync(filePath) && fs.readFileSync(filePath, 'utf8').includes('home: b-add'), 'home front matter is written to the real behavior file');
    assert(fs.readFileSync(filePath, 'utf8').startsWith('---\nhome: b-add\n---\n'), 'new file starts with the home front matter block');

    const liveEvent = await sse.waitFor(
      (e) => e.event === 'behaviors' && e.data && Array.isArray(e.data.behaviors) && e.data.behaviors.some((b) => b.name === 'one-tap-add' && b.home === 'b-add'),
    );
    assert(
      liveEvent && liveEvent.data.index && liveEvent.data.index.homes['one-tap-add'] === 'b-add',
      'SSE behaviors event carries the fresh list and home index after a save',
    );

    const listed = await getBehaviors(base);
    assert(listed.status === 200 && listed.body.behaviors.length === 1, 'GET /api/behaviors lists the created behavior');
    const read = await getBehavior(base, 'one-tap-add');
    assert(read.status === 200 && read.body.raw === raw && read.body.home === 'b-add', 'GET /api/behaviors/:name round-trips the raw file');

    const map0 = await getMap(base);
    const idx0 = await getIndex(base);
    assert(idx0.body.homes['one-tap-add'] === 'b-add' && idx0.body.behaviors['one-tap-add'].home === 'b-add', 'index resolves the new home id');
    const boxes0 = boxesFromMap(map0.body);
    const add0 = partitionBoxBehaviors(listed.body.behaviors, boxes0, 'b-add');
    assert(deepEqual(add0.rules.map((b) => b.name), ['one-tap-add']) && add0.mentioned.length === 0, 'created behavior shows under Add item Rules only');
    const timers0 = partitionBoxBehaviors(listed.body.behaviors, boxes0, 'b-timers');
    assert(timers0.rules.length === 0 && deepEqual(timers0.mentioned.map((b) => b.name), ['one-tap-add']), 'created behavior mentions Use-by timers without owning it');
    assert(deepEqual(countOwnedBehaviors(listed.body.behaviors, boxes0), { 'b-add': 1 }), 'server records produce one rule count for Add item');
    assert(deepEqual(groupBehaviorsByHome(listed.body.behaviors, boxes0).map((g) => g.boxId), ['b-add']), 'server records group by their home box');

    // --- legacy title and path homes + rename keeps ownership ---
    const legacyTitle = '---\nhome: Cook now\n---\n# Legacy title\nON @Add item.hint():\n  RETURN\n';
    const legacyAdd = '---\nhome: Add item\n---\n# Legacy add\nON @Cook now.open():\n  RETURN\n';
    const legacyPath = '---\nhome: fridge/add-item\n---\n# Legacy path\nON @Cook now.open():\n  RETURN\n';
    assert((await putBehavior(base, 'legacy-title', legacyTitle)).status === 200, 'legacy title-homed behavior saves');
    assert((await putBehavior(base, 'legacy-add', legacyAdd)).status === 200, 'title-homed behavior on Add item saves');
    assert((await putBehavior(base, 'legacy-path', legacyPath)).status === 200, 'path-homed behavior on fridge/add-item saves');
    const idxBefore = await getIndex(base);
    assert(idxBefore.body.homes['legacy-title'] === 'b-cook' && idxBefore.body.homes['legacy-add'] === 'b-add' && idxBefore.body.homes['legacy-path'] === 'b-add', 'title and path homes resolve before the rename');

    const renamed = await postOp(base, { op: 'edit', id: 'b-add', title: 'Add something' });
    assert(renamed.status === 200 && renamed.body.boxes.some((b) => b.id === 'b-add' && b.title === 'Add something'), 'renaming Add item succeeds');
    const renameEvent = await sse.waitFor(
      (e) => e.event === 'behaviors' && e.data && Array.isArray(e.data.behaviors) && e.data.behaviors.some((b) => b.name === 'legacy-add' && b.home === 'b-add'),
    );
    assert(!!renameEvent, 'rename pushes a behaviors event with the rewritten stable home');

    let listAfter = await getBehaviors(base);
    let after = listAfter.body.behaviors;
    const byName = (list, n) => list.find((b) => b.name === n);
    assert(byName(after, 'one-tap-add').home === 'b-add', 'id-homed behavior keeps its home after rename');
    assert(byName(after, 'legacy-add').home === 'b-add', 'title-homed behavior is rewritten to the stable box id on rename');
    assert(fs.readFileSync(path.join(behaviorsDir, 'legacy-add.md'), 'utf8').includes('home: b-add'), 'rewritten home lands in the real file');
    let idxAfter = await getIndex(base);
    assert(idxAfter.body.homes['legacy-add'] === 'b-add' && idxAfter.body.homes['one-tap-add'] === 'b-add', 'index still maps both behaviors to b-add after rename');
    let mapAfter = await getMap(base);
    let boxesAfter = boxesFromMap(mapAfter.body);
    const addAfterRename = partitionBoxBehaviors(after, boxesAfter, 'b-add');
    assert(deepEqual(addAfterRename.rules.map((b) => b.name).sort(), ['legacy-add', 'legacy-path', 'one-tap-add']), 'renamed box keeps all of its owned rules');
    assert(countOwnedBehaviors(after, boxesAfter)['b-add'] === 3, 'renamed box keeps its rule count');

    const parentRenamed = await postOp(base, { op: 'edit', id: 'b-fridge', title: 'Kitchen' });
    assert(parentRenamed.status === 200 && parentRenamed.body.boxes.some((b) => b.id === 'b-fridge' && b.title === 'Kitchen'), 'renaming the parent box succeeds');
    listAfter = await getBehaviors(base);
    after = listAfter.body.behaviors;
    assert(byName(after, 'legacy-path').home === 'b-add', 'path-homed behavior is rewritten when a parent rename changes its path');
    idxAfter = await getIndex(base);
    assert(idxAfter.body.homes['legacy-path'] === 'b-add', 'index still resolves the path-homed behavior after parent rename');
    mapAfter = await getMap(base);
    boxesAfter = boxesFromMap(mapAfter.body);
    const parsedAfter = renderBehavior(byName(after, 'one-tap-add'), boxesAfter);
    assert(parsedAfter.homeBoxId === 'b-add', 'parser keeps the rule owned by b-add after both renames');
    assert(deepEqual(partitionBoxBehaviors(after, boxesAfter, 'b-add').rules.map((b) => b.name).sort(), ['legacy-add', 'legacy-path', 'one-tap-add']), 'owned rules stay grouped under the renamed box');

    // --- save round trip edits an existing behavior and keeps history ---
    const editedBody = '# One-tap add\n\nON @Add something.submit(text):\n  @Date guess.read(text)\n  @Use-by timers.start(date)\n  RETURN';
    const editedRaw = withHomeFrontMatter(editedBody, 'b-add');
    const edited = await putBehavior(base, 'one-tap-add', editedRaw);
    assert(edited.status === 200 && edited.body.behavior.text.includes('RETURN'), 'editing an existing behavior saves the new body');
    const reRead = await getBehavior(base, 'one-tap-add');
    assert(reRead.status === 200 && reRead.body.raw === editedRaw && reRead.body.home === 'b-add', 'edited behavior round-trips raw with its home intact');
    const histDir = path.join(behaviorsDir, '.history', 'one-tap-add');
    const histFiles = fs.existsSync(histDir) ? fs.readdirSync(histDir).filter((n) => n.endsWith('.md')) : [];
    assert(histFiles.length >= 1 && fs.readFileSync(path.join(histDir, histFiles[0]), 'utf8').includes('home: b-add'), 'server keeps the previous version in history');

    // --- deleting a box whose HOME was removed warns once (no @Box in the body) ---
    const houseRaw = withHomeFrontMatter('# House rule\n\nON @Cook now.open():\n  RETURN', 'b-house');
    const housePut = await putBehavior(base, 'house-rule', houseRaw);
    assert(housePut.status === 200 && housePut.body.behavior.home === 'b-house', 'behavior homed to House saves');
    const beforeDelete = await getMap(base);
    assert(autoOf(beforeDelete.body).length === 0, 'no removed-box warning before the home box is deleted');

    const deleted = await postOp(base, { op: 'delete', id: 'b-house' });
    assert(deleted.status === 200 && !deleted.body.boxes.some((b) => b.id === 'b-house'), 'deleting House removes the box');
    const removedEntry = deleted.body.removedBoxes.find((r) => r.title === 'House');
    assert(!!removedEntry && removedEntry.path === 'house' && removedEntry.id === 'b-house', 'removed box remembers title, path and stable id');
    const auto = autoOf(deleted.body);
    assert(auto.length === 1, `owned behavior whose home box was removed creates exactly one warning (got ${auto.length})`);
    assert(auto[0].text === 'Behavior mentions removed box House', 'warning uses the existing terse removed-box wording');
    assert(auto[0].kind === 'behavior-removed-box' && auto[0].box === null && auto[0].behavior === 'house-rule', 'warning is the normal needs-you item linked to the owned behavior');
    assert(!JSON.stringify(auto[0]).includes('@House'), 'warning came from the home, not from an @ mention in the body');

    const reread = await getMap(base);
    assert(autoOf(reread.body).length === 1, 'reading the map again does not duplicate the warning');
    const revAfterReconcile = reread.body.revision;
    const listedAfter = await getBehaviors(base);
    assert(listedAfter.status === 200, 'GET /api/behaviors still works after a box with owned behaviors is deleted');
    const reread2 = await getMap(base);
    assert(autoOf(reread2.body).length === 1 && reread2.body.revision === revAfterReconcile, 'reconciling keeps exactly one warning without revision churn');
    const savedMap = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
    assert(autoOf(savedMap).length === 1 && savedMap.removedBoxes.some((r) => r.id === 'b-house'), 'removed box and warning are persisted in map.json');

    // --- editing the owned behavior's home away clears the warning (PUT reconciles) ---
    const movedRaw = withHomeFrontMatter('# House rule\n\nON @Cook now.open():\n  RETURN', 'b-cook');
    const moved = await putBehavior(base, 'house-rule', movedRaw);
    assert(moved.status === 200 && moved.body.behavior.home === 'b-cook', 'moving the behavior home to Cook now saves');
    const mapFixed = await getMap(base);
    assert(autoOf(mapFixed.body).length === 0, 'warning disappears once the owned behavior no longer homes to the removed box');
    const idxFixed = await getIndex(base);
    assert(idxFixed.body.homes['house-rule'] === 'b-cook', 'index reflects the new home after the edit');

    await stopServer(server.child);
    server = null;
  } finally {
    if (sse) sse.close();
    if (server) await stopServer(server.child);
    for (const child of children) await stopServer(child);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

// =====================================================================================
// Run
// =====================================================================================

async function main() {
  const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
  const ownership = await load('web/src/behaviors/ownership.ts');
  const parse = await load('web/src/behaviors/parse.ts');

  await section1(ownership, parse);
  section2();
  await section3(ownership, parse);

  console.log(`\nPASS: ${checks} box-behaviors checks passed.`);
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
