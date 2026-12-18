#!/usr/bin/env node
// Minimal HackathonOS `hos` command for agents. Dependency-free Node.
// Settings: HOS_URL, HOS_KEY, HOS_AGENT, HOS_WHO or ~/.hos.json (written by `hos init`).
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const https = require('https');
const crypto = require('crypto');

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

function request(method, pathname, body, s) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(s.url + pathname); } catch { resolve({ ok: false, offline: true, error: 'bad url' }); return; }
    const lib = u.protocol === 'https:' ? https : http;
    const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const headers = { 'x-hos': s.key || '1' };
    if (payload) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = payload.length;
    }
    const req = lib.request(u, { method, headers, timeout: TIMEOUT_MS }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { data += c; if (data.length > 5 * 1024 * 1024) req.destroy(new Error('response too large')); });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch { /* non-json error body */ }
        if (res.statusCode >= 200 && res.statusCode < 300) resolve({ ok: true, data: json });
        else resolve({ ok: false, offline: false, status: res.statusCode, error: (json && json.error) || `HTTP ${res.statusCode}` });
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => resolve({ ok: false, offline: true, error: e.code || e.message }));
    if (payload) req.write(payload);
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

function resolveBox(map, ref) {
  const all = pathsFor(map);
  const input = String(ref ?? '').trim();
  if (!input) return { error: 'No box name given. Pass a box path like voice/waveform.' };
  const byId = all.find((x) => x.box.id === input);
  if (byId) return byId;
  const normalized = input.replace(/^\/+|\/+$/g, '').toLowerCase();
  const byPath = all.find((x) => x.path.toLowerCase() === normalized);
  if (byPath) return byPath;
  if (!all.length) {
    return { error: `No box named ${input}. The map has no boxes yet; ask the owner to add boxes or run hos map-import.` };
  }
  let best = all[0];
  let bestD = distance(normalized, best.path.toLowerCase());
  for (const cand of all.slice(1)) {
    const d = distance(normalized, cand.path.toLowerCase());
    if (d < bestD) { best = cand; bestD = d; }
  }
  return { error: `No box named ${input}. Did you mean ${best.path}?` };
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
  if (cmd === 'need') {
    let id = null;
    if (entry.path) {
      const found = resolveBox(map, entry.path);
      if (!found.box) return { skip: found.error };
      id = found.box.id;
    }
    return { op: { op: 'flag', id, who: entry.who, text: entry.text } };
  }
  const found = resolveBox(map, entry.path);
  if (!found.box) return { skip: found.error };
  if (cmd === 'report') return { op: { op: 'report', id: found.box.id, who: entry.who, text: entry.text } };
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
    const res = await request('POST', '/api/op', built.op, s);
    if (!res.ok) {
      if (res.offline) {
        writeOutbox(list.slice(i));
        return { flushed, dropped, offline: true, map: curMap };
      }
      dropped.push(`queued ${entry.cmd} refused: ${res.error || res.status}`);
      continue;
    }
    if (res.data && res.data.refused) {
      dropped.push(`queued ${entry.cmd} is owner-only; sent as a request to the owner`);
      continue;
    }
    flushed += 1;
    if (res.data) curMap = res.data;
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

function readStdin() {
  if (process.stdin.isTTY) return '';
  try { return fs.readFileSync(0, 'utf8'); } catch { return ''; }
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
  const pathArg = args.find((a) => !a.startsWith('--'));
  if (!pathArg) fail('Usage: hos claim <box path>');
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (got.offline) fail(`Cannot claim ${pathArg}: ${unreachable(s)} Claims need a live server so two agents cannot both take the same box.`);
    fail(explainHttpError(s, got));
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) fail(`Cannot claim ${pathArg}: ${unreachable(s)} Claims need a live server so two agents cannot both take the same box.`);
  if (flush.map) map = flush.map;
  const found = resolveBox(map, pathArg);
  if (!found.box) fail(found.error);
  const opRes = await request('POST', '/api/op', { op: 'claim', id: found.box.id, who: s.agent }, s);
  if (!opRes.ok) {
    if (opRes.offline) fail(`Cannot claim ${found.path}: ${unreachable(s)} Claims need a live server.`);
    fail(explainHttpError(s, opRes));
  }
  map = opRes.data || map;
  const after = (Array.isArray(map.boxes) ? map.boxes : []).find((b) => b.id === found.box.id);
  const extra = flushSuffix(flush.flushed, flush.dropped);
  if (!after) fail(`Claimed ${found.path}, but it disappeared from the map. Run hos claim again.`);
  if (after.owner === s.agent) {
    line(`Claimed ${found.path} as ${s.agent}.${extra}`);
    return;
  }
  if (after.owner) fail(`${found.path} is already claimed by ${after.owner}. Pick another box.${extra}`);
  if (!map.open) fail(`The map is closed. Ask the owner to open it, then claim ${found.path} again.${extra}`);
  fail(`Could not claim ${found.path}. Ask the owner to check the map is open.${extra}`);
}

async function cmdReport(args) {
  if (args.length < 1) fail('Usage: hos report <box path> "<what you did>"');
  const pathArg = args[0];
  let text = args.slice(1).join(' ').trim();
  if (!text) text = readStdin().trim();
  if (!text) fail('Missing report text. Run: hos report <box path> "<what you did>" (or pipe the text on stdin).');
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const entry = { cmd: 'report', path: pathArg, text: text.slice(0, 500), who: s.agent };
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
  const found = resolveBox(map, pathArg);
  if (!found.box) fail(found.error);
  const res = await request('POST', '/api/op', { op: 'report', id: found.box.id, who: s.agent, text: entry.text }, s);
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
  let boxRef = takeFlag(list, '--box');
  if (boxRef === '') fail('--box needs a box path, like --box voice/waveform');
  let text = list.join(' ').trim();
  if (!text) text = readStdin().trim();
  if (!text) fail('Usage: hos need "<what you need>" [--box <box path>] (or pipe the text on stdin).');
  if (boxRef === null) boxRef = undefined;
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const entry = { cmd: 'need', path: boxRef || null, text: text.slice(0, 500), who: s.agent };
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
    const found = resolveBox(map, boxRef);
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
  const pathArg = args.find((a) => !a.startsWith('--'));
  if (!pathArg) fail('Usage: hos done <box path>');
  const s = settings();
  requireUrl(s);
  saveAgent(s);
  const entry = { cmd: 'done', path: pathArg, who: s.agent };
  const got = await request('GET', '/api/map', undefined, s);
  if (!got.ok) {
    if (!got.offline) fail(explainHttpError(s, got));
    const n = queueEntry(entry);
    line(`Server unreachable; queued done for ${pathArg} (${n} waiting in outbox). Next successful hos call sends it.`);
    return;
  }
  let map = got.data || {};
  const flush = await flushOutbox(s, map);
  if (flush.offline) {
    const n = queueEntry(entry);
    line(`Server unreachable; queued done for ${pathArg} (${n} waiting in outbox). Next successful hos call sends it.`);
    return;
  }
  if (flush.map) map = flush.map;
  const found = resolveBox(map, pathArg);
  if (!found.box) fail(found.error);
  const res = await request('POST', '/api/op', { op: 'done', id: found.box.id, who: s.agent }, s);
  if (!res.ok) {
    if (res.offline) {
      const n = queueEntry(entry);
      line(`Server unreachable; queued done for ${found.path} (${n} waiting in outbox). Next successful hos call sends it.`);
      return;
    }
    fail(explainHttpError(s, res));
  }
  line(`Marked ${found.path} done. Added a check-it item for the owner.${flushSuffix(flush.flushed, flush.dropped)}`);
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
  if (afterMap.refused) {
    line(`Sent to the owner as a request. Top-level boxes and links are Owner-only; wait for the owner to accept.${flushSuffix(flush.flushed, flush.dropped)}`);
    return;
  }
  const added = (Array.isArray(afterMap.boxes) ? afterMap.boxes : []).filter((b) => !beforeIds.has(b.id)).length;
  const notes = Array.isArray(afterMap.notes) ? afterMap.notes.map(String) : [];
  let summary = `Added ${added} box${added === 1 ? '' : 'es'}`;
  if (notes.length) summary += `, repaired ${notes.length}: ${notes.join(', ')}`;
  line(summary + '.' + flushSuffix(flush.flushed, flush.dropped));
}

function usage() {
  process.stdout.write([
    'Usage: hos <command> [args]',
    '  hos init <team link> [--who Name]',
    '  hos claim <box path>',
    '  hos report <box path> "<text>"',
    '  hos need "<text>" [--box <box path>]',
    '  hos done <box path>',
    '  hos map-import <file>',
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
    case 'report': return cmdReport(rest);
    case 'need': return cmdNeed(rest);
    case 'done': return cmdDone(rest);
    case 'map-import': return cmdMapImport(rest);
    default:
      fail(`Unknown hos command "${cmd}". Try: init, claim, report, need, done, map-import.`);
  }
}

main().catch((e) => fail(`hos failed: ${e && e.message ? e.message : e}`));
