// Spin: box levels, kept in levels.json beside map.json so undo and restore never lose them.
// Shape: { boxId: [{ n, commit, at, review, tree, reviewed }] }. Pure Node, no dependencies.
// A broken or hand-edited file never throws, and nothing in it is ever thrown away.
'use strict';

const fs = require('fs');
const path = require('path');

const FILE = 'levels.json';
const UNREADABLE = `${FILE} is not readable JSON, so no level was counted. Repair it or restore a copy; do not delete it, that loses every counted level.`;
const damagedBox = (boxId) => `The levels of box ${boxId} in ${FILE} are damaged, so no level was counted. Repair that one entry; other boxes are not affected.`;

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isRecord = (r) => isPlainObject(r) && Number.isInteger(r.n) && r.n > 0
  && typeof r.commit === 'string' && typeof r.review === 'string';

/**
 * { levels, raw, damaged, broken }: the records that can be trusted, the file as parsed,
 * the boxes holding something that cannot be trusted, and whether the whole file is unreadable.
 */
function read(dir) {
  const nothing = (broken) => ({ levels: {}, raw: {}, damaged: new Set(), broken });
  let text;
  try {
    text = fs.readFileSync(path.join(dir, FILE), 'utf8');
  } catch (e) {
    return nothing(!e || e.code !== 'ENOENT');
  }
  let raw = null;
  try { raw = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text); } catch {}
  if (!isPlainObject(raw)) return nothing(true);
  const damaged = new Set();
  const entries = [];
  for (const [boxId, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) { damaged.add(boxId); continue; }
    const kept = list.filter(isRecord);
    if (kept.length !== list.length) damaged.add(boxId);
    if (kept.length) entries.push([boxId, kept]);
  }
  return { levels: Object.fromEntries(entries), raw, damaged, broken: false };
}

const levelFrom = (records) => records.reduce((max, r) => Math.max(max, r.n), 0);

/** { boxId: level } for the map payload. */
function counts(dir) {
  return Object.fromEntries(Object.entries(read(dir).levels).map(([boxId, list]) => [boxId, levelFrom(list)]));
}

/** Count one level, unless this review or the content it passed was counted before. */
function add(dir, boxId, { commit, review, tree = '', reviewed = '' }) {
  const { levels, raw, damaged, broken } = read(dir);
  if (broken) return { error: UNREADABLE };
  if (damaged.has(boxId)) return { error: damagedBox(boxId) };
  const list = Object.hasOwn(levels, boxId) ? levels[boxId] : [];
  const seen = list.find((r) => r.review === review || (tree && r.tree === tree) || (reviewed && r.reviewed === reviewed));
  if (seen) return { error: `This change was already counted (Lv. ${seen.n}).` };
  const record = { n: levelFrom(list) + 1, commit, at: new Date().toISOString(), review, tree, reviewed };
  // Built from the parsed file, so other boxes' entries go back exactly as they were, damaged or not.
  const next = Object.fromEntries([...Object.entries(raw).filter(([key]) => key !== boxId), [boxId, [...list, record]]]);
  const file = path.join(dir, FILE);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2) + '\n');
  fs.renameSync(file + '.tmp', file);
  return { record };
}

module.exports = { read, counts, add };
