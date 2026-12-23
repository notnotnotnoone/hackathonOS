// Spin: box levels, kept in levels.json beside map.json so undo and restore never lose them.
// Shape: { boxId: [{ n, commit, at, review, tree, reviewed }] }. Pure Node, no dependencies.
// A broken or hand-edited file never throws, and is never written over.
'use strict';

const fs = require('fs');
const path = require('path');

const FILE = 'levels.json';
const BLOCKED = `${FILE} could not be read; fix or delete it first.`;

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isRecord = (r) => isPlainObject(r) && Number.isInteger(r.n) && r.n > 0
  && typeof r.commit === 'string' && typeof r.review === 'string';

/** { levels, broken }: the records that can be trusted, and whether anything could not be kept. */
function read(dir) {
  let text;
  try {
    text = fs.readFileSync(path.join(dir, FILE), 'utf8');
  } catch (e) {
    return { levels: {}, broken: !e || e.code !== 'ENOENT' };
  }
  let raw = null;
  try { raw = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text); } catch {}
  if (!isPlainObject(raw)) return { levels: {}, broken: true };
  let broken = false;
  const entries = [];
  for (const [boxId, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) { broken = true; continue; }
    const kept = list.filter(isRecord);
    if (kept.length !== list.length) broken = true;
    if (kept.length) entries.push([boxId, kept]);
  }
  return { levels: Object.fromEntries(entries), broken };
}

const levelFrom = (records) => records.reduce((max, r) => Math.max(max, r.n), 0);

/** { boxId: level } for the map payload. */
function counts(dir) {
  return Object.fromEntries(Object.entries(read(dir).levels).map(([boxId, list]) => [boxId, levelFrom(list)]));
}

/** Count one level, unless this review or the content it passed was counted before. */
function add(dir, boxId, { commit, review, tree = '', reviewed = '' }) {
  const { levels, broken } = read(dir);
  if (broken) return { error: BLOCKED };
  const list = Object.hasOwn(levels, boxId) ? levels[boxId] : [];
  const seen = list.find((r) => r.review === review || (tree && r.tree === tree) || (reviewed && r.reviewed === reviewed));
  if (seen) return { error: `This change was already counted (Lv. ${seen.n}).` };
  const record = { n: levelFrom(list) + 1, commit, at: new Date().toISOString(), review, tree, reviewed };
  const next = Object.fromEntries([...Object.entries(levels).filter(([key]) => key !== boxId), [boxId, [...list, record]]]);
  const file = path.join(dir, FILE);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2) + '\n');
  fs.renameSync(file + '.tmp', file);
  return { record };
}

module.exports = { read, counts, add };
