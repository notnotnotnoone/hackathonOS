// HackathonOS: one page, one JSON file, no dependencies.
// In the source repo: node server.js            -> only this computer (key "1" = Owner)
//                     node server.js --share    -> teammates on the same network, one key per person
// Installed layout:   node .canvas/server.js --share (UI from .canvas/ui, data from .canvas/data)
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const qr = require('./qr');

const PORT = Number(process.env.PORT) || 4000;
const SHARE = process.argv.includes('--share');
// Prefer the installed layout when ui/index.html sits next to this file.
const INSTALLED = fs.existsSync(path.join(__dirname, 'ui', 'index.html'));
const DIR = INSTALLED ? path.join(__dirname, 'data') : path.join(__dirname, '.canvas', 'data');
const DIST = INSTALLED ? path.join(__dirname, 'ui') : path.join(__dirname, 'web', 'dist');
const FILE = process.env.HOS_MAP || path.join(DIR, 'map.json');
const KEYS_FILE = process.env.HOS_KEYS || path.join(DIR, 'keys.json');
const HISTORY_DIR = path.join(path.dirname(FILE), 'history');
const MAX_HISTORY = 50;
const MAX_STREAMS = 50;
const PING_MS = 20000;
const DEFAULT_PEOPLE = ['Owner', 'Jeremy', 'Gretzky'];

function argValue(name) {
  const eq = process.argv.find((a) => a.startsWith(name + '='));
  if (eq) return eq.slice(name.length + 1);
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) return process.argv[i + 1];
  return '';
}

function parsePeople() {
  const raw = argValue('--people');
  const list = (raw ? raw.split(',') : DEFAULT_PEOPLE)
    .map((s) => String(s ?? '').trim().slice(0, 40))
    .filter(Boolean);
  const unique = [...new Set(list)];
  return unique.length ? unique : DEFAULT_PEOPLE.slice();
}
const PEOPLE = parsePeople();
const OWNER_NAME = PEOPLE[0];
const MISSING = Symbol('missing');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
};

const empty = () => ({ revision: 0, idea: '', open: false, boxes: [], links: [], slice: [], needs: [] });

const id = () => crypto.randomBytes(4).toString('hex');
const text = (v, max = 2000) => String(v ?? '').slice(0, max);
const need = (map, from, box, msg, by) => {
  const entry = { id: id(), from: text(from, 40), box, text: text(msg, 500) };
  if (by) entry.by = text(by, 40);
  map.needs.push(entry);
  return entry;
};

/**
 * Apply one op to a cloned map. `actor` carries the key's person:
 * { person, owner, who, refused }. Non-owner imports use it to turn top-level
 * draft boxes (and links) into needs-you requests instead of applying them.
 */
function apply(map, op, actor = {}) {
  const person = actor.person || '';
  const box = map.boxes.find((b) => b.id === op.id);
  switch (op.op) {
    case 'idea': map.idea = text(op.text, 5000); break;
    case 'add':
      map.boxes.push({
        id: id(), parent: op.parent || null, title: text(op.title, 60) || 'New box', note: '',
        x: Number(op.x) || 0, y: Number(op.y) || 0, status: 'ghost', owner: '',
      });
      break;
    case 'edit':
      if (!box) break;
      if ('title' in op) box.title = text(op.title, 60);
      if ('note' in op) box.note = text(op.note);
      if ('x' in op) box.x = Number(op.x) || 0;
      if ('y' in op) box.y = Number(op.y) || 0;
      if (['ghost', 'building', 'solid'].includes(op.status)) box.status = op.status;
      break;
    case 'delete': {
      const gone = new Set([op.id]);
      for (let grew = true; grew;) {
        grew = false;
        for (const b of map.boxes) if (gone.has(b.parent) && !gone.has(b.id)) { gone.add(b.id); grew = true; }
      }
      map.boxes = map.boxes.filter((b) => !gone.has(b.id));
      map.links = map.links.filter(([a, b]) => !gone.has(a) && !gone.has(b));
      map.slice = map.slice.filter((s) => !gone.has(s));
      map.needs = map.needs.filter((n) => !gone.has(n.box));
      break;
    }
    case 'link': {
      const i = map.links.findIndex(([a, b]) => (a === op.a && b === op.b) || (a === op.b && b === op.a));
      if (i >= 0) map.links.splice(i, 1);
      else if (op.a !== op.b) map.links.push([op.a, op.b]);
      break;
    }
    case 'trace':
      if (!box) break;
      map.slice = map.slice.includes(op.id) ? map.slice.filter((s) => s !== op.id) : [...map.slice, op.id];
      break;
    case 'build':
      for (const b of map.boxes) if (map.slice.includes(b.id) && b.status === 'ghost') b.status = 'building';
      break;
    case 'open': map.open = !map.open; break;
    case 'claim':
      if (box && map.open && !box.owner) {
        box.owner = text(op.who, 40);
        if (person) box.by = person;
        box.status = 'building';
        box.claimedAt = new Date().toISOString();
      }
      break;
    case 'report':
      if (!box) break;
      box.report = { text: text(op.text, 500), who: text(op.who, 40), at: new Date().toISOString() };
      if (person) box.report.by = person;
      break;
    case 'release':
      if (box) { box.owner = ''; box.status = 'ghost'; delete box.by; }
      break;
    case 'done':
      if (box) need(map, box.owner || op.who, box.id, `finished "${box.title}". Check it.`, person);
      break;
    case 'flag': need(map, op.who, box ? box.id : null, op.text, person); break;
    case 'resolve': {
      const n = map.needs.find((x) => x.id === op.id);
      if (!n) break;
      const target = map.boxes.find((b) => b.id === n.box);
      if (target && op.solid) target.status = 'solid';
      map.needs = map.needs.filter((x) => x !== n);
      break;
    }
    case 'import': {
      const slug = (v) => String(v ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'box';
      const notes = [];
      const beforeImport = actor && actor.person && !actor.owner ? cloneMap({ boxes: map.boxes, links: map.links }) : null;
      if (!Array.isArray(map.boxes)) map.boxes = [];
      if (!Array.isArray(map.links)) map.links = [];
      const existing = map.boxes.slice();
      const draft = Array.isArray(op.boxes) ? op.boxes : [];
      const rawLinks = Array.isArray(op.links) ? op.links : [];
      const byId = new Map(existing.map((b) => [b.id, b]));
      const pathsOf = (boxes) => {
        const cache = new Map();
        const pathOf = (b, seen) => {
          if (!b) return '';
          if (cache.has(b.id)) return cache.get(b.id);
          if (seen.has(b.id)) return slug(b.title);
          seen.add(b.id);
          const p = b.parent ? byId.get(b.parent) : null;
          const s = p ? `${pathOf(p, seen)}/${slug(b.title)}` : slug(b.title);
          cache.set(b.id, s);
          return s;
        };
        const out = new Map();
        for (const b of boxes) {
          if (!b || !b.id) continue;
          const p = pathOf(b, new Set());
          if (!out.has(p)) out.set(p, b.id);
        }
        return out;
      };
      const normPath = (v) => String(v ?? '').trim().replace(/^\/+|\/+$/g, '').toLowerCase();
      const freshId = () => { let n; do { n = id(); } while (byId.has(n)); return n; };
      const added = [];
      for (const raw of draft) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { notes.push('skipped an entry that was not a box'); continue; }
        const title = text(raw.title, 60) || 'New box';
        // A draft box that already exists (same title, same level) is kept, not duplicated.
        const rawParent = typeof raw.parent === 'string' ? raw.parent.trim() : '';
        const same = existing.find((e) => e.title.toLowerCase() === title.toLowerCase()
          && (rawParent ? e.parent === rawParent : !e.parent));
        if (same) continue;
        let bid = typeof raw.id === 'string' ? raw.id.trim().slice(0, 40) : '';
        if (!bid) bid = freshId();
        else if (byId.has(bid)) { bid = freshId(); notes.push(`new id for '${title}' (duplicate id)`); }
        let status = raw.status;
        if (status === undefined || status === null || status === '') status = 'ghost';
        if (!['ghost', 'building', 'solid'].includes(status)) {
          notes.push(`status "${text(raw.status, 40)}" -> ghost on '${title}'`);
          status = 'ghost';
        }
        const nx = Number(raw.x), ny = Number(raw.y);
        const placed = raw.x !== undefined && raw.x !== null && raw.y !== undefined && raw.y !== null && Number.isFinite(nx) && Number.isFinite(ny);
        const box = {
          id: bid, parent: null, title, note: text(raw.note, 2000),
          x: placed ? nx : null, y: placed ? ny : null, status, owner: '',
        };
        box._rawParent = raw.parent;
        byId.set(bid, box);
        added.push(box);
      }
      // Resolve parent ids directly first, then parent paths (including paths of imported boxes).
      const unresolved = new Set(added);
      for (const b of added) {
        const rp = b._rawParent;
        if (typeof rp !== 'string' || !rp.trim()) { b.parent = null; unresolved.delete(b); continue; }
        const clean = rp.trim();
        if (clean !== b.id && byId.has(clean)) { b.parent = clean; unresolved.delete(b); continue; }
      }
      for (let pass = 0; pass <= added.length && unresolved.size; pass++) {
        const candidates = existing.concat(added);
        const pathMap = pathsOf(candidates);
        let changed = false;
        for (const b of [...unresolved]) {
          const clean = b._rawParent.trim();
          const target = pathMap.get(normPath(clean));
          if (target && target !== b.id) { b.parent = target; unresolved.delete(b); changed = true; }
        }
        if (!changed) break;
      }
      for (const b of unresolved) {
        if (typeof b._rawParent === 'string' && b._rawParent.trim()) notes.push(`cleared missing parent on '${b.title}'`);
        b.parent = null;
      }
      // Break any parent loops introduced by the draft.
      for (const b of added) {
        let cur = b, seen = new Set(), loop = false;
        while (cur) {
          if (seen.has(cur.id)) { loop = true; break; }
          seen.add(cur.id);
          cur = cur.parent ? byId.get(cur.parent) : null;
        }
        if (loop) { b.parent = null; notes.push(`cleared looped parent on '${b.title}'`); }
      }
      let maxX = null;
      for (const b of existing.concat(added)) if (Number.isFinite(b.x) && (maxX === null || b.x > maxX)) maxX = b.x;
      let slot = 0;
      for (const b of added) {
        if (b.x === null || b.y === null) {
          b.x = (maxX === null ? 40 : Math.max(maxX + 210, 40)) + slot * 210;
          b.y = 60;
          slot += 1;
        }
        delete b._rawParent;
      }
      map.boxes.push(...added);
      const finalPaths = pathsOf(map.boxes);
      const resolveRef = (ref) => {
        if (typeof ref !== 'string' || !ref.trim()) return null;
        const r = ref.trim();
        if (byId.has(r)) return r;
        const viaPath = finalPaths.get(normPath(r));
        if (viaPath) return viaPath;
        // Drafts name link ends by box title ("Voice"); take the first box with that title.
        const viaTitle = map.boxes.find((b) => String(b.title).toLowerCase() === r.toLowerCase());
        return viaTitle ? viaTitle.id : null;
      };
      for (const link of rawLinks) {
        if (!Array.isArray(link) || link.length < 2) { notes.push('dropped a malformed link'); continue; }
        const a = resolveRef(link[0]), b = resolveRef(link[1]);
        if (!a || !b) { notes.push(`dropped link "${text(link[0], 40)}" -> "${text(link[1], 40)}"`); continue; }
        if (a === b) { notes.push(`dropped link from '${byId.get(a).title}' to itself`); continue; }
        if (map.links.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) continue;
        map.links.push([a, b]);
      }
      // Non-owners may add child boxes only. Top-level draft boxes and any links
      // become calm needs-you requests; children under an existing box still land.
      if (beforeImport) {
        const finalAdded = added.filter((b) => map.boxes.includes(b));
        const refusedRoots = finalAdded.filter((b) => !b.parent);
        const refusedIds = new Set(refusedRoots.map((b) => b.id));
        for (let grew = true; grew;) {
          grew = false;
          for (const b of finalAdded) {
            if (b.parent && refusedIds.has(b.parent) && !refusedIds.has(b.id)) { refusedIds.add(b.id); grew = true; }
          }
        }
        const kept = finalAdded.filter((b) => !refusedIds.has(b.id));
        map.boxes = [...beforeImport.boxes, ...kept];
        map.links = beforeImport.links;
        const who = actor.who || person;
        let firstNeedsId = null;
        const request = (what, boxId = null) => {
          const entry = need(map, who, boxId, `${person} asked to ${what}`, person);
          if (!firstNeedsId) firstNeedsId = entry.id;
          return entry;
        };
        for (const b of refusedRoots) request(`add top-level box "${b.title}"`);
        for (const link of rawLinks) {
          if (!Array.isArray(link) || link.length < 2) continue;
          request(`link "${text(link[0], 40)}" and "${text(link[1], 40)}"`);
        }
        if (refusedRoots.length && !kept.length) actor.refused = firstNeedsId || 'owner-only';
      }
      // The POST handler writes the map (JSON.stringify skips this undefined first read),
      // then spreads it into the response (second read carries the notes to the client).
      let noteReads = 0;
      Object.defineProperty(map, 'notes', {
        enumerable: true, configurable: true,
        get() { noteReads += 1; return noteReads === 1 ? undefined : notes; },
      });
      return notes;
    }
    default: throw new Error('unknown op');
  }
}

// ---- Store: one canonical map, revisioned history, and bad-file safety ------

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const cloneMap = (m) => JSON.parse(JSON.stringify(m));

class BadMap extends Error {}

/** Normalise a parsed map.json. Missing arrays/fields are coerced; bad entries are dropped. */
function normalizeMap(raw) {
  if (!isPlainObject(raw)) throw new BadMap('map must be a JSON object');
  for (const key of ['boxes', 'links', 'slice', 'needs']) {
    if (raw[key] !== undefined && raw[key] !== null && !Array.isArray(raw[key])) {
      throw new BadMap(`${key} must be an array`);
    }
  }
  const out = { ...raw };
  delete out._who;
  delete out._by;
  const rev = Number(raw.revision);
  out.revision = Number.isFinite(rev) && rev > 0 ? Math.floor(rev) : 0;
  out.idea = text(raw.idea, 5000);
  out.open = !!raw.open;

  const boxes = [];
  const ids = new Set();
  for (const b of Array.isArray(raw.boxes) ? raw.boxes : []) {
    if (!isPlainObject(b)) continue;
    const bid = text(b.id, 100);
    if (!bid || ids.has(bid)) continue;
    ids.add(bid);
    const box = { ...b };
    box.id = bid;
    box.parent = typeof b.parent === 'string' && b.parent ? text(b.parent, 100) : null;
    box.title = text(b.title, 60);
    box.note = text(b.note, 2000);
    const x = Number(b.x);
    const y = Number(b.y);
    box.x = Number.isFinite(x) ? x : 0;
    box.y = Number.isFinite(y) ? y : 0;
    box.status = ['ghost', 'building', 'solid'].includes(b.status) ? b.status : 'ghost';
    box.owner = text(b.owner, 40);
    boxes.push(box);
  }
  const byId = new Map(boxes.map((b) => [b.id, b]));
  for (const b of boxes) {
    if (b.parent && (!byId.has(b.parent) || b.parent === b.id)) b.parent = null;
  }
  for (const b of boxes) {
    let cur = b;
    const path = new Set();
    while (cur) {
      if (path.has(cur.id)) { cur.parent = null; break; }
      path.add(cur.id);
      cur = cur.parent ? byId.get(cur.parent) : null;
    }
  }

  const links = [];
  for (const l of Array.isArray(raw.links) ? raw.links : []) {
    if (!Array.isArray(l) || l.length < 2) continue;
    const a = text(l[0], 100);
    const b = text(l[1], 100);
    if (!ids.has(a) || !ids.has(b)) continue;
    links.push([a, b]);
  }

  const slice = [];
  const inSlice = new Set();
  for (const s of Array.isArray(raw.slice) ? raw.slice : []) {
    const sid = text(s, 100);
    if (ids.has(sid) && !inSlice.has(sid)) { inSlice.add(sid); slice.push(sid); }
  }

  const needs = [];
  const needIds = new Set();
  for (const n of Array.isArray(raw.needs) ? raw.needs : []) {
    if (!isPlainObject(n)) continue;
    let box = null;
    if (n.box !== undefined && n.box !== null && n.box !== '') {
      if (typeof n.box !== 'string' || !ids.has(n.box)) continue;
      box = n.box;
    }
    let nid = text(n.id, 100);
    if (!nid || needIds.has(nid)) {
      do { nid = id(); } while (needIds.has(nid));
    }
    needIds.add(nid);
    needs.push({ ...n, id: nid, from: text(n.from, 40), box, text: text(n.text, 500) });
  }

  out.boxes = boxes;
  out.links = links;
  out.slice = slice;
  out.needs = needs;
  return out;
}

const safeTime = (d = new Date()) => d.toISOString().replace(/:/g, '-');
function timeFromSafe(s) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})\.(\d{3})Z$/.exec(s);
  return m ? `${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z` : null;
}

function historyFiles() {
  let names;
  try { names = fs.readdirSync(HISTORY_DIR); } catch { return []; }
  const out = [];
  for (const name of names) {
    const m = /^(\d+)-(.+)\.json$/.exec(name);
    if (!m) continue;
    const revision = Number(m[1]);
    if (!Number.isSafeInteger(revision)) continue;
    const file = path.join(HISTORY_DIR, name);
    let stat;
    try { stat = fs.statSync(file); } catch { continue; }
    out.push({ name, file, revision, at: timeFromSafe(m[2]) || stat.mtime.toISOString() });
  }
  out.sort((a, b) => a.revision - b.revision || a.name.localeCompare(b.name));
  return out;
}

function writeAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

function saveHistory(map, who, by) {
  fs.mkdirSync(HISTORY_DIR, { recursive: true });
  const snapshot = { ...map };
  if (who) snapshot._who = who;
  if (by) snapshot._by = by;
  const name = `${map.revision}-${safeTime()}.json`;
  writeAtomic(path.join(HISTORY_DIR, name), JSON.stringify(snapshot, null, 2));
  const files = historyFiles();
  for (let i = 0; i < files.length - MAX_HISTORY; i++) {
    try { fs.unlinkSync(files[i].file); } catch {}
  }
}

function readSnapshotFile(file) {
  try {
    return normalizeMap(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch {
    return null;
  }
}

function loadNewestHistory() {
  const files = historyFiles().reverse();
  for (const h of files) {
    const map = readSnapshotFile(h.file);
    if (map) return map;
  }
  return null;
}

function findSnapshot(revision) {
  const files = historyFiles().reverse();
  for (const h of files) {
    if (h.revision === revision) return readSnapshotFile(h.file);
  }
  return null;
}

function listHistory() {
  return historyFiles().reverse().map((h) => {
    let who = '';
    let by = '';
    try {
      const raw = JSON.parse(fs.readFileSync(h.file, 'utf8'));
      if (isPlainObject(raw) && typeof raw._who === 'string') who = text(raw._who, 40);
      if (isPlainObject(raw) && typeof raw._by === 'string') by = text(raw._by, 40);
    } catch {}
    return { revision: h.revision, at: h.at, ...(who ? { who } : {}), ...(by ? { by } : {}) };
  });
}

let current = null; // last good map
let lastRaw = null; // raw map.json content we last read or wrote
let broken = false; // a broken-file episode is active (notice added once)

/** Read the disk map when it changed; corrupt files keep the last good map alive. */
function syncFromDisk() {
  if (!fs.existsSync(FILE)) {
    if (lastRaw !== MISSING || !current) {
      lastRaw = MISSING;
      broken = false;
      current = loadNewestHistory() || empty();
      broadcastMap();
    }
    return current;
  }
  let raw;
  try {
    raw = fs.readFileSync(FILE, 'utf8');
  } catch (e) {
    if (!current) current = loadNewestHistory() || empty();
    return current;
  }
  if (raw === lastRaw && current) return current;
  try {
    const next = normalizeMap(JSON.parse(raw));
    current = next;
    lastRaw = raw;
    broken = false;
    broadcastMap();
    return current;
  } catch (e) {
    lastRaw = raw;
    if (!current) current = loadNewestHistory() || empty();
    if (!broken) {
      broken = true;
      const rev = current.revision;
      const notice = `map.json was broken; serving last good version (rev ${rev})`;
      console.warn(`[hos] ${notice} (${e.message})`);
      current = { ...current, needs: [...current.needs, { id: id(), from: 'server', box: null, text: notice }] };
      broadcastMap();
    }
    return current;
  }
}

/** Push the full current map to every open /api/stream client. */
function broadcastMap() {
  if (!streamClients.size || !current) return;
  const frame = `event: map\ndata: ${JSON.stringify(current)}\n\n`;
  for (const res of [...streamClients]) {
    try {
      res.write(frame);
    } catch {
      streamClients.delete(res);
      try { res.destroy(); } catch {}
    }
  }
}

function saveChange(map, who, by) {
  const raw = JSON.stringify(map, null, 2);
  writeAtomic(FILE, raw);
  lastRaw = raw;
  broken = false;
  current = map;
  saveHistory(map, who, by);
}

/** Assign the next revision and persist map.json plus a history snapshot. */
function commitChange(map, who, by) {
  const base = current && Number.isInteger(current.revision) ? current.revision : 0;
  map.revision = base + 1;
  saveChange(map, who, by);
  broadcastMap();
  return map;
}

function whoOf(op) {
  return isPlainObject(op) && typeof op.who === 'string' && op.who.trim() ? text(op.who, 40) : '';
}

const isNonNegInt = (v) => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Catch malformed known ops before apply(). Unknown/future ops (import, report) go to apply(). */
function validateOp(op) {
  if (!isPlainObject(op)) return 'op must be a JSON object';
  if (typeof op.op !== 'string' || !op.op) return 'missing op name';
  if (op.baseRevision !== undefined && op.baseRevision !== null && !isNonNegInt(op.baseRevision)) {
    return 'baseRevision must be a non-negative integer';
  }
  if (op.who !== undefined && op.who !== null && typeof op.who !== 'string') return 'who must be a string';
  switch (op.op) {
    case 'idea':
      if (typeof op.text !== 'string') return 'idea needs text';
      break;
    case 'add':
      if (op.parent !== undefined && op.parent !== null && typeof op.parent !== 'string') return 'add parent must be a string or null';
      if (op.title !== undefined && typeof op.title !== 'string') return 'add title must be a string';
      if (op.x !== undefined && (typeof op.x !== 'number' || !Number.isFinite(op.x))) return 'add x must be a number';
      if (op.y !== undefined && (typeof op.y !== 'number' || !Number.isFinite(op.y))) return 'add y must be a number';
      break;
    case 'edit':
      if (typeof op.id !== 'string' || !op.id) return 'edit needs id';
      if (op.title !== undefined && typeof op.title !== 'string') return 'edit title must be a string';
      if (op.note !== undefined && typeof op.note !== 'string') return 'edit note must be a string';
      if (op.x !== undefined && (typeof op.x !== 'number' || !Number.isFinite(op.x))) return 'edit x must be a number';
      if (op.y !== undefined && (typeof op.y !== 'number' || !Number.isFinite(op.y))) return 'edit y must be a number';
      if (op.status !== undefined && !['ghost', 'building', 'solid'].includes(op.status)) return 'edit status is invalid';
      break;
    case 'delete':
    case 'trace':
    case 'release':
      if (typeof op.id !== 'string' || !op.id) return `${op.op} needs id`;
      break;
    case 'claim':
      if (typeof op.id !== 'string' || !op.id) return 'claim needs id';
      if (typeof op.who !== 'string' || !op.who) return 'claim needs who';
      break;
    case 'done':
      if (typeof op.id !== 'string' || !op.id) return 'done needs id';
      break;
    case 'link':
      if (typeof op.a !== 'string' || !op.a || typeof op.b !== 'string' || !op.b) return 'link needs a and b';
      break;
    case 'flag':
      if (typeof op.who !== 'string' || !op.who) return 'flag needs who';
      if (typeof op.text !== 'string') return 'flag needs text';
      if (op.id !== undefined && op.id !== null && typeof op.id !== 'string') return 'flag id must be a string or null';
      break;
    case 'resolve':
      if (typeof op.id !== 'string' || !op.id) return 'resolve needs id';
      if (op.solid !== undefined && typeof op.solid !== 'boolean') return 'resolve solid must be a boolean';
      break;
    case 'open':
    case 'build':
      break;
    case 'restore':
      if (!isNonNegInt(op.revision)) return 'restore needs an integer revision';
      break;
    default:
      break;
  }
  return '';
}

/** A malformed op that names who becomes a needs-you entry (and a new revision). */
function noteBadOp(op, message, by) {
  const who = whoOf(op);
  if (!who) return false;
  const map = cloneMap(current || empty());
  const entry = { id: id(), from: who, box: null, text: text(`Could not apply op: ${message}`, 500) };
  if (by) entry.by = text(by, 40);
  map.needs.push(entry);
  commitChange(map, who, by);
  return true;
}

// ---- Team keys and identity -------------------------------------------------

function randomKey(taken) {
  for (;;) {
    const k = crypto.randomBytes(4).toString('hex');
    if (!taken.has(k)) return k;
  }
}

/** Read keys.json (or HOS_KEYS), keeping existing keys and adding any missing person. */
function loadOrCreateKeys() {
  let raw = null;
  try { raw = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8')); } catch {}
  const stored = isPlainObject(raw) ? raw : {};
  const keys = {};
  const taken = new Set();
  for (const p of PEOPLE) {
    const val = stored[p];
    if (typeof val === 'string' && /^[a-z0-9]{6,64}$/i.test(val) && !taken.has(val)) {
      keys[p] = val.toLowerCase();
      taken.add(keys[p]);
    }
  }
  for (const p of PEOPLE) {
    if (!keys[p]) {
      keys[p] = randomKey(taken);
      taken.add(keys[p]);
    }
  }
  const same = isPlainObject(raw)
    && Object.keys(stored).length === PEOPLE.length
    && PEOPLE.every((p) => stored[p] === keys[p]);
  if (!same) writeAtomic(KEYS_FILE, JSON.stringify(keys, null, 2) + '\n');
  return keys;
}

const KEY_TO_PERSON = SHARE ? loadOrCreateKeys() : null;
const LOCAL_PERSON = DEFAULT_PEOPLE[0];
const LOCAL_PEOPLE = DEFAULT_PEOPLE.slice();

/** Map the request key (x-hos header or ?key=) to a person, or null on a bad key. */
function identify(req, url) {
  const header = req.headers['x-hos'];
  const supplied = typeof header === 'string' && header !== '' ? header : String(url.searchParams.get('key') || '');
  if (!SHARE) {
    if (supplied !== '1') return null;
    return { person: LOCAL_PERSON, owner: true, people: LOCAL_PEOPLE.slice(), local: true };
  }
  for (const p of PEOPLE) {
    if (KEY_TO_PERSON[p] === supplied) return { person: p, owner: p === OWNER_NAME, people: PEOPLE.slice(), local: false };
  }
  return null;
}

/** Why a non-owner's op is owner-only, or null when the caller may do it. */
function ownerOnlyReason(map, op, person) {
  const box = typeof op.id === 'string' ? map.boxes.find((b) => b.id === op.id) : null;
  const top = !!box && !box.parent;
  switch (op.op) {
    case 'add':
      return op.parent ? null : { what: `add a top-level box "${text(op.title, 60) || 'New box'}"`, box: null };
    case 'idea': return { what: 'change the idea', box: null };
    case 'open': return { what: map.open ? 'close the map' : 'open the map', box: null };
    case 'build': return { what: 'build the traced slice', box: null };
    case 'trace':
      return box ? { what: `${map.slice.includes(box.id) ? 'untrace' : 'trace'} "${box.title}"`, box: box.id } : null;
    case 'restore': return { what: `restore revision ${op.revision}`, box: null };
    case 'link': {
      const a = map.boxes.find((b) => b.id === op.a);
      const b = map.boxes.find((x) => x.id === op.b);
      const exists = map.links.some(([x, y]) => (x === op.a && y === op.b) || (x === op.b && y === op.a));
      return {
        what: `${exists ? 'unlink' : 'link'} "${a ? a.title : op.a}" ${exists ? 'from' : 'and'} "${b ? b.title : op.b}"`,
        box: a ? a.id : null,
      };
    }
    case 'delete': return top ? { what: `delete "${box.title}"`, box: box.id } : null;
    case 'edit':
      if (!top) return null;
      if (typeof op.title === 'string' && text(op.title, 60) !== box.title) {
        return { what: `rename "${box.title}" to "${text(op.title, 60)}"`, box: box.id };
      }
      return null;
    case 'resolve': {
      const n = map.needs.find((x) => x.id === op.id);
      if (!n) return null;
      const creator = n.by || n.from;
      if (creator === person && !op.solid) return null;
      return { what: op.solid ? 'mark a needs item built' : 'resolve a needs item', box: n.box || null };
    }
    default: return null;
  }
}

const streamClients = new Set(); // open /api/stream responses
let opQueue = Promise.resolve();
function enqueue(task) {
  const run = opQueue.then(task, task);
  opQueue = run.then(() => undefined, () => undefined);
  return run;
}

function send(res, code, body, type = 'application/json') {
  const headers = { 'content-type': type, 'cache-control': 'no-store' };
  if (type !== 'application/json') headers['content-length'] = Buffer.byteLength(body);
  res.writeHead(code, headers);
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

// Serves the built React page from DIST. Paths stay inside DIST.
function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 404, { error: 'not found' });
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return send(res, 400, { error: 'bad path' }); }
  if (rel.includes('\0')) return send(res, 400, { error: 'bad path' });
  if (rel === '/' || rel === '') rel = '/index.html';
  const root = path.resolve(DIST);
  const file = path.resolve(root, rel.replace(/^[/\\]+/, ''));
  if (file !== root && !file.startsWith(root + path.sep)) return send(res, 404, { error: 'not found' });
  let stat;
  try { stat = fs.statSync(file); } catch { stat = null; }
  if (!stat || !stat.isFile()) {
    if (file === path.join(root, 'index.html')) {
      return send(res, 503, 'The page is not built yet. Run "npm install" then "npm run build" inside web/ first.', 'text/plain; charset=utf-8');
    }
    return send(res, 404, { error: 'not found' });
  }
  const body = fs.readFileSync(file);
  res.writeHead(200, {
    'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'content-length': body.length,
    'cache-control': 'no-store',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

try { syncFromDisk(); } catch (e) { console.warn(`[hos] could not read map at startup: ${e.message}`); current = current || empty(); }

const server = http.createServer((req, res) => {
  try {
    // Refuse other hostnames when private, so a web page can't reach us by DNS tricks.
    const host = (req.headers.host || '').replace(/:\d+$/, '');
    if (!SHARE && !['localhost', '127.0.0.1'].includes(host)) return send(res, 403, { error: 'bad host' });

    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      // The key (x-hos header or ?key= for streams) decides who is calling.
      const ident = identify(req, url);
      if (!ident) return send(res, 401, { error: 'bad key' });

      if (req.method === 'GET' && url.pathname === '/api/me') {
        return send(res, 200, { person: ident.person, owner: ident.owner, people: ident.people, local: ident.local, streams: streamClients.size });
      }
      if (req.method === 'GET' && url.pathname === '/api/share') {
        if (!SHARE) return send(res, 404, { error: 'share mode is off' });
        if (!ident.owner) return send(res, 403, { error: 'owner only' });
        return send(res, 200, shareInfo());
      }
      if (req.method === 'GET' && url.pathname === '/api/stream') {
        if (streamClients.size >= MAX_STREAMS) return send(res, 503, { error: 'too many streams' });
        const initial = syncFromDisk();
        res.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-store, no-transform',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
        });
        req.socket.setTimeout(0);
        req.socket.setNoDelay(true);
        streamClients.add(res);
        res.write('retry: 1000\n\n');
        res.write(`event: map\ndata: ${JSON.stringify(initial)}\n\n`);
        const ping = setInterval(() => {
          if (res.writableEnded || res.destroyed) {
            clearInterval(ping);
            streamClients.delete(res);
            return;
          }
          try { res.write(': ping\n\n'); } catch {
            clearInterval(ping);
            streamClients.delete(res);
          }
        }, PING_MS);
        let closed = false;
        const cleanup = () => {
          if (closed) return;
          closed = true;
          clearInterval(ping);
          streamClients.delete(res);
        };
        req.on('close', cleanup);
        res.on('close', cleanup);
        res.on('error', cleanup);
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/map') {
        return send(res, 200, { ...syncFromDisk(), file: FILE });
      }
      if (req.method === 'GET' && url.pathname === '/api/history') {
        return send(res, 200, listHistory());
      }
      if (req.method === 'POST' && url.pathname === '/api/op') {
        let body = '';
        let tooBig = false;
        req.on('data', (c) => {
          body += c;
          if (body.length > 1e5) { tooBig = true; req.destroy(); }
        });
        req.on('end', () => {
          if (tooBig) return;
          enqueue(() => {
            try {
              let op;
              try {
                op = JSON.parse(body);
              } catch (e) {
                return send(res, 400, { error: `bad JSON: ${e.message}` });
              }
              syncFromDisk();
              const problem = validateOp(op);
              if (problem) {
                noteBadOp(op, problem, ident.person);
                return send(res, 400, { error: problem });
              }
              const base = current.revision;
              const rebased = isNonNegInt(op.baseRevision) && op.baseRevision < base;
              const who = whoOf(op);
              const refuse = (what, boxId) => {
                const m = cloneMap(current);
                const entry = need(m, who || ident.person, boxId || null, `${ident.person} asked to ${what}`, ident.person);
                commitChange(m, who || ident.person, ident.person);
                return send(res, 200, { refused: true, reason: 'owner-only', needsId: entry.id });
              };
              let map;
              if (op.op === 'restore') {
                if (!ident.owner) return refuse(`restore revision ${op.revision}`, null);
                const snapshot = findSnapshot(op.revision);
                if (!snapshot) {
                  const msg = `unknown revision ${op.revision}`;
                  noteBadOp(op, msg, ident.person);
                  return send(res, 400, { error: msg });
                }
                map = snapshot;
              } else {
                if (!ident.owner && op.op !== 'import') {
                  const reason = ownerOnlyReason(current, op, ident.person);
                  if (reason) return refuse(reason.what, reason.box);
                }
                map = cloneMap(current);
                const actor = { person: ident.person, owner: ident.owner, who, refused: null };
                try {
                  apply(map, op, actor);
                } catch (e) {
                  const msg = e && e.message ? String(e.message) : 'bad op';
                  noteBadOp(op, msg, ident.person);
                  return send(res, 400, { error: msg });
                }
                if (actor.refused) {
                  commitChange(map, who || ident.person, ident.person);
                  return send(res, 200, { refused: true, reason: 'owner-only', needsId: actor.refused });
                }
              }
              commitChange(map, who, ident.person);
              const payload = { ...map, file: FILE };
              if (rebased) payload.rebased = true;
              send(res, 200, payload);
            } catch (e) {
              send(res, 500, { error: e && e.message ? String(e.message) : 'server error' });
            }
          });
        });
        return;
      }
      return send(res, 404, { error: 'not found' });
    }

    // Everything else is the built React app (source: web/dist, installed: ui/).
    return serveStatic(req, res, url.pathname);
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

function networkAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal && !out.includes(a.address)) out.push(a.address);
    }
  }
  out.push('localhost');
  return out;
}

/** Addresses worth putting in a QR code: LAN first, localhost only when no LAN address exists. */
function shareAddresses() {
  const all = networkAddresses();
  const lan = all.filter((a) => a !== 'localhost');
  return lan.length ? lan : ['localhost'];
}

/** Per-person share links with scannable SVG QR codes; served to the Owner only in --share mode. */
function shareInfo() {
  const addresses = shareAddresses();
  return {
    addresses,
    people: PEOPLE.map((person) => ({
      person,
      owner: person === OWNER_NAME,
      links: addresses.map((address) => {
        const link = `http://${address}:${PORT}/#${KEY_TO_PERSON[person]}`;
        return { address, url: link, svg: qr.svg(link) };
      }),
    })),
  };
}

server.listen(PORT, SHARE ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`HackathonOS: http://localhost:${PORT}`);
  if (!SHARE) return;
  for (const addr of networkAddresses()) {
    for (const p of PEOPLE) console.log(`${p}: http://${addr}:${PORT}/#${KEY_TO_PERSON[p]}`);
  }
  const qrAddresses = shareAddresses();
  const ansi = !!process.stdout.isTTY;
  console.log('\nScan a QR code to open that person\'s link on a phone or another laptop:');
  for (const addr of qrAddresses) {
    for (const p of PEOPLE) {
      const link = `http://${addr}:${PORT}/#${KEY_TO_PERSON[p]}`;
      console.log(`\n${p} (${addr}):\n${qr.terminal(link, { ansi })}`);
    }
  }
});
