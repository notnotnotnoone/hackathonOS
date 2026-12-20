// Behaviors (0.4.0 Laws): one Markdown file per behavior on the server, plus
// helpers to index which behaviors mention which box and to spot conflicting
// rules. Dependency-free plain Node, CommonJS. Installed as .canvas/behaviors.js.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_FILES = 500;
const MAX_CHARS = 200000;
const MAX_BYTES = 1000000;
const MAX_NAME = 60;
const HISTORY_LIMIT = 50;
const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// The server calls setDir(BEHAVIORS_DIR); tools and tests may pass dir explicitly.
let defaultDir = process.env.HOS_BEHAVIORS || path.join(process.cwd(), '.canvas', 'data', 'behaviors');

function setDir(dir) {
  if (typeof dir === 'string' && dir.trim()) defaultDir = dir;
  return defaultDir;
}

function getDir() {
  return defaultDir;
}

function behaviorErr(message, status) {
  const err = new Error(message);
  err.status = status || 400;
  return err;
}

/** Validate a behavior file slug: lowercase letters, digits and dashes. Returns '' or an error message. */
function validateName(name) {
  const value = typeof name === 'string' ? name : '';
  if (!value) return 'Behavior name is required.';
  if (value.length > MAX_NAME) return `Behavior name is too long (max ${MAX_NAME} characters).`;
  if (!NAME_RE.test(value)) {
    return `Behavior name "${value}" must be lowercase letters, digits and dashes, max ${MAX_NAME} characters (like voice-submit).`;
  }
  return '';
}

function safeTime(d = new Date()) {
  return d.toISOString().replace(/:/g, '-');
}

function atomicWrite(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = path.join(
    path.dirname(file),
    `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`,
  );
  try {
    fs.writeFileSync(tmp, data, 'utf8');
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch {}
    throw e;
  }
}

/** Prettify a behavior slug into a title: "voice-submit" -> "Voice submit". */
function behaviorTitleFromName(name) {
  const spaced = String(name || '').replace(/[-_\s]+/g, ' ').trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : spaced;
}

/** Parse one behavior markdown file into a BehaviorRecord, or null when the name is empty. */
function parseBehaviorFile(fileName, raw) {
  const name = String(fileName || '').replace(/\.md$/i, '').trim();
  if (!name) return null;
  let content = String(raw ?? '');
  if (content.charCodeAt(0) === 0xfeff) content = content.slice(1);
  content = content.replace(/\r\n?/g, '\n');
  const lines = content.split('\n');
  let bodyLines = lines;
  let home = '';
  if (lines.length > 0 && lines[0].trim() === '---') {
    let close = -1;
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') { close = i; break; }
    }
    if (close !== -1) {
      for (let i = 1; i < close; i++) {
        const m = /^home\s*:\s*(.+?)\s*$/i.exec(lines[i].trim());
        if (!m) continue;
        let value = m[1].trim();
        if (value.length >= 2 && ((value[0] === '"' && value[value.length - 1] === '"') || (value[0] === "'" && value[value.length - 1] === "'"))) {
          value = value.slice(1, -1).trim();
        }
        home = value;
        break;
      }
      bodyLines = lines.slice(close + 1);
    }
  }
  let start = 0;
  let end = bodyLines.length;
  while (start < end && bodyLines[start].trim() === '') start++;
  while (end > start && bodyLines[end - 1].trim() === '') end--;
  const finalLines = bodyLines.slice(start, end);
  const text = finalLines.join('\n');
  let title = '';
  for (const line of finalLines) {
    const m = /^#\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) { title = m[1].trim(); break; }
  }
  if (!title) title = behaviorTitleFromName(name);
  return { name, title, text, ...(home ? { home } : {}) };
}

/** List behavior files fresh from disk. Missing/unreadable dirs yield [] and never throw. */
function list(dir = defaultDir) {
  const base = dir || defaultDir;
  try {
    let entries;
    try { entries = fs.readdirSync(base); } catch { return []; }
    const names = [];
    for (const fileName of entries) {
      if (typeof fileName !== 'string' || !fileName || fileName.startsWith('.')) continue;
      if (!/\.md$/i.test(fileName)) continue;
      const file = path.join(base, fileName);
      let stat;
      try { stat = fs.statSync(file); } catch { continue; }
      if (!stat.isFile()) continue;
      names.push(fileName);
    }
    names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }) || a.localeCompare(b));
    const out = [];
    for (const fileName of names) {
      if (out.length >= MAX_FILES) break;
      const file = path.join(base, fileName);
      let raw = '';
      try {
        const stat = fs.statSync(file);
        if (stat.size > MAX_BYTES) continue;
        raw = fs.readFileSync(file, 'utf8');
      } catch { continue; }
      if (raw.length > MAX_CHARS) raw = raw.slice(0, MAX_CHARS);
      const record = parseBehaviorFile(fileName, raw);
      if (record) out.push(record);
    }
    return out;
  } catch {
    return [];
  }
}

/** Read one behavior as { record, raw }, or null when missing/invalid. */
function read(name, dir = defaultDir) {
  if (validateName(name)) return null;
  const base = dir || defaultDir;
  const file = path.join(base, name + '.md');
  let raw;
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return null;
    if (stat.size > MAX_BYTES) return null;
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  const forParse = raw.length > MAX_CHARS ? raw.slice(0, MAX_CHARS) : raw;
  const record = parseBehaviorFile(name + '.md', forParse);
  if (!record) return null;
  return { record, raw };
}

function historyDirFor(base, name) {
  return path.join(base, '.history', name);
}

function pruneHistory(dir) {
  let names;
  try { names = fs.readdirSync(dir); } catch { return; }
  const files = names.filter((n) => /^\d{4}-\d{2}-\d{2}T.+\.md$/.test(n)).sort();
  for (const old of files.slice(0, Math.max(0, files.length - HISTORY_LIMIT))) {
    try { fs.unlinkSync(path.join(dir, old)); } catch {}
  }
}

// Keep the previous version of a behavior in the map-history style:
// .history/<name>/<ISO time with ':' replaced by '-'>.md, capped at 50 per behavior.
function archivePrevious(base, name, file, nextContent) {
  let prev;
  try { prev = fs.readFileSync(file, 'utf8'); } catch { return null; }
  if (prev === nextContent) return null;
  try {
    const hist = historyDirFor(base, name);
    fs.mkdirSync(hist, { recursive: true });
    const stamp = safeTime();
    let dest = path.join(hist, `${stamp}.md`);
    let n = 1;
    while (fs.existsSync(dest)) dest = path.join(hist, `${stamp}-${n++}.md`);
    atomicWrite(dest, prev);
    pruneHistory(hist);
    return dest;
  } catch {
    return null; // history is best-effort and never blocks saving a behavior
  }
}

/** Save one behavior markdown file (atomic temp+rename, keeping the previous version in history). */
function save(name, raw, dir = defaultDir) {
  const problem = validateName(name);
  if (problem) throw behaviorErr(problem, 400);
  let content = Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw ?? '');
  if (content.charCodeAt(0) === 0xfeff) content = content.slice(1);
  content = content.replace(/\r\n?/g, '\n');
  if (Buffer.byteLength(content, 'utf8') > MAX_BYTES) {
    throw behaviorErr(`Behavior is too large (max ${MAX_BYTES} bytes).`, 413);
  }
  if (content.length > MAX_CHARS) {
    throw behaviorErr(`Behavior is too long (max ${MAX_CHARS} characters).`, 413);
  }
  const base = dir || defaultDir;
  fs.mkdirSync(base, { recursive: true });
  const file = path.join(base, name + '.md');
  if (path.dirname(path.resolve(file)) !== path.resolve(base)) {
    throw behaviorErr('Behavior path escapes the behaviors folder.', 400);
  }
  archivePrevious(base, name, file, content);
  atomicWrite(file, content);
  return { record: parseBehaviorFile(name + '.md', content), raw: content };
}

// ---- reference scanner: same @Name.member(args) grammar as web/src/behaviors/parse.ts ----

function isNameChar(ch) {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    ch === '_' || ch === '-' || ch === '/'
  );
}

function isIdentStart(ch) {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    ch === '_' || ch === '$'
  );
}

function isIdentPart(ch) {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (code >= 48 && code <= 57) || isIdentStart(ch);
}

/** Find every @ reference token in text, in order. Deterministic and side-effect free. */
function findRefTokens(text) {
  const tokens = [];
  const str = typeof text === 'string' ? text : '';
  if (!str.length) return tokens;
  let i = 0;
  while (i < str.length) {
    if (str[i] !== '@' || !isNameChar(str[i + 1])) { i++; continue; }
    const start = i;
    let pos = i + 1;
    while (pos < str.length) {
      if (isNameChar(str[pos])) { pos++; continue; }
      if (str[pos] === ' ' && isNameChar(str[pos + 1])) { pos += 1; continue; }
      break;
    }
    const boxName = str.slice(start + 1, pos);
    let member;
    if (str[pos] === '.' && isIdentStart(str[pos + 1])) {
      const memberStart = pos + 1;
      let memberEnd = memberStart + 1;
      while (memberEnd < str.length && isIdentPart(str[memberEnd])) memberEnd++;
      member = str.slice(memberStart, memberEnd);
      pos = memberEnd;
    }
    let args;
    if (str[pos] === '(') {
      let depth = 0;
      let scan = pos;
      let closed = false;
      while (scan < str.length) {
        const ch = str[scan];
        if (ch === '(') depth++;
        else if (ch === ')') {
          depth--;
          if (depth === 0) { closed = true; break; }
        }
        scan++;
      }
      if (closed) {
        args = str.slice(pos + 1, scan).trim();
        pos = scan + 1;
      }
    }
    const token = {
      raw: str.slice(start, pos),
      boxName,
      ...(member !== undefined ? { member } : {}),
      ...(args !== undefined ? { args } : {}),
      start,
      end: pos,
    };
    tokens.push(token);
    i = pos;
  }
  return tokens;
}

// ---- boxes, mentions index and conflict checks ----

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

function slugify(v) {
  return String(v ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'box';
}

function normalizeBoxName(v) {
  return String(v ?? '').trim().toLowerCase();
}

/** Box entries with kebab-case paths, matching hos.js pathsFor. */
function boxEntries(map) {
  const boxes = Array.isArray(map && map.boxes) ? map.boxes.filter((b) => isPlainObject(b) && b.id) : [];
  const byId = new Map();
  for (const b of boxes) {
    const bid = String(b.id);
    if (!byId.has(bid)) byId.set(bid, b);
  }
  const cache = new Map();
  const pathOf = (b, seen) => {
    if (!b) return '';
    const bid = String(b.id);
    if (cache.has(bid)) return cache.get(bid);
    if (seen.has(bid)) return slugify(b.title);
    seen.add(bid);
    const parent = b.parent ? byId.get(String(b.parent)) : null;
    const p = parent ? `${pathOf(parent, seen)}/${slugify(b.title)}` : slugify(b.title);
    cache.set(bid, p);
    return p;
  };
  const out = [];
  const seenIds = new Set();
  for (const b of boxes) {
    const bid = String(b.id);
    if (seenIds.has(bid)) continue;
    seenIds.add(bid);
    out.push({ id: bid, title: String(b.title ?? ''), path: pathOf(b, new Set()) });
  }
  return out;
}

function findBoxMatches(entries, boxName) {
  const query = normalizeBoxName(boxName);
  if (!query) return [];
  return entries.filter((e) => normalizeBoxName(e.title) === query || normalizeBoxName(e.path) === query);
}

function resolveHomeBoxId(entries, home) {
  const raw = typeof home === 'string' ? home.trim() : '';
  if (!raw) return null;
  // Stable box ids win; titles and paths keep older files working.
  const byId = entries.find((e) => e.id === raw);
  if (byId) return byId.id;
  const matches = findBoxMatches(entries, raw);
  if (matches.length) {
    return matches.slice().sort((a, b) => a.path.localeCompare(b.path) || a.id.localeCompare(b.id))[0].id;
  }
  return null;
}

/**
 * Keep front-matter homes valid across a box rename or move: any behavior whose
 * `home` matches the box's id, its old title/path (or its new title/path) is
 * rewritten to the stable box id. Returns the changed behavior names.
 */
function rewriteHomes(dir, boxId, names) {
  const base = dir || defaultDir;
  const id = String(boxId || '').trim();
  if (!id) return [];
  const wanted = new Set([id.toLowerCase()]);
  for (const name of Array.isArray(names) ? names : []) {
    const value = String(name || '').trim().toLowerCase();
    if (value) wanted.add(value);
  }
  const changed = [];
  for (const rec of list(base)) {
    const found = read(rec.name, base);
    if (!found) continue;
    const lines = found.raw.replace(/\r\n?/g, '\n').split('\n');
    if (!lines.length || lines[0].trim() !== '---') continue;
    let close = -1;
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') { close = i; break; }
    }
    if (close === -1) continue;
    let homeIndex = -1;
    let homeValue = '';
    for (let i = 1; i < close; i++) {
      const m = /^(\s*home\s*:\s*)(.*?)\s*$/i.exec(lines[i]);
      if (!m) continue;
      let value = m[2].trim();
      if (value.length >= 2 && ((value[0] === '"' && value[value.length - 1] === '"') || (value[0] === "'" && value[value.length - 1] === "'"))) {
        value = value.slice(1, -1).trim();
      }
      homeIndex = i;
      homeValue = value;
      break;
    }
    if (homeIndex < 0 || !wanted.has(homeValue.toLowerCase())) continue;
    if (homeValue === id) continue;
    const prefix = /^\s*home\s*:\s*/i.exec(lines[homeIndex]);
    lines[homeIndex] = `${prefix ? prefix[0] : 'home: '}${id}`;
    save(rec.name, lines.join('\n'), base);
    changed.push(rec.name);
  }
  return changed;
}

function own(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function put(obj, key, value) {
  Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });
}

function ensureArray(obj, key) {
  if (!own(obj, key)) put(obj, key, []);
  return obj[key];
}

/**
 * Index behaviors both ways:
 *   boxes     { boxId: [behavior names...] }            (which behaviors mention each box)
 *   names     { lowercased title or path: [names...] }  (same, looked up by box name)
 *   homes     { behavior name: home box id | null }     (behavior -> its front-matter home)
 *   behaviors { name: { home, homeName, mentions: [boxIds...] } }
 * References are scanned with the parse.ts grammar and matched case-insensitively
 * against box titles and paths. Unknown names are ghosts: they simply match no box.
 */
function mentionsIndex(map, records, dir = defaultDir) {
  const recs = Array.isArray(records) ? records : list(dir);
  const entries = boxEntries(map);
  const boxes = {};
  const names = {};
  for (const e of entries) {
    if (!own(boxes, e.id)) put(boxes, e.id, []);
    for (const key of [normalizeBoxName(e.title), normalizeBoxName(e.path)]) {
      if (key) ensureArray(names, key);
    }
  }
  const sorted = recs.slice().sort((a, b) => {
    const an = String(a && a.name || '');
    const bn = String(b && b.name || '');
    return an < bn ? -1 : an > bn ? 1 : 0;
  });
  const homes = {};
  const behaviors = {};
  for (const rec of sorted) {
    const name = String(rec && rec.name || '');
    if (!name) continue;
    const homeId = resolveHomeBoxId(entries, rec.home);
    put(homes, name, homeId);
    const mentioned = new Set();
    for (const tok of findRefTokens(String(rec.text || ''))) {
      for (const m of findBoxMatches(entries, tok.boxName)) mentioned.add(m.id);
    }
    const ids = Array.from(mentioned).sort();
    put(behaviors, name, { home: homeId, homeName: rec.home || null, mentions: ids });
    for (const id of ids) {
      const listForBox = ensureArray(boxes, id);
      if (!listForBox.includes(name)) listForBox.push(name);
    }
    for (const e of entries) {
      if (!mentioned.has(e.id)) continue;
      for (const key of [normalizeBoxName(e.title), normalizeBoxName(e.path)]) {
        if (!key) continue;
        const listForKey = ensureArray(names, key);
        if (!listForKey.includes(name)) listForKey.push(name);
      }
    }
  }
  for (const bucket of [boxes, names]) {
    for (const key of Object.keys(bucket)) bucket[key].sort();
  }
  return { boxes, names, homes, behaviors };
}

// Conflict rule (deliberately small and deterministic):
// - Read each behavior's visible body lines (comments starting # or // are skipped).
// - A line that says a reference must happen ("must", "always", "shall", "should",
//   "require(s/d)", "has/have to", "need(s) to") is a REQUIRE stance on each @Box.member
//   token in that line.
// - A line that says it must not happen ("must not", "mustn't", "should not",
//   "never", "do not", "don't", "cannot", "forbid(s/den)", "prohibit(ed/s)",
//   "not allowed", "disallow(s/ed)") is a FORBID stance. Negative wording wins over
//   the positive word inside it ("must not" is not "must").
// - Two different behaviors conflict when they hold opposite stances on the same
//   @Box.member key (box name matched to a box id when the map resolves it, member
//   lowercased). Each conflicting pair of behaviors becomes ONE conflict entry naming
//   both files, even when they disagree on several references.
// - References that match no box are compared by lowercased name, so ghost refs can
//   still conflict; unknown names never throw.
const NEG_RE = /\b(must\s+not|mustn['\u2019]?t|should\s+not|shouldn['\u2019]?t|shall\s+not|never|do\s+not|don['\u2019]?t|cannot|can['\u2019]?t|forbid(?:s|den)?|prohibit(?:s|ed)?|not\s+allowed|disallow(?:s|ed)?)\b/;
const POS_RE = /\b(must|always|shall|should|required?|requires?|has\s+to|have\s+to|needs?\s+to)\b/;

function conflictKeyAndDisplay(entries, tok) {
  const member = (tok.member || '').toLowerCase();
  const matches = findBoxMatches(entries, tok.boxName);
  let key;
  let boxId = null;
  if (matches.length) {
    const ids = [...new Set(matches.map((m) => m.id))].sort();
    boxId = ids[0];
    key = `box:${boxId}\u0000${member}`;
  } else {
    key = `name:${normalizeBoxName(tok.boxName).replace(/\s+/g, ' ')}\u0000${member}`;
  }
  const display = `@${tok.boxName.trim()}${tok.member ? '.' + tok.member : ''}`;
  return { key, display, boxId };
}

function findConflicts(map, records, dir = defaultDir) {
  if (Array.isArray(map) && records === undefined) {
    records = map;
    map = null;
  }
  const recs = Array.isArray(records) ? records : list(dir);
  const entries = boxEntries(map);
  const stances = new Map(); // key -> Map(behaviorName -> { require, forbid })
  const displayByKey = new Map();
  const boxByKey = new Map();
  const sorted = recs.slice().sort((a, b) => {
    const an = String(a && a.name || '');
    const bn = String(b && b.name || '');
    return an < bn ? -1 : an > bn ? 1 : 0;
  });
  for (const rec of sorted) {
    const name = String(rec && rec.name || '');
    if (!name) continue;
    for (const line of String(rec.text || '').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) continue;
      const lower = trimmed.toLowerCase();
      const forbid = NEG_RE.test(lower);
      const require = !forbid && POS_RE.test(lower);
      if (!forbid && !require) continue;
      for (const tok of findRefTokens(line)) {
        const info = conflictKeyAndDisplay(entries, tok);
        if (!displayByKey.has(info.key)) displayByKey.set(info.key, info.display);
        if (info.boxId && !boxByKey.has(info.key)) boxByKey.set(info.key, info.boxId);
        let byBeh = stances.get(info.key);
        if (!byBeh) { byBeh = new Map(); stances.set(info.key, byBeh); }
        let s = byBeh.get(name);
        if (!s) { s = { require: null, forbid: null }; byBeh.set(name, s); }
        if (forbid && !s.forbid) s.forbid = trimmed;
        if (require && !s.require) s.require = trimmed;
      }
    }
  }
  const pairs = new Map();
  for (const [key, byBeh] of stances) {
    const names = Array.from(byBeh.keys()).sort();
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const a = names[i];
        const b = names[j];
        const A = byBeh.get(a);
        const B = byBeh.get(b);
        const opposes = (A.require && B.forbid) || (A.forbid && B.require);
        if (!opposes) continue;
        const pairKey = `${a}\u0000${b}`;
        let entry = pairs.get(pairKey);
        if (!entry) {
          entry = { a, b, files: [`${a}.md`, `${b}.md`], refKeys: new Set(), refs: [], box: null };
          pairs.set(pairKey, entry);
        }
        if (!entry.refKeys.has(key)) {
          entry.refKeys.add(key);
          entry.refs.push(displayByKey.get(key));
        }
        if (!entry.box) entry.box = boxByKey.get(key) || null;
      }
    }
  }
  const recByName = new Map(recs.map((r) => [String(r && r.name || ''), r]));
  const out = Array.from(pairs.values()).map((e) => {
    const refs = e.refs.slice().sort();
    const ref = refs[0];
    const more = refs.length > 1 ? ` (+${refs.length - 1} more)` : '';
    const reason = `Behaviors "${e.a}.md" and "${e.b}.md" conflict about ${ref}${more}: one says it must happen and the other says it must not. Edit one behavior file.`;
    let box = e.box;
    if (!box) {
      const ra = recByName.get(e.a);
      const rb = recByName.get(e.b);
      box = resolveHomeBoxId(entries, ra && ra.home) || resolveHomeBoxId(entries, rb && rb.home) || null;
    }
    return { a: e.a, b: e.b, files: e.files, refs, ref, reason: reason.slice(0, 500), box };
  });
  out.sort((x, y) => {
    if (x.a !== y.a) return x.a < y.a ? -1 : 1;
    if (x.b !== y.b) return x.b < y.b ? -1 : 1;
    return 0;
  });
  return out;
}

module.exports = {
  MAX_FILES,
  MAX_CHARS,
  MAX_BYTES,
  MAX_NAME,
  HISTORY_LIMIT,
  NAME_RE,
  setDir,
  getDir,
  validateName,
  behaviorTitleFromName,
  parseBehaviorFile,
  list,
  read,
  save,
  findRefTokens,
  mentionsIndex,
  findConflicts,
  resolveHomeBoxId,
  rewriteHomes,
};
