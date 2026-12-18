// Box file ownership for War Room (box-file-ownership).
// A box owns everything under its own folder by default, plus any extra globs in `box.files`.
// Pure, dependency-free (uses the shared glob matcher tools/globs.js).
'use strict';

const globs = require('./globs');

const MAX_FILES = 50;
const MAX_GLOB_LEN = 200;

/** Same slug rule `hos` uses for box folder names. */
function slugify(v) {
  return String(v ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'box';
}

/** Same map -> [{ box, path }] folder resolution `hos` uses (see tools/hos.js pathsFor). */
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

/**
 * Strict list validation for the `files` op and `hos files`.
 * Returns `{ files }` (trimmed, de-duplicated) or `{ error }`.
 */
function cleanFiles(value) {
  if (!Array.isArray(value)) return { error: 'files must be an array of glob patterns' };
  if (value.length > MAX_FILES) return { error: `files can have at most ${MAX_FILES} entries` };
  const out = [];
  for (const raw of value) {
    if (typeof raw !== 'string') return { error: 'files entries must be strings' };
    const pattern = raw.trim();
    if (!pattern) return { error: 'files entries must not be blank' };
    if (pattern.length > MAX_GLOB_LEN) return { error: `files entries must be ${MAX_GLOB_LEN} characters or fewer` };
    if (!out.includes(pattern)) out.push(pattern);
  }
  return { files: out };
}

/** Best-effort cleanup when reading box.files from disk: drop bad entries, never throw. */
function sanitizeFiles(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const raw of value) {
    if (typeof raw !== 'string') continue;
    const pattern = raw.trim();
    if (!pattern || pattern.length > MAX_GLOB_LEN || out.includes(pattern)) continue;
    out.push(pattern);
    if (out.length >= MAX_FILES) break;
  }
  return out;
}

/** Normalise a repo-relative path for matching; null when it is empty or escapes the repo. */
function normalizeFile(file) {
  const raw = String(file ?? '').trim().split('\\').join('/');
  // An absolute path is not repo-relative: refuse it instead of quietly treating /outside/x as outside/x.
  if (!raw || raw.startsWith('/')) return null;
  const parts = [];
  for (const seg of raw.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') return null;
    if (!parts.length && /^[a-z]:$/i.test(seg)) return null;
    parts.push(seg);
  }
  return parts.length ? parts.join('/') : null;
}

/**
 * Which box owns a repo-relative file path?
 *
 * Returns { box, path, via, matched, tied }:
 * - box: owning box id (null when unowned or tied)
 * - path: owning box folder path (null when unowned or tied)
 * - via: 'declared' when a box.files glob matched, 'folder' when inside the box folder, else null
 * - matched: the winning glob pattern or folder path
 * - tied: candidate list [{ box, path, via, matched }] when two or more boxes tie; otherwise []
 *
 * Rules: a declared glob beats any folder; otherwise the deepest folder wins.
 * A box owns everything under `<its folder>/` by default.
 */
function ownerOf(map, file) {
  const f = normalizeFile(file);
  const none = { box: null, path: null, via: null, matched: null, tied: [] };
  if (!f) return none;
  const all = pathsFor(map);
  const declared = [];
  const folders = [];
  for (const { box, path: folder } of all) {
    if (!box || !folder) continue;
    const patterns = Array.isArray(box.files) ? box.files : [];
    const pattern = globs.firstMatch(patterns, f);
    if (pattern !== null) declared.push({ box: box.id, path: folder, via: 'declared', matched: pattern });
    if (f.toLowerCase().startsWith(folder.toLowerCase() + '/')) folders.push({ box: box.id, path: folder, via: 'folder', matched: folder });
  }
  if (declared.length) {
    if (declared.length === 1) return { ...declared[0], tied: [] };
    return { box: null, path: null, via: null, matched: null, tied: declared };
  }
  if (!folders.length) return none;
  const depth = (p) => p.split('/').length;
  folders.sort((a, b) => depth(b.path) - depth(a.path) || b.path.length - a.path.length);
  const top = folders[0];
  const best = folders.filter((x) => depth(x.path) === depth(top.path) && x.path.length === top.path.length);
  if (best.length === 1) return { ...best[0], tied: [] };
  return { box: null, path: null, via: null, matched: null, tied: best };
}

module.exports = { ownerOf, pathsFor, slugify, cleanFiles, sanitizeFiles, normalizeFile, MAX_FILES, MAX_GLOB_LEN };
