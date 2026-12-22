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
const stripBom = (text) => (typeof text === 'string' && text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
const CLEAN_PROBLEMS = {
  goals: 'goals.json had entries or text that could not be kept as written; fix the file or delete it.',
  rubric: 'rubric.json had entries or text that could not be kept as written; fix the file or delete it.',
  bounties: 'bounties.json had entries or text that could not be kept as written; fix the file or delete it.',
};
const storeBlockedError = (key) => `${FILES[key]} could not be read; fix or delete it first.`;
const MAX_GOAL_ID = 80;
const MAX_BOUNTY_ID = 80;
const MAX_IDS_PER_FILE = 200;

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

function cleanTouch(raw, changed) {
  if (raw === undefined || raw === null) return null;
  if (!isPlainObject(raw)) { changed(); return null; }
  const cleanList = (value) => {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) { changed(); return []; }
    const out = [];
    for (const item of value) {
      if (typeof item !== 'string') { changed(); continue; }
      const id = item.trim();
      if (!id) { changed(); continue; }
      if (id !== item) changed();
      if (out.includes(id)) { changed(); continue; }
      out.push(id);
    }
    return out;
  };
  const direct = cleanList(raw.direct);
  const ripple = [];
  for (const id of cleanList(raw.ripple)) {
    if (direct.includes(id)) changed();
    else ripple.push(id);
  }
  const why = {};
  if (raw.why !== undefined && raw.why !== null) {
    if (!isPlainObject(raw.why)) changed();
    else {
      for (const [rawKey, rawValue] of Object.entries(raw.why)) {
        if (typeof rawValue !== 'string') { changed(); continue; }
        const box = rawKey.trim();
        const value = rawValue.trim();
        if (!box || !value) { changed(); continue; }
        if (box !== rawKey) changed();
        if (value.length > MAX_REASON) {
          why[box] = value.slice(0, MAX_REASON);
          changed();
        } else {
          if (value !== rawValue) changed();
          why[box] = value;
        }
      }
    }
  }
  let at = '';
  if (raw.at !== undefined && raw.at !== null) {
    if (typeof raw.at === 'string') at = raw.at;
    else changed();
  }
  return { direct, ripple, why, at };
}

function cleanGoal(raw, allowChildren, ctx) {
  if (!isPlainObject(raw)) { ctx.changed(); return null; }
  if (typeof raw.title !== 'string') { ctx.changed(); return null; }
  let title = raw.title.trim();
  if (!title) { ctx.changed(); return null; }
  if (title.length > MAX_TITLE) {
    title = title.slice(0, MAX_TITLE);
    ctx.changed();
  } else if (title !== raw.title) {
    ctx.changed();
  }

  let id;
  const rawId = raw.id;
  if (rawId === undefined || rawId === null || (typeof rawId === 'string' && rawId.trim() === '')) {
    id = ctx.allocId();
  } else if (typeof rawId !== 'string') {
    ctx.changed();
    return null;
  } else {
    id = rawId.trim();
    if (id.length > MAX_GOAL_ID) {
      id = id.slice(0, MAX_GOAL_ID);
      ctx.changed();
    } else if (id !== rawId) {
      ctx.changed();
    }
  }
  if (!ctx.claim(id)) { ctx.changed(); return null; }

  let children = [];
  if (allowChildren) {
    if (raw.children !== undefined && raw.children !== null) {
      if (!Array.isArray(raw.children)) ctx.changed();
      else {
        for (const childRaw of raw.children) {
          const child = cleanGoal(childRaw, false, ctx);
          if (child) children.push(child);
        }
      }
    }
  } else if (raw.children !== undefined && raw.children !== null && !(Array.isArray(raw.children) && raw.children.length === 0)) {
    ctx.changed();
  }
  const touch = raw.touch === undefined || raw.touch === null ? null : cleanTouch(raw.touch, ctx.changed);
  return { id, title, children, touch };
}

function readGoalsFile(dir) {
  const file = path.join(dir, FILES.goals);
  let raw;
  try {
    raw = JSON.parse(stripBom(fs.readFileSync(file, 'utf8')));
  } catch (e) {
    if (e && e.code === 'ENOENT') return { goals: [], nextId: 1, problems: [] };
    const why = e instanceof SyntaxError ? 'is not valid JSON' : 'could not be read';
    return { goals: [], nextId: 1, problems: [`goals.json ${why}, so goals are empty.`] };
  }
  const list = Array.isArray(raw) ? raw : (isPlainObject(raw) && Array.isArray(raw.goals) ? raw.goals : null);
  if (!list) return { goals: [], nextId: 1, problems: ['goals.json does not look like a goals list, so goals are empty.'] };
  const stored = isPlainObject(raw) && Number.isSafeInteger(raw.nextId) && raw.nextId > 0 ? raw.nextId : 1;
  let dirty = false;
  const changed = () => { dirty = true; };
  const used = new Set();
  let maxNum = 0;
  const scanIds = (item) => {
    if (!isPlainObject(item)) return;
    if (typeof item.id === 'string') {
      const id = item.id.trim().slice(0, MAX_GOAL_ID);
      if (id) {
        used.add(id);
        const m = /^g(\d+)$/.exec(id);
        if (m) {
          const n = Number(m[1]);
          if (Number.isSafeInteger(n)) maxNum = Math.max(maxNum, n);
        }
      }
    }
    if (Array.isArray(item.children)) for (const child of item.children) scanIds(child);
  };
  for (const item of list) scanIds(item);
  let nextAlloc = Math.max(1, maxNum + 1);
  const allocId = () => {
    let id = `g${nextAlloc}`;
    while (used.has(id)) {
      nextAlloc += 1;
      id = `g${nextAlloc}`;
    }
    used.add(id);
    maxNum = Math.max(maxNum, nextAlloc);
    nextAlloc += 1;
    return id;
  };
  const seen = new Set();
  const claim = (id) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  };
  const ctx = { changed, allocId, claim };
  const goals = [];
  for (const item of list) {
    const goal = cleanGoal(item, true, ctx);
    if (!goal) continue;
    if (goals.length >= MAX_TOP_GOALS) { changed(); continue; }
    goals.push(goal);
  }
  const problems = dirty ? [CLEAN_PROBLEMS.goals] : [];
  return { goals, nextId: Math.max(1, stored, maxNum + 1, nextAlloc), problems };
}

function readRubricFile(dir) {
  const file = path.join(dir, FILES.rubric);
  let raw;
  try {
    raw = JSON.parse(stripBom(fs.readFileSync(file, 'utf8')));
  } catch (e) {
    if (e && e.code === 'ENOENT') return { rubric: [], problems: [] };
    const why = e instanceof SyntaxError ? 'is not valid JSON' : 'could not be read';
    return { rubric: [], problems: [`rubric.json ${why}, so the rubric is empty.`] };
  }
  if (!Array.isArray(raw)) return { rubric: [], problems: ['rubric.json does not look like a list of categories, so the rubric is empty.'] };
  let dirty = false;
  const changed = () => { dirty = true; };
  const rubric = [];
  for (const item of raw) {
    if (!isPlainObject(item)) { changed(); continue; }
    if (typeof item.name !== 'string') { changed(); continue; }
    let name = item.name.trim();
    if (!name) { changed(); continue; }
    if (name.length > MAX_NAME) {
      name = name.slice(0, MAX_NAME);
      changed();
    } else if (name !== item.name) {
      changed();
    }
    if (typeof item.weight !== 'number' || !Number.isFinite(item.weight) || item.weight < 0) { changed(); continue; }
    rubric.push({ name, weight: item.weight });
  }
  return { rubric, problems: dirty ? [CLEAN_PROBLEMS.rubric] : [] };
}

function cleanTags(list, changed) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list)) { changed(); return []; }
  const out = [];
  for (const raw of list) {
    if (!isPlainObject(raw)) { changed(); continue; }
    if (typeof raw.box !== 'string') { changed(); continue; }
    let box = raw.box.trim();
    if (!box) { changed(); continue; }
    if (box.length > MAX_GOAL_ID) {
      box = box.slice(0, MAX_GOAL_ID);
      changed();
    } else if (box !== raw.box) {
      changed();
    }
    if (raw.fit !== 'ready' && raw.fit !== 'near') { changed(); continue; }
    let work = '';
    if (raw.work !== undefined) {
      if (typeof raw.work !== 'string') { changed(); continue; }
      work = raw.work.trim();
      if (work.length > MAX_WORK) {
        work = work.slice(0, MAX_WORK);
        changed();
      } else if (work !== raw.work) {
        changed();
      }
    }
    if (out.some((tag) => tag.box === box)) { changed(); continue; }
    out.push({ box, fit: raw.fit, work });
  }
  return out;
}

function cleanBountyFields(raw, changed) {
  const readText = (field, max) => {
    const value = raw[field];
    if (value === undefined) return '';
    if (typeof value !== 'string') { changed(); return ''; }
    let text = value.trim();
    if (text.length > max) {
      text = text.slice(0, max);
      changed();
    } else if (text !== value) {
      changed();
    }
    return text;
  };
  return {
    sponsor: readText('sponsor', MAX_SPONSOR),
    prize: readText('prize', MAX_PRIZE),
    requirement: readText('requirement', MAX_REQUIREMENT),
    boxes: cleanTags(raw.boxes, changed),
  };
}

function readBountiesFile(dir) {
  const file = path.join(dir, FILES.bounties);
  let raw;
  try {
    raw = JSON.parse(stripBom(fs.readFileSync(file, 'utf8')));
  } catch (e) {
    if (e && e.code === 'ENOENT') return { bounties: [], nextId: 1, problems: [] };
    const why = e instanceof SyntaxError ? 'is not valid JSON' : 'could not be read';
    return { bounties: [], nextId: 1, problems: [`bounties.json ${why}, so bounties are empty.`] };
  }
  const list = Array.isArray(raw) ? raw : (isPlainObject(raw) && Array.isArray(raw.bounties) ? raw.bounties : null);
  if (!list) return { bounties: [], nextId: 1, problems: ['bounties.json does not look like a bounty list, so bounties are empty.'] };
  const stored = isPlainObject(raw) && Number.isSafeInteger(raw.nextId) && raw.nextId > 0 ? raw.nextId : 1;
  let dirty = false;
  const changed = () => { dirty = true; };
  const used = new Set();
  let maxNum = 0;
  for (const item of list) {
    if (!isPlainObject(item) || typeof item.id !== 'string') continue;
    const id = item.id.trim().slice(0, MAX_BOUNTY_ID);
    if (!id) continue;
    used.add(id);
    const m = /^b(\d+)$/.exec(id);
    if (m) {
      const n = Number(m[1]);
      if (Number.isSafeInteger(n)) maxNum = Math.max(maxNum, n);
    }
  }
  let nextAlloc = Math.max(1, maxNum + 1);
  let unnamed = 0;
  const seen = new Set();
  const bounties = [];
  for (const item of list) {
    if (!isPlainObject(item)) { changed(); continue; }
    const fields = cleanBountyFields(item, changed);
    let id = '';
    if (typeof item.id === 'string' && item.id.trim() !== '') {
      id = item.id.trim();
      if (id.length > MAX_BOUNTY_ID) {
        id = id.slice(0, MAX_BOUNTY_ID);
        changed();
      } else if (id !== item.id) {
        changed();
      }
    } else {
      if (item.id !== undefined && item.id !== null) changed();
      if (!fields.sponsor && !fields.prize && !fields.requirement) { changed(); continue; }
      if (unnamed >= MAX_IDS_PER_FILE) { changed(); continue; }
      let n = Math.max(nextAlloc, 1);
      while (used.has(`b${n}`) || seen.has(`b${n}`)) n += 1;
      id = `b${n}`;
      nextAlloc = n + 1;
      maxNum = Math.max(maxNum, n);
      unnamed += 1;
    }
    if (seen.has(id)) { changed(); continue; }
    seen.add(id);
    bounties.push({ id, sponsor: fields.sponsor, prize: fields.prize, requirement: fields.requirement, boxes: fields.boxes });
  }
  const problems = dirty ? [CLEAN_PROBLEMS.bounties] : [];
  return { bounties, nextId: Math.max(1, stored, maxNum + 1, nextAlloc), problems };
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
      if (store.problems.length) return { error: storeBlockedError('goals') };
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
      if (store.problems.length) return { error: storeBlockedError('goals') };
      const found = findGoal(store.goals, op.id.trim());
      if (!found) return { error: `No goal with id "${op.id.trim()}".` };
      found.goal.title = checked.title;
      writeAtomic(goalsFile, pretty({ nextId: store.nextId, goals: store.goals }));
      return { ok: true };
    }
    case 'goal-delete': {
      if (typeof op.id !== 'string' || !op.id.trim()) return { error: 'goal-delete needs id' };
      const store = readGoalsFile(dir);
      if (store.problems.length) return { error: storeBlockedError('goals') };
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
      if (store.problems.length) return { error: storeBlockedError('goals') };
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
      const existing = readRubricFile(dir);
      if (existing.problems.length) return { error: storeBlockedError('rubric') };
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
      if (store.problems.length) return { error: storeBlockedError('bounties') };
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
      if (store.problems.length) return { error: storeBlockedError('bounties') };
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
