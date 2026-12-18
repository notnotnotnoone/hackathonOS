// Tiny shared glob matcher for War Room (never-lock list, protected list, box file ownership).
// Rules: `**` matches any depth, `*` matches within one folder, `?` is one character.
// A pattern with no `/` matches that name at any depth (like .gitignore). A leading `/` anchors
// to the repo root. A trailing `/` means everything under that folder.
'use strict';

const BACKSLASH = new RegExp(String.fromCharCode(92), 'g');
const norm = (p) => String(p || '').replace(BACKSLASH, '/').replace(/^\.\//, '').replace(/^\/+/, '');

function toRegex(pattern) {
  let p = String(pattern || '').trim().replace(BACKSLASH, '/');
  if (!p) return null;
  const anchored = p.startsWith('/');
  p = p.replace(/^\/+/, '');
  if (p.endsWith('/')) p += '**';
  if (!anchored && !p.includes('/')) p = '**/' + p;
  let re = '';
  for (let i = 0; i < p.length; i += 1) {
    const c = p[i];
    if (c === '*' && p[i + 1] === '*') {
      if (p[i + 2] === '/') { re += '(?:.*/)?'; i += 2; } else { re += '.*'; i += 1; }
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += '.+^${}()|[]'.includes(c) || c === String.fromCharCode(92) ? String.fromCharCode(92) + c : c;
  }
  return new RegExp('^' + re + '$');
}

/** True when `file` (repo-relative path) matches one glob pattern. */
function match(pattern, file) {
  const re = toRegex(pattern);
  return !!re && re.test(norm(file));
}

/** The first pattern in `patterns` that matches `file`, or null. */
function firstMatch(patterns, file) {
  for (const p of patterns || []) if (match(p, file)) return p;
  return null;
}

module.exports = { match, firstMatch, norm };
