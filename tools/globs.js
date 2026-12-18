// Tiny shared glob matcher for War Room (never-lock list, protected list, box file ownership).
// Rules: `**` matches any depth, `*` matches within one folder, `?` is one character.
// A pattern with no `/` matches that name at any depth (like .gitignore). A leading `/` anchors
// to the repo root. A trailing `/` means everything under that folder.
'use strict';

const BS = String.fromCharCode(92);
const slashes = (s) => String(s).split(BS).join('/');
const norm = (p) => slashes(p || '').replace(/^\.\//, '').replace(/^\/+/, '');

function toRegex(pattern) {
  let p = slashes(pattern || '').trim();
  if (!p) return null;
  // A leading slash or ./ pins the pattern to the repo root.
  const anchored = p.startsWith('/') || p.startsWith('./');
  p = p.replace(/^(\.\/)+/, '');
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
    else re += '.+^${}()|[]'.includes(c) ? BS + c : c;
  }
  // Windows and macOS folders ignore case, so a pattern like *.css must still catch Styles.CSS.
  return new RegExp('^' + re + '$', 'i');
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
