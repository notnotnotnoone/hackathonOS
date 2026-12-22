// North Star: goals, rubric and bounty stores, kept beside map.json and written atomically.
// Pure Node, no dependencies. A broken or hand-edited store file never throws: it reads as an
// empty store with one plain sentence in `problems`.
'use strict';

const fs = require('fs');
const path = require('path');

const FILES = { goals: 'goals.json', rubric: 'rubric.json', bounties: 'bounties.json' };
const MAX_TOP_GOALS = 5;
const MAX_TITLE = 200;
const MAX_NAME = 200;
const MAX_REASON = 500;
const MAX_WORK = 500;
const MAX_SPONSOR = 200;
const MAX_PRIZE = 200;
const MAX_REQUIREMENT = 1000;

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const trimText = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const uniqueStrings = (list) => {
  const out = [];
  for (const raw of list) {
    if (typeof raw !== 'string') continue;
    const value = raw.trim();
    if (value && !out.includes(value)) out.push(value);
  }
  return out;
};

function writeAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

function pretty(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

function slugify(v) {
  return String(v ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'box';
}

function distance(a, b) {
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/** Up to three near-match box labels for a mistyped id, title or path. */
function suggestBoxes(boxes, input) {
  const q = String(input ?? '').trim().toLowerCase();
  if (!q) return [];
  const byId = new Map(boxes.map((b) => [b && b.id, b]));
  const folderOf = (box) => {
    const parts = [];
    const seen = new Set();
    let cur = box;
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      parts.unshift(slugify(cur.title));
      cur = cur.parent ? byId.get(cur.parent) : null;
    }
    return parts.join('/');
  };
  const found = [];
  for (const box of boxes) {
    if (!box || typeof box.id !== 'string') continue;
    const targets = [box.id, box.title, folderOf(box)].filter((t) => typeof t === 'string' && t).map((t) => t.toLowerCase());
    let best = Infinity;
    for (const t of targets) {
      if (t === q) { best = 0; break; }
      if (q.length >= 2 && t.length >= 2 && (t.includes(q) || q.includes(t))) {
        best = Math.min(best, 0.25 + 0.25 * (Math.abs(t.length - q.length) / Math.max(t.length, q.length)));
        continue;
      }
      const d = distance(q, t);
      const norm = d / Math.max(q.length, t.length, 1);
      if (norm <= 0.55) best = Math.min(best, norm);
    }
    if (best < Infinity) found.push({ box, score: best });
  }
  found.sort((a, b) => a.score - b.score || String(a.box.title).localeCompare(String(b.box.title)));
  return found.slice(0, 3).map(({ box }) => `${box.title || box.id} (${box.id})`);
}

function unknownBoxError(input, boxes) {
  const shown = String(input ?? '').trim();
  const near = suggestBoxes(boxes, shown);
  if (near.length) return `No box with id "${shown}". Did you mean: ${near.join(', ')}?`;
  return `No box with id "${shown}".`;
}

const isBox = (id, boxes) => boxes.some((b) => b && b.id === id);

// ---- reading and sanitising each store file ----------------------------------

function cleanTouch(raw) {
  if (!isPlainObject(raw)) return null;
  const direct = uniqueStrings(Array.isArray(raw.direct) ? raw.direct : []);
  const ripple = uniqueStrings(Array.isArray(raw.ripple) ? raw.ripple : []).filter((id) => !direct.includes(id));
  const why = {};
  if (isPlainObject(raw.why)) {
    for (const [key, value] of Object.entries(raw.why)) {
      const box = key.trim();
      if (box && typeof value === 'string' && value.trim()) why[box] = value.trim().slice(0, MAX_REASON);
    }
  }
  const at = typeof raw.at === 'string' ? raw.at : '';
  return { direct, ripple, why, at };
}

function cleanGoal(raw, allowChildren) {
  if (!isPlainObject(raw)) return null;
  const id = trimText(raw.id, 80);
  const title = trimText(raw.title, MAX_TITLE);
  if (!id || !title) return null;
  const children = allowChildren && Array.isArray(raw.children)
    ? raw.children.map((c) => cleanGoal(c, false)).filter(Boolean)
    : [];
  return { id, title, children, touch: cleanTouch(raw.touch) };
}

function readGoalsFile(dir) {
  const file = path.join(dir, FILES.goals);
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e && e.code === 'ENOENT') return { goals: [], nextId: 1, problems: [] };
    const why = e instanceof SyntaxError ? 'is not valid JSON' : 'could not be read';
    return { goals: [], nextId: 1, problems: [`goals.json ${why}, so goals are empty.`] };
  }
  const list = Array.isArray(raw) ? raw : (isPlainObject(raw) && Array.isArray(raw.goals) ? raw.goals : null);
  if (!list) return { goals: [], nextId: 1, problems: ['goals.json does not look like a goals list, so goals are empty.'] };
  const seen = new Set();
  const take = (g) => {
    if (!g || seen.has(g.id)) return null;
    seen.add(g.id);
    return g;
  };
  const goals = [];
  for (const item of list) {
    const goal = take(cleanGoal(item, true));
    if (!goal) continue;
    goal.children = goal.children.filter((c) => take(c));
    goals.push(goal);
    if (goals.length >= MAX_TOP_GOALS) break;
  }
  let maxNum = 0;
  const scan = (g) => {
    const m = /^g(\d+)$/.exec(g.id);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
    for (const c of g.children) scan(c);
  };
  for (const g of goals) scan(g);
  const stored = isPlainObject(raw) && Number.isInteger(raw.nextId) && raw.nextId > 0 ? raw.nextId : 1;
  return { goals, nextId: Math.max(1, stored, maxNum + 1), problems: [] };
}

function readRubricFile(dir) {
  const file = path.join(dir, FILES.rubric);
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e && e.code === 'ENOENT') return { rubric: [], problems: [] };
    const why = e instanceof SyntaxError ? 'is not valid JSON' : 'could not be read';
    return { rubric: [], problems: [`rubric.json ${why}, so the rubric is empty.`] };
  }
  if (!Array.isArray(raw)) return { rubric: [], problems: ['rubric.json does not look like a list of categories, so the rubric is empty.'] };
  const rubric = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const name = trimText(item.name, MAX_NAME);
    const weight = typeof item.weight === 'number' && Number.isFinite(item.weight) && item.weight >= 0 ? item.weight : null;
    if (!name || weight === null) continue;
    rubric.push({ name, weight });
  }
  return { rubric, problems: [] };
}

function cleanTag(raw) {
  if (!isPlainObject(raw)) return null;
  const box = trimText(raw.box, 80);
  const fit = raw.fit === 'ready' || raw.fit === 'near' ? raw.fit : null;
  if (!box || !fit || typeof raw.work !== 'string') return null;
  return { box, fit, work: raw.work.trim().slice(0, MAX_WORK) };
}

function cleanTags(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const raw of list) {
    const tag = cleanTag(raw);
    if (tag && !out.some((t) => t.box === tag.box)) out.push(tag);
  }
  return out;
}

function cleanBounty(raw) {
  if (!isPlainObject(raw)) return null;
  const id = trimText(raw.id, 80);
  if (!id) return null;
  return {
    id,
    sponsor: trimText(raw.sponsor, MAX_SPONSOR),
    prize: trimText(raw.prize, MAX_PRIZE),
    requirement: trimText(raw.requirement, MAX_REQUIREMENT),
    boxes: cleanTags(raw.boxes),
  };
}

function readBountiesFile(dir) {
  const file = path.join(dir, FILES.bounties);
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e && e.code === 'ENOENT') return { bounties: [], nextId: 1, problems: [] };
    const why = e instanceof SyntaxError ? 'is not valid JSON' : 'could not be read';
    return { bounties: [], nextId: 1, problems: [`bounties.json ${why}, so bounties are empty.`] };
  }
  const list = Array.isArray(raw) ? raw : (isPlainObject(raw) && Array.isArray(raw.bounties) ? raw.bounties : null);
  if (!list) return { bounties: [], nextId: 1, problems: ['bounties.json does not look like a bounty list, so bounties are empty.'] };
  const seen = new Set();
  const bounties = [];
  let maxNum = 0;
  let unnamed = 0;
  for (const item of list) {
    let bounty = cleanBounty(item);
    if (!bounty) continue;
    if (seen.has(bounty.id)) continue;
    const m = /^b(\d+)$/.exec(bounty.id);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
    seen.add(bounty.id);
    bounties.push(bounty);
  }
  // Hand-edited entries without an id get a fresh bN that does not collide.
  for (const item of list) {
    if (!isPlainObject(item) || trimText(item.id, 80)) continue;
    const sponsor = trimText(item.sponsor, MAX_SPONSOR);
    const prize = trimText(item.prize, MAX_PRIZE);
    const requirement = trimText(item.requirement, MAX_REQUIREMENT);
    if (!sponsor && !prize && !requirement) continue;
    let n = Math.max(maxNum + 1, 1);
    while (seen.has(`b${n}`)) n += 1;
    maxNum = n;
    seen.add(`b${n}`);
    unnamed += 1;
    if (unnamed > 200) break;
    bounties.push({ id: `b${n}`, sponsor, prize, requirement, boxes: cleanTags(item.boxes) });
  }
  const stored = isPlainObject(raw) && Number.isInteger(raw.nextId) && raw.nextId > 0 ? raw.nextId : 1;
  return { bounties, nextId: Math.max(1, stored, maxNum + 1), problems: [] };
}

/** Read all three stores beside map.json. Never throws. */
function read(dir) {
  const goals = readGoalsFile(dir);
  const rubric = readRubricFile(dir);
  const bounties = readBountiesFile(dir);
  return {
    goals: goals.goals,
    rubric: rubric.rubric,
    bounties: bounties.bounties,
    problems: [...goals.problems, ...rubric.problems, ...bounties.problems],
  };
}

// ---- applying one op ---------------------------------------------------------

function cleanTitle(value) {
  if (typeof value !== 'string') return { error: 'goal title is required' };
  const title = value.trim();
  if (!title) return { error: 'goal title is required' };
  if (title.length > MAX_TITLE) return { error: `goal title must be ${MAX_TITLE} characters or fewer` };
  return { title };
}

function findGoal(goals, id) {
  for (let i = 0; i < goals.length; i++) {
    if (goals[i].id === id) return { goal: goals[i], top: goals[i], parent: null, index: i };
    for (let j = 0; j < goals[i].children.length; j++) {
      if (goals[i].children[j].id === id) return { goal: goals[i].children[j], top: goals[i], parent: goals[i], index: j };
    }
  }
  return null;
}

function cleanBoxList(value, field, boxes) {
  if (value === undefined) return { list: [] };
  if (!Array.isArray(value)) return { error: `${field} must be a list of box ids` };
  const out = [];
  for (const raw of value) {
    if (typeof raw !== 'string') return { error: `${field} entries must be box ids` };
    const id = raw.trim();
    if (!id) continue;
    if (!isBox(id, boxes)) return { error: unknownBoxError(id, boxes) };
    if (!out.includes(id)) out.push(id);
  }
  return { list: out };
}

function applyOp(dir, op, ctx = {}) {
  if (!isPlainObject(op)) return { error: 'op must be an object' };
  const boxes = Array.isArray(ctx.boxes) ? ctx.boxes : [];
  const now = ctx.now instanceof Date ? ctx.now : new Date(ctx.now === undefined ? Date.now() : ctx.now);
  const goalsFile = path.join(dir, FILES.goals);
  const rubricFile = path.join(dir, FILES.rubric);
  const bountiesFile = path.join(dir, FILES.bounties);

  switch (op.op) {
    case 'goal-add': {
      const checked = cleanTitle(op.title);
      if (checked.error) return { error: checked.error };
      const store = readGoalsFile(dir);
      const parentId = op.parent === undefined || op.parent === null || op.parent === '' ? null : op.parent;
      if (parentId !== null) {
        if (typeof parentId !== 'string') return { error: 'goal parent must be a top-level goal id' };
        const top = store.goals.find((g) => g.id === parentId);
        if (!top) {
          const isChild = store.goals.some((g) => g.children.some((c) => c.id === parentId));
          if (isChild) return { error: `Sub-goals can only be one level deep: ${parentId} is already a sub-goal.` };
          return { error: `No top-level goal with id "${parentId}".` };
        }
        top.children.push({ id: `g${store.nextId}`, title: checked.title, children: [], touch: null });
      } else {
        if (store.goals.length >= MAX_TOP_GOALS) return { error: `At most ${MAX_TOP_GOALS} top-level goals are allowed.` };
        store.goals.push({ id: `g${store.nextId}`, title: checked.title, children: [], touch: null });
      }
      writeAtomic(goalsFile, pretty({ nextId: store.nextId + 1, goals: store.goals }));
      return { ok: true };
    }
    case 'goal-edit': {
      if (typeof op.id !== 'string' || !op.id.trim()) return { error: 'goal-edit needs id' };
      const checked = cleanTitle(op.title);
      if (checked.error) return { error: checked.error };
      const store = readGoalsFile(dir);
      const found = findGoal(store.goals, op.id.trim());
      if (!found) return { error: `No goal with id "${op.id.trim()}".` };
      found.goal.title = checked.title;
      writeAtomic(goalsFile, pretty({ nextId: store.nextId, goals: store.goals }));
      return { ok: true };
    }
    case 'goal-delete': {
      if (typeof op.id !== 'string' || !op.id.trim()) return { error: 'goal-delete needs id' };
      const store = readGoalsFile(dir);
      const id = op.id.trim();
      const found = findGoal(store.goals, id);
      if (!found) return { error: `No goal with id "${id}".` };
      if (found.parent) found.parent.children.splice(found.index, 1);
      else store.goals.splice(found.index, 1);
      writeAtomic(goalsFile, pretty({ nextId: store.nextId, goals: store.goals }));
      return { ok: true };
    }
    case 'goal-touch': {
      if (typeof op.id !== 'string' || !op.id.trim()) return { error: 'goal-touch needs id' };
      const store = readGoalsFile(dir);
      const id = op.id.trim();
      const found = findGoal(store.goals, id);
      if (!found) return { error: `No goal with id "${id}".` };
      const direct = cleanBoxList(op.direct, 'direct', boxes);
      if (direct.error) return { error: direct.error };
      const ripple = cleanBoxList(op.ripple, 'ripple', boxes);
      if (ripple.error) return { error: ripple.error };
      const whyInput = op.why === undefined ? {} : op.why;
      if (!isPlainObject(whyInput)) return { error: 'why must be an object of box reasons' };
      const why = {};
      for (const [rawKey, rawValue] of Object.entries(whyInput)) {
        if (typeof rawValue !== 'string') return { error: `why for ${rawKey} must be text` };
        const boxId = rawKey.trim();
        if (!boxId || !isBox(boxId, boxes)) return { error: unknownBoxError(boxId, boxes) };
        const reason = rawValue.trim();
        if (reason.length > MAX_REASON) return { error: `why for ${boxId} is too long (max ${MAX_REASON} characters)` };
        if (reason) why[boxId] = reason;
      }
      const overlap = new Set(direct.list);
      found.goal.touch = {
        direct: direct.list,
        ripple: ripple.list.filter((boxId) => !overlap.has(boxId)),
        why,
        at: now.toISOString(),
      };
      writeAtomic(goalsFile, pretty({ nextId: store.nextId, goals: store.goals }));
      return { ok: true };
    }
    case 'rubric-set': {
      if (!Array.isArray(op.categories)) return { error: 'categories must be a list' };
      const categories = [];
      for (let i = 0; i < op.categories.length; i++) {
        const raw = op.categories[i];
        if (!isPlainObject(raw)) return { error: `category ${i + 1} must be an object with name and weight` };
        const name = typeof raw.name === 'string' ? raw.name.trim() : '';
        if (!name) return { error: `category ${i + 1} needs a name` };
        if (name.length > MAX_NAME) return { error: `category name is too long (max ${MAX_NAME} characters)` };
        if (typeof raw.weight !== 'number' || !Number.isFinite(raw.weight)) return { error: `weight for ${name} must be a number` };
        if (raw.weight < 0) return { error: `weight for ${name} must be 0 or more` };
        categories.push({ name, weight: raw.weight });
      }
      const sum = Math.round(categories.reduce((total, c) => total + c.weight, 0) * 1e6) / 1e6;
      if (categories.length && Math.abs(sum - 100) > 1e-6) {
        return { error: `Rubric weights must sum to 100; they sum to ${sum}.` };
      }
      writeAtomic(rubricFile, pretty(categories));
      return { ok: true };
    }
    case 'bounties-set': {
      if (!Array.isArray(op.bounties)) return { error: 'bounties must be a list' };
      const cleaned = [];
      for (let i = 0; i < op.bounties.length; i++) {
        const raw = op.bounties[i];
        if (!isPlainObject(raw)) return { error: `bounty ${i + 1} must be an object` };
        const fields = {};
        for (const [field, max] of [['sponsor', MAX_SPONSOR], ['prize', MAX_PRIZE], ['requirement', MAX_REQUIREMENT]]) {
          if (typeof raw[field] !== 'string') return { error: `bounty ${i + 1} ${field} must be text` };
          const value = raw[field].trim();
          if (value.length > max) return { error: `bounty ${field} is too long (max ${max} characters)` };
          fields[field] = value;
        }
        const givenId = typeof raw.id === 'string' ? raw.id.trim() : '';
        cleaned.push({ givenId, ...fields });
      }
      const store = readBountiesFile(dir);
      const existing = new Map(store.bounties.map((b) => [b.id, b]));
      let nextId = store.nextId;
      const out = [];
      for (const item of cleaned) {
        if (item.givenId && existing.has(item.givenId) && !out.some((b) => b.id === item.givenId)) {
          const prev = existing.get(item.givenId);
          out.push({ id: prev.id, sponsor: item.sponsor, prize: item.prize, requirement: item.requirement, boxes: prev.boxes });
        } else {
          while (existing.has(`b${nextId}`) || out.some((b) => b.id === `b${nextId}`)) nextId += 1;
          out.push({ id: `b${nextId}`, sponsor: item.sponsor, prize: item.prize, requirement: item.requirement, boxes: [] });
          nextId += 1;
        }
      }
      writeAtomic(bountiesFile, pretty({ nextId, bounties: out }));
      return { ok: true };
    }
    case 'bounty-tag': {
      if (typeof op.id !== 'string' || !op.id.trim()) return { error: 'bounty-tag needs id' };
      if (!Array.isArray(op.boxes)) return { error: 'bounty-tag boxes must be a list' };
      const tags = [];
      for (const raw of op.boxes) {
        if (!isPlainObject(raw)) return { error: 'each bounty tag must be an object' };
        if (typeof raw.box !== 'string' || !raw.box.trim()) return { error: 'each bounty tag needs a box id' };
        const boxId = raw.box.trim();
        if (!isBox(boxId, boxes)) return { error: unknownBoxError(boxId, boxes) };
        if (raw.fit !== 'ready' && raw.fit !== 'near') return { error: `fit for ${boxId} must be ready or near` };
        if (typeof raw.work !== 'string') return { error: `work for ${boxId} must be text` };
        const work = raw.work.trim();
        if (work.length > MAX_WORK) return { error: `work for ${boxId} is too long (max ${MAX_WORK} characters)` };
        if (!tags.some((t) => t.box === boxId)) tags.push({ box: boxId, fit: raw.fit, work });
      }
      const store = readBountiesFile(dir);
      const id = op.id.trim();
      const bounty = store.bounties.find((b) => b.id === id);
      if (!bounty) return { error: `No bounty with id "${id}".` };
      bounty.boxes = tags;
      writeAtomic(bountiesFile, pretty({ nextId: store.nextId, bounties: store.bounties }));
      return { ok: true };
    }
    default:
      return { error: `unknown op "${String(op.op)}"` };
  }
}

module.exports = {
  read,
  applyOp,
  suggestBoxes,
  unknownBoxError,
  FILES,
  MAX_TOP_GOALS,
  MAX_TITLE,
};
