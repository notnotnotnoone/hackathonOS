// War Room pattern lists: never-lock and protected glob arrays, plus classification.
// Uses the shared matcher in tools/globs.js (match/firstMatch); no second matcher lives here.
'use strict';

const { firstMatch } = require('./globs');

const DEFAULT_NEVER_LOCK = ['index.html', 'package.json', 'package-lock.json', '*.css', '*.lock'];
const DEFAULT_PROTECTED = [];
const MAX_ENTRIES = 100;
const MAX_LENGTH = 200;

/** Validate and normalize one incoming list. Trim, drop empties and duplicates. */
function cleanList(raw, name) {
  if (!Array.isArray(raw)) return { error: `${name} must be an array of glob patterns` };
  for (const entry of raw) {
    if (typeof entry !== 'string') return { error: `${name} entries must be strings` };
  }
  const out = [];
  const seen = new Set();
  for (const entry of raw) {
    const p = entry.trim();
    if (!p) continue;
    if (p.length > MAX_LENGTH) return { error: `${name} pattern is too long (max ${MAX_LENGTH} characters)` };
    if (seen.has(p)) continue;
    seen.add(p);
    out.push(p);
  }
  if (out.length > MAX_ENTRIES) return { error: `${name} has too many patterns (max ${MAX_ENTRIES})` };
  return { list: out };
}

function readStored(raw, fallback) {
  if (!Array.isArray(raw)) return fallback.slice();
  const out = [];
  const seen = new Set();
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const p = entry.trim();
    if (!p || seen.has(p)) continue;
    seen.add(p);
    out.push(p);
    if (out.length >= MAX_ENTRIES) break;
  }
  return out;
}

/** The two lists as the server treats them, with defaults filled in for missing values. */
function effectiveLists(map) {
  const src = map && typeof map === 'object' ? map : {};
  return {
    neverLock: readStored(src.neverLock, DEFAULT_NEVER_LOCK),
    protected: readStored(src.protected, DEFAULT_PROTECTED),
  };
}

/** Classify one repo-relative file path. A file on both lists counts as protected. */
function classify(lists, file) {
  const { neverLock, protected: prot } = effectiveLists(lists);
  const protectedPattern = firstMatch(prot, file);
  const neverPattern = firstMatch(neverLock, file);
  if (protectedPattern) {
    return { kind: 'protected', pattern: protectedPattern, alsoNeverLock: neverPattern || null };
  }
  if (neverPattern) return { kind: 'never-lock', pattern: neverPattern, alsoNeverLock: null };
  return { kind: 'ordinary', pattern: null, alsoNeverLock: null };
}

module.exports = {
  DEFAULT_NEVER_LOCK,
  DEFAULT_PROTECTED,
  MAX_ENTRIES,
  MAX_LENGTH,
  cleanList,
  effectiveLists,
  classify,
};
