#!/usr/bin/env node
// Install HackathonOS into a project folder's .canvas/ directory.
// Usage: node install.js <target-project-dir> [--build] [--dry-run]
// Dependency-free Node. Never touches <target>/.canvas/data/.
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = __dirname;
const WEB_DIR = path.join(ROOT, 'web');
const DIST_DIR = path.join(WEB_DIR, 'dist');
const TOOLS_DIR = path.join(ROOT, 'tools');
const SOURCE_SETTINGS = path.join(ROOT, '.claude', 'settings.json');
const SKILL_DIR = path.join(TOOLS_DIR, 'skills', 'red-team');
const REVIEWER_WRAPPERS = [
  { src: path.join(SKILL_DIR, 'claude-code', 'red-team-reviewer.md'), dest: path.join('.claude', 'agents', 'red-team-reviewer.md') },
  { src: path.join(SKILL_DIR, 'opencode', 'red-team-reviewer.md'), dest: path.join('.opencode', 'agents', 'red-team-reviewer.md') },
  { src: path.join(SKILL_DIR, 'antigravity', 'red-team-review.md'), dest: path.join('.agents', 'workflows', 'red-team-review.md') },
];

// Skills each harness discovers on its own: Claude Code and OpenCode read .claude/, Antigravity reads .agents/.
// Whole folders: kickoff carries its own copy of the superpowers brainstorming skill.
const TEAM_SKILLS = ['kickoff', 'team'];

const README = `# HackathonOS (.canvas/)

Start the map server from the project folder:

    node .canvas/server.js --share

It prints one team link and one QR code. Open it on this laptop, or scan the code.
Send that same link to every teammate; everyone has the same rights.
Each teammate runs \`hos init <team link> --who <Your Name>\` once (Windows: \`.canvas\\hos.cmd init <team link> --who <Your Name>\`).

- \`.canvas/data/\` holds your project state (plain JSON, gitignored). Back it up; never commit it.
- \`.canvas/ui/\` is the UI. Agents may rewrite it; restore the working UI with:
      git checkout .canvas/ui/
- Re-running the install replaces \`.canvas/server.js\`, \`.canvas/qr.js\`, \`.canvas/globs.js\`, \`.canvas/ownership.js\`, \`.canvas/behaviors.js\`, \`.canvas/lists.js\`, \`.canvas/feed.js\`, \`.canvas/snapshot.js\`, \`.canvas/sessions.js\`, \`.canvas/goals.js\`, \`.canvas/levels.js\`, \`.canvas/pre-push.js\`, \`.canvas/behaviors-stay-true.js\`, \`ui/\`, \`hos.js\`, \`hos\`, \`hos.cmd\`, \`rules.js\`, \`protocol.md\`, \`.canvas/skills/red-team/\`, the \`kickoff\` and \`team\` skills, and the reviewer wrappers in \`.claude/agents/\`, \`.opencode/agents/\` and \`.agents/workflows/\`; it never touches \`.canvas/data/\`.
- Edit \`.canvas/ui/\` and your project code freely. The team key stays in \`.canvas/data/keys.json\`, names in \`.canvas/data/people.json\`, and local settings in \`~/.hos.json\`; never in Git.
- Windows firewall: allow Node on private networks. Notes: docs/NETWORK.md.
`;

function usage() {
  console.log('Usage: node install.js <target-project-dir> [--build] [--dry-run]');
}

function parseArgs(argv) {
  const opts = { target: null, build: false, dryRun: false };
  for (const arg of argv) {
    if (arg === '--build') opts.build = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg.startsWith('--')) throw new Error(`Unknown option: ${arg}`);
    else if (!opts.target) opts.target = arg;
    else throw new Error(`Unexpected extra argument: ${arg}`);
  }
  return opts;
}

function countFiles(dir) {
  let n = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) n += countFiles(path.join(dir, entry.name));
    else n += 1;
  }
  return n;
}

function listFiles(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listFiles(full, base, out);
    else out.push(path.relative(base, full));
  }
  return out;
}

function readSourceRules() {
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(SOURCE_SETTINGS, 'utf8'));
  } catch (e) {
    throw new Error(`Cannot read allowlist rules from ${SOURCE_SETTINGS}: ${e.message}`);
  }
  const allow = raw && raw.permissions && raw.permissions.allow;
  if (!Array.isArray(allow)) throw new Error(`No permissions.allow array in ${SOURCE_SETTINGS}`);
  return allow.filter((r) => typeof r === 'string' && r.trim());
}

function mergeGitignore(targetDir, dryRun, log) {
  const file = path.join(targetDir, '.gitignore');
  const wanted = ['.canvas/data/', '.inspiration/', '.superpowers/'];
  const key = (line) => line.trim().replace(/\/+$/, '');
  const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const present = new Set(existing.split(/\r?\n/).map(key).filter(Boolean));
  const missing = wanted.filter((entry) => !present.has(key(entry)));
  if (!missing.length) {
    log(`${dryRun ? '[dry-run] ' : ''}.gitignore already has ${wanted.join(' and ')}`);
    return;
  }
  if (dryRun) {
    log(`[dry-run] would add ${missing.join(', ')} to .gitignore`);
    return;
  }
  let next = existing;
  if (next && !/\r?\n$/.test(next)) next += '\n';
  next += missing.join('\n') + '\n';
  fs.writeFileSync(file, next);
  log(`update .gitignore (added ${missing.join(', ')})`);
}

function mergeSettings(targetDir, rules, dryRun, log) {
  const claudeDir = path.join(targetDir, '.claude');
  const file = path.join(claudeDir, 'settings.json');
  const prefix = dryRun ? '[dry-run] would ' : '';
  if (!fs.existsSync(file)) {
    if (dryRun) {
      log(`${prefix}write .claude/settings.json (${rules.length} allow rules)`);
      return;
    }
    fs.mkdirSync(claudeDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ permissions: { allow: rules } }, null, 2) + '\n');
    log(`write .claude/settings.json (${rules.length} allow rules)`);
    return;
  }
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (e) {
    log(`skip .claude/settings.json (cannot read: ${e.message}; left untouched)`);
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    log(`skip .claude/settings.json (invalid JSON; left untouched)`);
    return;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    log(`skip .claude/settings.json (not a JSON object; left untouched)`);
    return;
  }
  if (parsed.permissions !== undefined && (!parsed.permissions || typeof parsed.permissions !== 'object' || Array.isArray(parsed.permissions))) {
    log(`skip .claude/settings.json (permissions is not an object; left untouched)`);
    return;
  }
  if (parsed.permissions && parsed.permissions.allow !== undefined && !Array.isArray(parsed.permissions.allow)) {
    log(`skip .claude/settings.json (permissions.allow is not an array; left untouched)`);
    return;
  }
  const allow = parsed.permissions && Array.isArray(parsed.permissions.allow) ? parsed.permissions.allow : [];
  const missing = rules.filter((rule) => !allow.includes(rule));
  if (!missing.length) {
    log(`${dryRun ? '[dry-run] ' : ''}.claude/settings.json already has all ${rules.length} allow rules`);
    return;
  }
  if (dryRun) {
    log(`[dry-run] would add ${missing.length} allow rules to .claude/settings.json`);
    return;
  }
  const next = { ...parsed, permissions: { ...(parsed.permissions || {}), allow: [...allow, ...missing] } };
  fs.mkdirSync(claudeDir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(next, null, 2) + '\n');
  log(`update .claude/settings.json (added ${missing.length} allow rules)`);
}

function install(opts) {
  const dryRun = opts.dryRun;
  const target = path.resolve(process.cwd(), opts.target);
  const canvasDir = path.join(target, '.canvas');
  const uiDir = path.join(canvasDir, 'ui');
  const log = (msg) => console.log(msg);
  const wrap = (fn) => {
    if (!dryRun) fn();
  };

  if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
    throw new Error(`Target folder does not exist or is not a directory: ${target}`);
  }
  for (const src of [path.join(ROOT, 'server.js'), path.join(ROOT, 'qr.js'), path.join(TOOLS_DIR, 'globs.js'), path.join(TOOLS_DIR, 'ownership.js'), path.join(TOOLS_DIR, 'behaviors.js'), path.join(TOOLS_DIR, 'lists.js'), path.join(TOOLS_DIR, 'feed.js'), path.join(TOOLS_DIR, 'snapshot.js'), path.join(TOOLS_DIR, 'sessions.js'), path.join(TOOLS_DIR, 'goals.js'), path.join(TOOLS_DIR, 'levels.js'), path.join(TOOLS_DIR, 'pre-push.js'), path.join(TOOLS_DIR, 'behaviors-stay-true.js'), path.join(TOOLS_DIR, 'hos.js'), path.join(TOOLS_DIR, 'hos'), path.join(TOOLS_DIR, 'hos.cmd'), path.join(TOOLS_DIR, 'rules.js'), path.join(TOOLS_DIR, 'protocol.md')]) {
    if (!fs.existsSync(src)) throw new Error(`Missing source file: ${src}`);
  }
  const rules = readSourceRules();
  if (!fs.existsSync(path.join(SKILL_DIR, 'SKILL.md'))) {
    throw new Error(`Missing reviewer skill: ${path.join(SKILL_DIR, 'SKILL.md')}`);
  }
  const skillFiles = listFiles(SKILL_DIR);
  for (const wrapper of REVIEWER_WRAPPERS) {
    if (!fs.existsSync(wrapper.src)) throw new Error(`Missing reviewer wrapper: ${wrapper.src}`);
  }

  // 1. Build the UI when needed.
  const distIndex = path.join(DIST_DIR, 'index.html');
  const distExists = fs.existsSync(distIndex);
  if (opts.build || !distExists) {
    if (dryRun) {
      log(`[dry-run] would build web UI (npm run build inside web/)`);
    } else {
      if (!fs.existsSync(path.join(WEB_DIR, 'node_modules'))) {
        throw new Error('web/node_modules is missing. Run "npm install" inside web/ first, then retry.');
      }
      log('build web UI (npm run build inside web/)');
      const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      const res = spawnSync(npm, ['run', 'build'], {
        cwd: WEB_DIR,
        encoding: 'utf8',
        shell: process.platform === 'win32',
        env: process.env,
      });
      if (res.error || res.status !== 0) {
        const detail = res.error ? res.error.message : `${res.stdout || ''}${res.stderr || ''}`.trim();
        throw new Error(`Could not build the web UI in web/ (npm run build failed). Fix the build, then run install again.\n${detail}`);
      }
      if (!fs.existsSync(distIndex)) {
        throw new Error('npm run build finished but web/dist/index.html is missing. Check web/vite.config.ts.');
      }
      log('built web UI');
    }
  }
  const canCountUi = fs.existsSync(DIST_DIR);
  const uiCount = canCountUi ? countFiles(DIST_DIR) : 0;

  // 2. Copy .canvas files (never touch .canvas/data/).
  if (!fs.existsSync(canvasDir)) {
    if (dryRun) log('[dry-run] would create .canvas/');
    else {
      fs.mkdirSync(canvasDir, { recursive: true });
      log('create .canvas/');
    }
  } else {
    log('update .canvas/ (data/ left untouched)');
  }

  const copyFile = (src, destRel, mode) => {
    const dest = path.join(target, destRel);
    if (dryRun) {
      log(`[dry-run] would write ${destRel.split(path.sep).join('/')}`);
      return;
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
    if (mode && process.platform !== 'win32') {
      try { fs.chmodSync(dest, mode); } catch {}
    }
    log(`write ${destRel}`);
  };
  copyFile(path.join(ROOT, 'server.js'), path.join('.canvas', 'server.js'), 0o644);
  copyFile(path.join(ROOT, 'qr.js'), path.join('.canvas', 'qr.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'globs.js'), path.join('.canvas', 'globs.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'ownership.js'), path.join('.canvas', 'ownership.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'behaviors.js'), path.join('.canvas', 'behaviors.js'), 0o644);

  // UI: copy into a temp folder next to ui/, then swap it in.
  if (dryRun) {
    log(`[dry-run] would replace .canvas/ui/ (${canCountUi ? `${uiCount} files` : 'built web/dist'})`);
  } else {
    const tmpUi = path.join(canvasDir, 'ui.install-tmp');
    fs.rmSync(tmpUi, { recursive: true, force: true });
    fs.cpSync(DIST_DIR, tmpUi, { recursive: true });
    fs.rmSync(uiDir, { recursive: true, force: true });
    fs.renameSync(tmpUi, uiDir);
    log(`write .canvas/ui/ (${uiCount} files)`);
  }

  copyFile(path.join(TOOLS_DIR, 'globs.js'), path.join('.canvas', 'globs.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'lists.js'), path.join('.canvas', 'lists.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'feed.js'), path.join('.canvas', 'feed.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'hos.js'), path.join('.canvas', 'hos.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'hos'), path.join('.canvas', 'hos'), 0o755);
  copyFile(path.join(TOOLS_DIR, 'hos.cmd'), path.join('.canvas', 'hos.cmd'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'snapshot.js'), path.join('.canvas', 'snapshot.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'sessions.js'), path.join('.canvas', 'sessions.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'goals.js'), path.join('.canvas', 'goals.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'levels.js'), path.join('.canvas', 'levels.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'pre-push.js'), path.join('.canvas', 'pre-push.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'behaviors-stay-true.js'), path.join('.canvas', 'behaviors-stay-true.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'rules.js'), path.join('.canvas', 'rules.js'), 0o644);
  copyFile(path.join(TOOLS_DIR, 'protocol.md'), path.join('.canvas', 'protocol.md'), 0o644);

  // Red-team reviewer skill (whole tree so the installed rules.js can read its wrappers)
  // and the harness wrappers into the folders each harness discovers.
  for (const rel of skillFiles) {
    const parts = rel.split(path.sep);
    copyFile(path.join(SKILL_DIR, ...parts), path.join('.canvas', 'skills', 'red-team', ...parts), 0o644);
  }
  for (const wrapper of REVIEWER_WRAPPERS) copyFile(wrapper.src, wrapper.dest, 0o644);
  for (const name of TEAM_SKILLS) {
    const src = path.join(TOOLS_DIR, 'skills', name);
    for (const rel of listFiles(src)) {
      for (const root of ['.claude', '.agents']) {
        copyFile(path.join(src, rel), path.join(root, 'skills', name, rel), rel.endsWith('.sh') ? 0o755 : 0o644);
      }
    }
  }

  if (dryRun) log('[dry-run] would write .canvas/README.md');
  else {
    fs.writeFileSync(path.join(canvasDir, 'README.md'), README);
    log('write .canvas/README.md');
  }

  // 3. Target repo files.
  mergeGitignore(target, dryRun, log);
  mergeSettings(target, rules, dryRun, log);

  if (dryRun) log('Dry run: nothing was changed.');
  else log(`Installed HackathonOS into ${path.join(target, '.canvas')}`);
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`Install failed: ${e.message}`);
    usage();
    process.exitCode = 1;
    return;
  }
  if (opts.help) { usage(); return; }
  if (!opts.target) {
    usage();
    process.exitCode = 1;
    return;
  }
  try {
    install(opts);
  } catch (e) {
    console.error(`Install failed: ${e.message}`);
    process.exitCode = 1;
  }
}

if (require.main === module) main();

module.exports = { README };
