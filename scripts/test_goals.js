#!/usr/bin/env node
// North Star: goals, rubric and bounty stores, API and hos commands.
// Plain Node, temp folders and fake data only: never the real home or .canvas/data.
'use strict';

const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const HOS = path.join(ROOT, 'tools', 'hos.js');
const SERVER = path.join(ROOT, 'server.js');

let failures = 0;
const assert = (ok, message) => {
  console.log(`  ${ok ? 'ok' : 'FAIL'} - ${message}`);
  if (!ok) failures += 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (check, ms = 10000) => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check().catch(() => null);
    if (value || Date.now() > end) return value;
    await sleep(100);
  }
};

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hos-goals-')));
const home = path.join(tmp, 'home');
const data = path.join(tmp, 'data');
fs.mkdirSync(home, { recursive: true });
fs.mkdirSync(data, { recursive: true });
const mapFile = path.join(data, 'map.json');
const outboxFile = path.join(home, '.hos-outbox.jsonl');

const SEED = {
  idea: 'Study app',
  open: true,
  boxes: [
    { id: 'b7f2', parent: null, title: 'Voice', note: '', x: 40, y: 60, status: 'solid', owner: '' },
    { id: 'c19a', parent: 'b7f2', title: 'Waveform', note: '', x: 40, y: 190, status: 'ghost', owner: '', files: ['src/audio/*.ts'] },
    { id: 'e044', parent: null, title: 'Quiz', note: '', x: 250, y: 60, status: 'ghost', owner: '' },
    { id: 'a310', parent: null, title: 'Screen', note: '', x: 460, y: 60, status: 'ghost', owner: '' },
  ],
  links: [],
  slice: [],
  needs: [],
};
fs.writeFileSync(mapFile, JSON.stringify(SEED, null, 2));

const env = { ...process.env, HOME: home, USERPROFILE: home };
for (const key of ['HOS_URL', 'HOS_KEY', 'HOS_WHO', 'HOS_AGENT', 'CLAUDE_CODE_SESSION_ID']) delete env[key];

const children = new Set();
function spawnChild(args, extra = {}) {
  const child = spawn(process.execPath, args, { cwd: ROOT, env: { ...env, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  child.output = '';
  child.stdout.on('data', (d) => { child.output += d; });
  child.stderr.on('data', (d) => { child.output += d; });
  child.done = new Promise((r) => child.on('exit', (code) => r(code)));
  children.add(child);
  child.on('exit', () => children.delete(child));
  return child;
}
const stop = async (child) => {
  if (!child || child.exitCode !== null) return;
  child.kill();
  await Promise.race([child.done, sleep(2500)]);
};

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

let port = 0;
function api(name = 'Ada') {
  const call = async (method, url, body) => {
    const res = await fetch(`http://127.0.0.1:${port}${url}`, {
      method,
      headers: { 'x-hos': '1', 'x-hos-name': name },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let data = null;
    try { data = await res.json(); } catch {}
    return { status: res.status, data };
  };
  return {
    goals: async () => (await call('GET', '/api/goals')).data,
    post: (op) => call('POST', '/api/goals', op),
    map: async () => (await call('GET', '/api/map')).data,
  };
}

async function startServer() {
  const server = spawnChild([SERVER], { PORT: String(port), HOS_MAP: mapFile });
  if (!(await until(async () => (await api().map()) && true))) throw new Error(`server did not start: ${server.output}`);
  return server;
}

function hos(args, opts = {}) {
  const res = spawnSync(process.execPath, [HOS, ...args], {
    cwd: opts.cwd || ROOT,
    env: { ...env, HOS_URL: `http://127.0.0.1:${port}`, HOS_KEY: '1', HOS_WHO: 'Ada', ...(opts.env || {}) },
    encoding: 'utf8',
    input: opts.input,
  });
  return { status: res.status, out: res.stdout || '', err: res.stderr || '', all: (res.stdout || '') + (res.stderr || '') };
}

const goalsFile = path.join(data, 'goals.json');
const rubricFile = path.join(data, 'rubric.json');
const bountiesFile = path.join(data, 'bounties.json');

async function main() {
  port = await freePort();
  let server = await startServer();
  const client = api();

  // ---------------------------------------------------------------------------
  console.log('1. stores start empty and match the data contract');
  let got = await client.goals();
  assert(got && JSON.stringify(got) === JSON.stringify({ goals: [], rubric: [], bounties: [], problems: [] }), 'GET /api/goals starts empty with problems');
  let res = await fetch(`http://127.0.0.1:${port}/api/goals`, {
    method: 'POST',
    headers: { 'x-hos': '1', 'content-type': 'application/json' },
    body: '{ broken',
  }).then(async (r) => ({ status: r.status, data: await r.json() }));
  assert(res.status === 400 && /bad JSON/.test(res.data.error || ''), 'POST /api/goals rejects broken JSON');
  res = await fetch(`http://127.0.0.1:${port}/api/goals`, { headers: { 'x-hos': 'bad' } });
  assert(res.status === 401, 'POST /api/goals refuses a bad key');

  // stream is open before changes so connect + change events are both seen
  const stream = await fetch(`http://127.0.0.1:${port}/api/stream?key=1&name=Viewer`);
  const reader = stream.body.getReader();
  let seen = '';
  const pump = (async () => {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      seen += Buffer.from(value).toString('utf8');
    }
  })().catch(() => {});
  const goalsEvent = () => {
    const parts = seen.split('event: goals\n');
    const last = parts.length > 1 ? parts[parts.length - 1].split('\n\n')[0] : '';
    if (!last.startsWith('data: ')) return null;
    try { return JSON.parse(last.slice(6)); } catch { return null; }
  };
  assert(await until(async () => !!goalsEvent()), 'stream sends a goals event on connect');

  // ---------------------------------------------------------------------------
  console.log('2. goal limits, one level of sub-goals and never-reused ids');
  got = (await client.post({ op: 'goal-add', title: 'Ship the demo' })).data;
  assert(got.goals.length === 1 && got.goals[0].id === 'g1' && got.goals[0].title === 'Ship the demo', 'goal-add creates g1');
  assert(got.goals[0].children.length === 0 && got.goals[0].touch === null, 'new goal has children and touch null');
  got = (await client.post({ op: 'goal-add', title: 'Polish pitch', parent: 'g1' })).data;
  assert(got.goals[0].children.length === 1 && got.goals[0].children[0].id === 'g2', 'sub-goal gets the next id');
  res = await client.post({ op: 'goal-add', title: 'Too deep', parent: 'g2' });
  assert(res.status === 400 && /one level|top-level/i.test(res.data.error || ''), 'nested sub-goal is rejected');
  res = await client.post({ op: 'goal-add', title: '   ' });
  assert(res.status === 400, 'blank title is rejected');
  res = await client.post({ op: 'goal-add', title: 'x'.repeat(201) });
  assert(res.status === 400 && /200/.test(res.data.error || ''), 'title over 200 characters is rejected');
  got = (await client.post({ op: 'goal-add', title: 'y'.repeat(200) })).data;
  assert(got.goals.length === 2 && got.goals[1].title.length === 200, 'title of exactly 200 characters is accepted');
  await client.post({ op: 'goal-add', title: 'Goal three' });
  await client.post({ op: 'goal-add', title: 'Goal four' });
  await client.post({ op: 'goal-add', title: 'Goal five' });
  res = await client.post({ op: 'goal-add', title: 'Goal six' });
  assert(res.status === 400 && /5/.test(res.data.error || ''), 'a sixth top-level goal is rejected');
  assert((await client.goals()).goals.length === 5, 'five top-level goals are kept');
  got = (await client.post({ op: 'goal-edit', id: 'g2', title: 'Polish the pitch' })).data;
  assert(got.goals[0].children[0].title === 'Polish the pitch', 'goal-edit changes a sub-goal title');
  res = await client.post({ op: 'goal-edit', id: 'g2', title: '' });
  assert(res.status === 400, 'goal-edit rejects a blank title');
  res = await client.post({ op: 'goal-edit', id: 'g99', title: 'x' });
  assert(res.status === 400, 'goal-edit rejects an unknown id');
  got = (await client.post({ op: 'goal-delete', id: 'g2' })).data;
  assert(got.goals[0].children.length === 0, 'goal-delete removes a sub-goal');
  got = (await client.post({ op: 'goal-delete', id: 'g5' })).data;
  assert(got.goals.length === 4, 'goal-delete removes a top-level goal');
  got = (await client.post({ op: 'goal-add', title: 'Fresh' })).data;
  assert(got.goals[got.goals.length - 1].id === 'g7', `ids are never reused (got ${got.goals[got.goals.length - 1].id})`);
  res = await client.post({ op: 'goal-delete', id: 'g99' });
  assert(res.status === 400, 'goal-delete rejects an unknown id');
  res = await client.post({ op: 'nope' });
  assert(res.status === 400 && /unknown op/i.test(res.data.error || ''), 'unknown op is refused');
  assert(goalsEvent() && goalsEvent().goals.length === 5, 'a goal change emits a goals stream event');

  // ---------------------------------------------------------------------------
  console.log('3. rubric weights must sum to 100 and bad ops never half-save');
  res = await client.post({ op: 'rubric-set', categories: [{ name: 'Demo', weight: 60 }, { name: 'Code', weight: 30 }] });
  assert(res.status === 400 && /90/.test(res.data.error || ''), `bad sum is rejected with the actual sum (${res.data && res.data.error})`);
  got = await client.goals();
  assert(got.rubric.length === 0, 'a rejected rubric leaves the store unchanged');
  got = (await client.post({ op: 'rubric-set', categories: [{ name: 'Demo', weight: 60 }, { name: 'Code', weight: 40 }] })).data;
  assert(got.rubric.length === 2 && got.rubric[0].weight === 60, 'rubric-set saves categories');
  res = await client.post({ op: 'rubric-set', categories: [{ name: 'A', weight: 33.3 }, { name: 'B', weight: 33.3 }, { name: 'C', weight: 33.4 }] });
  assert(res.status === 200, 'fractional weights that sum to 100 are accepted');
  got = (await client.post({ op: 'rubric-set', categories: [{ name: 'Only', weight: 100 }] })).data;
  assert(got.rubric.length === 1, 'a single weight of 100 is accepted');
  res = await client.post({ op: 'rubric-set', categories: [] });
  assert(res.status === 200 && (await client.goals()).rubric.length === 0, 'an empty rubric is allowed');
  res = await client.post({ op: 'rubric-set', categories: [{ name: 'Bad', weight: '100' }] });
  assert(res.status === 400, 'non-numeric weight is rejected');
  res = await client.post({ op: 'rubric-set', categories: 'nope' });
  assert(res.status === 400, 'non-list categories is rejected');

  // ---------------------------------------------------------------------------
  console.log('4. goal-touch validates boxes, sets at and makes overlapping boxes direct');
  const before = Date.now();
  res = await client.post({ op: 'goal-touch', id: 'g1', direct: ['voce'], ripple: [], why: {} });
  assert(res.status === 400 && /Did you mean/.test(res.data.error || '') && /Voice/.test(res.data.error || ''), `unknown box is rejected with a suggestion (${res.data && res.data.error})`);
  assert((await client.goals()).goals.find((g) => g.id === 'g1').touch === null, 'a rejected touch saves nothing');
  got = (await client.post({
    op: 'goal-touch', id: 'g1', direct: ['b7f2', 'c19a'], ripple: ['c19a', 'e044'], why: { c19a: 'shared voice path', e044: 'needs new quiz copy' },
  })).data;
  const touch = got.goals.find((g) => g.id === 'g1').touch;
  assert(touch && touch.direct.join() === 'b7f2,c19a', 'direct boxes are saved once, in order');
  assert(touch.ripple.join() === 'e044', 'a box in both lists counts as direct only');
  assert(touch.why.c19a === 'shared voice path' && touch.why.e044 === 'needs new quiz copy', 'reasons are saved');
  assert(typeof touch.at === 'string' && Date.parse(touch.at) >= before - 1000 && Date.parse(touch.at) <= Date.now() + 1000, 'server sets at');
  res = await client.post({ op: 'goal-touch', id: 'g1', direct: ['b7f2'], ripple: [], why: { nope: 'x' } });
  assert(res.status === 400, 'why with an unknown box is rejected');
  res = await client.post({ op: 'goal-touch', id: 'g99', direct: [], ripple: [], why: {} });
  assert(res.status === 400, 'goal-touch rejects an unknown goal');
  got = (await client.post({ op: 'goal-add', title: 'Child touch', parent: 'g1' })).data;
  const childId = got.goals.find((g) => g.id === 'g1').children[0].id;
  got = (await client.post({ op: 'goal-touch', id: childId, direct: ['a310'], ripple: [], why: {} })).data;
  const child = got.goals.find((g) => g.id === 'g1').children.find((g) => g.id === childId);
  assert(child && child.touch && child.touch.direct[0] === 'a310', 'sub-goals can have their own touch list');

  // ---------------------------------------------------------------------------
  console.log('5. bounties keep ids and tags, and bounty-tag validates boxes');
  got = (await client.post({
    op: 'bounties-set',
    bounties: [
      { sponsor: 'Acme', prize: '$500', requirement: 'Use our API' },
      { sponsor: 'Beta', prize: 'Sword', requirement: 'Best demo' },
    ],
  })).data;
  assert(got.bounties.length === 2 && got.bounties[0].id === 'b1' && got.bounties[1].id === 'b2', 'bounty ids are b1, b2');
  assert(Array.isArray(got.bounties[0].boxes) && got.bounties[0].boxes.length === 0, 'new bounties start with no tags');
  res = await client.post({ op: 'bounty-tag', id: 'b1', boxes: [{ box: 'voce', fit: 'ready', work: 'x' }] });
  assert(res.status === 400 && /Did you mean/.test(res.data.error || ''), 'unknown box on a bounty tag is rejected with a suggestion');
  res = await client.post({ op: 'bounty-tag', id: 'b1', boxes: [{ box: 'b7f2', fit: 'maybe', work: 'x' }] });
  assert(res.status === 400 && /ready|near/.test(res.data.error || ''), 'bounty tag fit must be ready or near');
  res = await client.post({ op: 'bounty-tag', id: 'b99', boxes: [] });
  assert(res.status === 400, 'bounty-tag rejects an unknown bounty');
  got = (await client.post({
    op: 'bounty-tag', id: 'b1', boxes: [{ box: 'b7f2', fit: 'ready', work: 'small' }, { box: 'e044', fit: 'near', work: 'add a button' }],
  })).data;
  assert(got.bounties[0].boxes.length === 2 && got.bounties[0].boxes[1].fit === 'near', 'bounty-tag replaces tags');
  got = (await client.post({
    op: 'bounties-set',
    bounties: [
      { id: 'b2', sponsor: 'Beta', prize: 'Sword', requirement: 'Best demo' },
      { id: 'b1', sponsor: 'Acme Corp', prize: '$600', requirement: 'Use our API well' },
      { sponsor: 'Gamma', prize: 'Mug', requirement: 'Say hi' },
    ],
  })).data;
  assert(got.bounties.length === 3 && got.bounties[0].id === 'b2' && got.bounties[1].id === 'b1', 'bounties-set keeps ids whose id is unchanged');
  assert(got.bounties[1].boxes.length === 2 && got.bounties[0].boxes.length === 0, 'tags are kept for an unchanged id and new bounties have none');
  assert(got.bounties[2].id === 'b3', `a new bounty gets the next id (got ${got.bounties[2].id})`);
  got = (await client.post({
    op: 'bounties-set', bounties: [{ id: 'b2', sponsor: 'Beta', prize: 'Sword', requirement: 'Best demo' }],
  })).data;
  assert(got.bounties.length === 1 && got.bounties[0].id === 'b2', 'bounties-set removes bounties not listed');
  got = (await client.post({ op: 'bounties-set', bounties: [{ sponsor: 'Delta', prize: 'Hat', requirement: 'x' }] })).data;
  assert(got.bounties[got.bounties.length - 1].id === 'b4', `bounty ids are never reused (got ${got.bounties[got.bounties.length - 1].id})`);

  // ---------------------------------------------------------------------------
  console.log('6. broken store files become problems and never take the server down');
  await reader.cancel().catch(() => {});
  await pump;
  await stop(server);
  fs.writeFileSync(goalsFile, '{ broken json');
  fs.writeFileSync(rubricFile, '{"not":"a list"}');
  fs.writeFileSync(bountiesFile, JSON.stringify({ nextId: 1, bounties: [{ id: 'b1', sponsor: 'Acme', prize: '$500', requirement: 'Use it', boxes: [] }] }));
  server = await startServer();
  got = await client.goals();
  assert(got && Array.isArray(got.goals) && got.goals.length === 0, 'broken goals.json reads as empty goals');
  assert(got.rubric.length === 0 && got.bounties.length === 1, 'broken rubric.json is empty; good bounties still load');
  assert(got.problems.length === 2 && got.problems.some((p) => /goals\.json/.test(p)) && got.problems.some((p) => /rubric\.json/.test(p)), `one problem sentence per broken file (${JSON.stringify(got.problems)})`);
  res = await client.post({ op: 'goal-add', title: 'Recovered' });
  assert(res.status === 200 && res.data.goals.length === 1 && res.data.problems.length === 1, 'a new goal rewrites the broken file and clears its problem');
  fs.writeFileSync(goalsFile, JSON.stringify({ goals: [{ id: 'g1', title: 'Hand edited' }], nextId: 2 }));
  got = await client.goals();
  assert(got.goals.length === 1 && got.goals[0].title === 'Hand edited' && Array.isArray(got.goals[0].children), 'hand-edited goals are sanitised');
  res = await client.post({ op: 'goal-add', title: 'Next' });
  assert(res.data.goals[1].id === 'g2', 'ids continue after a hand-edited store');

  // ---------------------------------------------------------------------------
  console.log('7. hos goals, boxes, goal-touch, rubric-set, bounties-set and bounty-tag');
  await client.post({ op: 'rubric-set', categories: [{ name: 'Demo', weight: 70 }, { name: 'Code', weight: 30 }] });
  await client.post({ op: 'bounties-set', bounties: [{ sponsor: 'Acme', prize: '$500', requirement: 'Use our API' }] });
  const bounty = (await client.goals()).bounties[0];
  await client.post({ op: 'goal-touch', id: 'g1', direct: ['b7f2'], ripple: ['e044'], why: { b7f2: 'core voice path', e044: 'needs new copy' } });
  let r = hos(['goals']);
  assert(r.status === 0, `hos goals exits 0 (${r.err.trim()})`);
  assert(/g1/.test(r.out) && /Hand edited/.test(r.out) && /Voice/.test(r.out) && /core voice path/.test(r.out) && /Quiz/.test(r.out) && /needs new copy/.test(r.out) && /just now|ago/.test(r.out), 'hos goals prints goal, touch box titles, reasons and age');
  assert(/Demo/.test(r.out) && /70/.test(r.out) && /Code/.test(r.out) && /30/.test(r.out), 'hos goals prints the rubric');
  assert(new RegExp(bounty.id).test(r.out) && /Acme/.test(r.out) && /\$500/.test(r.out) && /Use our API/.test(r.out), 'hos goals prints bounties with their fields');
  await client.post({ op: 'goal-add', title: 'Sub thing', parent: 'g1' });
  r = hos(['goals']);
  assert(/\n\s+g\d+\s+Sub thing/.test(r.out), 'hos goals indents sub-goals');

  r = hos(['boxes']);
  assert(r.status === 0, `hos boxes exits 0 (${r.err.trim()})`);
  assert(/b7f2/.test(r.out) && /Voice/.test(r.out) && /c19a/.test(r.out) && /Waveform/.test(r.out) && /parent: b7f2/.test(r.out), 'hos boxes prints id, title and parent id');
  assert(/voice\/\*\*/.test(r.out) && /src\/audio\/\*\.ts/.test(r.out), 'hos boxes prints owned file patterns');

  r = hos(['goal-touch', 'g1', '--direct', 'voice/waveform,Screen', '--ripple', 'Quiz', '--why', 'quiz: new copy', '--why', 'screen: layout']);
  assert(r.status === 0, `hos goal-touch exits 0 (${r.err.trim()})`);
  const afterTouch = (await client.goals()).goals.find((g) => g.id === 'g1').touch;
  assert(afterTouch.direct.join() === 'c19a,a310' && afterTouch.ripple.join() === 'e044', 'hos goal-touch resolves box paths and titles to ids');
  assert(afterTouch.why.e044 === 'new copy' && afterTouch.why.a310 === 'layout', 'hos goal-touch resolves --why keys and keeps reasons');
  r = hos(['goal-touch', 'g1', '--direct', 'nonexistent']);
  assert(r.status !== 0 && /No box named/.test(r.err), 'hos goal-touch fails loudly for an unknown box');
  r = hos(['goal-touch', 'g99', '--direct', 'b7f2']);
  assert(r.status !== 0, 'hos goal-touch fails loudly for an unknown goal');

  const rubricIn = path.join(tmp, 'rubric.json');
  fs.writeFileSync(rubricIn, JSON.stringify([{ name: 'Pitch', weight: 40 }, { name: 'Build', weight: 60 }]));
  r = hos(['rubric-set', rubricIn]);
  assert(r.status === 0 && (await client.goals()).rubric[0].name === 'Pitch', 'hos rubric-set reads a JSON array file');
  const badRubric = path.join(tmp, 'bad-rubric.json');
  fs.writeFileSync(badRubric, JSON.stringify([{ name: 'Pitch', weight: 40 }]));
  r = hos(['rubric-set', badRubric]);
  assert(r.status !== 0 && /40/.test(r.all), 'hos rubric-set reports the server weight-sum error');
  r = hos(['rubric-set', '-'], { input: JSON.stringify([{ name: 'One', weight: 100 }]) });
  assert(r.status === 0 && (await client.goals()).rubric[0].name === 'One', 'hos rubric-set - reads stdin');
  fs.writeFileSync(path.join(tmp, 'broken.json'), '{ nope');
  r = hos(['rubric-set', path.join(tmp, 'broken.json')]);
  assert(r.status !== 0 && /not valid JSON/.test(r.all), 'hos rubric-set rejects broken JSON');

  const bountiesIn = path.join(tmp, 'bounties.json');
  fs.writeFileSync(bountiesIn, JSON.stringify([{ id: bounty.id, sponsor: 'BigCo', prize: '$1000', requirement: 'Ship it' }]));
  r = hos(['bounties-set', bountiesIn]);
  let afterBounties = (await client.goals()).bounties;
  assert(r.status === 0 && afterBounties.length === 1 && afterBounties[0].sponsor === 'BigCo' && afterBounties[0].id === bounty.id, 'hos bounties-set replaces bounties and keeps an unchanged id');
  r = hos(['bounties-set', '-'], { input: '[]' });
  assert(r.status === 0 && (await client.goals()).bounties.length === 0, 'hos bounties-set - reads stdin');
  fs.writeFileSync(bountiesIn, JSON.stringify([{ sponsor: 'BigCo', prize: '$1000', requirement: 'Ship it' }]));
  await client.post({ op: 'bounties-set', bounties: [{ id: 'b1', sponsor: 'BigCo', prize: '$1000', requirement: 'Ship it' }] });
  const bid = (await client.goals()).bounties[0].id;
  r = hos(['bounty-tag', bid, '--ready', 'voice', '--near', 'Quiz', '--work', 'quiz: add a flag']);
  const tagged = (await client.goals()).bounties[0];
  assert(r.status === 0 && tagged.boxes.length === 2 && tagged.boxes[0].box === 'b7f2' && tagged.boxes[0].fit === 'ready', 'hos bounty-tag sets ready tags');
  assert(tagged.boxes[1].box === 'e044' && tagged.boxes[1].fit === 'near' && tagged.boxes[1].work === 'add a flag', 'hos bounty-tag sets near tag work');
  r = hos(['bounty-tag', bid, '--ready', 'nope']);
  assert(r.status !== 0 && /No box named/.test(r.err), 'hos bounty-tag fails loudly for an unknown box');
  r = hos(['goals']);
  assert(new RegExp(bid).test(r.out) && /ready|near/.test(r.out) && /add a flag/.test(r.out), 'hos goals prints bounty tags');

  // ---------------------------------------------------------------------------
  console.log('8. writes fail loudly offline and never queue; usage lists the new commands');
  r = hos(['--help']);
  assert(/goals/.test(r.out) && /boxes/.test(r.out) && /goal-touch/.test(r.out) && /rubric-set/.test(r.out) && /bounties-set/.test(r.out) && /bounty-tag/.test(r.out), 'usage text lists every new command');
  await stop(server);
  try { fs.unlinkSync(outboxFile); } catch {}
  const offline = { HOS_URL: 'http://127.0.0.1:1' };
  r = hos(['goal-touch', 'g1', '--direct', 'b7f2'], { env: offline });
  assert(r.status !== 0 && /NOT changed|not changed|unreachable|Unreachable/i.test(r.all), 'offline goal-touch fails loudly');
  r = hos(['rubric-set', rubricIn], { env: offline });
  assert(r.status !== 0 && /NOT changed|not changed|unreachable|Unreachable/i.test(r.all), 'offline rubric-set fails loudly');
  r = hos(['bounties-set', bountiesIn], { env: offline });
  assert(r.status !== 0 && /NOT changed|not changed|unreachable|Unreachable/i.test(r.all), 'offline bounties-set fails loudly');
  r = hos(['bounty-tag', 'b1', '--ready', 'b7f2'], { env: offline });
  assert(r.status !== 0, 'offline bounty-tag fails loudly');
  assert(!fs.existsSync(outboxFile), 'failed goal writes never enter the outbox');

  // ---------------------------------------------------------------------------
  console.log('9. stores survive a server restart');
  server = await startServer();
  got = await client.goals();
  assert(got.goals.length >= 2 && got.goals[0].title === 'Hand edited' && got.goals[0].touch && got.goals[0].touch.direct.length === 2, 'goals and touches reload from disk');
  assert(got.rubric.length === 1 && got.rubric[0].name === 'One', 'rubric reloads from disk');
  assert(got.bounties.length === 1 && got.bounties[0].boxes.length === 2, 'bounties and tags reload from disk');
  await stop(server);
}

(async () => {
  try {
    await main();
  } catch (e) {
    failures += 1;
    console.error(e);
  } finally {
    for (const child of [...children]) await stop(child);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
  console.log(failures ? `${failures} failure(s)` : 'goals tests passed');
  process.exitCode = failures ? 1 : 0;
})();
