#!/usr/bin/env node
// Behaviors stay true (0.4.0 Laws). Shared behavior-file reader/resolver and the
// red-team check that code changes keep the behavior notes true. Dependency-free Node.
// Usage: node tools/behaviors-stay-true.js [options]
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathsFor, ownerOf, normalizeFile } = require('./ownership');
const lists = require('./lists');

const MAX_BEHAVIOR_FILES = 500;
const MAX_BEHAVIOR_BYTES = 1000000;

function usage() {
  process.stdout.write([
    'Usage: node tools/behaviors-stay-true.js [options]',
    '  --project <dir>    Project folder (default: current folder)',
    '  --map <file>       Map JSON file (default: <project>/.canvas/data/map.json)',
    '  --behaviors <dir>  Behaviors folder (default: <project>/.canvas/data/behaviors)',
    '  --base <ref>       Git ref to diff against when --changed is not given (default: origin/main)',
    '  --changed <file>   A changed repo-relative file; may be repeated. If omitted, git is used.',
    '  --json             Print the raw result as JSON',
  ].join('\n') + '\n');
}

function behaviorTitleFromName(name) {
  const spaced = String(name || '').replace(/[-_\s]+/g, ' ').trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : spaced;
}

/** Parse one behavior Markdown file the same way the server does. */
function parseBehaviorFile(fileName, raw) {
  const name = String(fileName || '').replace(/\.md$/i, '').trim();
  if (!name) return null;
  let content = String(raw ?? '');
  if (content.charCodeAt(0) === 0xfeff) content = content.slice(1);
  content = content.replace(/\r\n?/g, '\n');
  const lines = content.split('\n');
  let bodyLines = lines;
  let bodyOffset = 0;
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
      bodyOffset = close + 1;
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
  return {
    name,
    fileName,
    title,
    text,
    bodyStartLine: bodyOffset + start + 1,
    ...(home ? { home } : {}),
  };
}

/** Read top-level *.md behavior files fresh from disk. Missing folders yield []. */
function listBehaviors(dir) {
  let entries;
  try { entries = fs.readdirSync(dir); } catch { return []; }
  const names = [];
  for (const fileName of entries) {
    if (typeof fileName !== 'string' || !fileName || fileName.startsWith('.')) continue;
    if (!/\.md$/i.test(fileName)) continue;
    const file = path.join(dir, fileName);
    let stat;
    try { stat = fs.statSync(file); } catch { continue; }
    if (!stat.isFile()) continue;
    names.push(fileName);
  }
  names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }) || a.localeCompare(b));
  const out = [];
  for (const fileName of names) {
    if (out.length >= MAX_BEHAVIOR_FILES) break;
    const file = path.join(dir, fileName);
    let raw = '';
    try {
      const stat = fs.statSync(file);
      if (stat.size > MAX_BEHAVIOR_BYTES) continue;
      raw = fs.readFileSync(file, 'utf8');
    } catch { continue; }
    const record = parseBehaviorFile(fileName, raw);
    if (record) out.push({ ...record, file });
  }
  return out;
}

// ---- @ reference scanning and box resolution (mirrors web/src/behaviors/parse.ts) ----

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
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || ch === '_' || ch === '$';
}

function isIdentPart(ch) {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (code >= 48 && code <= 57) || isIdentStart(ch);
}

/** Find every `@` reference token in text, in order. */
function findRefTokens(text) {
  const tokens = [];
  if (typeof text !== 'string' || text.length === 0) return tokens;
  let i = 0;
  while (i < text.length) {
    if (text[i] !== '@' || !isNameChar(text[i + 1])) { i++; continue; }
    const start = i;
    let pos = i + 1;
    while (pos < text.length) {
      if (isNameChar(text[pos])) { pos++; continue; }
      if (text[pos] === ' ' && isNameChar(text[pos + 1])) { pos += 1; continue; }
      break;
    }
    const boxName = text.slice(start + 1, pos);
    let member;
    if (text[pos] === '.' && isIdentStart(text[pos + 1])) {
      const memberStart = pos + 1;
      let memberEnd = memberStart + 1;
      while (memberEnd < text.length && isIdentPart(text[memberEnd])) memberEnd++;
      member = text.slice(memberStart, memberEnd);
      pos = memberEnd;
    }
    let args;
    if (text[pos] === '(') {
      let depth = 0;
      let scan = pos;
      let closed = false;
      while (scan < text.length) {
        const ch = text[scan];
        if (ch === '(') depth++;
        else if (ch === ')') {
          depth--;
          if (depth === 0) { closed = true; break; }
        }
        scan++;
      }
      if (closed) {
        args = text.slice(pos + 1, scan).trim();
        pos = scan + 1;
      }
    }
    const token = { raw: text.slice(start, pos), boxName, start, end: pos };
    if (member !== undefined) token.member = member;
    if (args !== undefined) token.args = args;
    tokens.push(token);
    i = pos;
  }
  return tokens;
}

function boxesWithPaths(map) {
  const all = pathsFor(map);
  const out = [];
  for (const entry of all) {
    const box = entry.box;
    if (!box || typeof box !== 'object') continue;
    out.push({
      id: box.id,
      parent: box.parent ?? null,
      title: typeof box.title === 'string' ? box.title : '',
      path: entry.path,
    });
  }
  return out;
}

function normName(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function findBoxMatches(boxes, boxName, pathOnly = false) {
  const query = normName(boxName);
  const matches = [];
  if (!query) return matches;
  const seen = new Set();
  for (const box of boxes) {
    if (!box || typeof box !== 'object') continue;
    const titleHit = !pathOnly && normName(box.title) === query;
    const pathHit = normName(box.path) === query;
    if (!titleHit && !pathHit) continue;
    if (seen.has(box.id)) continue;
    seen.add(box.id);
    matches.push({ box, matchedBy: titleHit ? 'title' : 'path' });
  }
  return matches;
}

function ancestorChain(box, byId) {
  const chain = [];
  const seen = new Set();
  let current = box;
  while (current && typeof current === 'object' && !seen.has(current.id)) {
    seen.add(current.id);
    chain.push(current);
    current = typeof current.parent === 'string' ? byId.get(current.parent) : undefined;
  }
  return chain;
}

function boxDepth(box, byId) {
  return ancestorChain(box, byId).length - 1;
}

function treeDistance(a, b, byId) {
  const chainA = ancestorChain(a, byId);
  const chainB = ancestorChain(b, byId);
  const indexA = new Map();
  for (let i = 0; i < chainA.length; i++) indexA.set(chainA[i].id, i);
  for (let j = 0; j < chainB.length; j++) {
    const i = indexA.get(chainB[j].id);
    if (i !== undefined) return i + j;
  }
  return chainA.length + chainB.length;
}

function compareMatches(a, b, home, byId) {
  const dist = (box) => (home ? treeDistance(home, box, byId) : boxDepth(box, byId));
  const distanceDiff = dist(a.box) - dist(b.box);
  if (distanceDiff !== 0) return distanceDiff;
  const depthDiff = boxDepth(a.box, byId) - boxDepth(b.box, byId);
  if (depthDiff !== 0) return depthDiff;
  const pathDiff = String(a.box.path ?? '').localeCompare(String(b.box.path ?? ''));
  if (pathDiff !== 0) return pathDiff;
  return String(a.box.id ?? '').localeCompare(String(b.box.id ?? ''));
}

function pickNearest(matches, home, byId) {
  let best = matches[0];
  for (let i = 1; i < matches.length; i++) {
    if (compareMatches(matches[i], best, home, byId) < 0) best = matches[i];
  }
  return best;
}

function resolveHomeBox(behavior, boxes, byId) {
  if (typeof behavior.home === 'string' && behavior.home.trim() !== '') {
    const matches = findBoxMatches(boxes, behavior.home);
    if (matches.length === 1) return matches[0].box;
    if (matches.length > 1) return pickNearest(matches, undefined, byId).box;
  }
  return undefined;
}

/** Box ids a behavior mentions with @ or names in front matter `home`. */
function behaviorBoxIds(behavior, boxes) {
  const byId = new Map(boxes.map((box) => [box.id, box]));
  const home = resolveHomeBox(behavior, boxes, byId);
  const ids = new Set();
  if (home) ids.add(home.id);
  for (const token of findRefTokens(behavior && behavior.text)) {
    const matches = findBoxMatches(boxes, token.boxName);
    if (!matches.length) continue;
    const chosen = matches.length === 1 ? matches[0] : pickNearest(matches, home, byId);
    ids.add(chosen.box.id);
  }
  return ids;
}

// ---- quiet knob hint: number literal in an ON/IF line not inside an @ reference ----

function maskRefSpans(text) {
  const chars = text.split('');
  for (const token of findRefTokens(text)) {
    for (let i = token.start; i < token.end; i++) chars[i] = ' ';
  }
  return chars.join('');
}

function isVersionOrLineNumber(text, literal, index) {
  const before = text.slice(0, index);
  const prev = before.length ? before[before.length - 1] : '';
  // Attached to a preceding word: v2, item2, 0x1a. Trailing units like 30s still count.
  if (prev && /[A-Za-z0-9_]/.test(prev)) return true;
  // Two or more dots: 1.2.3 or 1.2.3.4.
  if ((literal.match(/\./g) || []).length >= 2) return true;
  // Version prefixes: v1.2, ver 1.2, version 2.0, version == 2.
  if (/(?:^|[^A-Za-z0-9_])(?:v|ver|version)\b[^A-Za-z0-9_]*$/i.test(before)) return true;
  // Line numbers: line 12, lines 10-12, ln: 7, #12.
  if (/(?:^|[^A-Za-z0-9_])(?:line|lines|ln)\b[^A-Za-z]*$/i.test(before)) return true;
  if (before.endsWith('#')) return true;
  return false;
}

/** Deterministically find typed numbers in ON/IF lines outside @ references. */
function findKnobHints(behavior) {
  const hints = [];
  const lines = String((behavior && behavior.text) || '').replace(/\r\n?/g, '\n').split('\n');
  const baseLine = behavior && Number.isFinite(behavior.bodyStartLine) ? behavior.bodyStartLine : 1;
  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i];
    const trimmed = lineText.trim();
    if (!/^(?:ON|IF)\b/i.test(trimmed)) continue;
    const masked = maskRefSpans(lineText);
    const re = /\d+(?:\.\d+)*/g;
    let m;
    while ((m = re.exec(masked))) {
      const literal = m[0];
      if (isVersionOrLineNumber(masked, literal, m.index)) continue;
      hints.push({
        behavior: behavior.name,
        literal,
        line: baseLine + i,
        text: trimmed,
      });
    }
  }
  return hints;
}

function normChangedList(files) {
  const out = [];
  const seen = new Set();
  for (const raw of files || []) {
    const f = normalizeFile(raw);
    if (!f) continue;
    const key = f.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f);
  }
  return out;
}

function relPosix(base, file) {
  return path.relative(base, file).split(path.sep).join('/');
}

/**
 * Run the stay-true check.
 * opts: { project?, map, behaviorsDir?, changedFiles? }
 * Returns { ok, fail: [...], flag, hints: [...], changedFiles, boxesTouched }.
 */
function checkStayTrue(opts) {
  const options = opts || {};
  const project = path.resolve(options.project || process.cwd());
  const map = options.map;
  if (!map || typeof map !== 'object' || !Array.isArray(map.boxes)) {
    throw new Error('map must be an object with a boxes list');
  }
  const behaviorsDir = options.behaviorsDir
    ? path.resolve(options.behaviorsDir)
    : path.join(project, '.canvas', 'data', 'behaviors');
  const changedFiles = normChangedList(options.changedFiles || []);
  const changedLower = new Map(changedFiles.map((f) => [f.toLowerCase(), f]));

  let behaviorPrefix = relPosix(project, behaviorsDir).toLowerCase();
  if (!behaviorPrefix || behaviorPrefix.startsWith('..') || path.isAbsolute(behaviorPrefix)) {
    behaviorPrefix = '.canvas/data/behaviors';
  }
  const isInsideBehaviors = (fileLower) => fileLower === behaviorPrefix || fileLower.startsWith(behaviorPrefix + '/');

  const boxes = boxesWithPaths(map);
  const behaviors = listBehaviors(behaviorsDir).map((beh) => {
    const rel = isInsideBehaviors(relPosix(project, beh.file).toLowerCase())
      ? relPosix(project, beh.file)
      : `${behaviorPrefix}/${beh.fileName}`;
    return { ...beh, rel, boxIds: behaviorBoxIds(beh, boxes) };
  });

  const changedBehaviorFiles = changedFiles
    .filter((f) => isInsideBehaviors(f.toLowerCase()) && /\.md$/i.test(f))
    .sort((a, b) => a.localeCompare(b));
  const changedBehaviorLower = new Set(changedBehaviorFiles.map((f) => f.toLowerCase()));

  // Code files -> boxes. Never-lock/plumbing and unowned files pass silently.
  const touched = new Map();
  for (const file of changedFiles) {
    const fl = file.toLowerCase();
    if (isInsideBehaviors(fl)) continue;
    if (lists.classify(map, file).kind === 'never-lock') continue;
    const owner = ownerOf(map, file);
    if (!owner.box) continue;
    if (!touched.has(owner.box)) touched.set(owner.box, { boxId: owner.box, boxPath: owner.path, files: [] });
    touched.get(owner.box).files.push(file);
  }

  const fail = [];
  for (const info of touched.values()) {
    const related = behaviors
      .filter((b) => b.boxIds.has(info.boxId))
      .sort((a, b) => a.name.localeCompare(b.name) || a.rel.localeCompare(b.rel));
    if (!related.length) continue; // a box with no behaviors passes silently
    const anyChanged = related.some((b) => changedBehaviorLower.has(b.rel.toLowerCase()));
    if (anyChanged) continue;
    fail.push({
      boxId: info.boxId,
      boxPath: info.boxPath,
      changedFiles: info.files.slice().sort((a, b) => a.localeCompare(b)),
      behaviors: related.map((b) => ({ name: b.name, file: b.rel })),
    });
  }
  fail.sort((a, b) => a.boxPath.localeCompare(b.boxPath));

  const codeEdits = changedFiles
    .filter((f) => !isInsideBehaviors(f.toLowerCase()))
    .sort((a, b) => a.localeCompare(b));
  let flag = null;
  if (changedBehaviorFiles.length && codeEdits.length) {
    flag = {
      behaviors: changedBehaviorFiles.map((file) => ({
        name: path.basename(file).replace(/\.md$/i, ''),
        file,
      })),
      codeFiles: codeEdits,
    };
  }

  const hints = [];
  for (const beh of behaviors) {
    for (const h of findKnobHints(beh)) hints.push({ ...h, file: beh.rel });
  }

  return {
    ok: fail.length === 0,
    fail,
    flag,
    hints,
    changedFiles,
    changedBehaviorFiles,
    codeFiles: codeEdits,
  };
}

function formatResult(result) {
  const lines = [];
  for (const f of result.fail || []) {
    const names = f.behaviors.map((b) => `${b.name} (${b.file})`).join(', ') || '(no behaviors)';
    lines.push(`FAIL: code changed in box ${f.boxPath} (${f.changedFiles.join(', ')}) but none of its behaviors changed: ${names}. Update the behavior in the same change with \`hos behavior-save <name> <file>\` or edit .canvas/data/behaviors/.`);
  }
  if (result.flag) {
    const names = result.flag.behaviors.map((b) => `${b.name} (${b.file})`).join(', ');
    lines.push(`FLAG: behavior edited in the same change as code: ${names}. Owner should glance at this edit.`);
  }
  for (const h of result.hints || []) {
    lines.push(`hint: ${h.behavior} has the number ${h.literal} in an ON/IF line (${h.text}); turn it into a named knob reference instead.`);
  }
  return lines.join('\n');
}

/** Changed files from git: merge-base diff against base plus uncommitted/untracked work. */
function gitChangedFiles(project, base) {
  const ref = base || 'origin/main';
  const run = (args) => spawnSync('git', args, { cwd: project, encoding: 'utf8' });
  const diff = run(['diff', '--name-only', `${ref}...HEAD`]);
  if (diff.error || diff.status !== 0) {
    const detail = (diff.stderr || (diff.error && diff.error.message) || '').trim();
    throw new Error(`git diff against ${ref} failed: ${detail || 'unknown error'}`);
  }
  const files = [];
  for (const line of String(diff.stdout || '').split(/\r?\n/)) {
    const f = line.trim();
    if (f) files.push(f);
  }
  const status = run(['status', '--porcelain']);
  if (status.status === 0) {
    for (const line of String(status.stdout || '').split(/\r?\n/)) {
      if (line.length < 4) continue;
      let f = line.slice(3).trim();
      if (!f) continue;
      const arrow = f.indexOf(' -> ');
      if (arrow >= 0) f = f.slice(arrow + 4).trim();
      if (f.startsWith('"') && f.endsWith('"')) f = f.slice(1, -1);
      files.push(f);
    }
  }
  return normChangedList(files);
}

function parseArgs(argv) {
  const opts = { project: null, map: null, behaviors: null, base: 'origin/main', changed: [], json: false, help: false };
  const take = (i, name, inline) => {
    if (inline !== undefined) return { value: inline, next: i };
    const v = argv[i + 1];
    if (v === undefined) throw new Error(`${name} needs a value`);
    return { value: v, next: i + 1 };
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') { opts.help = true; continue; }
    if (arg === '--json') { opts.json = true; continue; }
    let matched = false;
    for (const name of ['project', 'map', 'behaviors', 'base', 'changed']) {
      const flag = '--' + name;
      if (arg === flag || arg.startsWith(flag + '=')) {
        const inline = arg.startsWith(flag + '=') ? arg.slice(flag.length + 1) : undefined;
        const got = take(i, flag, inline);
        if (name === 'changed') opts.changed.push(got.value);
        else opts[name] = got.value;
        i = got.next;
        matched = true;
        break;
      }
    }
    if (matched) continue;
    if (arg.startsWith('--')) throw new Error(`Unknown option: ${arg}`);
    opts.changed.push(arg);
  }
  return opts;
}

function readMapFile(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (e) {
    if (e && e.code === 'ENOENT') throw new Error(`No map found at ${file}.`);
    throw new Error(`Cannot read map ${file}: ${e.message}`);
  }
  let map;
  try { map = JSON.parse(raw); } catch (e) { throw new Error(`Map file ${file} is not valid JSON: ${e.message}`); }
  if (!map || typeof map !== 'object' || Array.isArray(map) || !Array.isArray(map.boxes)) {
    throw new Error(`Map file ${file} has no boxes list.`);
  }
  return map;
}

function main(argv) {
  let opts;
  try { opts = parseArgs(argv || process.argv.slice(2)); } catch (e) {
    process.stderr.write(`behaviors-stay-true: ${e.message}\n`);
    usage();
    return 2;
  }
  if (opts.help) { usage(); return 0; }
  try {
    const project = path.resolve(process.cwd(), opts.project || '.');
    const mapFile = opts.map ? path.resolve(process.cwd(), opts.map) : path.join(project, '.canvas', 'data', 'map.json');
    const map = readMapFile(mapFile);
    const changedFiles = opts.changed.length ? opts.changed : gitChangedFiles(project, opts.base);
    const result = checkStayTrue({
      project,
      map,
      behaviorsDir: opts.behaviors ? path.resolve(process.cwd(), opts.behaviors) : undefined,
      changedFiles,
    });
    if (opts.json) {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    } else {
      const out = formatResult(result);
      if (out) process.stdout.write(out + '\n');
    }
    return result.ok ? 0 : 1;
  } catch (e) {
    process.stderr.write(`behaviors-stay-true: ${e && e.message ? e.message : e}\n`);
    return 2;
  }
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports = {
  usage,
  parseBehaviorFile,
  listBehaviors,
  findRefTokens,
  boxesWithPaths,
  behaviorBoxIds,
  findKnobHints,
  checkStayTrue,
  formatResult,
  gitChangedFiles,
  main,
};
