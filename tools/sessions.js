'use strict';
// Read-only readers for agent harness logs (Claude Code, OpenCode, Antigravity).
// Only compact summaries come out of this file: ids, times, branch, model and token
// counts. Prompt text, replies, tool input/output and file contents are never
// copied into a summary. Nothing here writes to a log or database.

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const { fileURLToPath } = require('url');

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 100;
const BRANCH_AGE_MS = 24 * 60 * 60 * 1000;
const CHUNK = 1 << 20;

// ---- which folders belong to this repo --------------------------------------

function realDir(p) {
  try { return fs.realpathSync.native(p); } catch { return path.resolve(p); }
}

function norm(p) {
  const out = realDir(p).replace(/\\/g, '/').replace(/\/+$/, '');
  return process.platform === 'win32' || process.platform === 'darwin' ? out.toLowerCase() : out;
}

/** Main folder first, then every other worktree. Empty when cwd is not a git repository. */
function repoRoots(cwd) {
  try {
    const out = execFileSync('git', ['worktree', 'list', '--porcelain'], {
      cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 4000, windowsHide: true,
    });
    return out.split(/\r?\n/).filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9).trim()).filter(Boolean);
  } catch {
    return [];
  }
}

/** True when the folder is inside one of the roots and not inside some other nested repository. */
function repoMatcher(rootSet) {
  const known = new Map(); // hundreds of sessions share a few folders
  return (dir) => {
    if (!known.has(dir)) known.set(dir, inRepo(dir, rootSet));
    return known.get(dir);
  };
}

function inRepo(dir, rootSet) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) return false;
  let cur = path.resolve(dir);
  for (;;) {
    if (rootSet.has(norm(cur))) return true;
    if (fs.existsSync(path.join(cur, '.git'))) return false;
    const parent = path.dirname(cur);
    if (parent === cur) return false;
    cur = parent;
  }
}

/** The branch a folder is on right now, read straight from .git (no subprocess). */
function headBranch(dir) {
  try {
    let cur = path.resolve(dir);
    for (;;) {
      const dot = path.join(cur, '.git');
      if (fs.existsSync(dot)) {
        let gitDir = dot;
        if (fs.statSync(dot).isFile()) {
          const m = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(dot, 'utf8'));
          if (!m) return null;
          gitDir = path.resolve(cur, m[1].trim());
        }
        const head = /^ref: refs\/heads\/(.+)$/m.exec(fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8'));
        return head ? head[1].trim() : null;
      }
      const parent = path.dirname(cur);
      if (parent === cur) return null;
      cur = parent;
    }
  } catch {
    return null;
  }
}

const iso = (ms) => new Date(ms).toISOString();
const count = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

// ---- Claude Code: ~/.claude/projects/<folder>/<session>.jsonl ----------------

function emptyLog() {
  return { offset: 0, cwd: '', branch: '', model: '', first: 0, last: 0, input: 0, output: 0, usage: new Map() };
}

function takeLine(log, raw, main) {
  let o;
  try { o = JSON.parse(raw); } catch { return; }
  if (!o || typeof o !== 'object') return;
  if (!log.cwd && typeof o.cwd === 'string') log.cwd = o.cwd;
  if (main && !o.isSidechain && typeof o.gitBranch === 'string' && o.gitBranch) log.branch = o.gitBranch;
  if (o.type !== 'user' && o.type !== 'assistant') return;
  const at = Date.parse(o.timestamp);
  if (Number.isFinite(at)) {
    if (!log.first || at < log.first) log.first = at;
    if (at > log.last) log.last = at;
  }
  const msg = o.message;
  if (o.type !== 'assistant' || !msg || typeof msg !== 'object') return;
  if (main && !o.isSidechain && typeof msg.model === 'string' && msg.model && msg.model !== '<synthetic>') log.model = msg.model;
  const u = msg.usage;
  if (!u) return;
  // One reply is written as several lines that repeat the same usage: count each message once.
  // Cache reads are left out, they repeat the whole conversation on every turn.
  const key = msg.id || o.requestId || o.uuid;
  const next = [count(u.input_tokens) + count(u.cache_creation_input_tokens), count(u.output_tokens)];
  const prev = log.usage.get(key) || [0, 0];
  log.input += next[0] - prev[0];
  log.output += next[1] - prev[1];
  log.usage.set(key, next);
}

/** Read only what was appended since last time. A half-written last line waits for the next pass. */
function tail(cache, file, size, main) {
  let log = cache.get(file);
  if (!log || size < log.offset) {
    log = emptyLog();
    cache.set(file, log);
  }
  if (size === log.offset) return log;
  const fd = fs.openSync(file, 'r');
  try {
    let pos = log.offset;
    let carry = [];
    const buf = Buffer.alloc(CHUNK);
    while (pos < size) {
      const n = fs.readSync(fd, buf, 0, Math.min(CHUNK, size - pos), pos);
      if (n <= 0) break;
      pos += n;
      let start = 0;
      for (let nl = buf.indexOf(10, start); nl >= 0 && nl < n; nl = buf.indexOf(10, start)) {
        const piece = buf.subarray(start, nl);
        const line = carry.length ? Buffer.concat([...carry, piece]) : piece;
        takeLine(log, line.toString('utf8'), main);
        carry = [];
        start = nl + 1;
        log.offset = pos - n + start;
      }
      if (start < n) carry.push(Buffer.from(buf.subarray(start, n)));
    }
  } finally {
    fs.closeSync(fd);
  }
  return log;
}

function statFile(file) {
  try {
    const st = fs.statSync(file);
    return st.isFile() ? { file, size: st.size, mtime: st.mtimeMs } : null;
  } catch {
    return null;
  }
}

function listDir(dir) {
  try { return fs.readdirSync(dir); } catch { return []; }
}

function readClaude({ home, env, roots, belongs, cache, now }) {
  const base = path.join(env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'projects');
  // Claude names each folder after the launch directory with punctuation turned into dashes.
  const encoded = roots.map((r) => path.resolve(r).replace(/[^a-zA-Z0-9]/g, '-').toLowerCase());
  const found = [];
  for (const name of listDir(base)) {
    const low = name.toLowerCase();
    if (!encoded.some((e) => (e.length > 200 ? low.startsWith(e.slice(0, 200)) : low === e || low.startsWith(e + '-')))) continue;
    const dir = path.join(base, name);
    for (const file of listDir(dir)) {
      if (!file.endsWith('.jsonl')) continue;
      const id = file.slice(0, -6);
      const main = statFile(path.join(dir, file));
      if (!main) continue;
      const subDir = path.join(dir, id, 'subagents');
      const subs = listDir(subDir).filter((f) => f.endsWith('.jsonl')).map((f) => statFile(path.join(subDir, f))).filter(Boolean);
      const newest = Math.max(main.mtime, ...subs.map((s) => s.mtime));
      if (now - newest <= MAX_AGE_MS) found.push({ id, main, subs, newest });
    }
  }
  found.sort((a, b) => b.newest - a.newest);
  const out = [];
  for (const s of found.slice(0, MAX_SESSIONS)) {
    try {
      const log = tail(cache, s.main.file, s.main.size, true);
      if (!log.last || !belongs(log.cwd)) continue;
      let { last, input, output } = log;
      for (const sub of s.subs) {
        const child = tail(cache, sub.file, sub.size, false);
        last = Math.max(last, child.last);
        input += child.input;
        output += child.output;
      }
      out.push({
        id: `claude:${s.id}`,
        harness: 'claude',
        branch: log.branch && log.branch !== 'HEAD' ? log.branch : null,
        startedAt: iso(log.first),
        lastActivityAt: iso(last),
        model: log.model || null,
        tokens: { input, output },
      });
    } catch { /* one unreadable file never hides the others */ }
  }
  return out;
}

// ---- SQLite (OpenCode and Antigravity) ---------------------------------------

function openReadOnly(file) {
  if (!fs.existsSync(file)) return null;
  // node:sqlite prints an "experimental" warning on Node 22; keep the terminal clean.
  const warn = process.emitWarning;
  process.emitWarning = () => {};
  try {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(file, { readOnly: true });
    db.exec('PRAGMA busy_timeout = 500');
    return db;
  } finally {
    process.emitWarning = warn;
  }
}

const columns = (db, table) => new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));

/** Fold child (subagent) sessions into their parent: tokens add up, latest activity wins. */
function foldChildren(rows) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const rootOf = (r) => {
    const seen = new Set();
    while (r.parent && byId.has(r.parent) && !seen.has(r.id)) {
      seen.add(r.id);
      r = byId.get(r.parent);
    }
    return r;
  };
  for (const r of rows) {
    const root = rootOf(r);
    if (root === r) continue;
    root.input += r.input;
    root.output += r.output;
    root.last = Math.max(root.last, r.last);
    byId.delete(r.id);
  }
  return [...byId.values()];
}

// ---- OpenCode: ~/.local/share/opencode/opencode.db ---------------------------

function modelName(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const m = JSON.parse(raw);
    return m && typeof m.id === 'string' ? m.id : null;
  } catch {
    return raw;
  }
}

function readOpenCode({ home, env, belongs, now }) {
  const db = openReadOnly(path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'opencode', 'opencode.db'));
  if (!db) return [];
  const rows = new Map();
  try {
    // Newer OpenCode writes session_v2; older sessions stay in session.
    for (const [table, messages] of [['session_v2', 'session_message'], ['session', 'message']]) {
      const have = columns(db, table);
      if (!have.has('id') || !have.has('directory') || !have.has('time_updated')) continue;
      const wanted = ['id', 'parent_id', 'directory', 'model', 'tokens_input', 'tokens_output', 'tokens_reasoning', 'tokens_cache_write', 'time_created', 'time_updated']
        .filter((c) => have.has(c));
      const messageColumns = columns(db, messages);
      const lastMessage = messageColumns.has('session_id')
        ? db.prepare(`SELECT max(time_updated) AS at FROM ${messages} WHERE session_id = ?`)
        : null;
      for (const r of db.prepare(`SELECT ${wanted.join(', ')} FROM ${table} WHERE time_updated >= ?`).all(now - MAX_AGE_MS)) {
        if (rows.has(r.id) || !belongs(r.directory)) continue;
        // Renaming or opening a session also touches it, so prefer the newest message.
        const at = lastMessage && lastMessage.get(r.id).at;
        rows.set(r.id, {
          id: r.id,
          parent: r.parent_id || null,
          directory: r.directory,
          model: modelName(r.model),
          first: r.time_created,
          last: at || r.time_created,
          input: count(r.tokens_input) + count(r.tokens_cache_write),
          output: count(r.tokens_output) + count(r.tokens_reasoning),
        });
      }
    }
  } finally {
    db.close();
  }
  return foldChildren([...rows.values()]).map((r) => ({
    id: `opencode:${r.id}`,
    harness: 'opencode',
    branch: now - r.last < BRANCH_AGE_MS ? headBranch(r.directory) : null,
    startedAt: iso(r.first),
    lastActivityAt: iso(r.last),
    model: r.model,
    tokens: { input: r.input, output: r.output },
  }));
}

// ---- Antigravity: ~/.gemini/antigravity*/conversation_summaries.db -----------
// Times and folders only: it records no model or token counts.

const sqlTime = (v) => Date.parse(String(v ?? '').replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1'));

function folderOf(uris) {
  try {
    return JSON.parse(uris).map((u) => {
      try { return fileURLToPath(u); } catch { return ''; }
    });
  } catch {
    return [];
  }
}

function readAntigravity({ home, belongs, now }) {
  const out = [];
  for (const app of ['antigravity', 'antigravity-cli', 'antigravity-ide']) {
    const base = path.join(home, '.gemini', app);
    let db = null;
    try {
      db = openReadOnly(path.join(base, 'conversation_summaries.db'));
      if (!db) continue;
      const have = columns(db, 'conversation_summaries');
      const parent = have.has('parent_conversation_id') ? 'parent_conversation_id' : "''";
      const rows = [];
      for (const r of db.prepare(`SELECT conversation_id AS id, ${parent} AS parent, last_modified_time AS at, workspace_uris AS uris FROM conversation_summaries`).all()) {
        const last = sqlTime(r.at);
        if (!(now - last <= MAX_AGE_MS)) continue;
        const directory = folderOf(r.uris).find(belongs);
        if (directory) rows.push({ id: r.id, parent: r.parent || null, directory, last, input: 0, output: 0 });
      }
      for (const r of foldChildren(rows)) {
        let first = r.last;
        try {
          const born = fs.statSync(path.join(base, 'brain', String(r.id))).birthtimeMs;
          if (born > 0 && born < first) first = born;
        } catch { /* no brain folder: start time unknown */ }
        out.push({
          id: `antigravity:${r.id}`,
          harness: 'antigravity',
          branch: now - r.last < BRANCH_AGE_MS ? headBranch(r.directory) : null,
          startedAt: iso(first),
          lastActivityAt: iso(r.last),
          model: null,
          tokens: { input: 0, output: 0 },
        });
      }
    } catch { /* locked or changed format: skip this app */ } finally {
      try { if (db) db.close(); } catch {}
    }
  }
  return out;
}

// ---- all harnesses ------------------------------------------------------------

/** Returns collect(repoDir); keeps file offsets between calls so repeat reads are cheap. */
function createReader({ home = process.env.HOME || process.env.USERPROFILE || os.homedir(), env = process.env } = {}) {
  const cache = new Map();
  return function collect(repoDir, now = Date.now()) {
    const roots = repoRoots(repoDir);
    if (!roots.length) return [];
    const ctx = { home, env, roots, belongs: repoMatcher(new Set(roots.map(norm))), cache, now };
    const all = [];
    for (const read of [readClaude, readOpenCode, readAntigravity]) {
      try { all.push(...read(ctx)); } catch { /* a broken harness never hides the others */ }
    }
    all.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
    return all.slice(0, MAX_SESSIONS);
  };
}

module.exports = { createReader, repoRoots };
