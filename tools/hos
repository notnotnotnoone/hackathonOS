#!/usr/bin/env node
// Minimal HackathonOS `hos` command for agents. Dependency-free Node.
// Settings: HOS_URL, HOS_KEY, HOS_AGENT, HOS_WHO or ~/.hos.json (written by `hos init`).
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const https = require('https');
const net = require('net');
const crypto = require('crypto');
const { execFileSync, spawn, spawnSync } = require('child_process');
const ownership = require('./ownership');
// ---- never-lock-list: shared pattern-list validation, defaults and classification ----
const listsTool = require('./lists');

// git-scanner: read-only snapshot helper, optional so older installs still work.
let snapshotCollect = null;
try { snapshotCollect = require('./snapshot').collect; } catch { /* missing snapshot.js */ }
const SNAPSHOT_TIMEOUT_MS = 1000;

// command-center: log readers, optional so older installs still work.
let sessionReader = null;
try { sessionReader = require('./sessions'); } catch { /* missing sessions.js */ }
const WATCH_MS = Number(process.env.HOS_WATCH_MS) > 0 ? Number(process.env.HOS_WATCH_MS) : 5000;
// Claude Code names the session a command runs in; it ties a claim to exactly that session.
const SESSION_REF = process.env.CLAUDE_CODE_SESSION_ID ? { session: `claude:${process.env.CLAUDE_CODE_SESSION_ID}` } : {};

const HOME = process.env.HOME || process.env.USERPROFILE || os.homedir();
const CONFIG_FILE = path.join(HOME, '.hos.json');
const OUTBOX_FILE = path.join(HOME, '.hos-outbox.jsonl');
const TIMEOUT_MS = 4000;

const fail = (msg, code = 1) => {
  process.stderr.write(msg + '\n');
  process.exit(code);
};
const line = (msg) => process.stdout.write(msg + '\n');

function readConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function writeConfig(cfg) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2) + '\n');
}

function rand4() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.randomBytes(4);
  let out = '';
  for (let i = 0; i < 4; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function settings() {
  const cfg = readConfig();
  const s = {
    cfg,
    url: String(process.env.HOS_URL || cfg.url || '').trim().replace(/\/+$/, ''),
    key: String(process.env.HOS_KEY || cfg.key || '1'),
    who: String(process.env.HOS_WHO || cfg.who || '').trim().slice(0, 40),
    agent: String(process.env.HOS_AGENT || cfg.agent || '').trim().slice(0, 40),
    generatedAgent: false,
  };
  s.who = s.who.replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!s.who) s.who = 'teammate';
  if (!s.agent) {
    const base = s.who.replace(/\s+/g, '-');
    s.agent = `${base}-${rand4()}`;
    s.generatedAgent = true;
  }
  return s;
}

function saveAgent(s) {
  if (!s.generatedAgent) return;
  s.cfg.agent = s.agent;
  s.cfg.who = s.who;
  try { writeConfig(s.cfg); } catch { /* keep going even if home is read-only */ }
}

function parseLink(link) {
  if (!link) return null;
  let raw = String(link).trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = 'http://' + raw;
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (!u.hostname) return null;
  const basePath = u.pathname && u.pathname !== '/' ? u.pathname.replace(/\/+$/, '') : '';
  const key = decodeURIComponent(u.hash.replace(/^#/, '')) || '1';
  return { url: `${u.protocol}//${u.host}${basePath}`, key };
}

function request(method, pathname, body, s, timeoutMs = TIMEOUT_MS) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(s.url + pathname); } catch { resolve({ ok: false, offline: true, error: 'bad url' }); return; }
    const lib = u.protocol === 'https:' ? https : http;
    const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const headers = { 'x-hos': s.key || '1', 'x-hos-name': s.who || '' };
    if (payload) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = payload.length;
    }
    const req = lib.request(u, { method, headers, timeout: timeoutMs }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { data += c; if (data.length > 5 * 1024 * 1024) req.destroy(new Error('response too large')); });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch { /* non-json error body */ }
        if (res.statusCode >= 200 && res.statusCode < 300) {
          // A 2xx page that is not JSON (a Wi-Fi login page, say) did not come from the team server.
          if (json === null) resolve({ ok: false, offline: true, error: 'the reply was not from the team server' });
          else resolve({ ok: true, data: json });
        } else resolve({ ok: false, offline: false, status: res.statusCode, error: (json && json.error) || `HTTP ${res.statusCode}` });
      });
      // A reply cut off half way must read as a lost connection, never as success.
      res.on('error', () => resolve({ ok: false, offline: true, error: 'connection lost' }));
      res.on('close', () => { if (!res.complete) resolve({ ok: false, offline: true, error: 'connection lost' }); });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => resolve({ ok: false, offline: true, error: e.code || e.message }));
    if (payload) req.write(payload);
    req.end();
  });
}

function requestText(method, pathname, bodyText, s, timeoutMs = TIMEOUT_MS) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(s.url + pathname); } catch { resolve({ ok: false, offline: true, error: 'bad url' }); return; }
    const lib = u.protocol === 'https:' ? https : http;
    const payload = Buffer.from(String(bodyText ?? ''), 'utf8');
    const headers = {
      'x-hos': s.key || '1',
      'x-hos-name': s.who || '',
      'content-type': 'text/markdown; charset=utf-8',
      'content-length': payload.length,
    };
    const req = lib.request(u, { method, headers, timeout: timeoutMs }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { data += c; if (data.length > 5 * 1024 * 1024) req.destroy(new Error('response too large')); });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch { /* non-json error body */ }
        if (res.statusCode >= 200 && res.statusCode < 300) {
          if (json === null) resolve({ ok: false, offline: true, error: 'the reply was not from the team server' });
          else resolve({ ok: true, data: json });
        } else resolve({ ok: false, offline: false, status: res.statusCode, error: (json && json.error) || `HTTP ${res.statusCode}` });
      });
      res.on('error', () => resolve({ ok: false, offline: true, error: 'connection lost' }));
      res.on('close', () => { if (!res.complete) resolve({ ok: false, offline: true, error: 'connection lost' }); });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => resolve({ ok: false, offline: true, error: e.code || e.message }));
    req.write(payload);
    req.end();
  });
}

function requireUrl(s) {
  if (!s.url) fail('Not set up yet. Run: hos init <team link> [--who Name]');
}

function unreachable(s) {
  return `HackathonOS is unreachable at ${s.url || '(no URL)'}. Start the server or run hos init <team link>.`;
}

function explainHttpError(s, res) {
  if (res.status === 401) return `Server refused the key. Run hos init <team link> again with the current team link.`;
  return `Server error (${res.status || '?'}): ${res.error || 'request failed'}`;
}

function slugify(v) {
  return String(v ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'box';
}

function pathsFor(map) {
  const boxes = Array.isArray(map && map.boxes) ? map.boxes : [];
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const cache = new Map();
  const pathOf = (b, seen) => {
    if (!b) return '';
    if (cache.has(b.id)) return cache.get(b.id);
    if (seen.has(b.id)) return slugify(b.title);
    seen.add(b.id);
    const parent = b.parent ? byId.get(b.parent) : null;
    const p = parent ? `${pathOf(parent, seen)}/${slugify(b.title)}` : slugify(b.title);
    cache.set(b.id, p);
    return p;
  };
  return boxes.map((b) => ({ box: b, path: pathOf(b, new Set()) }));
}

function distance(a, b) {
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

function nearBoxes(all, input) {
  const q = String(input ?? '').trim().toLowerCase();
  if (!q) return [];
  const found = [];
  for (const item of all) {
    const targets = [item.path.toLowerCase(), String(item.box.title || '').toLowerCase()];
    if (item.box.alias) targets.push(String(item.box.alias).toLowerCase());
    let best = Infinity;
    for (const t of targets) {
      if (!t) continue;
      if (t === q) { best = 0; break; }
      if (q.length >= 2 && t.length >= 2 && (t.includes(q) || q.includes(t))) {
        best = Math.min(best, 0.25 + 0.25 * (Math.abs(t.length - q.length) / Math.max(t.length, q.length)));
        continue;
      }
      const d = distance(q, t);
      const norm = d / Math.max(q.length, t.length, 1);
      if (norm <= 0.55) best = Math.min(best, norm);
    }
    if (best < Infinity) found.push({ item, score: best });
  }
  found.sort((a, b) => a.score - b.score || a.item.path.localeCompare(b.item.path));
  return found.slice(0, 3).map((x) => x.item);
}

const BEHAVIOR_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const BEHAVIOR_NAME_MAX = 60;

function behaviorNameProblem(name) {
  const value = String(name ?? '').trim();
  if (!value) return 'Behavior name is required.';
  if (value.length > BEHAVIOR_NAME_MAX) return `Behavior name is too long (max ${BEHAVIOR_NAME_MAX} characters).`;
  if (!BEHAVIOR_NAME_RE.test(value)) {
    return `Behavior name "${value}" must be lowercase letters, digits and dashes, max ${BEHAVIOR_NAME_MAX} characters (like voice-submit).`;
  }
  return '';
}

function nearBehaviorNames(all, input) {
  const q = String(input ?? '').trim().toLowerCase();
  if (!q) return [];
  const found = [];
  for (const name of all) {
    const t = String(name ?? '').toLowerCase();
    if (!t) continue;
    let best = Infinity;
    if (t === q) best = 0;
    else if (q.length >= 2 && t.length >= 2 && (t.includes(q) || q.includes(t))) {
      best = 0.25 + 0.25 * (Math.abs(t.length - q.length) / Math.max(t.length, q.length));
    } else {
      const d = distance(q, t);
      const norm = d / Math.max(q.length, t.length, 1);
      if (norm <= 0.55) best = norm;
    }
    if (best < Infinity) found.push({ name, score: best });
  }
  found.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name));
  return found.slice(0, 3).map((x) => x.name);
}

function resolveBox(map, ref, opts = {}) {
  const all = pathsFor(map);
  const input = String(ref ?? '').trim();
  if (!input) return { error: 'No box name given. Pass a box path like voice/waveform.' };
  const byId = all.find((x) => x.box.id === input);
  if (byId) return byId;
  const normalized = input.replace(/^\/+|\/+$/g, '').toLowerCase();
  const byPath = all.find((x) => x.path.toLowerCase() === normalized);
  if (byPath) return byPath;
  const byAlias = all.find((x) => typeof x.box.alias === 'string' && x.box.alias && x.box.alias.toLowerCase() === normalized);
  if (byAlias) return byAlias;
  if (!all.length) {
    return { error: `No box named ${input}. The map has no boxes yet; ask a teammate to add boxes or run hos map-import.` };
  }
  const near = nearBoxes(all, input);
  if (opts.yes && near.length === 1) return { ...near[0], corrected: true };
  if (near.length) {
    return { error: `No box named ${input}. Did you mean: ${near.map((x) => x.path).join(', ')}?` };
  }
  return { error: `No box named ${input}.` };
}

function readOutbox() {
  try {
    return fs.readFileSync(OUTBOX_FILE, 'utf8')
      .split(/\r?\n/)
      .filter((l) => l.trim())
      .map((l) => { try { return JSON.parse(l); } catch { return null; } })
      .filter((x) => x && typeof x === 'object');
  } catch {
    return [];
  }
}

function writeOutbox(list) {
  if (!list.length) {
    try { fs.unlinkSync(OUTBOX_FILE); } catch { /* already gone */ }
    return;
  }
  fs.writeFileSync(OUTBOX_FILE, list.map((x) => JSON.stringify(x)).join('\n') + '\n');
}

function queueEntry(entry) {
  const list = readOutbox();
  list.push({ ...entry, at: new Date().toISOString() });
  writeOutbox(list);
  return list.length;
}

function queuedOp(entry, map) {
  const cmd = entry.cmd;
  // git-scanner: queued snapshots need no box lookup.
  if (cmd === 'snapshot') return { op: { op: 'snapshot', snap: entry.snap } };
  if (cmd === 'need') {
    let id = null;
    if (entry.path) {
      const found = resolveBox(map, entry.path, { yes: !!entry.yes });
      if (!found.box) return { skip: found.error };
      id = found.box.id;
    }
    return { op: { op: 'flag', id, who: entry.who, text: entry.text } };
  }
  if (cmd === 'ping') {
    let id = null;
    if (entry.path) {
      const found = resolveBox(map, entry.path, { yes: !!entry.yes });
      if (!found.box) return { skip: found.error };
      id = found.box.id;
    }
    const op = { op: 'ping', to: entry.to, from: entry.from, text: entry.text };
    if (id) op.id = id;
    return { op };
  }
  const found = resolveBox(map, entry.path, { yes: !!entry.yes });
  if (!found.box) return { skip: found.error };
  if (cmd === 'report') return { op: { op: 'report', id: found.box.id, who: entry.who, text: entry.text, session: entry.session } };
  if (cmd === 'update') {
    const op = { op: 'update', id: found.box.id, who: entry.who, lines: entry.lines, session: entry.session };
    if (typeof entry.pct === 'number') op.pct = entry.pct;
    return { op };
  }
  if (cmd === 'done') return { op: { op: 'done', id: found.box.id, who: entry.who } };
  return { skip: `unknown queued command "${cmd}"` };
}

async function flushOutbox(s, map) {
  const list = readOutbox();
  if (!list.length) return { flushed: 0, dropped: [], offline: false, map };
  let curMap = map;
  let flushed = 0;
  const dropped = [];
  for (let i = 0; i < list.length; i++) {
    const entry = list[i];
    const built = queuedOp(entry, curMap);
    if (built.skip) { dropped.push(built.skip); continue; }
    const isSnapshot = built.op.op === 'snapshot';
    const res = await request('POST', '/api/op', built.op, s, isSnapshot ? SNAPSHOT_TIMEOUT_MS : TIMEOUT_MS);
    if (!res.ok) {
      if (isSnapshot) continue; // best effort: a failed snapshot never blocks the outbox
      if (res.offline) {
        writeOutbox(list.slice(i));
        return { flushed, dropped, offline: true, map: curMap };
      }
      dropped.push(`queued ${entry.cmd} refused: ${res.error || res.status}`);
      continue;
    }
    flushed += 1;
    if (res.data) curMap = res.data;
    // git-scanner: a queued update carries the snapshot taken offline; send it after the update.
    if (entry.snap && built.op.op === 'update') {
      await request('POST', '/api/op', { op: 'snapshot', snap: entry.snap }, s, SNAPSHOT_TIMEOUT_MS);
    }
  }
  writeOutbox([]);
  return { flushed, dropped, offline: false, map: curMap };
}

function flushSuffix(flushed, dropped) {
  let s = '';
  if (flushed) s += ` Flushed ${flushed} queued.`;
  if (dropped && dropped.length) s += ` Dropped ${dropped.length} stale queued item(s).`;
  return s;
}

// ---- git-scanner: read-only laptop snapshot, best-effort alongside main ops ----
function takeSnapshot(cwd = process.cwd()) {
  if (!snapshotCollect) return null;
  try {
    const snap = snapshotCollect(cwd);
    return snap && typeof snap === 'object' ? snap : null;
  } catch {
    return null;
  }
}

async function sendSnapshot(s, snap) {
  if (!snap) return;
  try {
    const res = await request('POST', '/api/op', { op: 'snapshot', snap }, s, SNAPSHOT_TIMEOUT_MS);
    if (!res.ok && res.offline) {
      try { queueEntry({ cmd: 'snapshot', snap, who: s.agent }); } catch { /* ignore */ }
    }
  } catch { /* best-effort: never fail or change the command */ }
}

function readStdin() {
  if (process.stdin.isTTY) return '';
  try { return fs.readFileSync(0, 'utf8'); } catch { return ''; }
}

function takeBoolFlag(args, name) {
  let found = false;
  for (let i = args.length - 1; i >= 0; i--) {
    if (args[i] === name) { args.splice(i, 1); found = true; }
  }
  return found;
}

function takeFlag(args, name) {
  const i = args.indexOf(name);
  if (i >= 0) {
    const val = args[i + 1];
    args.splice(i, 2);
    return val === undefined ? '' : val;
  }
  const pref = name + '=';
  const j = args.findIndex((a) => a.startsWith(pref));
  if (j >= 0) {
    const val = args[j].slice(pref.length);
    args.splice(j, 1);
    return val;
  }
  return null;
}

async function cmdInit(args) {
  const list = args.slice();
  const whoFlag = takeFlag(list, '--who');
  const link = list.find((a) => !a.startsWith('--'));
  if (!link) fail('Usage: hos init <team link> [--who Name]');
  const parsed = parseLink(link);
  if (!parsed) fail(`That does not look like a team link: ${link}. Copy the link the server printed (like http://192.168.1.5:4000/#a1b2c3d4).`);
  const old = readConfig();
  let who = (whoFlag || process.env.HOS_WHO || old.who || os.userInfo().username || 'teammate').trim().slice(0, 40) || 'teammate';
  who = who.replace(/\s+/g, ' ');
  const agent = (process.env.HOS_AGENT || `${who.replace(/\s+/g, '-')}-${rand4()}`).slice(0, 40);
  writeConfig({ url: parsed.url, key: parsed.key, who, agent });
  line(`Ready for ${who} at ${parsed.url}. Agent: ${agent} (saved in ~/.hos.json).`);
}

async function cmdClaim(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  const pathArg = list.find((a) => !a.startsWith('--'));
  if (!pathArg) fail('Usage: hos claim <box path>');
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const snap = takeSnapshot();
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (got.offline) fail(`Cannot claim ${pathArg}: Server unreachable: claim NOT made. ${unreachable(s)} Claims need a live server so two agents cannot both take the same box.`);
    fail(explainHttpError(s, got));
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) fail(`Cannot claim ${pathArg}: Server unreachable: claim NOT made. ${unreachable(s)} Claims need a live server so two agents cannot both take the same box.`);
  if (flush.map) map = flush.map;
  const found = resolveBox(map, pathArg, { yes });
  if (!found.box) fail(found.error);
  const claimOp = { op: 'claim', id: found.box.id, who: s.agent, ...SESSION_REF };
  if (snap && snap.branch) claimOp.branch = snap.branch;
  const opRes = await request('POST', '/api/op', claimOp, s);
  if (!opRes.ok) {
    if (opRes.offline) fail(`Cannot claim ${found.path}: Server unreachable: claim NOT made. ${unreachable(s)} Claims need a live server.`);
    fail(explainHttpError(s, opRes));
  }
  map = opRes.data || map;
  const after = (Array.isArray(map.boxes) ? map.boxes : []).find((b) => b.id === found.box.id);
  const extra = flushSuffix(flush.flushed, flush.dropped);
  if (!after) fail(`Claimed ${found.path}, but it disappeared from the map. Run hos claim again.`);
  if (after.owner === s.agent) {
    await sendSnapshot(s, snap);
    line(`Claimed ${found.path} as ${s.agent}.${extra}`);
    printSuggestions(after, '  ');
    // hos-command: show a left handoff note so the new owner knows where work stopped.
    const h = after.handoff;
    if (h && typeof h === 'object') {
      const note = h.note && typeof h.note === 'object' ? h.note : {};
      const short = (v) => String(v || '').slice(0, 24);
      line(`Handoff from ${h.who || 'teammate'}: branch ${h.branch || '?'}, commit ${short(h.commit) || '?'}.`);
      if (note.done) line(`  Done: ${note.done}`);
      if (note.next) line(`  Next: ${note.next}`);
      if (note.gotchas) line(`  Gotchas: ${note.gotchas}`);
    }
    return;
  }
  if (after.owner) fail(`${found.path} is already claimed by ${after.owner}. Pick another box.${extra}`);
  if (!map.open) fail(`The map is closed. Open it on the map page, then claim ${found.path} again.${extra}`);
  fail(`Could not claim ${found.path}. Open the map and try again.${extra}`);
}

async function cmdReport(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  if (list.length < 1) fail('Usage: hos report <box path> "<what you did>"');
  const pathArg = list[0];
  let text = list.slice(1).join(' ').trim();
  if (!text) text = readStdin().trim();
  if (!text) fail('Missing report text. Run: hos report <box path> "<what you did>" (or pipe the text on stdin).');
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const entry = { cmd: 'report', path: pathArg, text: text.slice(0, 500), who: s.agent, yes, ...SESSION_REF };
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    const n = queueEntry(entry);
    line(`Server unreachable; queued report for ${pathArg} (${n} waiting in outbox). Next successful hos call sends it.`);
    return;
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) {
    const n = queueEntry(entry);
    line(`Server unreachable; queued report for ${pathArg} (${n} waiting in outbox). Next successful hos call sends it.`);
    return;
  }
  if (flush.map) map = flush.map;
  const found = resolveBox(map, pathArg, { yes });
  if (!found.box) fail(found.error);
  const res = await request('POST', '/api/op', { op: 'report', id: found.box.id, who: s.agent, text: entry.text, ...SESSION_REF }, s);
  if (!res.ok) {
    if (res.offline) {
      const n = queueEntry(entry);
      line(`Server unreachable; queued report for ${found.path} (${n} waiting in outbox). Next successful hos call sends it.`);
      return;
    }
    fail(explainHttpError(s, res));
  }
  const shown = entry.text.length > 80 ? entry.text.slice(0, 77) + '...' : entry.text;
  line(`Reported on ${found.path}: ${shown}${flushSuffix(flush.flushed, flush.dropped)}`);
}

async function cmdNeed(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  let boxRef = takeFlag(list, '--box');
  if (boxRef === '') fail('--box needs a box path, like --box voice/waveform');
  let text = list.join(' ').trim();
  if (!text) text = readStdin().trim();
  if (!text) fail('Usage: hos need "<what you need>" [--box <box path>] (or pipe the text on stdin).');
  if (boxRef === null) boxRef = undefined;
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const entry = { cmd: 'need', path: boxRef || null, text: text.slice(0, 500), who: s.agent, yes };
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    const n = queueEntry(entry);
    line(`Server unreachable; queued need${boxRef ? ` about ${boxRef}` : ''} (${n} waiting in outbox). Next successful hos call sends it.`);
    return;
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) {
    const n = queueEntry(entry);
    line(`Server unreachable; queued need${boxRef ? ` about ${boxRef}` : ''} (${n} waiting in outbox). Next successful hos call sends it.`);
    return;
  }
  if (flush.map) map = flush.map;
  let boxId = null;
  let boxPath = '';
  if (boxRef) {
    const found = resolveBox(map, boxRef, { yes });
    if (!found.box) fail(found.error);
    boxId = found.box.id;
    boxPath = found.path;
  }
  const res = await request('POST', '/api/op', { op: 'flag', id: boxId, who: s.agent, text: entry.text }, s);
  if (!res.ok) {
    if (res.offline) {
      const n = queueEntry(entry);
      line(`Server unreachable; queued need${boxPath ? ` about ${boxPath}` : ''} (${n} waiting in outbox). Next successful hos call sends it.`);
      return;
    }
    fail(explainHttpError(s, res));
  }
  const shown = entry.text.length > 80 ? entry.text.slice(0, 77) + '...' : entry.text;
  line(`Sent need${boxPath ? ` about ${boxPath}` : ''}: ${shown}${flushSuffix(flush.flushed, flush.dropped)}`);
}

async function cmdDone(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  const pathArg = list.find((a) => !a.startsWith('--'));
  if (!pathArg) fail('Usage: hos done <box path>');
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const snap = takeSnapshot();
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    fail(`Cannot mark ${pathArg} done: Server unreachable: done NOT made. ${unreachable(s)} Only hos done finishes a box, so it needs a live server.`);
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) fail(`Cannot mark ${pathArg} done: Server unreachable: done NOT made. ${unreachable(s)} Only hos done finishes a box, so it needs a live server.`);
  if (flush.map) map = flush.map;
  const found = resolveBox(map, pathArg, { yes });
  if (!found.box) fail(found.error);
  const res = await request('POST', '/api/op', { op: 'done', id: found.box.id, who: s.agent }, s);
  if (!res.ok) {
    if (res.offline) fail(`Cannot mark ${found.path} done: Server unreachable: done NOT made. ${unreachable(s)} Only hos done finishes a box, so it needs a live server.`);
    fail(explainHttpError(s, res));
  }
  await sendSnapshot(s, snap);
  line(`Marked ${found.path} done. It is free to improve again, and the team has a check-it item.${flushSuffix(flush.flushed, flush.dropped)}`);
}

async function cmdUpdate(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  const pctRaw = takeFlag(list, '--pct');
  let pct = null;
  if (pctRaw !== null) {
    const trimmed = String(pctRaw).trim();
    if (!/^-?\d+$/.test(trimmed)) fail(`--pct must be an integer from 0 to 100. Got "${pctRaw}".`);
    const n = Number(trimmed);
    if (!Number.isInteger(n) || n < 0 || n > 100) fail(`--pct must be an integer from 0 to 100. Got "${pctRaw}".`);
    pct = n;
  }
  const pathArg = list.shift();
  const usage = 'Usage: hos update <box path> [--pct <0-100>] "<line 1>" ["<line 2>"]';
  if (!pathArg || pathArg.startsWith('--') || !list.length) fail(usage);
  let l1 = String(list[0] || '').trim();
  let l2 = list.length > 1 ? list.slice(1).join(' ').trim() : '';
  if (!l1 && l2) { l1 = l2; l2 = ''; }
  if (!l1) fail('Missing update text. Give one line for what is done and an optional second line for what is next.');
  if (l1.length > 120 || l2.length > 120) fail(`Each update line must be 120 characters or fewer (got ${l1.length} and ${l2.length}).`);
  const lines = [l1, l2];
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const snap = takeSnapshot();
  const entry = { cmd: 'update', path: pathArg, lines, pct, who: s.agent, yes, ...SESSION_REF };
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    const n = queueEntry(snap ? { ...entry, snap } : entry);
    line(`Server unreachable; queued update for ${pathArg} (${n} waiting in outbox). Next successful hos call sends it.`);
    return;
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) {
    const n = queueEntry(snap ? { ...entry, snap } : entry);
    line(`Server unreachable; queued update for ${pathArg} (${n} waiting in outbox). Next successful hos call sends it.`);
    return;
  }
  if (flush.map) map = flush.map;
  const found = resolveBox(map, pathArg, { yes });
  if (!found.box) fail(found.error);
  const op = { op: 'update', id: found.box.id, who: s.agent, lines, ...SESSION_REF };
  if (pct !== null) op.pct = pct;
  const res = await request('POST', '/api/op', op, s);
  if (!res.ok) {
    if (res.offline) {
      const n = queueEntry(snap ? { ...entry, snap } : entry);
      line(`Server unreachable; queued update for ${found.path} (${n} waiting in outbox). Next successful hos call sends it.`);
      return;
    }
    fail(explainHttpError(s, res));
  }
  await sendSnapshot(s, snap);
  {
    const target = ((res.data && res.data.boxes) || []).find((b) => b.id === found.box.id);
    if (target && !target.owner) process.stderr.write(`Note: nobody has claimed ${found.path} yet. Run hos claim ${found.path} first so teammates see it as taken.\n`);
  }
  const shown = lines.filter(Boolean).map((t) => (t.length > 60 ? t.slice(0, 57) + '...' : t)).join(' / ');
  line(`Updated ${found.path}${pct !== null ? ` (${pct}%)` : ''}: ${shown}${flushSuffix(flush.flushed, flush.dropped)}`);
}

async function cmdPing(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  let boxRef = takeFlag(list, '--box');
  if (boxRef === '') fail('--box needs a box path, like --box voice/waveform');
  if (boxRef === null) boxRef = undefined;
  const toRaw = list.shift();
  if (!toRaw || toRaw.startsWith('--')) fail('Usage: hos ping <person> "<message>" [--box <box path>]');
  let text = list.join(' ').trim();
  if (!text) text = readStdin().trim();
  if (!text) fail('Missing ping message. Run: hos ping <person> "<message>" (or pipe the text on stdin).');
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const entry = { cmd: 'ping', to: toRaw.trim(), from: s.who, who: s.agent, path: boxRef || null, text: text.slice(0, 500), yes };
  const queue = () => {
    const n = queueEntry(entry);
    line(`Server unreachable; queued ping for ${entry.to} (${n} waiting in outbox). Next successful hos call sends it.`);
  };
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    queue();
    return;
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) { queue(); return; }
  if (flush.map) map = flush.map;
  let boxId = null;
  let boxPath = '';
  if (boxRef) {
    const found = resolveBox(map, boxRef, { yes });
    if (!found.box) fail(found.error);
    boxId = found.box.id;
    boxPath = found.path;
  }
  const peopleRes = await request('GET', '/api/people', undefined, s);
  if (!peopleRes.ok) {
    if (peopleRes.offline) { queue(); return; }
    fail(explainHttpError(s, peopleRes));
  }
  const people = Array.isArray(peopleRes.data && peopleRes.data.people) ? peopleRes.data.people : [];
  const names = people.map((p) => p && p.name).filter((n) => typeof n === 'string' && n.trim());
  const match = names.find((n) => n.toLowerCase() === entry.to.toLowerCase());
  if (!match) {
    if (names.length) fail(`No one named ${entry.to}. Known people: ${names.join(', ')}. Pick one of those and run hos ping again.`);
    fail(`No one named ${entry.to}. No people are known yet; ask them to open the team link once, then try again.`);
  }
  const op = { op: 'ping', to: match, from: s.who, text: entry.text };
  if (boxId) op.id = boxId;
  const res = await request('POST', '/api/op', op, s);
  if (!res.ok) {
    if (res.offline) { queue(); return; }
    fail(explainHttpError(s, res));
  }
  const shown = entry.text.length > 80 ? entry.text.slice(0, 77) + '...' : entry.text;
  line(`Pinged ${match}${boxPath ? ` about ${boxPath}` : ''}: ${shown}${flushSuffix(flush.flushed, flush.dropped)}`);
}

async function cmdPingDone(args) {
  const list = args.slice();
  takeBoolFlag(list, '--yes');
  const id = list.find((a) => !a.startsWith('--'));
  if (!id) fail('Usage: hos pingdone <ping id>');
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    fail(`Cannot clear ping ${id}: Server unreachable: pingdone NOT sent. ${unreachable(s)}`);
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) fail(`Cannot clear ping ${id}: Server unreachable: pingdone NOT sent. ${unreachable(s)}`);
  if (flush.map) map = flush.map;
  const res = await request('POST', '/api/op', { op: 'pingdone', id, who: s.agent }, s);
  if (!res.ok) {
    if (res.offline) fail(`Cannot clear ping ${id}: Server unreachable: pingdone NOT sent. ${unreachable(s)}`);
    fail(explainHttpError(s, res));
  }
  line(`Cleared ping ${id}.${flushSuffix(flush.flushed, flush.dropped)}`);
}

async function cmdRelease(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  const pathArg = list.find((a) => !a.startsWith('--'));
  if (!pathArg) fail('Usage: hos release <box path>');
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    fail(`Cannot release ${pathArg}: Server unreachable: release NOT made. ${unreachable(s)} Release needs a live server so the box is freed for the team.`);
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) fail(`Cannot release ${pathArg}: Server unreachable: release NOT made. ${unreachable(s)} Release needs a live server so the box is freed for the team.`);
  if (flush.map) map = flush.map;
  const found = resolveBox(map, pathArg, { yes });
  if (!found.box) fail(found.error);
  const res = await request('POST', '/api/op', { op: 'release', id: found.box.id, who: s.agent }, s);
  if (!res.ok) {
    if (res.offline) fail(`Cannot release ${found.path}: Server unreachable: release NOT made. ${unreachable(s)} Release needs a live server.`);
    fail(explainHttpError(s, res));
  }
  line(`Released ${found.path}.${flushSuffix(flush.flushed, flush.dropped)}`);
}

async function cmdAlias(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  if (list.length < 2) fail('Usage: hos alias <alias> <box path>');
  const alias = list[0].trim();
  const pathArg = list[1];
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(alias) || alias.length > 40) {
    fail(`Alias "${alias}" must be a lowercase slug: letters, numbers and dashes, max 40 characters (like voice-wave).`);
  }
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    fail(`Cannot set alias ${alias}: Server unreachable: alias NOT set. ${unreachable(s)} Alias needs a live server to check it is unique.`);
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) fail(`Cannot set alias ${alias}: Server unreachable: alias NOT set. ${unreachable(s)} Alias needs a live server.`);
  if (flush.map) map = flush.map;
  const found = resolveBox(map, pathArg, { yes });
  if (!found.box) fail(found.error);
  const other = pathsFor(map).find((x) => x.box.id !== found.box.id && typeof x.box.alias === 'string' && x.box.alias === alias);
  if (other) fail(`Alias ${alias} is already used by ${other.path}. Pick another alias.`);
  const res = await request('POST', '/api/op', { op: 'alias', id: found.box.id, alias, who: s.agent }, s);
  if (!res.ok) {
    if (res.offline) fail(`Cannot set alias ${alias}: Server unreachable: alias NOT set. ${unreachable(s)} Alias needs a live server.`);
    fail(explainHttpError(s, res));
  }
  line(`Alias ${alias} now points to ${found.path}.${flushSuffix(flush.flushed, flush.dropped)}`);
}

function gitRun(args) {
  try {
    const out = execFileSync('git', args, { cwd: process.cwd(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true, out: String(out || '').trim() };
  } catch (e) {
    let err = '';
    if (e && e.stderr) err = String(e.stderr).trim();
    if (!err && e && e.message) err = String(e.message);
    return { ok: false, out: '', err: err || 'git failed' };
  }
}

async function cmdHandoff(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  const doneFlag = takeFlag(list, '--done');
  const nextFlag = takeFlag(list, '--next');
  const gotchasFlag = takeFlag(list, '--gotchas');
  const usage = 'Usage: hos handoff <box path> "<note>" [--done "..."] [--next "..."] [--gotchas "..."]';
  const pathArg = list.shift();
  if (!pathArg || pathArg.startsWith('--')) fail(usage);
  const plain = list.join(' ').trim();
  const note = {
    done: [doneFlag, plain].filter((x) => x && x.trim()).map((x) => x.trim()).join(' ').slice(0, 500),
    next: String(nextFlag || '').trim().slice(0, 500),
    gotchas: String(gotchasFlag || '').trim().slice(0, 500),
  };
  if (!note.done && !note.next && !note.gotchas) fail(`Missing handoff note. Give a note, or --done, --next and --gotchas. ${usage}`);

  // hos-command: refuse handoff unless the work is committed and pushed (never commit for the agent).
  const branchRes = gitRun(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (!branchRes.ok) fail(`Cannot hand off ${pathArg}: this folder is not a git repository. Commit and push first, then run this again from your project.`);
  const branch = branchRes.out;
  const statusRes = gitRun(['status', '--porcelain']);
  if (!statusRes.ok) fail(`Cannot hand off ${pathArg}: could not read git status (${statusRes.err}). Commit and push first, then run this again.`);
  if (statusRes.out) fail(`Cannot hand off ${pathArg}: you have uncommitted changes. Commit and push first, then run this again.`);
  const upRes = gitRun(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  if (!upRes.ok || !upRes.out) fail(`Cannot hand off ${pathArg}: branch ${branch} has no upstream. Commit and push first, then run this again (for example: git push -u origin ${branch}).`);
  const unpushedRes = gitRun(['log', `${upRes.out}..HEAD`, '--oneline']);
  if (!unpushedRes.ok) fail(`Cannot hand off ${pathArg}: could not check unpushed commits (${unpushedRes.err}). Commit and push first, then run this again.`);
  if (unpushedRes.out) {
    const n = unpushedRes.out.split(/\r?\n/).filter(Boolean).length;
    fail(`Cannot hand off ${pathArg}: ${n} unpushed commit${n === 1 ? '' : 's'} on ${branch}. Commit and push first, then run this again.`);
  }
  const headRes = gitRun(['rev-parse', 'HEAD']);
  if (!headRes.ok || !headRes.out) fail(`Cannot hand off ${pathArg}: could not read the last commit. Commit and push first, then run this again.`);
  const commit = headRes.out;

  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    fail(`Cannot hand off ${pathArg}: Server unreachable: handoff NOT made. ${unreachable(s)} Handoff needs a live server and does not queue.`);
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) fail(`Cannot hand off ${pathArg}: Server unreachable: handoff NOT made. ${unreachable(s)} Handoff needs a live server and does not queue.`);
  if (flush.map) map = flush.map;
  const found = resolveBox(map, pathArg, { yes });
  if (!found.box) fail(found.error);
  const res = await request('POST', '/api/op', { op: 'handoff', id: found.box.id, who: s.agent, note, branch, commit }, s);
  if (!res.ok) {
    if (res.offline) fail(`Cannot hand off ${found.path}: Server unreachable: handoff NOT made. ${unreachable(s)} Handoff needs a live server and does not queue.`);
    fail(explainHttpError(s, res));
  }
  line(`Handed off ${found.path}: branch ${branch}, commit ${commit.slice(0, 7)}.${flushSuffix(flush.flushed, flush.dropped)}`);
}

async function cmdMapImport(args) {
  const file = args.find((a) => !a.startsWith('--'));
  if (!file) fail('Usage: hos map-import <file>');
  let raw;
  try { raw = fs.readFileSync(path.resolve(process.cwd(), file), 'utf8'); } catch (e) {
    fail(`Cannot read ${file}: ${e.message}. Check the file path and try again.`);
  }
  let draft;
  try { draft = JSON.parse(raw); } catch (e) {
    fail(`${file} is not valid JSON: ${e.message}. Fix the file and run hos map-import again.`);
  }
  let boxes, links;
  if (Array.isArray(draft)) { boxes = draft; links = []; }
  else if (draft && typeof draft === 'object') {
    if (!Array.isArray(draft.boxes)) fail(`Draft must have a "boxes" array. Add "boxes": [...] to ${file} and try again.`);
    boxes = draft.boxes;
    links = Array.isArray(draft.links) ? draft.links : [];
  } else fail(`Draft must be a JSON object with "boxes" and "links". Fix ${file} and try again.`);

  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (got.offline) fail(`Cannot reach HackathonOS at ${s.url}. map-import needs a live server; start it or run hos init <team link>.`);
    fail(explainHttpError(s, got));
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) fail(`Cannot reach HackathonOS at ${s.url}. map-import needs a live server.`);
  if (flush.map) map = flush.map;

  const beforeIds = new Set((Array.isArray(map.boxes) ? map.boxes : []).map((b) => b.id));
  const opRes = await request('POST', '/api/op', { op: 'import', who: s.agent, boxes, links }, s);
  if (!opRes.ok) {
    if (opRes.offline) fail(`Cannot reach HackathonOS at ${s.url}. map-import needs a live server.`);
    fail(explainHttpError(s, opRes));
  }
  const afterMap = opRes.data || {};
  const added = (Array.isArray(afterMap.boxes) ? afterMap.boxes : []).filter((b) => !beforeIds.has(b.id)).length;
  const notes = Array.isArray(afterMap.notes) ? afterMap.notes.map(String) : [];
  let summary = `Added ${added} box${added === 1 ? '' : 'es'}`;
  if (notes.length) summary += `, repaired ${notes.length}: ${notes.join(', ')}`;
  line(summary + '.' + flushSuffix(flush.flushed, flush.dropped));
}

function cmdRules(args) {
  const script = path.join(__dirname, 'rules.js');
  if (!fs.existsSync(script)) fail('The rules compiler is not installed here. Run the installer again to get tools/rules.js.');
  // In a teammate's clone there is no local map file: use the saved team link unless a source was named.
  const named = args.some((a) => a === '--map' || a === '--url' || a === '--key' || a.startsWith('--map=') || a.startsWith('--url='));
  const extra = [];
  if (!named) {
    const saved = settings();
    if (saved.url) extra.push('--url', saved.url, '--key', saved.key || '1');
  }
  const res = spawnSync(process.execPath, [script, ...args, ...extra], { stdio: 'inherit' });
  process.exit(res.status === null ? 1 : res.status);
}

function repoRelativePath(file) {
  let raw = String(file ?? '').trim().split('\\').join('/');
  if (!raw) return '';
  let root = process.cwd();
  const top = gitRun(['rev-parse', '--show-toplevel']);
  if (top.ok && top.out) root = path.resolve(top.out);
  const absolute = /^[A-Za-z]:\//.test(raw) || raw.startsWith('/');
  // Relative paths are relative to where the person is standing, like git and protected-check.
  const full = absolute ? path.resolve(raw) : path.resolve(process.cwd(), raw);
  return path.relative(root, full).split(path.sep).join('/');
}

async function cmdFiles(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  const clear = takeBoolFlag(list, '--clear');
  const usage = 'Usage: hos files <box path> [<globs...>] [--clear]';
  const pathArg = list.shift();
  if (!pathArg || pathArg.startsWith('--')) fail(usage);
  const globs = list;
  if (clear && globs.length) fail(`Give either globs or --clear, not both. ${usage}`);
  const writing = clear || globs.length > 0;
  const checked = globs.length ? ownership.cleanFiles(globs) : { files: [] };
  if (checked.error) fail(checked.error);
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    if (!writing) fail(`Cannot read files for ${pathArg}: Server unreachable. ${unreachable(s)}`);
    fail(`Cannot change files for ${pathArg}: Server unreachable: files NOT changed. ${unreachable(s)}`);
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) {
    if (!writing) fail(`Cannot read files for ${pathArg}: Server unreachable. ${unreachable(s)}`);
    fail(`Cannot change files for ${pathArg}: Server unreachable: files NOT changed. ${unreachable(s)}`);
  }
  if (flush.map) map = flush.map;
  const found = resolveBox(map, pathArg, { yes });
  if (!found.box) fail(found.error);
  if (!writing) {
    const current = Array.isArray(found.box.files) ? found.box.files : [];
    if (!current.length) line(`No extra files for ${found.path}. It owns everything under ${found.path}/.`);
    else {
      line(`Extra files for ${found.path}:`);
      for (const pattern of current) line(`  ${pattern}`);
    }
    return;
  }
  const files = clear ? [] : checked.files;
  const res = await request('POST', '/api/op', { op: 'files', id: found.box.id, files, who: s.agent }, s);
  if (!res.ok) {
    if (res.offline) fail(`Cannot change files for ${found.path}: Server unreachable: files NOT changed. ${unreachable(s)}`);
    fail(explainHttpError(s, res));
  }
  const extra = flushSuffix(flush.flushed, flush.dropped);
  if (!files.length) line(`Cleared extra files for ${found.path}. It owns only its folder.${extra}`);
  else line(`${found.path} now also owns: ${files.join(', ')}.${extra}`);
}

async function cmdWhere(args) {
  const list = args.slice();
  const usage = 'Usage: hos where <file>';
  if (!list.length) fail(usage);
  const fileArg = list[0];
  if (fileArg.startsWith('--')) fail(usage);
  const rel = repoRelativePath(fileArg);
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    fail(`Cannot look up ${fileArg}: Server unreachable. ${unreachable(s)}`);
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) fail(`Cannot look up ${fileArg}: Server unreachable. ${unreachable(s)}`);
  if (flush.map) map = flush.map;
  const owner = ownership.ownerOf(map, rel);
  if (owner.tied.length > 1) {
    const paths = owner.tied.map((t) => t.path);
    if (new Set(paths).size === 1) {
      line(`Tie: ${paths.length} boxes share the folder ${paths[0]} (${owner.tied.map((t) => t.box).join(', ')}) and all own ${rel}.`);
    } else {
      line(`Tie: ${owner.tied.map((t) => `${t.path} (${t.box})`).join(' and ')} all own ${rel}.`);
    }
    return;
  }
  if (owner.path) {
    line(owner.path);
    return;
  }
  const shown = rel && !rel.startsWith('..') ? rel : fileArg;
  line(`Nobody owns ${shown}.`);
}

// ---- never-lock-list: pattern list commands (lists, never-lock, protect, protected-check) ----
function printLists(lists) {
  for (const [name, patterns] of [['never-lock', lists.neverLock], ['protected', lists.protected]]) {
    line(`${name} (${patterns.length}):`);
    if (!patterns.length) line('  (empty)');
    for (const p of patterns) line(`  ${p}`);
  }
}

async function cmdLists(args) {
  if (args.some((a) => a === '--help' || a === '-h')) { line('Usage: hos lists'); return; }
  if (args.length) fail('Usage: hos lists');
  const s = settings();
  requireUrl(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (got.offline) {
      process.stderr.write(`Server unreachable; showing the built-in default lists. ${unreachable(s)}\n`);
      printLists(listsTool.effectiveLists({}));
      return;
    }
    fail(explainHttpError(s, got));
  }
  printLists(listsTool.effectiveLists(got.data || {}));
}

async function cmdListEdit(args, which) {
  const name = which === 'protected' ? 'protected' : 'never-lock';
  const verb = which === 'protected' ? 'protect' : 'never-lock';
  const usage = `Usage: hos ${verb} add|rm <pattern>`;
  if (args.some((a) => a === '--help' || a === '-h')) { line(usage); return; }
  if (args.length !== 2 || !['add', 'rm'].includes(args[0])) fail(usage);
  const action = args[0];
  const pattern = String(args[1]).trim();
  if (!pattern) fail(`Pattern cannot be empty. ${usage}`);
  if (pattern.length > listsTool.MAX_LENGTH) fail(`Pattern is too long (max ${listsTool.MAX_LENGTH} characters). ${usage}`);
  const prep = action === 'add' ? 'to' : 'from';
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (got.offline) {
      fail(`Cannot ${action} "${pattern}" ${prep} ${name}: Server unreachable, so the list was NOT changed. ${unreachable(s)} List edits need a live server and are never queued.`);
    }
    fail(explainHttpError(s, got));
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) {
    fail(`Cannot ${action} "${pattern}" ${prep} ${name}: Server unreachable, so the list was NOT changed. ${unreachable(s)} List edits need a live server and are never queued.`);
  }
  if (flush.map) map = flush.map;
  const lists = listsTool.effectiveLists(map);
  const current = which === 'protected' ? lists.protected : lists.neverLock;
  if (action === 'add' && current.includes(pattern)) {
    line(`"${pattern}" is already on ${name}.${flushSuffix(flush.flushed, flush.dropped)}`);
    return;
  }
  if (action === 'rm' && !current.includes(pattern)) {
    line(`"${pattern}" is not on ${name}.${flushSuffix(flush.flushed, flush.dropped)}`);
    return;
  }
  const next = action === 'add' ? [...current, pattern] : current.filter((p) => p !== pattern);
  const op = { op: 'lists', who: s.agent };
  op[which] = next;
  const res = await request('POST', '/api/op', op, s);
  if (!res.ok) {
    if (res.offline) {
      fail(`Cannot ${action} "${pattern}" ${prep} ${name}: Server unreachable, so the list was NOT changed. ${unreachable(s)} List edits need a live server and are never queued.`);
    }
    fail(explainHttpError(s, res));
  }
  const count = next.length;
  const done = action === 'add' ? `Added "${pattern}" to ${name}.` : `Removed "${pattern}" from ${name}.`;
  line(`${done} ${name} has ${count} pattern${count === 1 ? '' : 's'}.${flushSuffix(flush.flushed, flush.dropped)}`);
}

function gitRaw(args, cwd) {
  try {
    const out = execFileSync('git', args, {
      cwd: cwd || process.cwd(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 16 * 1024 * 1024,
    });
    return { ok: true, out: String(out || '') };
  } catch (e) {
    let err = '';
    if (e && e.stderr) err = String(e.stderr).trim();
    if (!err && e && e.message) err = e.message;
    return { ok: false, out: '', err: err || 'git failed' };
  }
}

const splitZ = (out) => String(out || '').split('\0').filter((s) => s.length > 0);

function collectChangedFiles() {
  const rootRes = gitRaw(['rev-parse', '--show-toplevel']);
  if (!rootRes.ok || !rootRes.out.trim()) return { ok: false, err: rootRes.err || 'not a git repository' };
  const root = rootRes.out.trim();
  const untracked = () => {
    const r = gitRaw(['ls-files', '--others', '--exclude-standard', '-z'], root);
    return r.ok ? splitZ(r.out) : [];
  };
  const diffFrom = (ref) => {
    const r = gitRaw(['diff', '--name-only', '--no-renames', '-z', ref], root);
    if (!r.ok) return null;
    return [...new Set([...splitZ(r.out), ...untracked()])];
  };
  if (gitRaw(['rev-parse', '--verify', '--quiet', 'origin/main^{commit}'], root).ok) {
    // Compare from where this branch left main, so changes that only landed on main do not count as ours.
    const mb = gitRaw(['merge-base', 'origin/main', 'HEAD'], root);
    const files = diffFrom(mb.ok && mb.out.trim() ? mb.out.trim() : 'origin/main');
    if (files) return { ok: true, files };
  } else if (gitRaw(['rev-parse', '--verify', '--quiet', 'HEAD~1^{commit}'], root).ok) {
    const files = diffFrom('HEAD~1');
    if (files) return { ok: true, files };
  }
  const st = gitRaw(['status', '--porcelain', '-z', '--untracked-files=all'], root);
  if (!st.ok) return { ok: false, err: st.err || 'git status failed' };
  const entries = splitZ(st.out);
  const files = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.length < 4) continue;
    const code = entry.slice(0, 2);
    files.push(entry.slice(3));
    if (code.includes('R') || code.includes('C')) { i += 1; if (entries[i]) files.push(entries[i]); }
  }
  return { ok: true, files: [...new Set(files)] };
}

function toRepoPath(file, root) {
  let f = String(file || '').trim().replace(/\\/g, '/');
  if (!f) return '';
  if (root) {
    const rootNorm = root.replace(/\\/g, '/').replace(/\/+$/, '');
    const rel = path.relative(path.resolve(root), path.resolve(process.cwd(), file)).replace(/\\/g, '/');
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) f = rel;
    else if (f.startsWith(rootNorm + '/')) f = f.slice(rootNorm.length + 1);
  }
  return f.replace(/^\.\//, '').replace(/^\/+/, '');
}

async function cmdProtectedCheck(args) {
  if (args.some((a) => a === '--help' || a === '-h')) {
    line('Usage: hos protected-check [files...]    (no files: files changed against origin/main, then HEAD~1, then the working tree)');
    return;
  }
  const s = settings();
  let lists = null;
  if (!s.url) {
    process.stderr.write('No server URL set (run hos init <team link>). Using built-in default lists.\n');
  } else {
    const got = await request('GET', '/api/map', undefined, s);
    if (got.ok && got.data) {
      lists = listsTool.effectiveLists(got.data);
    } else if (got.offline) {
      process.stderr.write(`Server unreachable; using built-in default lists. ${unreachable(s)}\n`);
    } else {
      process.stderr.write(`${explainHttpError(s, got)} Using built-in default lists.\n`);
    }
  }
  if (!lists) lists = listsTool.effectiveLists({});
  const rootRes = gitRaw(['rev-parse', '--show-toplevel']);
  const root = rootRes.ok && rootRes.out.trim() ? rootRes.out.trim() : '';
  let files;
  if (args.length) {
    files = [...new Set(args.map((f) => toRepoPath(f, root)).filter(Boolean))];
    if (!files.length) fail('Usage: hos protected-check [files...]');
  } else {
    const changed = collectChangedFiles();
    if (!changed.ok) {
      line(`Could not list changed files (${changed.err}). Pass file paths to check, like: hos protected-check src/app.tsx`);
      return;
    }
    files = changed.files;
    if (!files.length) {
      line('No changed files to check.');
      return;
    }
  }
  for (const file of files) {
    const verdict = listsTool.classify(lists, file);
    if (verdict.kind === 'protected') {
      const both = verdict.alsoNeverLock ? `; also matches never-lock "${verdict.alsoNeverLock}"` : '';
      line(`${file}: protected (matches "${verdict.pattern}"${both})`);
    } else if (verdict.kind === 'never-lock') {
      line(`${file}: never-lock (matches "${verdict.pattern}")`);
    } else {
      line(`${file}: ordinary`);
    }
  }
}

async function cmdBehaviorShow(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  if (list.some((a) => a === '--help' || a === '-h')) { line('Usage: hos behavior-show <name>'); return; }
  const nameArg = list.find((a) => !a.startsWith('--'));
  if (!nameArg) fail('Usage: hos behavior-show <name>');
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const show = async (name) => request('GET', `/api/behaviors/${encodeURIComponent(name)}`, undefined, s);
  let res = await show(nameArg.trim());
  if (!res.ok) {
    if (res.offline) fail(`Cannot read behavior ${nameArg}: Server unreachable. ${unreachable(s)}`);
    if (res.status === 404 || res.status === 400) {
      const listed = await request('GET', '/api/behaviors', undefined, s);
      if (listed.ok) {
        const names = (Array.isArray(listed.data && listed.data.behaviors) ? listed.data.behaviors : [])
          .map((b) => b && b.name).filter((n) => typeof n === 'string' && n);
        const near = nearBehaviorNames(names, nameArg);
        if (yes && near.length === 1) {
          res = await show(near[0]);
          if (!res.ok) {
            if (res.offline) fail(`Cannot read behavior ${nameArg}: Server unreachable. ${unreachable(s)}`);
            fail(explainHttpError(s, res));
          }
        } else if (near.length) {
          fail(`No behavior named ${nameArg}. Did you mean: ${near.join(', ')}?`);
        } else if (res.status === 400) {
          fail(res.error || behaviorNameProblem(nameArg) || `Bad behavior name ${nameArg}.`);
        } else if (names.length) {
          fail(`No behavior named ${nameArg}. Known behaviors: ${names.join(', ')}.`);
        } else {
          fail(`No behavior named ${nameArg}. No behaviors are saved yet.`);
        }
      } else if (listed.offline) {
        fail(`Cannot read behavior ${nameArg}: Server unreachable. ${unreachable(s)}`);
      } else {
        fail(res.status === 400 ? (res.error || behaviorNameProblem(nameArg)) : explainHttpError(s, res));
      }
    } else {
      fail(explainHttpError(s, res));
    }
  }
  const data = res.data || {};
  const raw = typeof data.raw === 'string' ? data.raw : (typeof data.text === 'string' ? data.text : '');
  process.stdout.write(raw.endsWith('\n') ? raw : raw + '\n');
}

async function cmdBehaviorSave(args) {
  const list = args.slice();
  takeBoolFlag(list, '--yes');
  if (list.some((a) => a === '--help' || a === '-h')) { line('Usage: hos behavior-save <name> <file>   (use - to read from stdin)'); return; }
  const nameArg = list.shift();
  const fileArg = list.shift();
  const usage = 'Usage: hos behavior-save <name> <file>   (use - to read from stdin)';
  if (!nameArg || nameArg.startsWith('--') || !fileArg || fileArg.startsWith('--') || list.length) fail(usage);
  const name = nameArg.trim();
  const problem = behaviorNameProblem(name);
  if (problem) fail(problem);
  let markdown;
  if (fileArg === '-') markdown = readStdin();
  else {
    try {
      markdown = fs.readFileSync(path.resolve(process.cwd(), fileArg), 'utf8');
    } catch (e) {
      fail(`Cannot read ${fileArg}: ${e.message}. Check the file path and try again.`);
    }
  }
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    fail(`Cannot save behavior ${name}: Server unreachable: behavior NOT saved. ${unreachable(s)} behavior-save needs a live server and does not queue.`);
  }
  const flush = await flushOutbox(s, got.data || {});
  if (flush.offline) {
    fail(`Cannot save behavior ${name}: Server unreachable: behavior NOT saved. ${unreachable(s)} behavior-save needs a live server and does not queue.`);
  }
  const res = await requestText('PUT', `/api/behaviors/${encodeURIComponent(name)}`, markdown, s);
  if (!res.ok) {
    if (res.offline) fail(`Cannot save behavior ${name}: Server unreachable: behavior NOT saved. ${unreachable(s)} behavior-save needs a live server and does not queue.`);
    fail(explainHttpError(s, res));
  }
  const saved = res.data || {};
  const conflicts = (Array.isArray(saved.conflicts) ? saved.conflicts : [])
    .filter((c) => c && (c.a === name || c.b === name));
  let extra = flushSuffix(flush.flushed, flush.dropped);
  if (conflicts.length) {
    const others = [...new Set(conflicts.map((c) => (c.a === name ? c.b : c.a)))].sort();
    extra += ` Conflict with ${others.join(', ')}: raised a needs-you item naming both files.`;
  }
  line(`Saved behavior ${name}.${extra}`);
}

// ---- command-center: watch this laptop's agent logs ---------------------------
// One watcher per project and server on a laptop. The lock is a pipe (a socket file elsewhere), which the
// system frees when the watcher dies, so a crash never leaves it stuck.
// `hos watch` starts a detached copy of itself and returns: harnesses time out
// long-running background commands.
function watchAddress(url, repo) {
  const fold = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
  const tag = crypto.createHash('sha1').update([fold(HOME), url, fold(repo)].join('\n')).digest('hex').slice(0, 12);
  return process.platform === 'win32' ? `\\\\.\\pipe\\hos-watch-${tag}` : path.join(os.tmpdir(), `hos-watch-${tag}.sock`);
}

function watcherRunning(address) {
  return new Promise((resolve) => {
    const probe = net.connect(address, () => { probe.destroy(); resolve(true); });
    probe.on('error', () => resolve(false));
  });
}

function watchLock(address, retry = true) {
  return new Promise((resolve) => {
    const server = net.createServer((c) => c.end());
    server.once('error', (e) => {
      if (e.code !== 'EADDRINUSE' || process.platform === 'win32' || !retry) return resolve(null);
      // A socket file can outlive its owner; take it over only when nobody answers.
      const probe = net.connect(address, () => { probe.destroy(); resolve(null); });
      probe.on('error', () => {
        try { fs.unlinkSync(address); } catch {}
        resolve(watchLock(address, false));
      });
    });
    server.listen(address, () => resolve(server));
  });
}

async function cmdWatch(args) {
  const list = args.slice();
  const once = takeBoolFlag(list, '--once');
  const detached = takeBoolFlag(list, '--run'); // the background copy started below
  if (list.length) fail('Usage: hos watch [--once]');
  if (!sessionReader) fail('The session reader is not installed here. Run the installer again to get tools/sessions.js.');
  requireUrl(settings());
  const roots = sessionReader.repoRoots(process.cwd());
  if (!roots.length) fail('Run hos watch from inside your project (a git repository).');
  const repo = roots[0];
  const url = settings().url; // this watcher only ever reports to this server
  const address = watchAddress(url, repo);
  if (!once && !detached) {
    if (await watcherRunning(address)) return; // this project is already watched
    // Say a wrong key here: the background copy has nowhere to print.
    const s = settings();
    const check = await request('GET', '/api/me', undefined, s);
    if (!check.ok && check.status === 401) fail(explainHttpError(s, check));
    const child = spawn(process.execPath, [__filename, 'watch', '--run'], { detached: true, stdio: 'ignore', windowsHide: true });
    child.unref();
    for (let i = 0; i < 50 && !(await watcherRunning(address)); i++) await new Promise((resolve) => setTimeout(resolve, 100));
    if (!(await watcherRunning(address))) fail('The watcher did not start. Run hos watch --once to see why.');
    line(`Watching agent sessions for ${repo} in the background (process ${child.pid}). Only times, branch, model and token counts are sent.`);
    return;
  }
  if (detached) {
    if (!(await watchLock(address))) return;
    // Do not hold a worktree open (Windows cannot delete a process's folder).
    try { process.chdir(os.homedir()); } catch {}
  }
  const collect = sessionReader.createReader({ home: HOME });
  const tick = async () => {
    const s = settings(); // re-read, so a changed key or name is picked up
    if (s.url !== url) return { ok: true, count: 0 };
    const found = collect(repo);
    if (!found.length) return { ok: true, count: 0 };
    const body = { now: new Date().toISOString(), laptop: os.hostname(), sessions: found };
    const res = await request('POST', '/api/sessions', body, s);
    return { ...res, count: found.length, s };
  };
  if (once) {
    const res = await tick();
    if (!res.ok) fail(res.offline ? unreachable(res.s) : explainHttpError(res.s, res));
    line(`Sent ${res.count} session summar${res.count === 1 ? 'y' : 'ies'}.`);
    return;
  }
  // Ends when the project or this script is gone, or `hos init` points the laptop
  // at another server: this project's sessions must not follow it there.
  // (An empty URL is a config file caught mid-write, not a new team.)
  const moved = () => { const next = settings().url; return !!next && next !== url; };
  while (fs.existsSync(repo) && fs.existsSync(__filename) && !moved()) {
    // An unreachable server is normal: try again next round.
    try { await tick(); } catch { /* never let one bad read stop the watcher */ }
    await new Promise((resolve) => setTimeout(resolve, WATCH_MS));
  }
  process.exit(0); // the lock would otherwise keep the process alive
}

// ---- north-star: goals, boxes, rubric and bounties ----------------------------
function takeAllFlags(args, name) {
  const out = [];
  for (;;) {
    const value = takeFlag(args, name);
    if (value === null) break;
    out.push(value);
  }
  return out;
}

function splitRefs(values) {
  const out = [];
  for (const value of values) {
    for (const part of String(value ?? '').split(',')) {
      const ref = part.trim();
      if (ref) out.push(ref);
    }
  }
  return out;
}

function parsePair(raw, flag) {
  const value = String(raw ?? '');
  const at = value.indexOf(':');
  if (at < 0) return { error: `${flag} must look like "box: text" (got "${value}").` };
  const ref = value.slice(0, at).trim();
  const text = value.slice(at + 1).trim();
  if (!ref) return { error: `${flag} must look like "box: text" (got "${value}").` };
  return { ref, text };
}

function formatAge(at, now = Date.now()) {
  const ms = now - Date.parse(at);
  if (!Number.isFinite(ms)) return 'age unknown';
  const sec = Math.max(0, Math.floor(ms / 1000));
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

async function goalsRequest(s, action) {
  const res = await request('GET', '/api/goals', undefined, s);
  if (!res.ok) {
    if (res.offline) fail(`${action}: Server unreachable. ${unreachable(s)}`);
    fail(explainHttpError(s, res));
  }
  return res.data || { goals: [], rubric: [], bounties: [], problems: [] };
}

async function goalsWrite(s, op, action) {
  const res = await request('POST', '/api/goals', op, s);
  if (!res.ok) {
    if (res.offline) {
      fail(`${action}: Server unreachable: goals NOT changed. ${unreachable(s)} Goal changes need a live server and are never queued.`);
    }
    fail(explainHttpError(s, res));
  }
  return res.data || {};
}

async function liveMap(s, action) {
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    fail(`${action}: Server unreachable. ${unreachable(s)}`);
  }
  const map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) fail(`${action}: Server unreachable. ${unreachable(s)}`);
  return flush.map || map;
}

function printTouch(goal, boxById, indent) {
  const touch = goal.touch;
  if (!touch) return;
  const rows = [];
  for (const id of Array.isArray(touch.direct) ? touch.direct : []) {
    const box = boxById.get(id);
    if (box) rows.push({ kind: 'direct', id, title: box.title || id });
  }
  for (const id of Array.isArray(touch.ripple) ? touch.ripple : []) {
    const box = boxById.get(id);
    if (box) rows.push({ kind: 'ripple', id, title: box.title || id });
  }
  if (!rows.length) {
    line(`${indent}touch: (no boxes left)`);
    return;
  }
  line(`${indent}touch:`);
  for (const row of rows) {
    const reason = touch.why && typeof touch.why[row.id] === 'string' && touch.why[row.id] ? ` — ${touch.why[row.id]}` : '';
    const age = touch.at ? ` — ${formatAge(touch.at)}` : '';
    line(`${indent}  ${row.kind}  ${row.title} (${row.id})${reason}${age}`);
  }
}

function printGoalTree(goal, boxById, indent) {
  line(`${indent}${goal.id}  ${goal.title}`);
  printTouch(goal, boxById, indent + '  ');
  for (const child of Array.isArray(goal.children) ? goal.children : []) {
    printGoalTree(child, boxById, indent + '  ');
  }
}

async function cmdGoals(args) {
  if (args.some((a) => a === '--help' || a === '-h')) { line('Usage: hos goals'); return; }
  if (args.length) fail('Usage: hos goals');
  const s = settings();
  requireUrl(s);
  const [goalsRes, mapRes] = await Promise.all([
    request('GET', '/api/goals', undefined, s),
    request('GET', '/api/map', undefined, s),
  ]);
  if (!goalsRes.ok) {
    if (goalsRes.offline) fail(`Cannot read goals: Server unreachable. ${unreachable(s)}`);
    fail(explainHttpError(s, goalsRes));
  }
  if (!mapRes.ok) {
    if (mapRes.offline) fail(`Cannot read goals: Server unreachable. ${unreachable(s)}`);
    fail(explainHttpError(s, mapRes));
  }
  const data = goalsRes.data || {};
  const boxes = Array.isArray(mapRes.data && mapRes.data.boxes) ? mapRes.data.boxes : [];
  const boxById = new Map(boxes.map((b) => [b.id, b]));
  const goals = Array.isArray(data.goals) ? data.goals : [];
  const rubric = Array.isArray(data.rubric) ? data.rubric : [];
  const bounties = Array.isArray(data.bounties) ? data.bounties : [];
  const problems = Array.isArray(data.problems) ? data.problems : [];

  if (!goals.length) line('goals: (none)');
  else {
    line(`goals (${goals.length}):`);
    for (const goal of goals) printGoalTree(goal, boxById, '  ');
  }
  if (!rubric.length) line('rubric: (none)');
  else {
    line('rubric:');
    for (const category of rubric) line(`  ${category.name}  ${category.weight}`);
  }
  if (!bounties.length) line('bounties: (none)');
  else {
    line(`bounties (${bounties.length}):`);
    for (const bounty of bounties) {
      line(`  ${bounty.id}  ${bounty.sponsor} — ${bounty.prize} — ${bounty.requirement}`);
      for (const tag of Array.isArray(bounty.boxes) ? bounty.boxes : []) {
        const box = boxById.get(tag.box);
        if (!box) continue; // deleted boxes are ignored at display time
        const work = tag.work ? ` — ${tag.work}` : '';
        line(`    ${tag.fit}  ${box.title || box.id} (${tag.box})${work}`);
      }
    }
  }
  if (problems.length) {
    line('problems:');
    for (const problem of problems) line(`  ${problem}`);
  }
}

async function cmdBoxes(args) {
  if (args.some((a) => a === '--help' || a === '-h')) { line('Usage: hos boxes'); return; }
  if (args.length) fail('Usage: hos boxes');
  const s = settings();
  requireUrl(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (got.offline) fail(`Cannot read the boxes: Server unreachable. ${unreachable(s)}`);
    fail(explainHttpError(s, got));
  }
  const all = ownership.pathsFor(got.data || {});
  if (!all.length) {
    line('The map has no boxes yet.');
    return;
  }
  for (const { box, path } of all) {
    const extra = Array.isArray(box.files) ? box.files : [];
    const owns = [`${path}/**`, ...extra];
    line(`${box.id}  ${box.title || ''}  parent: ${box.parent || '-'}  owns: ${owns.join(', ')}`);
  }
}

async function cmdGoalTouch(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  const clear = takeBoolFlag(list, '--clear');
  const usageText = 'Usage: hos goal-touch <goalId> --direct a,b --ripple c --why "box: reason"   (or --clear)';
  if (list.some((a) => a === '--help' || a === '-h')) { line(usageText); return; }
  const directVals = takeAllFlags(list, '--direct');
  const rippleVals = takeAllFlags(list, '--ripple');
  const whyVals = takeAllFlags(list, '--why');
  const goalId = list.shift();
  if (!goalId || goalId.startsWith('--') || list.length) fail(usageText);
  const hasFlags = directVals.length > 0 || rippleVals.length > 0 || whyVals.length > 0;
  if (clear && hasFlags) fail(`Give either box flags or --clear, not both. ${usageText}`);
  if (!clear && !hasFlags) fail(`Nothing to change: pass --direct, --ripple or --why, or --clear to empty the touch list. ${usageText}`);
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const map = await liveMap(s, `Cannot set touch for ${goalId}`);
  const toIds = (values, field) => {
    const ids = [];
    for (const ref of splitRefs(values)) {
      const found = resolveBox(map, ref, { yes });
      if (!found.box) fail(`${field}: ${found.error}`);
      if (!ids.includes(found.box.id)) ids.push(found.box.id);
    }
    return ids;
  };
  const direct = toIds(directVals, '--direct');
  const ripple = toIds(rippleVals, '--ripple');
  const why = {};
  const whyLabels = new Map();
  for (const raw of whyVals) {
    const pair = parsePair(raw, '--why');
    if (pair.error) fail(pair.error);
    const found = resolveBox(map, pair.ref, { yes });
    if (!found.box) fail(`--why: ${found.error}`);
    why[found.box.id] = pair.text;
    whyLabels.set(found.box.id, found.path || pair.ref);
  }
  for (const id of Object.keys(why)) {
    if (!direct.includes(id) && !ripple.includes(id)) {
      fail(`--why names ${whyLabels.get(id) || id}, which is not in --direct or --ripple.`);
    }
  }
  await goalsWrite(s, { op: 'goal-touch', id: goalId, direct, ripple, why }, `Cannot set touch for ${goalId}`);
  line(`Updated touch for ${goalId}: ${direct.length} direct, ${ripple.length} ripple.`);
}

async function cmdStoreSet(args, kind) {
  const label = kind === 'rubric' ? 'rubric' : 'bounties';
  const usageText = `Usage: hos ${kind}-set <file>   (use - to read from stdin)`;
  const list = args.slice();
  if (list.some((a) => a === '--help' || a === '-h')) { line(usageText); return; }
  if (list.length !== 1 || String(list[0]).startsWith('--')) fail(usageText);
  const file = list[0];
  let raw;
  if (file === '-') raw = readStdin();
  else {
    try { raw = fs.readFileSync(path.resolve(process.cwd(), file), 'utf8'); } catch (e) {
      fail(`Cannot read ${file}: ${e.message}. Check the file path and try again.`);
    }
  }
  const stripBom = (value) => (value.charCodeAt(0) === 0xfeff ? value.slice(1) : value);
  let parsed;
  try { parsed = JSON.parse(stripBom(raw)); } catch (e) {
    fail(`${file} is not valid JSON: ${e.message}. Fix the file and run hos ${kind}-set again.`);
  }
  if (!Array.isArray(parsed)) fail(`${file} must contain a JSON array for hos ${kind}-set.`);
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  if (kind === 'rubric') {
    const data = await goalsWrite(s, { op: 'rubric-set', categories: parsed }, 'Cannot set the rubric');
    const count = Array.isArray(data.rubric) ? data.rubric.length : 0;
    line(`Rubric set: ${count} categor${count === 1 ? 'y' : 'ies'}.`);
  } else {
    const data = await goalsWrite(s, { op: 'bounties-set', bounties: parsed }, 'Cannot set the bounties');
    const count = Array.isArray(data.bounties) ? data.bounties.length : 0;
    line(`Bounties set: ${count} bount${count === 1 ? 'y' : 'ies'}.`);
  }
}

async function cmdBountyTag(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  const clear = takeBoolFlag(list, '--clear');
  const usageText = 'Usage: hos bounty-tag <bountyId> --ready a,b --near c --work "box: smallest extra work"   (or --clear)';
  if (list.some((a) => a === '--help' || a === '-h')) { line(usageText); return; }
  const readyVals = takeAllFlags(list, '--ready');
  const nearVals = takeAllFlags(list, '--near');
  const workVals = takeAllFlags(list, '--work');
  const bountyId = list.shift();
  if (!bountyId || bountyId.startsWith('--') || list.length) fail(usageText);
  const hasFlags = readyVals.length > 0 || nearVals.length > 0 || workVals.length > 0;
  if (clear && hasFlags) fail(`Give either box flags or --clear, not both. ${usageText}`);
  if (!clear && !hasFlags) fail(`Nothing to change: pass --ready, --near or --work, or --clear to remove all tags. ${usageText}`);
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const map = await liveMap(s, `Cannot tag bounty ${bountyId}`);
  const resolveIds = (values, field) => {
    const ids = [];
    const labels = new Map();
    for (const ref of splitRefs(values)) {
      const found = resolveBox(map, ref, { yes });
      if (!found.box) fail(`${field}: ${found.error}`);
      if (!ids.includes(found.box.id)) ids.push(found.box.id);
      labels.set(found.box.id, ref);
    }
    return { ids, labels };
  };
  const ready = resolveIds(readyVals, '--ready');
  const near = resolveIds(nearVals, '--near');
  const work = {};
  for (const raw of workVals) {
    const pair = parsePair(raw, '--work');
    if (pair.error) fail(pair.error);
    const found = resolveBox(map, pair.ref, { yes });
    if (!found.box) fail(`--work: ${found.error}`);
    work[found.box.id] = pair.text;
  }
  for (const id of Object.keys(work)) {
    if (!ready.ids.includes(id) && !near.ids.includes(id)) {
      fail(`--work names ${ready.labels.get(id) || near.labels.get(id) || id}, which is not in --ready or --near.`);
    }
  }
  const tags = [];
  for (const id of ready.ids) tags.push({ box: id, fit: 'ready', work: work[id] || '' });
  for (const id of near.ids) {
    if (!ready.ids.includes(id)) tags.push({ box: id, fit: 'near', work: work[id] || '' });
  }
  const data = await goalsWrite(s, { op: 'bounty-tag', id: bountyId, boxes: tags }, `Cannot tag bounty ${bountyId}`);
  const bounty = (Array.isArray(data.bounties) ? data.bounties : []).find((b) => b.id === bountyId);
  const kept = bounty && Array.isArray(bounty.boxes) ? bounty.boxes : tags;
  const readyCount = kept.filter((t) => t.fit === 'ready').length;
  const nearCount = kept.filter((t) => t.fit === 'near').length;
  line(`Tagged bounty ${bountyId}: ${readyCount} ready, ${nearCount} near.`);
}

// ---- agent-driven map: everything the screen used to do by button ----
const IMPORTANCE_WEIGHT = { hero: 3, core: 2, sidequest: 1 };

async function postOp(s, op, action) {
  const res = await request('POST', '/api/op', op, s);
  if (!res.ok) {
    if (res.offline) fail(`${action}: Server unreachable: nothing changed. ${unreachable(s)}`);
    fail(explainHttpError(s, res));
  }
  return res.data || {};
}

function connected() {
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  return s;
}

async function cmdIdea(args) {
  const words = args.join(' ').trim() || readStdin().trim();
  if (!words) fail('Usage: hos idea "<what we are building and for whom>"');
  const s = connected();
  await liveMap(s, 'Cannot save the idea');
  await postOp(s, { op: 'idea', text: words }, 'Cannot save the idea');
  line('Saved the idea.');
}

async function cmdOpen() {
  const s = connected();
  const map = await liveMap(s, 'Cannot open the map');
  if (!map.open) await postOp(s, { op: 'open' }, 'Cannot open the map');
  line('The map is open: teammates can claim boxes.');
}

function takeTraits(list) {
  const note = takeFlag(list, '--note');
  const importance = takeFlag(list, '--importance');
  const category = takeFlag(list, '--category');
  const kind = takeFlag(list, '--kind');
  if (importance !== null && !IMPORTANCE_WEIGHT[importance]) fail('--importance must be hero, core or sidequest.');
  if (kind !== null && kind !== 'frontend' && kind !== 'backend') fail('--kind must be frontend or backend.');
  const traits = {};
  if (importance !== null) traits.importance = importance;
  if (category !== null) traits.category = category;
  if (kind !== null) traits.kind = kind;
  return { note, traits };
}

async function applyTraits(s, id, { note, traits }, action) {
  if (note !== null) await postOp(s, { op: 'edit', id, note }, action);
  if (Object.keys(traits).length) await postOp(s, { op: 'traits', id, ...traits }, action);
}

async function cmdAdd(args) {
  const list = args.slice();
  const under = takeFlag(list, '--under');
  const extra = takeTraits(list);
  const title = list.join(' ').trim();
  if (!title) fail('Usage: hos add "<feature name>" [--under <box path>] [--importance hero|core|sidequest] [--note "..."] [--category "..."] [--kind frontend|backend]');
  const s = connected();
  const map = await liveMap(s, `Cannot add ${title}`);
  let parent = null;
  if (under) {
    const found = resolveBox(map, under, {});
    if (!found.box) fail(found.error);
    parent = found.box.id;
  }
  const boxes = Array.isArray(map.boxes) ? map.boxes : [];
  if (boxes.some((b) => (b.parent || null) === parent && String(b.title).toLowerCase() === title.toLowerCase())) {
    fail(`${title} is already on the map. Claim it with hos claim.`);
  }
  const before = new Set(boxes.map((b) => b.id));
  const count = boxes.filter((b) => (b.parent || null) === parent).length;
  const next = await postOp(s, { op: 'add', parent, title, x: 40 + (count % 4) * 210, y: 40 + Math.floor(count / 4) * 130 }, `Cannot add ${title}`);
  const made = (next.boxes || []).find((b) => !before.has(b.id));
  if (!made) fail(`Cannot add ${title}: the server did not create it.`);
  await applyTraits(s, made.id, extra, `Added ${title}, but could not set its details`);
  const path = ownership.pathsFor(next).find((p) => p.box.id === made.id);
  line(`Added ${path ? path.path : title}.`);
}

async function cmdSet(args) {
  const list = args.slice();
  const extra = takeTraits(list);
  const ref = list.shift();
  if (!ref || (extra.note === null && !Object.keys(extra.traits).length)) {
    fail('Usage: hos set <box path> [--importance hero|core|sidequest] [--note "..."] [--category "..."] [--kind frontend|backend]');
  }
  const s = connected();
  const found = resolveBox(await liveMap(s, `Cannot change ${ref}`), ref, {});
  if (!found.box) fail(found.error);
  await applyTraits(s, found.box.id, extra, `Cannot change ${found.path}`);
  line(`Updated ${found.path}.`);
}

async function cmdSuggest(args) {
  const list = args.slice();
  const ref = list.shift();
  const words = list.join(' ').trim();
  if (!ref || !words) fail('Usage: hos suggest <box path> "<idea>"');
  const s = connected();
  const found = resolveBox(await liveMap(s, `Cannot suggest on ${ref}`), ref, {});
  if (!found.box) fail(found.error);
  await postOp(s, { op: 'suggest', id: found.box.id, from: s.who, text: words }, `Cannot suggest on ${found.path}`);
  line(`Left a suggestion on ${found.path}.`);
}

/** The same ranking as web/src/map/roll/score.ts: importance x rubric weight / (times improved + 1), plus prizes. */
function rankNeglected(map, goals) {
  const boxes = Array.isArray(map.boxes) ? map.boxes : [];
  const rubric = (goals.rubric || []).filter((c) => c && c.name && Number.isFinite(Number(c.weight)));
  const bounties = Array.isArray(goals.bounties) ? goals.bounties : [];
  const parents = new Set(boxes.map((b) => b.parent).filter(Boolean));
  const rows = [];
  for (const { box, path } of ownership.pathsFor(map)) {
    if (parents.has(box.id) || box.owner || box.sealed === true) continue;
    if (box.tasteLocked === true && box.kind !== 'backend') continue;
    const importance = IMPORTANCE_WEIGHT[box.importance] ? box.importance : 'core';
    const category = String(box.category || '').trim().toLowerCase();
    const hit = rubric.find((c) => String(c.name).trim().toLowerCase() === category);
    const factor = !rubric.length ? 1 : hit ? Math.max(0, Number(hit.weight)) / 100 : 1 / rubric.length;
    const times = (map.levels && map.levels[box.id]) || 0;
    let prize = 0;
    const prizes = [];
    for (const bounty of bounties) {
      const tag = (bounty.boxes || []).find((t) => t && t.box === box.id);
      const fit = !tag ? 0 : tag.fit === 'near' ? 0.3 : tag.fit === 'ready' ? 0.1 : 0;
      if (!fit) continue;
      prize += fit;
      prizes.push(`${tag.fit === 'near' ? 'close to' : 'ready for'} ${bounty.prize}`);
    }
    const score = (IMPORTANCE_WEIGHT[importance] * factor) / (times + 1) + Math.min(0.6, prize);
    rows.push({ box, path, importance, times, prizes, score: Math.round(score * 1000) / 1000 });
  }
  return rows.sort((a, b) => b.score - a.score || String(a.box.title).localeCompare(String(b.box.title)));
}

function printSuggestions(box, indent) {
  for (const x of box.suggestions || []) line(`${indent}suggestion from ${x.from || 'teammate'}: ${x.text}`);
}

async function cmdNext() {
  const s = connected();
  const map = await liveMap(s, 'Cannot pick the next box');
  const goals = await goalsRequest(s, 'Cannot pick the next box');
  const rows = rankNeglected(map, goals).slice(0, 3);
  if (!rows.length) { line('Nothing is free to work on. Add a feature with hos add.'); return; }
  line('Most neglected first:');
  for (const r of rows) {
    line(`  ${r.path}  (${r.importance}, improved ${r.times}x, score ${r.score})${r.prizes.length ? ` ${r.prizes.join(', ')}` : ''}`);
    if (r.box.note) line(`      about: ${r.box.note}`);
    printSuggestions(r.box, '      ');
  }
  line('Ask your human: "How can we make this better?" Then claim it with hos claim.');
}

async function cmdStatus() {
  const s = connected();
  const map = await liveMap(s, 'Cannot read the map');
  if (map.idea) line(`Idea: ${map.idea}`);
  const all = ownership.pathsFor(map);
  if (!all.length) { line('The map has no boxes yet.'); return; }
  for (const { box, path } of all) {
    const importance = IMPORTANCE_WEIGHT[box.importance] ? box.importance : 'core';
    const times = (map.levels && map.levels[box.id]) || 0;
    line(`${path}  ${importance}, improved ${times}x${box.owner ? `, ${box.owner} is on it` : ''}`);
    if (box.owner && box.report && box.report.text) line(`    latest: ${box.report.text.replace(/\n/g, ' / ')}`);
    printSuggestions(box, '    ');
  }
}

function usage() {
  process.stdout.write([
    'Usage: hos <command> [args]',
    '  hos init <team link> [--who Name]',
    '  hos claim <box path>',
    '  hos next                         the most neglected free features, with suggestions left on them',
    '  hos status                       the idea, every feature, who is on it and how often it was improved',
    '  hos add "<feature>" [--under <box path>] [--importance hero|core|sidequest] [--note "..."]',
    '  hos set <box path> [--importance ...] [--note "..."] [--category "..."] [--kind frontend|backend]',
    '  hos suggest <box path> "<idea>"',
    '  hos idea "<text>"',
    '  hos open                         let teammates claim boxes',
    '  hos update <box path> [--pct <0-100>] "<line 1>" ["<line 2>"]',
    '  hos report <box path> "<text>"',
    '  hos need "<text>" [--box <box path>]',
    '  hos done <box path>',
    '  hos release <box path>',
    '  hos handoff <box path> "<note>" [--done "..."] [--next "..."] [--gotchas "..."]   (alias: baton)',
    '  hos ping <person> "<message>" [--box <box path>]',
    '  hos pingdone <ping id>',
    '  hos alias <alias> <box path>',
    '  hos map-import <file>',
    '  hos files <box path> [<globs...>] [--clear]',
    '  hos where <file>',
    '  hos lists',
    '  hos never-lock add|rm <pattern>',
    '  hos protect add|rm <pattern>',
    '  hos protected-check [files...]',
    '  hos behavior-show <name>         print one behavior file from the server',
    '  hos behavior-save <name> <file>  save a behavior file to the server (use - for stdin)',
    '  hos review <box path> pass|skip|fail|hold "<reason>" [--visible]   (--visible: a user can see the change)',
    '  hos merged <box path>  after the merge, on the default branch: count one level for the reviewed change',
    '  hos review-status      print pass, skip or none for this checkout',
    '  hos approve <box path> approve a hold (any teammate)',
    '  hos gate install [--force]   install the git pre-push review gate',
    '  hos rules [--check]    write the protocol and box outline into AGENTS.md',
    '  hos watch [--once]     start the background watcher that sends agent session summaries (one per laptop)',
    '  hos goals              print team goals with touches, the rubric and bounties',
    '  hos boxes              print every box with its parent and owned file patterns',
    '  hos goal-touch <goalId> --direct a,b --ripple c --why "box: reason"   (--why repeatable; or --clear)',
    '  hos rubric-set <file>  set the rubric from a JSON array (use - for stdin)',
    '  hos bounties-set <file>  set bounties from a JSON array (use - for stdin)',
    '  hos bounty-tag <bountyId> --ready a,b --near c --work "box: extra work"   (--work repeatable; or --clear)',
    'Any box command also accepts --yes (use the only near match) and box aliases.',
  ].join('\n') + '\n');
}

async function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const rest = argv.slice(1);
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') { usage(); return; }
  switch (cmd) {
    case 'init': return cmdInit(rest);
    case 'claim': return cmdClaim(rest);
    case 'next': return cmdNext();
    case 'status': return cmdStatus();
    case 'add': return cmdAdd(rest);
    case 'set': return cmdSet(rest);
    case 'suggest': return cmdSuggest(rest);
    case 'idea': return cmdIdea(rest);
    case 'open': return cmdOpen();
    case 'update': return cmdUpdate(rest);
    case 'report': return cmdReport(rest);
    case 'need': return cmdNeed(rest);
    case 'done': return cmdDone(rest);
    case 'release': return cmdRelease(rest);
    case 'handoff':
    case 'baton': return cmdHandoff(rest);
    case 'ping': return cmdPing(rest);
    case 'pingdone': return cmdPingDone(rest);
    case 'alias': return cmdAlias(rest);
    case 'map-import': return cmdMapImport(rest);
    case 'files': return cmdFiles(rest);
    case 'where': return cmdWhere(rest);
    case 'rules': return cmdRules(rest);
    case 'lists': return cmdLists(rest);
    case 'never-lock': return cmdListEdit(rest, 'neverLock');
    case 'protect': return cmdListEdit(rest, 'protected');
    case 'protected-check': return cmdProtectedCheck(rest);
    case 'behavior-show': return cmdBehaviorShow(rest);
    case 'behavior-save': return cmdBehaviorSave(rest);
    case 'review': return cmdReview(rest);
    case 'review-status': return cmdReviewStatus(rest);
    case 'merged': return cmdMerged(rest);
    case 'approve': return cmdApprove(rest);
    case 'gate': return cmdGate(rest);
    case 'watch': return cmdWatch(rest);
    case 'goals': return cmdGoals(rest);
    case 'boxes': return cmdBoxes(rest);
    case 'goal-touch': return cmdGoalTouch(rest);
    case 'rubric-set': return cmdStoreSet(rest, 'rubric');
    case 'bounties-set': return cmdStoreSet(rest, 'bounties');
    case 'bounty-tag': return cmdBountyTag(rest);
    default:
      fail(`Unknown hos command "${cmd}". Try: init, claim, update, report, need, done, release, handoff, ping, pingdone, baton, alias, rules, map-import, files, where, lists, never-lock, protect, protected-check, behavior-show, behavior-save, review, review-status, merged, approve, gate, watch, goals, boxes, goal-touch, rubric-set, bounties-set, bounty-tag.`);
  }
}

main().catch((e) => fail(`hos failed: ${e && e.message ? e.message : e}`));

// ---- prepush-review-check: review, review-status, approve, gate install ----
function currentTreeHash() {
  const res = gitRun(['rev-parse', 'HEAD^{tree}']);
  if (!res.ok || !res.out) return { error: res.err || 'could not read HEAD tree' };
  return { tree: res.out.trim().toLowerCase() };
}

async function cmdReview(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  const visible = takeBoolFlag(list, '--visible');
  const pathArg = list.shift();
  const usage = 'Usage: hos review <box path> pass|skip|fail|hold "<reason>" [--visible]';
  if (!pathArg || pathArg.startsWith('--')) fail(usage);
  const verdict = String(list.shift() || '').trim().toLowerCase();
  if (!['pass', 'skip', 'fail', 'hold'].includes(verdict)) fail(`Verdict must be pass, skip, fail or hold. ${usage}`);
  const reason = list.join(' ').trim() || readStdin().trim();
  if (verdict !== 'pass' && !reason) fail(`A reason is required for ${verdict}. ${usage}`);
  if (reason.length > 500) fail('Reason is too long (max 500 characters).');
  const t = currentTreeHash();
  if (!t.tree) fail(`Cannot read the git tree hash of this checkout (${t.error}). Run hos review from inside your git repository.`);
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    fail(`Cannot record review for ${pathArg}: Server unreachable: review NOT recorded. ${unreachable(s)}`);
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) fail(`Cannot record review for ${pathArg}: Server unreachable: review NOT recorded. ${unreachable(s)}`);
  if (flush.map) map = flush.map;
  const found = resolveBox(map, pathArg, { yes });
  if (!found.box) fail(found.error);
  // hos merged needs the commit that passed and where its change started.
  const commit = gitOut(['rev-parse', 'HEAD']);
  const base = reviewBase();
  const op = { op: 'review', id: found.box.id, who: s.agent, verdict, reason, tree: t.tree, commit, ...(base ? { base } : {}), ...(visible ? { visible } : {}) };
  const res = await request('POST', '/api/op', op, s);
  if (!res.ok) {
    if (res.offline) fail(`Cannot record review for ${found.path}: Server unreachable: review NOT recorded. ${unreachable(s)}`);
    fail(explainHttpError(s, res));
  }
  const extra = flushSuffix(flush.flushed, flush.dropped);
  const shown = reason.length > 80 ? reason.slice(0, 77) + '...' : reason;
  const tail = shown ? `: ${shown}` : '';
  const seen = visible ? ' Marked visible to users.' : '';
  line(`Recorded ${verdict} for ${found.path} at tree ${t.tree.slice(0, 12)}${tail}.${seen}${extra}`);
}

// ---- spin: hos merged, one level per reviewed change that reached the default branch ----
function gitOut(args) {
  const res = gitRun(args);
  return res.ok ? res.out : '';
}

function gitHas(ref) {
  return gitRun(['rev-parse', '--verify', '--quiet', ref]).ok;
}

function isAncestor(older, newer) {
  return gitRun(['merge-base', '--is-ancestor', older, newer]).ok;
}

function defaultBranch() {
  const head = gitOut(['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD']);
  if (head) return head.replace('refs/remotes/origin/', '');
  return ['main', 'master'].find((name) => gitHas(`refs/remotes/origin/${name}`) || gitHas(`refs/heads/${name}`)) || '';
}

/** Where HEAD left the default branch: everything after this commit is the change under review. */
function reviewBase() {
  const name = defaultBranch();
  if (!name) return '';
  const refs = [`refs/remotes/origin/${name}`];
  // On the default branch the local ref is HEAD itself, so only origin can say what is new.
  if (gitOut(['rev-parse', '--abbrev-ref', 'HEAD']) !== name) refs.push(`refs/heads/${name}`);
  const known = refs.filter(gitHas);
  // Working straight on the default branch with no remote: the last commit is the change.
  if (!known.length) return gitOut(['rev-parse', '--verify', '--quiet', 'HEAD^']);
  let base = '';
  for (const ref of known) {
    const fork = gitOut(['merge-base', 'HEAD', ref]);
    if (fork && (!base || isAncestor(base, fork))) base = fork;
  }
  return base;
}

const treeOf = (ref) => gitOut(['rev-parse', '--verify', '--quiet', `${ref}^{tree}`]);
/** A commit or tree named by a stored record that this clone has. Only hashes reach git. */
const known = (ref) => /^[0-9a-f]{4,64}$/i.test(String(ref || '')) && !!treeOf(ref);

function gitText(args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

/**
 * Is the change from `from` to `to` part of `at`? Merge it onto `at`: nothing may move.
 * Commit hashes are not compared, so squash and rebase merges count, and a reverted change does not.
 */
function contains(at, from, to) {
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: 'hos', GIT_AUTHOR_EMAIL: 'hos@localhost',
    GIT_COMMITTER_NAME: 'hos', GIT_COMMITTER_EMAIL: 'hos@localhost',
  };
  // Throwaway commits that make `from` the merge base whatever history says; git cleans them up later.
  const commit = (ref, parent) => execFileSync('git', ['commit-tree', treeOf(ref), ...(parent ? ['-p', parent] : []), '-m', 'hos merged check'], { env, encoding: 'utf8' }).trim();
  const start = commit(from);
  const res = spawnSync('git', ['merge-tree', '--write-tree', commit(at, start), commit(to, start)], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (res.status === 1) return untouched(at, from, to);
  if (res.status !== 0) fail(`No level counted: hos merged needs git 2.38 or newer (git said: ${String(res.stderr || res.error || '').trim().split('\n')[0]}).`);
  return res.stdout.split('\n')[0].trim() === treeOf(at);
}

/**
 * git reports a conflict even when only a neighbouring line changed later. So look line by line:
 * what the change wrote must still be in `at`, and what it removed must not be back.
 */
function untouched(at, from, to) {
  const entry = (file) => {
    const found = gitText(['ls-tree', '--full-tree', '-z', at, '--', file]).split('\0').find((l) => l.slice(l.indexOf('\t') + 1) === file);
    if (!found) return null;
    const [mode, , sha] = found.slice(0, found.indexOf('\t')).split(' ');
    return { mode, sha };
  };
  const fields = gitText(['diff-tree', '-r', '-z', '-M', from, to]).split('\0');
  for (let i = 0; i < fields.length - 1;) {
    const [oldMode, newMode, oldSha, newSha, status] = fields[i++].slice(1).split(' ');
    const oldFile = fields[i++];
    const file = status[0] === 'R' ? fields[i++] : oldFile;
    const now = entry(file);
    if (status === 'D') {
      if (now) return false;
      continue;
    }
    if (!now || (status[0] === 'R' && entry(oldFile))) return false;
    if (oldMode !== newMode && now.mode !== newMode) return false;
    if (now.sha === newSha) continue;
    // Every line of an added file is the change's own.
    const wrote = status === 'A' ? [{ to: 1, came: Infinity, gone: 0, removed: [] }]
      : oldSha === newSha ? [] : hunks(oldSha, newSha);
    const later = hunks(newSha, now.sha);
    if (!wrote || !later || later.some((l) => wrote.some((w) => undoes(l, w)))) return false;
  }
  return true;
}

/** The changed spots between two files, or null when they cannot be compared line by line. */
function hunks(a, b) {
  let out;
  try {
    out = gitText(['diff', '-U0', '--inter-hunk-context=0', '--diff-algorithm=myers', '--no-color', '--no-ext-diff', '--no-textconv', a, b]);
  } catch {
    return null;
  }
  const list = [];
  for (const text of out.split('\n')) {
    const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(text);
    const last = list[list.length - 1];
    if (m) list.push({ at: Number(m[1]), gone: Number(m[2] ?? 1), to: Number(m[3]), came: Number(m[4] ?? 1), removed: [], added: [] });
    else if (last && text[0] === '-') last.removed.push(text.slice(1));
    else if (last && text[0] === '+') last.added.push(text.slice(1));
  }
  return list.length ? list : null;
}

/** Does a later edit (`l`, counted in the change's own lines) take back part of what the change did (`w`)? */
function undoes(l, w) {
  // Rewrote or dropped a line the change wrote.
  if (w.came && l.gone && l.at <= w.to + w.came - 1 && l.at + l.gone - 1 >= w.to) return true;
  if (!w.gone) return false;
  // A span with no lines is the gap after that line.
  const span = (start, count) => (count ? [start, start + count - 1] : [start + 0.5, start + 0.5]);
  const [mine, theirs] = [span(w.to, w.came), span(l.at, l.gone)];
  const meets = (reach) => theirs[0] <= mine[1] + reach && theirs[1] >= mine[0] - reach;
  // Brought back a removed line nearby. Bare braces and blank lines only count when nothing else was removed.
  const telling = w.removed.filter((line) => /[a-z0-9]/i.test(line));
  const removed = new Set(telling.length ? telling : w.removed);
  if (meets(w.gone) && l.added.some((line) => removed.has(line))) return true;
  // After a pure removal, more lines at that gap may be the removed ones, edited.
  return !w.came && meets(0.5) && l.came > l.gone;
}

/**
 * The counted level this change carries on from, and what to compare from, or null. Either the branch
 * still holds that level's reviewed commit although main does not (squash, rebase), or this change
 * started before that level's merge, which already held all of it (the branch was amended).
 */
function carriesOn(records, review, base) {
  const newest = [...records].sort((a, b) => b.n - a.n);
  const continued = newest.find((r) => known(r.reviewed) && isAncestor(r.reviewed, review.commit) && !isAncestor(r.reviewed, base));
  if (continued) return { record: continued, from: continued.reviewed };
  const held = newest.find((r) => known(r.commit) && !isAncestor(r.commit, base) && contains(r.commit, base, review.tree));
  return held ? { record: held, from: held.tree } : null;
}

// Windows cannot make files with these names.
const RESERVED_NAME = /^(con|prn|aux|nul|com\d|lpt\d)$/;

/** Tag names for a level, best first. */
function levelTags(boxPath, boxId, n) {
  // A part that is all digits would clash with a parent's tag number. Box paths never hold "_", so it marks these.
  const parts = boxPath.split('/').map((p) => (/^\d+$/.test(p) || RESERVED_NAME.test(p) ? `${p}_` : p));
  const plain = `level/${parts.join('/')}/${n}`;
  const short = `level/_${crypto.createHash('sha1').update(boxId).digest('hex').slice(0, 10)}/${n}`;
  return plain.length > 100 ? [short] : [plain, short];
}

async function cmdMerged(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  const pathArg = list.find((a) => !a.startsWith('--'));
  if (!pathArg) fail('Usage: hos merged <box path>');
  const head = gitOut(['rev-parse', 'HEAD']);
  if (!head) fail('No level counted: run hos merged from inside your git repository.');
  const branch = defaultBranch();
  if (!branch) fail('No level counted: cannot tell which branch is the default one. Run git remote set-head origin --auto, then try again.');
  const on = gitOut(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (on !== branch) {
    fail(`No level counted: you are on ${on === 'HEAD' ? 'a detached commit' : on}, not the default branch (${branch}). Merge first, switch to ${branch}, pull, then run hos merged ${pathArg} again.`);
  }
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const offline = () => fail(`Cannot count a level for ${pathArg}: Server unreachable: level NOT counted. ${unreachable(s)} Run hos merged again when it is back.`);
  const load = async (pathname) => {
    const res = await request('GET', pathname, undefined, s);
    if (res.ok) return res.data || {};
    if (res.offline) offline();
    return fail(explainHttpError(s, res));
  };
  let map = await load('/api/map');
  const flush = await flushOutbox(s, map);
  if (flush.offline) offline();
  if (flush.map) map = flush.map;
  const found = resolveBox(map, pathArg, { yes });
  if (!found.box) fail(found.error);
  const no = (why) => fail(`No level for ${found.path}: ${why}`);

  const reviews = (Array.isArray(map.reviews) ? map.reviews : []).filter((r) => r && r.box === found.box.id);
  const review = reviews[reviews.length - 1];
  if (!review) no('there is no review for this box. A reviewer records one with hos review before the merge.');
  if (review.verdict !== 'pass') no(`its latest review is "${review.verdict}", not pass.`);

  const records = ((await load('/api/levels')).levels || {})[found.box.id] || [];
  const counted = records.find((r) => r.review === review.id || r.tree === review.tree
    || (review.commit && [r.reviewed, r.commit].some((c) => c && (c === review.commit || (known(c) && isAncestor(review.commit, c))))));
  if (counted) no(`this change was already counted (Lv. ${counted.n}).`);
  if (found.box.kind !== 'backend' && !review.visible) {
    no(`it is a frontend box and the review did not say a user can see the change, so typo fixes do not add levels. If it is visible, check out the reviewed commit ${String(review.commit || '').slice(0, 12)}, have the reviewer record hos review ${found.path} pass "<reason>" --visible, then run hos merged on ${branch} again.`);
  }

  // Reviewing the same content again later (to add --visible) keeps where the change first started.
  const first = reviews.find((r) => r.tree === review.tree && r.base && treeOf(r.base) !== r.tree);
  const base = (first || review).base;
  if (!review.commit || !base) no('the review does not record where its change started (an older hos wrote it). Update hos and review again before merging.');
  if (!treeOf(base) || !gitRun(['cat-file', '-e', `${review.tree}^{tree}`]).ok) {
    no(`this clone does not have the reviewed commit ${review.commit.slice(0, 12)}. Run git fetch, or run hos merged from the clone that did the work.`);
  }
  if (treeOf(base) === review.tree) no('the review was recorded when the change was already on the default branch, so there is nothing new to count. Review before merging.');

  // Refuse with advice that fits: was this change ever on the default branch?
  const missing = (what, from, since) => {
    const merged = isAncestor(review.commit, head)
      || gitOut(['rev-list', '--first-parent', '-n', '30', `${since}..HEAD`]).split('\n').some((c) => c && contains(c, from, review.tree));
    no(merged
      ? `HEAD does not contain ${what} as it was reviewed. It was merged, then later changes on ${branch} replaced or reverted some of its lines, so this review cannot count. The next reviewed and merged change can.`
      : `HEAD does not contain ${what} as it was reviewed. Merge it, pull ${branch}, then run hos merged again. If it is already merged, its lines were changed on the way in or since, and this review cannot count.`);
  };
  const short = review.commit.slice(0, 12);
  if (!contains(head, base, review.tree)) missing(`the reviewed change (commit ${short})`, base, base);
  const carried = carriesOn(records, review, base);
  if (carried) {
    const { record, from } = carried;
    const since = known(record.commit) ? record.commit : '';
    if (!known(from) || (since && contains(since, from, review.tree))) no(`this change was already counted (Lv. ${record.n}).`);
    if (!contains(head, from, review.tree)) missing(`what changed after Lv. ${record.n} (commit ${short})`, from, since || base);
  }

  if (gitHas(`refs/remotes/origin/${branch}`) && !isAncestor(head, `origin/${branch}`)) {
    fail(`No level counted: ${branch} has commits that are not pushed yet. Push them (or pull), then run hos merged ${pathArg} again.`);
  }
  const res = await request('POST', '/api/op', { op: 'level', id: found.box.id, who: s.agent, review: review.id, commit: head }, s);
  if (!res.ok) {
    if (res.offline) offline();
    no(res.error || explainHttpError(s, res));
  }
  const n = ((res.data || {}).levels || {})[found.box.id];
  if (!n) no('the team server did not record it. Update the server, then run hos merged again.');
  const notes = [];
  let tagged = '';
  for (const tag of levelTags(found.path, found.box.id, n)) {
    if (gitHas(`refs/tags/${tag}`)) {
      notes.push(`The tag ${tag} already exists and was left where it is.`);
      continue;
    }
    const made = gitRun(['tag', tag, head]);
    if (made.ok) {
      tagged = tag;
      break;
    }
    notes.push(`The tag ${tag} could not be made: ${made.err.split('\n')[0]}.`);
  }
  notes.push(tagged ? `Tagged ${tagged}.` : 'The level is recorded all the same.');
  // The work is finished: give the box back as built, so the next roll can offer it at its new level.
  if (found.box.owner && found.box.owner === s.agent) {
    const freed = await request('POST', '/api/op', { op: 'release', id: found.box.id, who: s.agent }, s);
    const built = freed.ok && await request('POST', '/api/op', { op: 'edit', id: found.box.id, status: 'solid', who: s.agent }, s);
    notes.push(built && built.ok ? 'Your claim was released.' : `Could not release your claim: run hos release ${found.path}.`);
  }
  line(`${found.path} is now Lv. ${n}. ${notes.join(' ')}${flushSuffix(flush.flushed, flush.dropped)}`);
}

async function cmdReviewStatus(args) {
  const list = args.slice();
  takeBoolFlag(list, '--yes');
  const t = currentTreeHash();
  if (!t.tree) fail(`Cannot read the git tree hash of this checkout (${t.error}). Run hos review-status from inside your git repository.`);
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const res = await request('GET', `/api/review-status?tree=${encodeURIComponent(t.tree)}`, undefined, s);
  if (!res.ok) {
    if (res.offline) fail(`Review status unknown: server unreachable. ${unreachable(s)}`);
    fail(explainHttpError(s, res));
  }
  const data = res.data || {};
  if (data.ok === true && (data.verdict === 'pass' || data.verdict === 'skip')) {
    line(data.verdict);
    return;
  }
  line('none');
  process.exitCode = 1;
}

async function cmdApprove(args) {
  const list = args.slice();
  const yes = takeBoolFlag(list, '--yes');
  const pathArg = list.find((a) => !a.startsWith('--'));
  if (!pathArg) fail('Usage: hos approve <box path>');
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    fail(`Cannot approve ${pathArg}: Server unreachable: approval NOT recorded. ${unreachable(s)}`);
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) fail(`Cannot approve ${pathArg}: Server unreachable: approval NOT recorded. ${unreachable(s)}`);
  if (flush.map) map = flush.map;
  const found = resolveBox(map, pathArg, { yes });
  if (!found.box) fail(found.error);
  const res = await request('POST', '/api/op', { op: 'approve', id: found.box.id, who: s.agent }, s);
  if (!res.ok) {
    if (res.offline) fail(`Cannot approve ${found.path}: Server unreachable: approval NOT recorded. ${unreachable(s)}`);
    fail(explainHttpError(s, res));
  }
  line(`Approved ${found.path}.${flushSuffix(flush.flushed, flush.dropped)}`);
}

async function cmdGate(args) {
  const list = args.slice();
  const sub = list.shift();
  if (sub !== 'install') fail('Usage: hos gate install [--force]');
  const force = takeBoolFlag(list, '--force');
  if (list.length) fail('Usage: hos gate install [--force]');
  const top = gitRun(['rev-parse', '--show-toplevel']);
  if (!top.ok || !top.out) fail('Cannot install the gate: this folder is not a git repository.');
  const hooksRes = gitRun(['rev-parse', '--git-path', 'hooks']);
  if (!hooksRes.ok || !hooksRes.out) fail(`Cannot find the git hooks folder (${hooksRes.err || 'unknown error'}).`);
  const hooksDir = path.resolve(process.cwd(), hooksRes.out.trim());
  const hookFile = path.join(hooksDir, 'pre-push');
  const gate = path.join(__dirname, 'pre-push.js');
  if (!fs.existsSync(gate)) fail(`Missing gate script: ${gate}. Reinstall HackathonOS tools.`);
  // The hook carries its own copy of the gate and the absolute path of the node that installed it,
  // so it survives a deleted worktree and a minimal PATH in git GUI apps.
  const nodePath = process.execPath.split(path.sep).join('/').split("'").join("'\\''");
  const content = [
    '#!/bin/sh',
    '# hos-gate: added by hos gate install',
    "NODE='" + nodePath + "'",
    '[ -x "$NODE" ] || NODE=node',
    'exec "$NODE" "$(dirname "$0")/hos-pre-push.js" "$@"',
    '',
  ].join('\n');
  fs.mkdirSync(hooksDir, { recursive: true });
  fs.copyFileSync(gate, path.join(hooksDir, 'hos-pre-push.js'));
  if (fs.existsSync(hookFile)) {
    const existing = fs.readFileSync(hookFile, 'utf8');
    if (!existing.includes('# hos-gate')) {
      if (!force) {
        fail(`A different pre-push hook already exists at ${hookFile}. Run hos gate install --force to replace it (the old hook is backed up).`);
      }
      let backup = hookFile + '.bak';
      if (fs.existsSync(backup)) backup = `${hookFile}.bak-${Date.now()}`;
      fs.copyFileSync(hookFile, backup);
      line(`Backed up the old hook to ${backup}.`);
    }
  }
  fs.writeFileSync(hookFile, content, { mode: 0o755 });
  try { fs.chmodSync(hookFile, 0o755); } catch {}
  line(`Installed the HackathonOS pre-push gate at ${hookFile}.`);
}
