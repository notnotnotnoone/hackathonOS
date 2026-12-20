// HackathonOS activity feed: an append-only events.jsonl log beside map.json,
// plus the tail reader and file watcher that push new lines to the map page.
// Every `hos` command lands here as an op on the server, so one hook records it.
// Dependency-free Node; usable from server.js, tests and later readers (catch-me-up).
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const TAIL_BYTES = 256 * 1024;
const POLL_MS = 200;

const clean = (v, max = 500) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const slug = (v) => String(v ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'box';

/** Clamp a requested tail size: default 50, never more than 100. */
function clampLimit(limit) {
  const n = Number(limit);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.floor(n));
}

/** Normalise one raw event object into the feed's stable shape; null when it has no kind. */
function normalizeEvent(raw, seq = 0) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const kind = clean(raw.kind, 40);
  if (!kind) return null;
  const at = typeof raw.at === 'string' && raw.at.trim() ? raw.at.trim().slice(0, 40) : new Date().toISOString();
  const id = clean(raw.id, 64) || `line-${seq}`;
  const by = clean(raw.by, 40);
  const who = clean(raw.who, 80) || by || 'someone';
  const box = clean(raw.box, 100);
  const boxTitle = clean(raw.boxTitle, 80);
  const boxPath = clean(raw.boxPath, 200);
  const to = clean(raw.to, 40);
  const text = clean(raw.text, 500);
  const out = { id, at, who, kind };
  if (by) out.by = by;
  if (box) out.box = box;
  if (boxTitle) out.boxTitle = boxTitle;
  if (boxPath) out.boxPath = boxPath;
  if (to) out.to = to;
  if (text) out.text = text;
  return out;
}

/** The hos path for a box ("parent/child"), matching tools/hos.js and ownership.js. */
function boxPathOf(map, boxId) {
  const boxes = map && Array.isArray(map.boxes) ? map.boxes : [];
  const byId = new Map(boxes.filter((b) => b && b.id).map((b) => [b.id, b]));
  const box = byId.get(boxId);
  if (!box) return '';
  const memo = new Map();
  const walk = (b, seen) => {
    if (!b) return '';
    if (memo.has(b.id)) return memo.get(b.id);
    if (seen.has(b.id)) return slug(b.title);
    seen.add(b.id);
    const parent = b.parent && b.parent !== b.id ? byId.get(b.parent) : null;
    const p = parent ? `${walk(parent, seen)}/${slug(b.title)}` : slug(b.title);
    memo.set(b.id, p);
    return p;
  };
  return walk(box, new Set());
}

function boxFields(map, boxId) {
  if (!boxId) return {};
  const boxes = map && Array.isArray(map.boxes) ? map.boxes : [];
  const box = boxes.find((b) => b && b.id === boxId);
  if (!box) return {};
  return { box: box.id, boxTitle: clean(box.title, 80) || box.id, boxPath: boxPathOf(map, box.id) };
}

const findBox = (map, id) => (map && Array.isArray(map.boxes) ? map.boxes.find((b) => b && b.id === id) : null);

/**
 * Turn one applied server op into a feed event, or null when the op is not feed-worthy
 * (or was a no-op: a failed claim, releasing an unclaimed box, clearing a missing ping).
 * `ctx` = { before, after, person, who } where `before` is the map from before apply().
 */
function eventForOp(op, ctx = {}) {
  if (!op || typeof op !== 'object' || typeof op.op !== 'string') return null;
  const before = ctx.before && typeof ctx.before === 'object' ? ctx.before : {};
  const after = ctx.after && typeof ctx.after === 'object' ? ctx.after : {};
  const person = clean(ctx.person, 40);
  const who = clean(ctx.who, 80) || person;
  const actor = clean(op.who, 80) || clean(op.from, 80) || who || 'someone';
  const withActor = (ev, name) => {
    const out = { ...ev, who: clean(name, 80) || actor || 'someone' };
    if (ev.box && !out.boxTitle) out.boxTitle = out.box;
    if (person && person !== out.who) out.by = person;
    return out;
  };

  switch (op.op) {
    case 'claim': {
      const was = findBox(before, op.id);
      const box = findBox(after, op.id);
      if (!was || !box || box.owner !== op.who || was.owner === box.owner) return null;
      return withActor({ kind: 'claim', ...boxFields(after, box.id), text: box.branch ? `branch ${box.branch}` : '' });
    }
    case 'report': {
      const box = findBox(after, op.id);
      if (!box) return null;
      return withActor({ kind: 'report', ...boxFields(after, box.id), text: clean(op.text, 500) });
    }
    case 'update': {
      const box = findBox(after, op.id);
      if (!box) return null;
      const lines = Array.isArray(op.lines) ? op.lines.map((l) => clean(l, 120)).filter(Boolean) : [];
      const pct = Number.isInteger(op.pct) ? `${op.pct}%` : '';
      const text = [pct, lines.join(' / ')].filter(Boolean).join(' · ');
      return withActor({ kind: 'update', ...boxFields(after, box.id), text });
    }
    case 'flag': {
      const prevIds = new Set((before.needs || []).map((n) => n && n.id));
      const added = (after.needs || []).find((n) => n && !prevIds.has(n.id));
      if (!added) return null;
      return withActor(
        { kind: 'need', ...(added.box ? boxFields(after, added.box) : {}), text: clean(added.text, 500) },
        clean(added.from, 80) || actor,
      );
    }
    case 'done': {
      const box = findBox(after, op.id);
      if (!box) return null;
      return withActor({ kind: 'done', ...boxFields(after, box.id), text: `finished "${clean(box.title, 60)}"` });
    }
    case 'release': {
      const was = findBox(before, op.id);
      const box = findBox(after, op.id);
      if (!was || !box || !was.owner || box.owner) return null;
      return withActor({ kind: 'release', ...boxFields(after, box.id) });
    }
    case 'handoff': {
      const was = findBox(before, op.id);
      const box = findBox(after, op.id);
      if (!box || !box.handoff || (was && was.handoff && was.handoff.at === box.handoff.at)) return null;
      const note = op.note && typeof op.note === 'object' ? clean(op.note.done || op.note.next || op.note.gotchas, 300) : '';
      const branch = clean(op.branch, 120);
      return withActor(
        {
          kind: 'handoff',
          ...boxFields(after, box.id),
          text: [branch ? `branch ${branch}` : '', note].filter(Boolean).join(' · ').slice(0, 500),
        },
        clean(op.who, 80) || actor,
      );
    }
    case 'handoffclear': {
      const was = findBox(before, op.id);
      const box = findBox(after, op.id);
      if (!was || !box || !was.handoff || box.handoff) return null;
      return withActor({ kind: 'handoffclear', ...boxFields(after, box.id) });
    }
    case 'keep': {
      const was = findBox(before, op.id);
      const box = findBox(after, op.id);
      if (!was || !box || !box.owner || box.lastSignal === was.lastSignal) return null;
      return withActor({ kind: 'keep', ...boxFields(after, box.id) }, box.owner || actor);
    }
    case 'ping': {
      const prevIds = new Set((before.pings || []).map((p) => p && p.id));
      const added = (after.pings || []).find((p) => p && !prevIds.has(p.id));
      if (!added) return null;
      const from = clean(added.from, 80) || person || 'someone';
      const ev = {
        kind: 'ping',
        who: from,
        ...(person && person !== from ? { by: person } : {}),
        ...(added.box ? boxFields(after, added.box) : {}),
        ...(added.to ? { to: clean(added.to, 40) } : {}),
        text: clean(added.text, 500),
      };
      return ev;
    }
    case 'pingdone': {
      const was = (before.pings || []).find((p) => p && p.id === op.id);
      const still = (after.pings || []).some((p) => p && p.id === op.id);
      if (!was || still) return null;
      return withActor({ kind: 'pingdone', ...(was.box ? boxFields(after, was.box) : {}), text: clean(was.to ? `to ${was.to}` : '') });
    }
    case 'review': {
      const box = findBox(after, op.id);
      if (!box) return null;
      const kinds = { fail: 'review-fail', pass: 'review-pass', hold: 'review-hold', skip: 'review-skip' };
      const kind = kinds[op.verdict] || 'review';
      return withActor({ kind, ...boxFields(after, box.id), text: clean(op.reason, 500) }, clean(op.who, 80) || actor);
    }
    case 'approve': {
      const was = findBox(before, op.id);
      const box = findBox(after, op.id);
      if (!box) return null;
      if (JSON.stringify((was && was.review) || null) === JSON.stringify(box.review || null)) return null;
      return withActor({ kind: 'approved', ...boxFields(after, box.id) });
    }
    case 'alias': {
      const was = findBox(before, op.id);
      const box = findBox(after, op.id);
      if (!box || (was && was.alias === box.alias)) return null;
      return withActor({ kind: 'alias', ...boxFields(after, box.id), text: clean(box.alias, 40) });
    }
    case 'files': {
      const was = findBox(before, op.id);
      const box = findBox(after, op.id);
      if (!box) return null;
      const prev = Array.isArray(was && was.files) ? was.files : [];
      const next = Array.isArray(box.files) ? box.files : [];
      if (JSON.stringify(prev) === JSON.stringify(next)) return null;
      return withActor({ kind: 'files', ...boxFields(after, box.id), text: next.length ? next.join(', ') : 'cleared extra files' });
    }
    case 'import': {
      const added = (after.boxes || []).length - (before.boxes || []).length;
      if (!(added > 0)) return null;
      return withActor({ kind: 'import', text: `added ${added} box${added === 1 ? '' : 'es'}` });
    }
    case 'resolve': {
      const need = (before.needs || []).find((n) => n && n.id === op.id);
      if (!need || (after.needs || []).some((n) => n && n.id === op.id)) return null;
      const mapForBox = need.box && findBox(after, need.box) ? after : before;
      return withActor(
        { kind: 'cleaned', ...(need.box ? boxFields(mapForBox, need.box) : {}), text: clean(need.text, 500) },
        actor,
      );
    }
    default:
      return null;
  }
}

/**
 * Read the newest `limit` events from events.jsonl, newest first.
 * Missing, empty or corrupt lines never throw; a huge file only reads its last 256 KB.
 */
function readTail(file, limit = DEFAULT_LIMIT) {
  const cap = clampLimit(limit);
  let fd;
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size === 0) return [];
    const start = Math.max(0, stat.size - TAIL_BYTES);
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(stat.size - start);
    const n = fs.readSync(fd, buf, 0, buf.length, start);
    let raw = buf.subarray(0, n).toString('utf8');
    if (start > 0) {
      const nl = raw.indexOf('\n');
      if (nl < 0) return [];
      raw = raw.slice(nl + 1);
    }
    const out = [];
    const lines = raw.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      let parsed;
      try {
        parsed = JSON.parse(line);
      } catch {
        continue;
      }
      const ev = normalizeEvent(parsed, start + i + 1);
      if (!ev) continue;
      out.push(ev);
      if (out.length > cap) out.shift();
    }
    return out.reverse();
  } catch {
    return [];
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {}
    }
  }
}

/** Append one event line (creating the data folder if needed); returns the stored record. */
function appendEvent(file, event) {
  const rec = normalizeEvent({
    ...event,
    id: event && event.id ? event.id : crypto.randomBytes(4).toString('hex'),
  });
  if (!rec) return null;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let prefix = '';
  try {
    const stat = fs.statSync(file);
    if (stat.size > 0) {
      const fd = fs.openSync(file, 'r');
      try {
        const last = Buffer.alloc(1);
        fs.readSync(fd, last, 0, 1, stat.size - 1);
        if (last[0] !== 0x0a) prefix = '\n';
      } finally {
        fs.closeSync(fd);
      }
    }
  } catch {
    // New file: no separator needed.
  }
  fs.appendFileSync(file, `${prefix}${JSON.stringify(rec)}\n`);
  return rec;
}

/**
 * Tails events.jsonl from the current end: fs.watch on the folder catches appends at once,
 * and a short poll covers missed watch events, file creation and rotation.
 * Only complete lines are emitted, so a half-written line never reaches the page.
 */
class FeedTail {
  constructor(file, { onEvent, pollMs = POLL_MS } = {}) {
    this.file = file;
    this.onEvent = typeof onEvent === 'function' ? onEvent : () => {};
    this.pollMs = Number.isFinite(pollMs) && pollMs > 0 ? pollMs : POLL_MS;
    this.offset = 0;
    this.buffer = '';
    this.timer = null;
    this.dirWatcher = null;
    this.started = false;
  }

  start() {
    if (this.started) return;
    this.started = true;
    try {
      this.offset = fs.statSync(this.file).size;
    } catch {
      this.offset = 0;
    }
    this.attach();
    this.timer = setInterval(() => this.check(), this.pollMs);
    if (this.timer.unref) this.timer.unref();
  }

  attach() {
    if (this.dirWatcher) return;
    const dir = path.dirname(this.file);
    const base = path.basename(this.file);
    if (!fs.existsSync(dir)) return;
    try {
      this.dirWatcher = fs.watch(dir, (_event, name) => {
        if (!name || String(name) === base) this.check();
      });
      this.dirWatcher.on('error', () => {
        try {
          this.dirWatcher.close();
        } catch {}
        this.dirWatcher = null;
      });
      if (this.dirWatcher.unref) this.dirWatcher.unref();
    } catch {
      this.dirWatcher = null;
    }
  }

  check() {
    if (!this.started) return;
    this.attach();
    let stat;
    try {
      stat = fs.statSync(this.file);
    } catch {
      this.offset = 0;
      this.buffer = '';
      return;
    }
    if (stat.size < this.offset) {
      // Truncated or replaced: start over from the top of the new file.
      this.offset = 0;
      this.buffer = '';
    }
    if (stat.size === this.offset) return;
    let fd;
    let chunk = '';
    try {
      fd = fs.openSync(this.file, 'r');
      const len = stat.size - this.offset;
      const buf = Buffer.alloc(len);
      const n = fs.readSync(fd, buf, 0, len, this.offset);
      chunk = buf.subarray(0, n).toString('utf8');
      this.offset += n;
    } catch {
      return;
    } finally {
      if (fd !== undefined) {
        try {
          fs.closeSync(fd);
        } catch {}
      }
    }
    this.buffer += chunk;
    let idx;
    while ((idx = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, idx).replace(/\r$/, '');
      this.buffer = this.buffer.slice(idx + 1);
      if (!line.trim()) continue;
      let parsed;
      try {
        parsed = JSON.parse(line);
      } catch {
        continue;
      }
      const ev = normalizeEvent(parsed);
      if (!ev) continue;
      try {
        this.onEvent(ev);
      } catch {
        // One bad listener must not stop the tail.
      }
    }
    if (this.buffer.length > 1024 * 1024) this.buffer = '';
  }

  stop() {
    this.started = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.dirWatcher) {
      try {
        this.dirWatcher.close();
      } catch {}
      this.dirWatcher = null;
    }
  }
}

module.exports = {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  POLL_MS,
  clampLimit,
  normalizeEvent,
  boxPathOf,
  eventForOp,
  readTail,
  appendEvent,
  FeedTail,
};
