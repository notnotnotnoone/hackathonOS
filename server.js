// HackathonOS: one page, one JSON file, no dependencies.
// In the source repo: node server.js            -> only this computer (key "1", local mode)
//                     node server.js --share    -> teammates on the same network, one shared team key
// Installed layout:   node .canvas/server.js --share (UI from .canvas/ui, data from .canvas/data)
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const qr = require('./qr');
const ownership = require(fs.existsSync(path.join(__dirname, 'ownership.js')) ? './ownership' : './tools/ownership');
// ---- behaviors: per-behavior Markdown store, mentions index and conflict checks ----
const behaviorsTool = (() => {
  for (const candidate of ['./behaviors', './tools/behaviors']) {
    try {
      return require(candidate);
    } catch (e) {
      if (!e || e.code !== 'MODULE_NOT_FOUND') throw e;
    }
  }
  throw new Error('missing behaviors helper (tools/behaviors.js)');
})();
// ---- activity feed: append-only events.jsonl tail + live push (tools/feed.js) ----
const feed = require(fs.existsSync(path.join(__dirname, 'feed.js')) ? './feed' : './tools/feed');
// ---- never-lock-list: shared pattern lists live in tools/ (or beside an installed server) ----
const listsTool = (() => {
  for (const candidate of ['./lists', './tools/lists']) {
    try {
      return require(candidate);
    } catch (e) {
      if (!e || e.code !== 'MODULE_NOT_FOUND') throw e;
    }
  }
  throw new Error('missing lists helper (tools/lists.js)');
})();
// ---- north-star: goals, rubric and bounty stores beside map.json (tools/goals.js) ----
const goalsTool = (() => {
  for (const candidate of ['./goals', './tools/goals']) {
    try {
      return require(candidate);
    } catch (e) {
      if (!e || e.code !== 'MODULE_NOT_FOUND') throw e;
    }
  }
  throw new Error('missing goals helper (tools/goals.js)');
})();

// ---- spin: box levels, kept in levels.json beside map.json (tools/levels.js) ----
const levelsTool = require(fs.existsSync(path.join(__dirname, 'levels.js')) ? './levels' : './tools/levels');

const START_PORT = Number(process.env.PORT) || 4000;
let PORT = START_PORT;
const EXPLICIT_PORT = process.env.PORT !== undefined && String(process.env.PORT).trim() !== '';
const SHARE = process.argv.includes('--share');
// Prefer the installed layout when ui/index.html sits next to this file.
const INSTALLED = fs.existsSync(path.join(__dirname, 'ui', 'index.html'));
const DIR = INSTALLED ? path.join(__dirname, 'data') : path.join(__dirname, '.canvas', 'data');
const DIST = INSTALLED ? path.join(__dirname, 'ui') : path.join(__dirname, 'web', 'dist');
// Project folder root: the parent of .canvas when installed, else this repo folder.
const REPO_ROOT = INSTALLED ? path.dirname(__dirname) : __dirname;
const FILE = process.env.HOS_MAP || path.join(DIR, 'map.json');
const KEYS_FILE = process.env.HOS_KEYS || path.join(DIR, 'keys.json');
const PEOPLE_FILE = process.env.HOS_PEOPLE || path.join(path.dirname(FILE), 'people.json');
const HISTORY_DIR = path.join(path.dirname(FILE), 'history');
const BEHAVIORS_DIR = process.env.HOS_BEHAVIORS || path.join(path.dirname(FILE), 'behaviors');
behaviorsTool.setDir(BEHAVIORS_DIR);
const EVENTS_FILE = process.env.HOS_EVENTS || path.join(path.dirname(FILE), 'events.jsonl');
// command-center: agent session summaries, kept beside the map but outside its history.
const SESSIONS_FILE = process.env.HOS_SESSIONS || path.join(path.dirname(FILE), 'sessions.json');
// north-star: goals.json, rubric.json and bounties.json live beside map.json.
const GOALS_DIR = path.dirname(FILE);
const MAX_SESSIONS = 300;
const SESSION_KEEP_MS = 14 * 24 * 60 * 60 * 1000;
const SESSION_ID = /^(claude|opencode|antigravity):[A-Za-z0-9._-]{1,100}$/;
const MAX_HISTORY = 50;
const MAX_STREAMS = 50;
const PING_MS = 20000;
const MISSING = Symbol('missing');
const BOX_KINDS = ['frontend', 'backend'];
const IMPORTANCE = ['hero', 'core', 'sidequest'];
const MAX_CATEGORY = 200;
const GIT_HASH = /^[0-9a-f]{4,64}$/i;

// ---- stale-claims: quiet and auto-release clocks (one place, env-overridable) ----
// Fractional minutes are allowed so tests can use seconds-scale values.
const envMinutes = (name, fallback) => {
  const raw = process.env[name];
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
const QUIET_MINUTES = envMinutes('HOS_QUIET_MINUTES', 20);
const RELEASE_MINUTES = envMinutes('HOS_RELEASE_MINUTES', 45);
const WARN_MINUTES = 40;
const SWEEP_MS = envMinutes('HOS_SWEEP_MS', 30000);
// Ops that count as a signal from the work on a claimed box.
const SIGNAL_OPS = new Set(['claim', 'report', 'update', 'keep', 'flag', 'review']);
const formatMinutes = (m) => String(Math.round(m * 100) / 100);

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

const empty = () => ({ revision: 0, idea: '', open: false, boxes: [], links: [], slice: [], needs: [], laptops: {}, reviews: [] });

const id = () => crypto.randomBytes(4).toString('hex');
const text = (v, max = 2000) => String(v ?? '').slice(0, max);
/** Optional hygiene count: a non-negative whole number, or null when unknown (older client or failed check). */
const hygieneCount = (v) => {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
};
const need = (map, from, box, msg, by) => {
  const entry = { id: id(), from: text(from, 40), box, text: text(msg, 500) };
  if (by) entry.by = text(by, 40);
  map.needs.push(entry);
  return entry;
};

/** A refusal the caller sees but that needs no needs-you card. */
const quietError = (message) => Object.assign(new Error(message), { quiet: true });

/** The optional review fields: was the change visible, which commit passed and where it left main. */
function reviewExtras(r) {
  const out = {};
  if (r.visible === true) out.visible = true;
  // Only real hashes are kept: hos hands these to git.
  for (const key of ['commit', 'base']) {
    if (typeof r[key] === 'string' && GIT_HASH.test(r[key])) out[key] = r[key].toLowerCase();
  }
  return out;
}

/**
 * Apply one op to a cloned map. `actor` carries the person making the request
 * and the agent label from the op: { person, who }. Everyone has the same
 * rights, so every op applies directly.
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
    case 'edit': {
      if (!box) break;
      const titleChanging = 'title' in op && text(op.title, 60) !== box.title;
      const before = titleChanging ? new Map(map.boxes.map((b) => [b.id, { title: b.title, path: boxPathForWarnings(map.boxes, b) }])) : null;
      if ('title' in op) box.title = text(op.title, 60);
      if ('note' in op) box.note = text(op.note);
      if ('x' in op) box.x = Number(op.x) || 0;
      if ('y' in op) box.y = Number(op.y) || 0;
      if (['ghost', 'building', 'solid'].includes(op.status)) box.status = op.status;
      // box-behaviors: a rename (or a parent rename that changes paths) rewrites
      // affected front-matter homes to the stable box id so rules never orphan.
      if (before && typeof behaviorsTool.rewriteHomes === 'function') {
        for (const b of map.boxes) {
          const prev = before.get(b.id);
          if (!prev) continue;
          const nextPath = boxPathForWarnings(map.boxes, b);
          if (prev.title === b.title && prev.path === nextPath) continue;
          try {
            behaviorsTool.rewriteHomes(BEHAVIORS_DIR, b.id, [prev.title, prev.path, b.title, nextPath]);
          } catch {}
        }
      }
      break;
    }
    case 'delete': {
      const gone = new Set([op.id]);
      for (let grew = true; grew;) {
        grew = false;
        for (const b of map.boxes) if (gone.has(b.parent) && !gone.has(b.id)) { gone.add(b.id); grew = true; }
      }
      recordRemovedBoxes(map, map.boxes.filter((b) => gone.has(b.id)));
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
        // git-scanner: record the branch the agent was on when it claimed the box.
        if (typeof op.branch === 'string' && op.branch.trim()) box.branch = text(op.branch.trim(), 120);
        else delete box.branch;
        // handoff-store: remember who picked up a box that carries a handoff note.
        if (box.handoff && person) box.handoff.takenBy = person;
      }
      break;
    case 'report':
      if (!box) break;
      box.report = { text: text(op.text, 500), who: text(op.who, 40), at: new Date().toISOString() };
      if (person) box.report.by = person;
      // hos-command: report also keeps box.live in sync and keeps the last percent.
      {
        const prevPct = box.live && Number.isInteger(box.live.pct) ? box.live.pct : null;
        box.live = {
          lines: [text(op.text, 120), ''],
          pct: prevPct,
          who: text(op.who, 40),
          at: new Date().toISOString(),
        };
      }
      break;
    case 'release':
      if (box) { box.owner = ''; box.status = 'ghost'; delete box.by; }
      break;
    // handoff-store: store the note on the box, then release the claim like release does.
    case 'handoff':
      if (box) {
        box.handoff = {
          note: {
            done: text(op.note.done, 800),
            next: text(op.note.next, 800),
            gotchas: text(op.note.gotchas, 800),
          },
          branch: text(op.branch, 120),
          commit: text(op.commit, 64),
          who: text(op.who, 40),
          at: new Date().toISOString(),
        };
        box.owner = '';
        box.status = 'ghost';
        delete box.by;
      }
      break;
    case 'handoffclear':
      if (box) delete box.handoff;
      break;
    // ---- stale-claims: "Still working" refreshes the claim clock (anyone may press it) ----
    case 'keep':
      if (box && box.owner) {
        box.lastSignal = new Date().toISOString();
        delete box.quiet;
        delete box.releaseAt;
      }
      break;
    case 'done':
      // command-center: finished work no longer counts log activity; new work on the box clears this.
      // A finished box is free again straight away, so anyone can improve it later.
      if (box) {
        need(map, box.owner || op.who, box.id, `finished "${box.title}". Check it.`, person);
        box.doneAt = new Date().toISOString();
        if (box.owner) box.passes = (box.passes || 0) + 1;
        box.owner = '';
        box.status = 'solid';
        delete box.by;
        delete box.session;
        delete box.suggestions;
      }
      break;
    case 'suggest':
      if (box) {
        const entry = { from: text(op.from, 40), text: text(op.text, 500), at: new Date().toISOString() };
        box.suggestions = [...(box.suggestions || []), entry].slice(-10);
      }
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
    // ---- hos-command ops: update, ping, pingdone, alias ----
    case 'update': {
      if (!box) break;
      const prevPct = box.live && Number.isInteger(box.live.pct) ? box.live.pct : null;
      const pct = Number.isInteger(op.pct) ? op.pct : prevPct;
      const lines = [text(op.lines[0], 120), text(op.lines[1], 120)];
      const at = new Date().toISOString();
      const who = text(op.who, 40);
      box.live = { lines, pct, who, at };
      const joined = lines.filter((l) => l).join('\n').slice(0, 500);
      box.report = { text: joined, who, at };
      if (person) box.report.by = person;
      break;
    }
    case 'ping': {
      if (!Array.isArray(map.pings)) map.pings = [];
      const ping = {
        id: id(),
        to: text(op.to, 40),
        from: text(op.from, 40),
        box: typeof op.id === 'string' && box ? box.id : null,
        text: text(op.text, 500),
        at: new Date().toISOString(),
      };
      map.pings.push(ping);
      if (map.pings.length > 100) map.pings = map.pings.slice(-100);
      break;
    }
    case 'pingdone': {
      if (Array.isArray(map.pings)) map.pings = map.pings.filter((p) => !p || p.id !== op.id);
      break;
    }
    case 'alias': {
      if (!box) break;
      const other = map.boxes.find((b) => b.id !== box.id && b.alias === op.alias);
      if (other) throw new Error(`alias "${op.alias}" is already used by ${other.title}`);
      box.alias = op.alias;
      break;
    }
    case 'import': {
      const slug = (v) => String(v ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'box';
      const notes = [];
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
      // The POST handler writes the map (JSON.stringify skips this undefined first read),
      // then spreads it into the response (second read carries the notes to the client).
      let noteReads = 0;
      Object.defineProperty(map, 'notes', {
        enumerable: true, configurable: true,
        get() { noteReads += 1; return noteReads === 1 ? undefined : notes; },
      });
      return notes;
    }
    // ---- never-lock-list: replace the never-lock and protected pattern lists ----
    case 'lists': {
      if (op.neverLock !== undefined) {
        const checked = listsTool.cleanList(op.neverLock, 'neverLock');
        if (checked.list) map.neverLock = checked.list;
      }
      if (op.protected !== undefined) {
        const checked = listsTool.cleanList(op.protected, 'protected');
        if (checked.list) map.protected = checked.list;
      }
      break;
    }
    // git-scanner: one laptop snapshot per person, so the map page can show who is behind.
    case 'snapshot': {
      if (!isPlainObject(map.laptops)) map.laptops = {};
      const snap = isPlainObject(op.snap) ? op.snap : {};
      const merged = Array.isArray(snap.merged)
        ? snap.merged.filter((m) => typeof m === 'string' && m.trim()).map((m) => text(m.trim(), 120)).slice(0, 100)
        : [];
      const who = person || normalizeName(op.who) || 'teammate';
      const at = typeof snap.at === 'string' && !Number.isNaN(Date.parse(snap.at)) ? new Date(snap.at).toISOString() : new Date().toISOString();
      // defineProperty so a person named __proto__ still gets a real row.
      Object.defineProperty(map.laptops, who, {
        value: {
          branch: text(snap.branch, 120),
          behind: Math.max(0, Math.floor(Number(snap.behind) || 0)),
          worktrees: Math.max(0, Math.floor(Number(snap.worktrees) || 0)),
          merged,
          stray: Math.max(0, Math.floor(Number(snap.stray) || 0)),
          zombieWorktrees: hygieneCount(snap.zombieWorktrees),
          staleBranches: hygieneCount(snap.staleBranches),
          trash: hygieneCount(snap.trash),
          at,
        },
        enumerable: true, writable: true, configurable: true,
      });
      break;
    }
    // prepush-review-check: review verdicts and hold approval.
    case 'review': {
      if (!box) throw new Error('review needs an existing box');
      const verdict = op.verdict;
      const reason = text(op.reason, 500).trim();
      const list = Array.isArray(map.reviews) ? map.reviews : [];
      let lastFail = null;
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i] && list[i].box === box.id && list[i].verdict === 'fail') { lastFail = list[i]; break; }
      }
      const record = {
        id: id(),
        box: box.id,
        verdict,
        reason,
        who: text(op.who, 40),
        by: person || '',
        tree: text(op.tree, 64).trim().toLowerCase(),
        at: new Date().toISOString(),
        ...reviewExtras(op),
      };
      list.push(record);
      map.reviews = list.length > 200 ? list.slice(-200) : list;
      box.review = record;
      let failRounds = Number.isInteger(box.failRounds) && box.failRounds > 0 ? box.failRounds : 0;
      if (verdict === 'fail') failRounds += 1;
      else failRounds = 0;
      box.failRounds = failRounds;
      if (verdict === 'fail' && failRounds === 2) {
        const clip = (v, n) => (v.length > n ? v.slice(0, n - 1) + '…' : v);
        const first = clip(lastFail && lastFail.reason ? lastFail.reason : '(no reason given)', 170);
        need(map, box.owner || text(op.who, 40), box.id, `Review failed twice on "${clip(box.title, 40)}": first "${first}", then "${clip(reason, 170)}". Fix both before pushing.`, person);
      }
      if (verdict === 'hold') {
        // The approve command goes first so a long reason can never push it past the 500-character cap.
        const why = (reason || 'a teammate must look').slice(0, 220);
        const found = ownership.pathsFor(map).find((x) => x.box && x.box.id === box.id);
        const ref = (found && found.path) || box.id;
        need(map, box.owner || text(op.who, 40), box.id, `Review hold on "${text(box.title, 40)}" (any teammate can approve with: hos approve ${ref}): ${why}`, person);
      }
      break;
    }
    case 'approve': {
      if (!box) throw new Error('approve needs an existing box');
      const list = Array.isArray(map.reviews) ? map.reviews : [];
      let latest = null;
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i] && list[i].box === box.id) { latest = list[i]; break; }
      }
      // Approving twice is harmless: an already-approved hold is simply left as it is.
      if (latest && latest.verdict === 'pass' && typeof latest.reason === 'string' && latest.reason.startsWith('approved by')) break;
      if (!latest || latest.verdict !== 'hold') throw new Error(`box "${box.title}" has no hold to approve`);
      latest.verdict = 'pass';
      latest.reason = `approved by ${person || 'teammate'}`;
      box.review = latest;
      box.failRounds = 0;
      // The hold card has done its job: take it off the needs-you list.
      map.needs = map.needs.filter((n) => !(n.box === box.id && typeof n.text === 'string' && n.text.startsWith('Review hold on')));
      break;
    }
    // box-file-ownership: replace a box's extra owned globs (an empty array clears them).
    case 'files': {
      if (!box) break;
      const cleaned = ownership.cleanFiles(op.files);
      if (!cleaned.error) box.files = cleaned.files;
      break;
    }
    // ---- spin: box traits, and one level for a reviewed change that was merged ----
    case 'traits': {
      if (!box) throw quietError('traits needs an existing box');
      if (op.sealed === true && (op.kind || box.kind) !== 'backend') throw quietError('Only a backend box can be sealed.');
      if (op.kind !== undefined) box.kind = op.kind;
      if (op.importance !== undefined) box.importance = op.importance;
      if (op.category !== undefined) {
        const category = text(op.category, MAX_CATEGORY).trim();
        if (category) box.category = category;
        else delete box.category;
      }
      for (const key of ['tasteLocked', 'sealed']) {
        if (op[key] === true) box[key] = true;
        else if (op[key] === false) delete box[key];
      }
      if (box.kind !== 'backend') delete box.sealed;
      break;
    }
    case 'level': {
      if (!box) throw quietError('level needs an existing box');
      // hos checked git; the rules that need no git are checked again here, where ops run one at a time.
      const list = Array.isArray(map.reviews) ? map.reviews : [];
      const latest = [...list].reverse().find((r) => r && r.box === box.id);
      if (!latest || latest.id !== op.review || latest.verdict !== 'pass') {
        throw quietError('The latest review of this box changed. Run hos merged again.');
      }
      if (box.kind !== 'backend' && !latest.visible) throw quietError('A frontend box needs a review marked visible.');
      const added = levelsTool.add(GOALS_DIR, box.id, {
        commit: text(op.commit, 64).trim().toLowerCase(),
        review: latest.id,
        tree: latest.tree,
        reviewed: latest.commit || '',
      });
      if (added.error) throw quietError(added.error);
      break;
    }
    default: throw new Error('unknown op');
  }
  // command-center: remember which agent session is working a claim (sent by hos when the harness names it).
  if (box && (!box.owner || ((op.op === 'claim' || op.op === 'update' || op.op === 'report') && (!box.by || box.by === person)))) delete box.doneAt;
  if (box && !box.owner) delete box.session;
  else if (box && typeof op.session === 'string' && SESSION_ID.test(op.session) && (!box.by || box.by === person)
    && (op.op === 'update' || op.op === 'report' || (op.op === 'claim' && box.owner === text(op.who, 40)))) {
    box.session = op.session;
  }
  // ---- stale-claims: one generic signal rule after the ops switch ----
  // A claimed box keeps no quiet state once released; signal ops refresh its clock.
  if (box && !box.owner) {
    delete box.quiet;
    delete box.releaseAt;
  } else if (box && SIGNAL_OPS.has(op.op)) {
    box.lastSignal = new Date().toISOString();
    delete box.quiet;
    delete box.releaseAt;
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
    // box-file-ownership: keep only valid extra path globs read from disk.
    if (Array.isArray(b.files)) box.files = ownership.sanitizeFiles(b.files);
    else if (b.files !== undefined) delete box.files;
    // spin: hand-edited traits that make no sense are dropped, so they read as unset.
    if (!BOX_KINDS.includes(box.kind)) delete box.kind;
    if (!IMPORTANCE.includes(box.importance)) delete box.importance;
    const category = typeof box.category === 'string' ? text(box.category, MAX_CATEGORY).trim() : '';
    if (category) box.category = category;
    else delete box.category;
    if (box.tasteLocked !== true) delete box.tasteLocked;
    if (box.sealed !== true || box.kind !== 'backend') delete box.sealed;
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
  // behavior warnings: keep remembered removed box names so behavior ghosts can warn.
  const removed = [];
  const removedKeys = new Set();
  for (const r of Array.isArray(raw.removedBoxes) ? raw.removedBoxes : []) {
    let title = '';
    let path = '';
    if (typeof r === 'string') title = text(r, 60).trim();
    else if (isPlainObject(r)) {
      title = text(r.title, 60).trim();
      path = text(r.path, 200).trim();
    }
    if (!title && !path) continue;
    const key = (title || path).toLowerCase();
    if (removedKeys.has(key)) continue;
    removedKeys.add(key);
    removed.push({ ...(title ? { title } : {}), ...(path ? { path } : {}) });
  }
  if (removed.length) out.removedBoxes = removed;
  else delete out.removedBoxes;
  // git-scanner: keep only well-shaped laptop snapshots so GET /api/map always has map.laptops.
  const laptops = {};
  if (isPlainObject(raw.laptops)) {
    for (const [name, snap] of Object.entries(raw.laptops)) {
      if (!isPlainObject(snap)) continue;
      const who = text(name, 40);
      if (!who) continue;
      Object.defineProperty(laptops, who, {
        value: {
          branch: text(snap.branch, 120),
          behind: Math.max(0, Math.floor(Number(snap.behind) || 0)),
          worktrees: Math.max(0, Math.floor(Number(snap.worktrees) || 0)),
          merged: Array.isArray(snap.merged)
            ? snap.merged.filter((m) => typeof m === 'string' && m.trim()).map((m) => text(m.trim(), 120)).slice(0, 100)
            : [],
          stray: Math.max(0, Math.floor(Number(snap.stray) || 0)),
          zombieWorktrees: hygieneCount(snap.zombieWorktrees),
          staleBranches: hygieneCount(snap.staleBranches),
          trash: hygieneCount(snap.trash),
          at: typeof snap.at === 'string' && !Number.isNaN(Date.parse(snap.at)) ? new Date(snap.at).toISOString() : '',
        },
        enumerable: true, writable: true, configurable: true,
      });
    }
  }
  out.laptops = laptops;
  out.reviews = normalizeReviews(raw.reviews);
  recomputeLocks(out);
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

// ---- behaviors: one Markdown file per behavior, parsed/indexed in tools/behaviors.js ----
const listBehaviors = () => behaviorsTool.list(BEHAVIORS_DIR);
const behaviorConflictId = (a, b) => 'behavior-conflict:' + crypto.createHash('sha1').update(`${a}\u0000${b}`).digest('hex').slice(0, 16);
const isBehaviorConflictNeed = (n) => isPlainObject(n) && (n.kind === 'behavior-conflict'
  || (n.from === 'behaviors' && typeof n.text === 'string' && n.text.startsWith('Behaviors "')));

function behaviorConflictNeeds(map, conflicts) {
  const boxes = Array.isArray(map && map.boxes) ? map.boxes : [];
  return conflicts.map((c) => {
    const box = c.box && boxes.some((b) => b && b.id === c.box) ? c.box : null;
    return {
      id: behaviorConflictId(c.a, c.b),
      from: 'behaviors',
      box,
      text: text(c.reason, 500),
      kind: 'behavior-conflict',
      conflict: { a: c.a, b: c.b, refs: c.refs },
    };
  });
}

/** Keep map.needs in sync with conflicting behavior files: one item per pair, cleared when resolved. */
function reconcileBehaviorConflicts() {
  if (!current) return { conflicts: [], changed: false };
  const conflicts = behaviorsTool.findConflicts(current, undefined, BEHAVIORS_DIR);
  const desired = behaviorConflictNeeds(current, conflicts);
  const existing = (Array.isArray(current.needs) ? current.needs : []).filter(isBehaviorConflictNeed);
  const sig = (items) => items.map((n) => `${n.id}\u0000${n.box || ''}\u0000${n.text}`).sort().join('\u0001');
  if (sig(existing) === sig(desired)) return { conflicts, changed: false };
  const map = cloneMap(current);
  map.needs = (Array.isArray(map.needs) ? map.needs : []).filter((n) => !isBehaviorConflictNeed(n));
  for (const item of desired) map.needs.push(item);
  commitChange(map, 'behaviors', 'behaviors');
  return { conflicts, changed: true };
}

/** Push the current behavior list, index and conflicts to every open /api/stream client. */
function broadcastBehaviors() {
  if (!streamClients.size) return;
  const map = current || empty();
  const records = listBehaviors();
  const payload = {
    behaviors: records,
    index: behaviorsTool.mentionsIndex(map, records, BEHAVIORS_DIR),
    conflicts: behaviorsTool.findConflicts(map, records, BEHAVIORS_DIR),
  };
  const frame = `event: behaviors\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of [...streamClients.keys()]) {
    try {
      res.write(frame);
    } catch {
      removeStream(res);
    }
  }
}

// ---- spin: a sealed box opens again when a behavior homed on it changes ----
function unsealChangedHomes(before, saved, person) {
  if (!current) return;
  if (before && before.raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') === saved.raw) return;
  const boxes = current.boxes;
  const entries = boxes.map((b) => ({ id: b.id, title: b.title, path: boxPathForWarnings(boxes, b) }));
  // A behavior moved to another box changes both the box it left and the one it joined.
  const homes = new Set([before && before.record.home, saved.record.home].map((home) => behaviorsTool.resolveHomeBoxId(entries, home)));
  if (!boxes.some((b) => b.sealed && homes.has(b.id))) return;
  const map = cloneMap(current);
  for (const b of map.boxes) if (homes.has(b.id)) delete b.sealed;
  commitChange(map, person, person);
}

// ---- behavior warnings: removed boxes stay remembered and produce one needs-you item ----
const REMOVED_BEHAVIOR_KIND = 'behavior-removed-box';

function slugBoxTitle(value) {
  return String(value ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'box';
}

/** Current map path of a box from its title chain, matching the web map's folder path. */
function boxPathForWarnings(boxes, box) {
  const byId = new Map((Array.isArray(boxes) ? boxes : []).map((b) => [b.id, b]));
  const parts = [];
  const seen = new Set();
  let cur = box;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    parts.unshift(slugBoxTitle(cur.title));
    cur = cur.parent ? byId.get(cur.parent) : null;
  }
  return parts.join('/');
}

/** Remember titles, paths and ids of deleted boxes; one entry per box name. */
function recordRemovedBoxes(map, boxes) {
  if (!Array.isArray(map.removedBoxes)) map.removedBoxes = [];
  for (const box of Array.isArray(boxes) ? boxes : []) {
    const title = text(box && box.title, 60).trim();
    if (!title) continue;
    const path = boxPathForWarnings(map.boxes, box);
    const boxId = text(box && box.id, 80).trim();
    const key = title.toLowerCase();
    const existing = map.removedBoxes.find((r) => r && typeof r.title === 'string' && r.title.toLowerCase() === key);
    if (existing) {
      if (path) existing.path = path;
      if (boxId) {
        if (typeof existing.id === 'string' && existing.id && existing.id !== boxId) {
          const ids = new Set(Array.isArray(existing.ids) ? existing.ids.filter((x) => typeof x === 'string') : []);
          ids.add(existing.id);
          ids.add(boxId);
          existing.ids = [...ids];
        }
        existing.id = boxId;
      }
    } else {
      map.removedBoxes.push({ title, ...(path ? { path } : {}), ...(boxId ? { id: boxId } : {}) });
    }
  }
}

function escapeBehaviorName(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Removed boxes currently mentioned by at least one behavior, grouped by deleted box name. */
function removedBoxMentions(map, behaviors) {
  const removed = Array.isArray(map.removedBoxes) ? map.removedBoxes : [];
  if (!removed.length || !Array.isArray(behaviors) || !behaviors.length) return [];
  const current = new Set();
  const boxes = Array.isArray(map.boxes) ? map.boxes : [];
  for (const box of boxes) {
    const title = text(box && box.title, 60).trim().toLowerCase();
    if (title) current.add(title);
    const p = boxPathForWarnings(boxes, box);
    if (p) current.add(p);
    const bid = text(box && box.id, 80).trim().toLowerCase();
    if (bid) current.add(bid);
  }
  const groups = new Map();
  for (const r of removed) {
    if (!isPlainObject(r)) continue;
    const title = typeof r.title === 'string' ? r.title.trim() : '';
    const p = typeof r.path === 'string' ? r.path.trim() : '';
    if (!title && !p) continue;
    const key = (title || p).toLowerCase();
    let group = groups.get(key);
    if (!group) {
      group = { key, title: title || p, aliases: new Set() };
      groups.set(key, group);
    }
    if (title) group.aliases.add(title.toLowerCase());
    if (p) group.aliases.add(p.toLowerCase());
    if (typeof r.id === 'string' && r.id.trim()) group.aliases.add(r.id.trim().toLowerCase());
    if (Array.isArray(r.ids)) {
      for (const idVal of r.ids) if (typeof idVal === 'string' && idVal.trim()) group.aliases.add(idVal.trim().toLowerCase());
    }
  }
  for (const group of [...groups.values()]) {
    for (const alias of group.aliases) if (current.has(alias)) { groups.delete(group.key); break; }
  }
  if (!groups.size) return [];
  const found = new Map();
  for (const behavior of behaviors) {
    if (!behavior || typeof behavior.name !== 'string' || typeof behavior.text !== 'string') continue;
    const homeKey = typeof behavior.home === 'string' ? behavior.home.trim().toLowerCase() : '';
    for (const group of groups.values()) {
      if (found.has(group.key)) continue;
      // box-behaviors: a behavior whose HOME box was removed warns even when its
      // body never writes @Box.
      if (homeKey && group.aliases.has(homeKey)) {
        found.set(group.key, { key: group.key, title: group.title, behavior: behavior.name });
        continue;
      }
      for (const alias of group.aliases) {
        const pattern = new RegExp('@' + escapeBehaviorName(alias) + '(?![A-Za-z0-9_/-])', 'i');
        if (pattern.test(behavior.text)) {
          found.set(group.key, { key: group.key, title: group.title, behavior: behavior.name });
          break;
        }
      }
    }
  }
  return [...found.values()].sort((a, b) => a.title.localeCompare(b.title) || a.key.localeCompare(b.key));
}

/** Add or remove the single auto needs-you entry per removed box name mentioned by behaviors. */
function syncBehaviorWarnings(map, behaviors) {
  if (!isPlainObject(map) || !Array.isArray(map.needs)) return false;
  const hasRemoved = Array.isArray(map.removedBoxes) && map.removedBoxes.length > 0;
  const hasAuto = map.needs.some((n) => n && n.kind === REMOVED_BEHAVIOR_KIND);
  if (!hasRemoved && !hasAuto) return false;
  const desired = removedBoxMentions(map, Array.isArray(behaviors) ? behaviors : listBehaviors());
  const desiredByKey = new Map(desired.map((d) => [d.key, d]));
  const previous = new Map();
  const kept = [];
  for (const n of map.needs) {
    if (n && n.kind === REMOVED_BEHAVIOR_KIND) {
      if (typeof n.removed === 'string' && desiredByKey.has(n.removed) && !previous.has(n.removed)) previous.set(n.removed, n);
    } else {
      kept.push(n);
    }
  }
  const next = kept.slice();
  for (const d of desired) {
    const line = `Behavior mentions removed box ${d.title}`;
    const prev = previous.get(d.key);
    if (prev && prev.text === line && prev.behavior === d.behavior && prev.box === null) next.push(prev);
    else next.push({ id: id(), from: 'server', box: null, text: line, kind: REMOVED_BEHAVIOR_KIND, behavior: d.behavior, removed: d.key });
  }
  if (JSON.stringify(next) === JSON.stringify(map.needs)) return false;
  map.needs = next;
  return true;
}

/** Reconcile behavior warnings into the live map and persist only when something changed. */
function reconcileBehaviorWarnings(behaviors) {
  if (!current) return false;
  const map = cloneMap(current);
  if (!syncBehaviorWarnings(map, behaviors)) return false;
  commitChange(map, 'server', 'server');
  return true;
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

/** The map as clients see it: levels come from their own file and are never written into map.json. */
function withLevels(map) {
  // Times improved: `hos done` passes or reviewed merges, whichever counted more.
  const levels = levelsTool.counts(GOALS_DIR);
  for (const b of map.boxes || []) if (b.passes > (levels[b.id] || 0)) levels[b.id] = b.passes;
  return { ...map, levels };
}

/** Push the full current map to every open /api/stream client. */
function broadcastMap() {
  if (!streamClients.size || !current) return;
  const frame = `event: map\ndata: ${JSON.stringify(withLevels(current))}\n\n`;
  for (const res of [...streamClients.keys()]) {
    try {
      res.write(frame);
    } catch {
      removeStream(res);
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
  // A claim or release can change which box a session belongs to.
  if (tieSessions()) sessionsChanged();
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
    case 'suggest':
      if (typeof op.id !== 'string' || !op.id) return 'suggest needs id';
      if (typeof op.text !== 'string' || !op.text.trim()) return 'suggest needs text';
      break;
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
    // ---- stale-claims: keep needs an id ----
    case 'keep':
      if (typeof op.id !== 'string' || !op.id) return `${op.op} needs id`;
      break;
    case 'claim':
      if (typeof op.id !== 'string' || !op.id) return 'claim needs id';
      if (typeof op.who !== 'string' || !op.who) return 'claim needs who';
      if (op.branch !== undefined && op.branch !== null) {
        if (typeof op.branch !== 'string') return 'claim branch must be a string';
        if (op.branch.trim().length > 120) return 'claim branch is too long (max 120)';
      }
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
    // ---- hos-command op validation ----
    case 'update':
      if (typeof op.id !== 'string' || !op.id) return 'update needs id';
      if (typeof op.who !== 'string' || !op.who) return 'update needs who';
      if (!Array.isArray(op.lines) || op.lines.length !== 2 || op.lines.some((l) => typeof l !== 'string')) {
        return 'update needs two text lines';
      }
      if (op.lines.some((l) => l.length > 120)) return 'update lines must be 120 characters or fewer';
      if (op.pct !== undefined && op.pct !== null) {
        if (!Number.isInteger(op.pct) || op.pct < 0 || op.pct > 100) return 'update pct must be an integer from 0 to 100';
      }
      break;
    case 'ping':
      if (typeof op.to !== 'string' || !op.to.trim()) return 'ping needs to';
      if (typeof op.from !== 'string' || !op.from.trim()) return 'ping needs from';
      if (typeof op.text !== 'string') return 'ping needs text';
      if (op.id !== undefined && op.id !== null && typeof op.id !== 'string') return 'ping id must be a string or null';
      break;
    case 'pingdone':
      if (typeof op.id !== 'string' || !op.id) return 'pingdone needs id';
      break;
    case 'alias':
      if (typeof op.id !== 'string' || !op.id) return 'alias needs id';
      if (typeof op.alias !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(op.alias) || op.alias.length > 40) {
        return 'alias must be a lowercase slug (letters, numbers and dashes, max 40)';
      }
      break;
    case 'restore':
      if (!isNonNegInt(op.revision)) return 'restore needs an integer revision';
      break;
    // handoff-store: validate the handoff note fields and their length limits.
    case 'handoff': {
      if (typeof op.id !== 'string' || !op.id) return 'handoff needs id';
      if (typeof op.who !== 'string' || !op.who) return 'handoff needs who';
      if (op.who.length > 40) return 'handoff who is too long (max 40)';
      if (!isPlainObject(op.note)) return 'handoff needs note';
      for (const key of ['done', 'next', 'gotchas']) {
        if (typeof op.note[key] !== 'string') return `handoff note ${key} must be a string`;
        if (op.note[key].length > 800) return `handoff note ${key} is too long (max 800)`;
      }
      if (typeof op.branch !== 'string' || !op.branch.trim()) return 'handoff needs branch';
      if (op.branch.length > 120) return 'handoff branch is too long (max 120)';
      if (typeof op.commit !== 'string' || !op.commit.trim()) return 'handoff needs commit';
      if (op.commit.length > 64) return 'handoff commit is too long (max 64)';
      break;
    }
    case 'handoffclear':
      if (typeof op.id !== 'string' || !op.id) return 'handoffclear needs id';
      break;
    // ---- never-lock-list: validate the two glob pattern arrays ----
    case 'lists': {
      if (op.neverLock !== undefined) {
        const checked = listsTool.cleanList(op.neverLock, 'neverLock');
        if (checked.error) return checked.error;
      }
      if (op.protected !== undefined) {
        const checked = listsTool.cleanList(op.protected, 'protected');
        if (checked.error) return checked.error;
      }
      break;
    }
    // git-scanner: validate the laptop snapshot shape.
    case 'snapshot': {
      if (!isPlainObject(op.snap)) return 'snapshot needs snap';
      const s = op.snap;
      if (typeof s.branch !== 'string') return 'snapshot branch must be a string';
      for (const key of ['behind', 'worktrees', 'stray']) {
        if (typeof s[key] !== 'number' || !Number.isFinite(s[key]) || s[key] < 0) return `snapshot ${key} must be a non-negative number`;
      }
      for (const key of ['zombieWorktrees', 'staleBranches', 'trash']) {
        if (s[key] === undefined || s[key] === null) continue;
        if (typeof s[key] !== 'number' || !Number.isFinite(s[key]) || s[key] < 0) return `snapshot ${key} must be a non-negative number`;
      }
      if (!Array.isArray(s.merged) || s.merged.some((m) => typeof m !== 'string')) return 'snapshot merged must be an array of strings';
      if (typeof s.at !== 'string') return 'snapshot at must be a string';
      break;
    }
    // prepush-review-check: validate review verdicts and approve.
    case 'review': {
      if (typeof op.id !== 'string' || !op.id) return 'review needs id';
      if (typeof op.who !== 'string' || !op.who) return 'review needs who';
      if (op.who.length > 40) return 'review who is too long (max 40)';
      if (!['pass', 'skip', 'fail', 'hold'].includes(op.verdict)) return 'review verdict must be pass, skip, fail or hold';
      if (typeof op.reason !== 'string') return 'review needs reason';
      if (op.reason.length > 500) return 'review reason is too long (max 500)';
      if (op.verdict !== 'pass' && !op.reason.trim()) return 'review needs a reason for skip, fail or hold';
      if (typeof op.tree !== 'string' || !/^[0-9a-f]{4,64}$/i.test(op.tree.trim())) return 'review needs a git tree hash';
      if (op.visible !== undefined && typeof op.visible !== 'boolean') return 'review visible must be a boolean';
      for (const key of ['commit', 'base']) {
        if (op[key] !== undefined && (typeof op[key] !== 'string' || !GIT_HASH.test(op[key]))) return `review ${key} must be a git hash`;
      }
      break;
    }
    case 'approve':
      if (typeof op.id !== 'string' || !op.id) return 'approve needs id';
      break;
    // box-file-ownership: validate the extra owned globs list.
    case 'files': {
      if (typeof op.id !== 'string' || !op.id) return 'files needs id';
      const cleaned = ownership.cleanFiles(op.files);
      if (cleaned.error) return cleaned.error;
      break;
    }
    case 'traits':
      if (typeof op.id !== 'string' || !op.id) return 'traits needs id';
      if (op.kind !== undefined && !BOX_KINDS.includes(op.kind)) return 'traits kind must be frontend or backend';
      if (op.importance !== undefined && !IMPORTANCE.includes(op.importance)) return 'traits importance must be hero, core or sidequest';
      if (op.category !== undefined && op.category !== null && (typeof op.category !== 'string' || op.category.length > MAX_CATEGORY)) {
        return `traits category must be text of at most ${MAX_CATEGORY} characters`;
      }
      for (const key of ['tasteLocked', 'sealed']) {
        if (op[key] !== undefined && typeof op[key] !== 'boolean') return `traits ${key} must be a boolean`;
      }
      break;
    case 'level':
      if (typeof op.id !== 'string' || !op.id) return 'level needs id';
      if (typeof op.review !== 'string' || !op.review) return 'level needs a review id';
      if (typeof op.commit !== 'string' || !GIT_HASH.test(op.commit)) return 'level needs the merge commit';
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

// ---- north-star: goals, rubric and bounties ---------------------------------
/** Read the stores from disk; a broken file is a problem sentence, never a crash. */
function goalsPayload() {
  try {
    return goalsTool.read(GOALS_DIR);
  } catch (e) {
    return { goals: [], rubric: [], bounties: [], problems: [`The goals files could not be read (${e && e.message ? e.message : e}), so they are empty.`] };
  }
}

/** Push GoalsData to every open /api/stream client. */
function broadcastGoals(payload) {
  const frame = `event: goals\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of [...streamClients.keys()]) {
    try {
      res.write(frame);
    } catch {
      removeStream(res);
    }
  }
}

// ---- command-center: agent session summaries --------------------------------
// Laptops run `hos watch`, which sends times, branch, model and token counts.
// Only the fields below are ever kept: no prompts, replies or file contents.
const sessions = new Map(); // id -> session

const isoOrNull = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
const tokenCount = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const optionalText = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

function cleanSession(raw) {
  if (!isPlainObject(raw) || typeof raw.id !== 'string') return null;
  const match = SESSION_ID.exec(raw.id);
  const startedAt = isoOrNull(raw.startedAt);
  const lastActivityAt = isoOrNull(raw.lastActivityAt);
  if (!match || !startedAt || !lastActivityAt) return null;
  const tokens = isPlainObject(raw.tokens) ? raw.tokens : {};
  return {
    id: raw.id,
    harness: match[1],
    person: optionalText(raw.person, 40) || '',
    laptop: optionalText(raw.laptop, 80) || '',
    box: optionalText(raw.box, 100),
    branch: optionalText(raw.branch, 120),
    startedAt,
    lastActivityAt,
    model: optionalText(raw.model, 80),
    tokens: { input: tokenCount(tokens.input), output: tokenCount(tokens.output) },
  };
}

function trimSessions(now = Date.now()) {
  for (const [sid, s] of sessions) if (now - Date.parse(s.lastActivityAt) > SESSION_KEEP_MS) sessions.delete(sid);
  if (sessions.size <= MAX_SESSIONS) return;
  const oldest = [...sessions.values()].sort((a, b) => a.lastActivityAt.localeCompare(b.lastActivityAt));
  for (const s of oldest.slice(0, sessions.size - MAX_SESSIONS)) sessions.delete(s.id);
}

function loadSessions() {
  let raw = null;
  try { raw = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8')); } catch { return; }
  for (const item of Array.isArray(raw) ? raw : []) {
    const s = cleanSession(item);
    if (s) sessions.set(s.id, s);
  }
  trimSessions();
}

const ownsClaim = (box, person) => (box.by ? box.by === person : box.owner === person || box.owner.startsWith(person + '-'));
const claimedMs = (box) => Date.parse(box.claimedAt) || 0;

/**
 * The claimed box a session is working on, or null. A box bound to a session id wins.
 * Otherwise the person must have exactly one unbound claim that fits the branch and was
 * made while this session was running: when it could be several, none is picked, so a
 * dead claim is never kept alive by a guess. Boxes marked done are never tied.
 */
function boxForSession(s, boxes) {
  const mine = boxes.filter((b) => b.owner && !b.doneAt && ownsClaim(b, s.person));
  const bound = mine.filter((b) => b.session === s.id).sort((a, b) => claimedMs(b) - claimedMs(a));
  if (bound.length) return bound[0];
  const fits = mine.filter((b) => !b.session
    && (!b.branch || !s.branch || b.branch === s.branch)
    && claimedMs(b) <= Date.parse(s.lastActivityAt) + 60000
    && Date.parse(s.startedAt) <= claimedMs(b) + 60000);
  const sameBranch = fits.filter((b) => b.branch && b.branch === s.branch);
  const pool = sameBranch.length ? sameBranch : fits;
  return pool.length === 1 ? pool[0] : null;
}

/** Latest log activity of any session tied to this claimed box, in ms (0 when there is none). */
function logSignalMs(box, boxes) {
  let latest = 0;
  for (const s of sessions.values()) {
    if (boxForSession(s, boxes) === box) latest = Math.max(latest, Date.parse(s.lastActivityAt));
  }
  return latest;
}

/** Refresh session.box from the current claims; a finished claim stays on the session as history. */
function tieSessions() {
  if (!current) return false;
  const known = new Set(current.boxes.map((b) => b.id));
  let changed = false;
  for (const s of sessions.values()) {
    const tied = boxForSession(s, current.boxes);
    const next = tied ? tied.id : (known.has(s.box) ? s.box : null);
    if (next !== s.box) { s.box = next; changed = true; }
  }
  return changed;
}

function sessionsPayload() {
  trimSessions();
  const list = [...sessions.values()].sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
  return { now: new Date().toISOString(), sessions: list };
}

/** Save the list and push it to every open stream. */
function sessionsChanged() {
  const payload = sessionsPayload();
  try {
    writeAtomic(SESSIONS_FILE, JSON.stringify(payload.sessions));
  } catch (e) {
    console.warn(`[hos] could not save sessions: ${e.message}`);
  }
  const frame = `event: sessions\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of [...streamClients.keys()]) {
    try { res.write(frame); } catch { removeStream(res); }
  }
}

/** Merge one laptop's report. Times are moved onto the server clock so "2 minutes ago" is true for everyone. */
function ingestSessions(body, person) {
  const now = Date.now();
  const sent = Date.parse(body.now);
  const offset = Number.isFinite(sent) && Math.abs(now - sent) > 5000 ? now - sent : 0;
  const onServerClock = (value) => new Date(Math.min(now, Date.parse(value) + offset)).toISOString();
  const laptop = optionalText(body.laptop, 80) || '';
  let changed = false;
  for (const raw of body.sessions.slice(0, MAX_SESSIONS)) {
    const s = cleanSession(raw);
    if (!s) continue;
    const prev = sessions.get(s.id);
    s.person = person;
    s.laptop = laptop;
    s.startedAt = onServerClock(s.startedAt);
    s.lastActivityAt = onServerClock(s.lastActivityAt);
    s.box = prev ? prev.box : null;
    if (prev) {
      s.branch = s.branch || prev.branch;
      s.model = s.model || prev.model;
      // Activity never goes backwards, and clock correction must not look like news.
      const jitter = offset ? 3000 : 1;
      if (Date.parse(s.lastActivityAt) - Date.parse(prev.lastActivityAt) < jitter) s.lastActivityAt = prev.lastActivityAt;
      // A session never starts later than first reported.
      if (Date.parse(s.startedAt) - Date.parse(prev.startedAt) > -jitter) s.startedAt = prev.startedAt;
      if (JSON.stringify(s) === JSON.stringify(prev)) continue;
    }
    sessions.set(s.id, s);
    changed = true;
  }
  if (tieSessions()) changed = true;
  if (changed) sessionsChanged();
  // A silent box that just showed life should lose its quiet mark right away.
  if (current && current.boxes.some((b) => b.quiet && logSignalMs(b, current.boxes) > Date.now() - QUIET_MINUTES * 60000)) sweepStaleClaims();
}

// ---- Team key, names and the people roster ----------------------------------

/** Clean a person's name: collapse spaces, trim, keep at most 40 characters. */
function normalizeName(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 40).trim();
}

/**
 * One shared team key lives in keys.json as { "team": "<key>" }.
 * An older per-person file is replaced with a fresh team key.
 */
function loadOrCreateTeamKey() {
  let raw = null;
  try { raw = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8')); } catch {}
  const stored = isPlainObject(raw) ? raw : null;
  const valid = stored && typeof stored.team === 'string' && /^[a-z0-9]{6,64}$/i.test(stored.team)
    ? stored.team.toLowerCase()
    : '';
  const key = valid || crypto.randomBytes(4).toString('hex');
  const same = stored && stored.team === key && Object.keys(stored).length === 1;
  if (!same) writeAtomic(KEYS_FILE, JSON.stringify({ team: key }, null, 2) + '\n');
  return key;
}

const TEAM_KEY = SHARE ? loadOrCreateTeamKey() : null;

/** The person's name arrives in x-hos-name, or ?name= for streams. */
function nameFromRequest(req, url) {
  const header = req.headers['x-hos-name'];
  if (typeof header === 'string' && header.trim()) return normalizeName(header);
  const query = url.searchParams.get('name');
  if (query !== null && String(query).trim()) return normalizeName(query);
  return '';
}

/**
 * Check the key (x-hos header or ?key=) and read the name.
 * Local mode uses key "1" and person "You" when no name is sent.
 * Share mode uses the one team key; no name means needsName is true.
 */
function identify(req, url) {
  const header = req.headers['x-hos'];
  const supplied = typeof header === 'string' && header !== '' ? header : String(url.searchParams.get('key') || '');
  if (!SHARE) {
    if (supplied !== '1') return null;
    const name = nameFromRequest(req, url);
    return { person: name || 'You', local: true, needsName: false };
  }
  if (supplied !== TEAM_KEY) return null;
  const name = nameFromRequest(req, url);
  return { person: name, local: false, needsName: !name };
}

// Roster of every name ever seen, saved in people.json as [{ name, lastSeen }].
const roster = new Map(); // name -> { name, lastSeen, writtenAt }

function loadRoster() {
  let raw = null;
  try { raw = JSON.parse(fs.readFileSync(PEOPLE_FILE, 'utf8')); } catch { return; }
  if (!Array.isArray(raw)) return;
  const now = new Date().toISOString();
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const name = normalizeName(item.name);
    if (!name) continue;
    const stamp = typeof item.lastSeen === 'string' && !Number.isNaN(Date.parse(item.lastSeen))
      ? new Date(item.lastSeen).toISOString()
      : now;
    const prev = roster.get(name);
    if (!prev || stamp > prev.lastSeen) {
      roster.set(name, { name, lastSeen: stamp, writtenAt: Date.now() });
    }
  }
}

function writeRoster() {
  const list = [...roster.values()]
    .map((r) => ({ name: r.name, lastSeen: r.lastSeen }))
    .sort((a, b) => a.name.localeCompare(b.name));
  try {
    writeAtomic(PEOPLE_FILE, JSON.stringify(list, null, 2) + '\n');
  } catch (e) {
    console.warn(`[hos] could not save people roster: ${e.message}`);
  }
}

/** Remember a name and its last-seen time; new names are written right away. */
function recordName(value) {
  const name = normalizeName(value);
  if (!name) return;
  const now = Date.now();
  const prev = roster.get(name);
  roster.set(name, { name, lastSeen: new Date(now).toISOString(), writtenAt: now });
  if (!prev || now - prev.writtenAt > 10000) writeRoster();
}

const streamClients = new Map(); // open /api/stream response -> { name }

/** The roster as the API reports it: who is online, on how many devices, and claimed boxes. */
function peoplePayload() {
  const devices = new Map();
  for (const info of streamClients.values()) {
    if (!info || !info.name) continue;
    devices.set(info.name, (devices.get(info.name) || 0) + 1);
  }
  const names = new Set(roster.keys());
  for (const n of devices.keys()) names.add(n);
  const map = current || empty();
  const boxes = Array.isArray(map.boxes) ? map.boxes : [];
  const now = new Date().toISOString();
  const people = [];
  for (const name of names) {
    const rec = roster.get(name);
    let claimed = 0;
    for (const box of boxes) {
      const owner = typeof box.owner === 'string' ? box.owner : '';
      if (owner && (owner === name || owner.startsWith(name + '-') || box.by === name)) claimed += 1;
    }
    const deviceCount = devices.get(name) || 0;
    // fuel placeholders: reserved shape { level: 'full'|'half'|'low'|'out', note?: string, set?: ISO }.
    // Always null for now; no op and no UI read it yet.
    people.push({
      name,
      online: deviceCount > 0,
      devices: deviceCount,
      lastSeen: rec ? rec.lastSeen : now,
      claimed,
      fuel: null,
    });
  }
  people.sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1;
    const byTime = b.lastSeen.localeCompare(a.lastSeen);
    if (byTime !== 0) return byTime;
    return a.name.localeCompare(b.name);
  });
  return { people };
}

/** Tell every open stream who is online; also runs once when a stream connects. */
function broadcastPeople() {
  if (!streamClients.size) return;
  const frame = `event: people\ndata: ${JSON.stringify(peoplePayload())}\n\n`;
  for (const res of [...streamClients.keys()]) {
    try {
      res.write(frame);
    } catch {
      removeStream(res);
    }
  }
}

/** Push one appended event from events.jsonl to every open /api/stream client. */
function broadcastFeed(event) {
  if (!streamClients.size || !event) return;
  const frame = `event: feed\ndata: ${JSON.stringify(event)}\n\n`;
  for (const res of [...streamClients.keys()]) {
    try {
      res.write(frame);
    } catch {
      removeStream(res);
    }
  }
}

// ---- catch-me-up: recent events.jsonl entries and git commits for a summary prompt ----
const CATCHUP_DEFAULT_MINUTES = 30;
const CATCHUP_MIN_MINUTES = 5;
const CATCHUP_MAX_MINUTES = 720;
const CATCHUP_CAP = 100;
const CATCHUP_TAIL_BYTES = 512 * 1024;

/** Clamp ?minutes= to 5..720; missing or non-numeric means 30. */
function catchUpMinutes(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === '') return CATCHUP_DEFAULT_MINUTES;
  const n = Number(raw);
  if (!Number.isFinite(n)) return CATCHUP_DEFAULT_MINUTES;
  return Math.min(CATCHUP_MAX_MINUTES, Math.max(CATCHUP_MIN_MINUTES, Math.round(n)));
}

/** events.jsonl entries with a timestamp at or after cutoffMs, oldest first, newest 100 kept. */
function catchUpEvents(file, cutoffMs) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size === 0) return [];
    const start = Math.max(0, stat.size - CATCHUP_TAIL_BYTES);
    let fd;
    let raw;
    try {
      fd = fs.openSync(file, 'r');
      const buf = Buffer.alloc(stat.size - start);
      const n = fs.readSync(fd, buf, 0, buf.length, start);
      raw = buf.subarray(0, n).toString('utf8');
    } finally {
      if (fd !== undefined) {
        try { fs.closeSync(fd); } catch {}
      }
    }
    if (start > 0) {
      const nl = raw.indexOf('\n');
      if (nl < 0) return [];
      raw = raw.slice(nl + 1);
    }
    const out = [];
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      // Feed events are short; a huge line is hand-made and could exhaust the stack or bloat the prompt.
      if (!trimmed || trimmed.length > 4000) continue;
      let event;
      try { event = JSON.parse(trimmed); } catch { continue; }
      if (!event || typeof event !== 'object' || Array.isArray(event)) continue;
      const at = typeof event.at === 'string' ? Date.parse(event.at) : NaN;
      if (!Number.isFinite(at) || at < cutoffMs) continue;
      out.push(Object.fromEntries(Object.entries(event).filter(([, v]) => typeof v !== 'object')));
      if (out.length > CATCHUP_CAP) out.shift();
    }
    return out;
  } catch {
    return [];
  }
}

/** Commits since cutoffMs as {hash, at, author, subject}; no repo or git means []. */
function catchUpCommits(cutoffMs) {
  return new Promise((resolve) => {
    const { execFile } = require('child_process');
    const root = process.env.HOS_REPO || REPO_ROOT;
    const format = ['%H', '%cI', '%an', '%s'].join('%x00');
    const args = [
      '-C', root,
      'log',
      '--no-show-signature',
      `--since=${new Date(cutoffMs).toISOString()}`,
      `--max-count=${CATCHUP_CAP}`,
      `--format=${format}`,
    ];
    execFile('git', args, { windowsHide: true, timeout: 5000, maxBuffer: 1024 * 1024 }, (err, stdout) => {
      if (err) return resolve([]);
      const commits = [];
      for (const line of String(stdout || '').split(/\r?\n/)) {
        if (!line.trim()) continue;
        const [hash, at, author, subject] = line.split('\0');
        if (!hash) continue;
        commits.push({ hash, at: at || '', author: author || '', subject: subject || '' });
        if (commits.length >= CATCHUP_CAP) break;
      }
      resolve(commits);
    });
  });
}

/** Append one feed event; a disk problem must never fail the map op that caused it. */
function recordFeedEvent(event) {
  if (!event) return null;
  try {
    return feed.appendEvent(EVENTS_FILE, event);
  } catch (e) {
    console.warn(`[hos] could not append event: ${e && e.message ? e.message : e}`);
    return null;
  }
}

/** Drop one stream, close it, and tell the rest the roster changed. */
function removeStream(res) {
  if (!streamClients.delete(res)) return;
  try { res.destroy(); } catch {}
  broadcastPeople();
}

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

loadRoster();
loadSessions();
try { syncFromDisk(); } catch (e) { console.warn(`[hos] could not read map at startup: ${e.message}`); current = current || empty(); }
try { reconcileBehaviorConflicts(); } catch (e) { console.warn(`[hos] could not check behavior conflicts: ${e.message}`); }
tieSessions();

function behaviorNameFromPath(pathname) {
  const prefix = '/api/behaviors/';
  if (!pathname.startsWith(prefix)) return null;
  const rest = pathname.slice(prefix.length);
  if (!rest || rest.includes('/')) return null;
  try { return decodeURIComponent(rest); } catch { return undefined; }
}

function handleRequest(req, res) {
  try {
    // Refuse other hostnames when private, so a web page can't reach us by DNS tricks.
    const host = (req.headers.host || '').replace(/:\d+$/, '');
    if (!SHARE && !['localhost', '127.0.0.1'].includes(host)) return send(res, 403, { error: 'bad host' });

    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      // The key (x-hos header or ?key= for streams) opens the map; the name says who is calling.
      const ident = identify(req, url);
      if (!ident) return send(res, 401, { error: 'bad key' });
      if (ident.person) recordName(ident.person);

      if (req.method === 'GET' && url.pathname === '/api/me') {
        return send(res, 200, { person: ident.person, local: ident.local, needsName: ident.needsName, streams: streamClients.size });
      }
      if (req.method === 'GET' && url.pathname === '/api/share') {
        if (!SHARE) return send(res, 404, { error: 'share mode is off' });
        return send(res, 200, shareInfo());
      }
      if (req.method === 'GET' && url.pathname === '/api/people') {
        syncFromDisk();
        return send(res, 200, peoplePayload());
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
        streamClients.set(res, { name: ident.person || '' });
        res.write('retry: 1000\n\n');
        res.write(`event: map\ndata: ${JSON.stringify(withLevels(initial))}\n\n`);
        res.write(`event: sessions\ndata: ${JSON.stringify(sessionsPayload())}\n\n`);
        res.write(`event: goals\ndata: ${JSON.stringify(goalsPayload())}\n\n`);
        const ping = setInterval(() => {
          if (res.writableEnded || res.destroyed) {
            cleanup();
            return;
          }
          try { res.write(': ping\n\n'); } catch {
            cleanup();
          }
        }, PING_MS);
        let closed = false;
        const cleanup = () => {
          if (closed) return;
          closed = true;
          clearInterval(ping);
          removeStream(res);
        };
        req.on('close', cleanup);
        res.on('close', cleanup);
        res.on('error', cleanup);
        // One people event on connect, and the same for every other open stream.
        broadcastPeople();
        return;
      }
      if (req.method === 'GET' && url.pathname === '/api/map') {
        syncFromDisk();
        reconcileBehaviorWarnings();
        try { reconcileBehaviorConflicts(); } catch {}
        const map = current || empty();
        return send(res, 200, { ...withLevels(map), ...listsTool.effectiveLists(map), file: FILE });
      }
      if (req.method === 'GET' && url.pathname === '/api/history') {
        return send(res, 200, listHistory());
      }
      if (req.method === 'GET' && url.pathname === '/api/behaviors') {
        const behaviors = listBehaviors();
        syncFromDisk();
        reconcileBehaviorWarnings(behaviors);
        try { reconcileBehaviorConflicts(); } catch {}
        return send(res, 200, { behaviors });
      }
      if (req.method === 'GET' && url.pathname === '/api/behaviors/index') {
        const map = syncFromDisk();
        let conflicts = [];
        try { conflicts = reconcileBehaviorConflicts().conflicts; } catch {}
        const records = listBehaviors();
        return send(res, 200, {
          ...behaviorsTool.mentionsIndex(current || map, records, BEHAVIORS_DIR),
          conflicts,
        });
      }
      {
        const rawName = behaviorNameFromPath(url.pathname);
        if (req.method === 'GET' && rawName !== null) {
          if (rawName === undefined) return send(res, 400, { error: 'bad behavior name' });
          const problem = behaviorsTool.validateName(rawName);
          if (problem) return send(res, 400, { error: problem });
          const found = behaviorsTool.read(rawName, BEHAVIORS_DIR);
          if (!found) {
            return send(res, 404, {
              error: `No behavior named ${rawName}.`,
              names: listBehaviors().map((b) => b.name),
            });
          }
          return send(res, 200, { ...found.record, raw: found.raw });
        }
        if (req.method === 'PUT' && rawName !== null) {
          if (rawName === undefined) return send(res, 400, { error: 'bad behavior name' });
          const problem = behaviorsTool.validateName(rawName);
          if (problem) return send(res, 400, { error: problem });
          if (!ident.person) return send(res, 400, { error: 'name required' });
          let chunks = [];
          let size = 0;
          let tooBig = false;
          req.on('data', (c) => {
            size += c.length;
            if (size > behaviorsTool.MAX_BYTES) {
              tooBig = true;
              chunks = [];
            } else if (!tooBig) {
              chunks.push(c);
            }
          });
          req.on('end', () => {
            if (tooBig) return send(res, 413, { error: `Behavior is too large (max ${behaviorsTool.MAX_BYTES} bytes).` });
            const body = Buffer.concat(chunks).toString('utf8');
            enqueue(() => {
              try {
                syncFromDisk();
                const before = behaviorsTool.read(rawName, BEHAVIORS_DIR);
                let saved;
                try {
                  saved = behaviorsTool.save(rawName, body, BEHAVIORS_DIR);
                } catch (e) {
                  return send(res, e.status || 400, { error: e.message || 'could not save behavior' });
                }
                try { unsealChangedHomes(before, saved, ident.person); } catch (e) { console.warn(`[hos] could not unseal: ${e.message}`); }
                const rec = reconcileBehaviorConflicts();
                let warned = false;
                try { warned = reconcileBehaviorWarnings(); } catch {}
                broadcastBehaviors();
                if (!rec.changed && !warned) broadcastMap();
                const map = current || empty();
                const records = listBehaviors();
                return send(res, 200, {
                  ok: true,
                  name: rawName,
                  text: saved.raw,
                  behavior: saved.record,
                  index: behaviorsTool.mentionsIndex(map, records, BEHAVIORS_DIR),
                  conflicts: rec.conflicts,
                });
              } catch (e) {
                return send(res, 500, { error: e && e.message ? String(e.message) : 'server error' });
              }
            });
          });
          return;
        }
      }
      // north-star: goals, rubric and bounties (one op per POST, returns GoalsData).
      if (req.method === 'GET' && url.pathname === '/api/goals') {
        return send(res, 200, goalsPayload());
      }
      if (req.method === 'POST' && url.pathname === '/api/goals') {
        if (!ident.person) return send(res, 400, { error: 'name required' });
        const chunks = [];
        let size = 0;
        let tooBig = false;
        req.on('data', (c) => {
          size += c.length;
          if (size > 2e5) {
            tooBig = true;
            chunks.length = 0;
          } else if (!tooBig) {
            chunks.push(c);
          }
        });
        req.on('end', () => {
          if (tooBig) return send(res, 413, { error: 'Goals request is too large (max 200000 bytes).' });
          const body = Buffer.concat(chunks).toString('utf8');
          enqueue(() => {
            try {
              let op;
              try {
                const text = body.charCodeAt(0) === 0xfeff ? body.slice(1) : body;
                op = JSON.parse(text);
              } catch (e) {
                return send(res, 400, { error: `bad JSON: ${e.message}` });
              }
              syncFromDisk();
              const boxes = current && Array.isArray(current.boxes) ? current.boxes : [];
              let outcome;
              try {
                outcome = goalsTool.applyOp(GOALS_DIR, op, { boxes });
              } catch (e) {
                return send(res, 500, { error: e && e.message ? String(e.message) : 'could not save goals' });
              }
              if (outcome && outcome.error) return send(res, 400, { error: outcome.error });
              const payload = goalsPayload();
              broadcastGoals(payload);
              send(res, 200, payload);
            } catch (e) {
              send(res, 500, { error: e && e.message ? e.message : 'server error' });
            }
          });
        });
        return;
      }
      // command-center: every agent session the team's laptops have reported.
      if (req.method === 'GET' && url.pathname === '/api/sessions') {
        syncFromDisk();
        tieSessions();
        return send(res, 200, sessionsPayload());
      }
      if (req.method === 'POST' && url.pathname === '/api/sessions') {
        if (!ident.person) return send(res, 400, { error: 'name required' });
        const chunks = [];
        let size = 0;
        req.on('data', (c) => {
          size += c.length;
          if (size > 2e5) req.destroy();
          else chunks.push(c);
        });
        req.on('end', () => {
          if (size > 2e5) return;
          enqueue(() => {
            try {
              let body = null;
              try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {}
              if (!isPlainObject(body) || !Array.isArray(body.sessions)) return send(res, 400, { error: 'sessions needs a list' });
              syncFromDisk();
              ingestSessions(body, ident.person);
              send(res, 200, { ok: true });
            } catch (e) {
              send(res, 500, { error: e && e.message ? String(e.message) : 'server error' });
            }
          });
        });
        return;
      }
      // activity feed: the newest events from events.jsonl (default 50, capped at 100).
      if (req.method === 'GET' && url.pathname === '/api/feed') {
        return send(res, 200, { events: feed.readTail(EVENTS_FILE, url.searchParams.get('limit')) });
      }
      // catch-me-up: events and commits since N minutes ago, both capped at 100.
      if (req.method === 'GET' && url.pathname === '/api/catchup') {
        const minutes = catchUpMinutes(url.searchParams.get('minutes'));
        const cutoff = Date.now() - minutes * 60 * 1000;
        const events = catchUpEvents(EVENTS_FILE, cutoff);
        catchUpCommits(cutoff)
          .then((commits) => send(res, 200, { minutes, events, commits }))
          .catch(() => send(res, 200, { minutes, events, commits: [] }));
        return;
      }
      // box-file-ownership: which box owns a file path (repo-relative or absolute).
      if (req.method === 'GET' && url.pathname === '/api/where') {
        const raw = String(url.searchParams.get('file') || '').trim();
        if (!raw) return send(res, 400, { ok: false, error: 'where needs file' });
        let rel = raw.split('\\').join('/');
        if (path.isAbsolute(rel)) rel = path.relative(REPO_ROOT, path.resolve(rel)).split(path.sep).join('/');
        const owner = ownership.ownerOf(syncFromDisk(), rel);
        return send(res, 200, {
          ok: true,
          box: owner.box,
          path: owner.path,
          via: owner.via,
          matched: owner.matched,
          tied: owner.tied.map((t) => ({ box: t.box, path: t.path })),
        });
      }
      // spin: every counted level, so hos merged can tell what was counted before.
      if (req.method === 'GET' && url.pathname === '/api/levels') {
        return send(res, 200, { levels: levelsTool.read(GOALS_DIR).levels });
      }
      // prepush-review-check: does a pass or skip verdict exist for this tree?
      if (req.method === 'GET' && url.pathname === '/api/review-status') {
        const tree = String(url.searchParams.get('tree') || '').trim().toLowerCase();
        return send(res, 200, reviewStatusFor(syncFromDisk(), tree));
      }
      if (req.method === 'POST' && url.pathname === '/api/op') {
        if (!ident.person) return send(res, 400, { error: 'name required' });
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
              let map;
              if (op.op === 'restore') {
                const snapshot = findSnapshot(op.revision);
                if (!snapshot) {
                  const msg = `unknown revision ${op.revision}`;
                  noteBadOp(op, msg, ident.person);
                  return send(res, 400, { error: msg });
                }
                map = snapshot;
              } else {
                map = cloneMap(current);
                const actor = { person: ident.person, who };
                try {
                  apply(map, op, actor);
                } catch (e) {
                  const msg = e && e.message ? String(e.message) : 'bad op';
                  if (!(e && e.quiet)) noteBadOp(op, msg, ident.person);
                  return send(res, 400, { error: msg });
                }
              }
              // A level lives in levels.json, not the map: no new revision, so Undo still undoes real changes.
              if (op.op === 'level') {
                broadcastMap();
                return send(res, 200, { ...withLevels(current), ...listsTool.effectiveLists(current), file: FILE });
              }
              // activity feed: describe the op while `current` still holds the before-map.
              const feedEvent = op.op === 'restore' ? null : feed.eventForOp(op, { before: current, after: map, person: ident.person, who });
              recomputeLocks(map);
              syncBehaviorWarnings(map);
              commitChange(map, who, ident.person);
              recordFeedEvent(feedEvent);
              // A rename may have rewritten behavior homes to the stable box id.
              if (op.op === 'edit' && typeof op.title === 'string') {
                try { broadcastBehaviors(); } catch {}
              }
              const payload = { ...withLevels(map), ...listsTool.effectiveLists(map), file: FILE };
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
}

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

/** The one team link for an address, with a scannable SVG QR code. */
function teamLink(address, port = PORT) {
  return `http://${address}:${port}/#${TEAM_KEY}`;
}

/** The team link(s) with scannable SVG QR codes; served by /api/share in --share mode. */
function shareInfo() {
  const addresses = shareAddresses();
  return {
    addresses,
    links: addresses.map((address) => {
      const link = teamLink(address);
      return { address, url: link, svg: qr.svg(link) };
    }),
  };
}

function printStartup(port) {
  if (port !== START_PORT) {
    console.log(EXPLICIT_PORT
      ? `PORT=${START_PORT} is busy; using port ${port} instead.`
      : `Port ${START_PORT} is busy; using port ${port} instead.`);
  }
  console.log(`HackathonOS: http://localhost:${port}`);
  if (!SHARE) return;
  const link = teamLink(shareAddresses()[0], port);
  console.log(`Team link: ${link}`);
  const ansi = !!process.stdout.isTTY;
  console.log('\nScan a QR code to open the team link on a phone or another laptop:');
  console.log(`\n${qr.terminal(link, { ansi })}`);
}

/** Try to listen on one port; resolves with the server or rejects with the error. */
function listenOn(port, host) {
  return new Promise((resolve, reject) => {
    const candidate = http.createServer(handleRequest);
    const onError = (err) => {
      candidate.removeListener('listening', onListening);
      try { candidate.close(); } catch {}
      reject(err);
    };
    const onListening = () => {
      candidate.removeListener('error', onError);
      resolve(candidate);
    };
    candidate.once('error', onError);
    candidate.once('listening', onListening);
    candidate.listen(port, host);
  });
}

/** Listen on START_PORT, or the next free port up to +20 when it is taken. */
async function startServer() {
  const host = SHARE ? '0.0.0.0' : '127.0.0.1';
  for (let port = START_PORT; port <= START_PORT + 20; port++) {
    try {
      await listenOn(port, host);
      PORT = port;
      printStartup(port);
      return;
    } catch (e) {
      if (e && e.code === 'EADDRINUSE') continue;
      console.error(`[hos] could not start on port ${port}: ${e && e.message ? e.message : e}`);
      process.exitCode = 1;
      return;
    }
  }
  console.error(`[hos] no free port between ${START_PORT} and ${START_PORT + 20}.`);
  process.exitCode = 1;
}

// ---- stale-claims: sweeper flags quiet claims, then releases silent ones ----
// Runs through the normal store write path (revision, history, live push).
function sweepStaleClaims() {
  return enqueue(() => {
    try {
      syncFromDisk();
      if (!current) return;
      const map = cloneMap(current);
      const nowMs = Date.now();
      let changed = false;
      const sweepEvents = [];
      // Worked out before any box is released, so one release cannot change another box's tie mid-pass.
      const logSignals = new Map(map.boxes.filter((b) => b.owner).map((b) => [b.id, logSignalMs(b, map.boxes)]));
      for (const box of map.boxes) {
        // A box that is not claimed never keeps quiet/releaseAt.
        if (!box.owner) {
          if (box.quiet || box.releaseAt !== undefined) {
            delete box.quiet;
            delete box.releaseAt;
            changed = true;
          }
          continue;
        }
        const wasQuiet = box.quiet === true;
        // Old claims without lastSignal start their clock from claimedAt.
        let signalMs = typeof box.lastSignal === 'string' ? Date.parse(box.lastSignal) : NaN;
        if (!Number.isFinite(signalMs)) {
          const claimedMs = typeof box.claimedAt === 'string' ? Date.parse(box.claimedAt) : NaN;
          const fallback = new Date(Number.isFinite(claimedMs) ? claimedMs : nowMs).toISOString();
          box.lastSignal = fallback;
          signalMs = Date.parse(fallback);
          changed = true;
        }
        // command-center: activity in the agent's own log counts as a signal too. It is not
        // written to box.lastSignal, so a busy agent does not fill the map history.
        signalMs = Math.max(signalMs, Math.min(nowMs, logSignals.get(box.id) || 0));
        const silentMinutes = (nowMs - signalMs) / 60000;
        if (silentMinutes >= RELEASE_MINUTES) {
          // A box whose branch already merged is simply finished work, not a silent agent.
          if (!(typeof box.branch === 'string' && lockMergedBranches(map).has(box.branch.trim()))) {
            need(map, 'system', box.id, `released: ${box.title} after ${formatMinutes(RELEASE_MINUTES)} minutes silent`, 'system');
          }
          // activity feed: one 'freed' event, naming the owner whose claim expired.
          sweepEvents.push({
            kind: 'freed',
            who: 'system',
            box: box.id,
            boxTitle: text(box.title, 80) || box.id,
            boxPath: feed.boxPathOf(map, box.id),
            text: `${box.owner} was silent for ${formatMinutes(RELEASE_MINUTES)} minutes`,
          });
          box.owner = '';
          box.status = 'ghost';
          delete box.by;
          delete box.session;
          delete box.doneAt;
          delete box.quiet;
          delete box.releaseAt;
          changed = true;
        } else if (silentMinutes >= QUIET_MINUTES) {
          const releaseAt = new Date(signalMs + RELEASE_MINUTES * 60000).toISOString();
          if (!box.quiet || box.releaseAt !== releaseAt) {
            box.quiet = true;
            box.releaseAt = releaseAt;
            changed = true;
            if (!wasQuiet) {
              sweepEvents.push({
                kind: 'quiet',
                who: 'system',
                box: box.id,
                boxTitle: text(box.title, 80) || box.id,
                boxPath: feed.boxPathOf(map, box.id),
                text: `${box.owner} has not reported for ${formatMinutes(QUIET_MINUTES)} minutes`,
              });
            }
          }
        } else if (box.quiet || box.releaseAt !== undefined) {
          delete box.quiet;
          delete box.releaseAt;
          changed = true;
        }
      }
      if (recomputeLocks(map)) changed = true;
      if (changed) {
        commitChange(map, 'system', 'system');
        for (const ev of sweepEvents) recordFeedEvent(ev);
      }
    } catch (e) {
      console.warn(`[hos] stale-claims sweep failed: ${e && e.message ? e.message : e}`);
    }
  });
}
const sweeperTimer = setInterval(sweepStaleClaims, SWEEP_MS);
if (typeof sweeperTimer.unref === 'function') sweeperTimer.unref();

// ---- lock-expiry: box.lock is computed by the server, never trusted from clients ----
// red  = a claimed box has no review record for it at or after claimedAt
// amber = a pass/skip/hold record exists at or after claimedAt and the branch is unmerged
// none = never claimed, or box.branch appears in any map.laptops[*].merged list
function lockIsVerdict(v) {
  return v === 'pass' || v === 'skip' || v === 'hold';
}

function lockMergedBranches(map) {
  const merged = new Set();
  const laptops = map && isPlainObject(map.laptops) ? map.laptops : null;
  if (!laptops) return merged;
  for (const row of Object.values(laptops)) {
    if (!isPlainObject(row) || !Array.isArray(row.merged)) continue;
    for (const name of row.merged) {
      if (typeof name === 'string' && name.trim()) merged.add(name.trim());
    }
  }
  return merged;
}

function lockReviewsFor(map, boxId) {
  const out = [];
  if (!map || !Array.isArray(map.reviews)) return out;
  for (const r of map.reviews) {
    if (!isPlainObject(r) || r.box !== boxId) continue;
    if (typeof r.at !== 'string') continue;
    const atMs = Date.parse(r.at);
    if (!Number.isFinite(atMs)) continue;
    out.push({ verdict: typeof r.verdict === 'string' ? r.verdict : '', atMs });
  }
  return out;
}

function lockStateFor(box, map, merged) {
  if (!isPlainObject(box)) return null;
  const owner = typeof box.owner === 'string' ? box.owner.trim() : '';
  const branch = typeof box.branch === 'string' ? box.branch.trim() : '';
  const mergedHit = !!branch && merged.has(branch);
  const claimedRaw = typeof box.claimedAt === 'string' ? Date.parse(box.claimedAt) : NaN;
  const claimedMs = Number.isFinite(claimedRaw) ? claimedRaw : null;
  // Never claimed: no owner, no claim time and no branch recorded.
  if (!owner && !branch && claimedMs === null) return null;
  // A review counts only when it was recorded at or after this claim.
  const afterClaim = lockReviewsFor(map, box.id).filter((r) => claimedMs === null || r.atMs >= claimedMs);
  const unmergedVerdict = afterClaim.some((r) => lockIsVerdict(r.verdict));
  if (!owner) return unmergedVerdict && !mergedHit ? 'amber' : null;
  // A merged branch clears the lock only once a verdict exists. A brand-new branch still sits on origin/main and
  // looks merged, so an unreviewed claim stays red until it is reviewed, released or auto-released.
  if (mergedHit) return unmergedVerdict ? null : 'red';
  // With an owner, the box stays red until a pass/skip/hold is recorded; a fail sends the work back, so it stays red.
  return unmergedVerdict ? 'amber' : 'red';
}

/** Recompute every box's lock from reviews and merged branches. Returns true when any lock changed. */
function recomputeLocks(map) {
  let changed = false;
  if (!isPlainObject(map) || !Array.isArray(map.boxes)) return changed;
  const merged = lockMergedBranches(map);
  for (const box of map.boxes) {
    if (!isPlainObject(box)) continue;
    const next = lockStateFor(box, map, merged);
    if (next === null) {
      if ('lock' in box) { delete box.lock; changed = true; }
    } else if (box.lock !== next) {
      box.lock = next; changed = true;
    }
  }
  return changed;
}

// activity feed: tail events.jsonl (fs.watch + short poll) and push each appended line to the streams.
const feedTail = new feed.FeedTail(EVENTS_FILE, { onEvent: (event) => broadcastFeed(event) });
feedTail.start();

startServer();

// ---- prepush-review-check: review records and the push gate lookup ----
/** Keep well-formed review records, newest last, capped at 200. */
function normalizeReviews(raw) {
  const list = [];
  const seen = new Set();
  for (const r of Array.isArray(raw) ? raw : []) {
    if (!isPlainObject(r)) continue;
    if (!['pass', 'skip', 'fail', 'hold'].includes(r.verdict)) continue;
    let rid = text(r.id, 100);
    if (!rid || seen.has(rid)) {
      do { rid = crypto.randomBytes(4).toString('hex'); } while (seen.has(rid));
    }
    seen.add(rid);
    list.push({
      id: rid,
      box: text(r.box, 100),
      verdict: r.verdict,
      reason: text(r.reason, 500),
      who: text(r.who, 40),
      by: text(r.by, 40),
      tree: text(r.tree, 64).trim().toLowerCase(),
      at: typeof r.at === 'string' ? text(r.at, 40) : '',
      ...reviewExtras(r),
    });
  }
  return list.slice(-200);
}

/** Return { ok: true, verdict, reason, box, at } for the latest pass/skip on this tree. */
function reviewStatusFor(map, tree) {
  if (!tree) return { ok: false };
  const list = Array.isArray(map && map.reviews) ? map.reviews : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const r = list[i];
    if (!r || (r.verdict !== 'pass' && r.verdict !== 'skip')) continue;
    if (String(r.tree || '').toLowerCase() === tree) {
      return { ok: true, verdict: r.verdict, reason: r.reason || '', box: r.box || '', at: r.at || '' };
    }
  }
  return { ok: false };
}
