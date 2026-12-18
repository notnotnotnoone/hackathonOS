// Plain-node checks for the red-team reviewer skill, wrappers, protocol rule,
// rules compiler, installer and review prompt. Run with:
// node scripts/test_red_team_reviewer.js
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const ROOT = path.resolve(__dirname, '..');
const TOOLS = path.join(ROOT, 'tools');
const SKILL_DIR = path.join(TOOLS, 'skills', 'red-team');
const RULES = path.join(TOOLS, 'rules.js');
const INSTALL = path.join(ROOT, 'install.js');
const PROTOCOL = path.join(TOOLS, 'protocol.md');

let checks = 0;
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
  checks += 1;
  console.log(`  ok - ${msg}`);
}

function runNode(script, args, opts = {}) {
  const res = spawnSync(process.execPath, [script, ...args], {
    cwd: opts.cwd || ROOT,
    encoding: 'utf8',
  });
  if (res.error) throw res.error;
  return res;
}

function rel(p) {
  return path.join(...p.split('/'));
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function frontmatter(text) {
  const norm = text.replace(/\r\n/g, '\n');
  if (!norm.startsWith('---\n')) return null;
  const end = norm.indexOf('\n---', 4);
  if (end < 0) return null;
  const raw = norm.slice(4, end);
  const fields = {};
  for (const line of raw.split('\n')) {
    const m = line.match(/^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/);
    if (m) fields[m[1]] = m[2].trim();
  }
  return { raw, fields, body: norm.slice(end + 4) };
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-red-team-'));
  let createdDist = false;
  try {
    // -------------------------------------------------------------------
    console.log('1. red-team skill and harness wrappers exist and parse');
    const skillFile = path.join(SKILL_DIR, 'SKILL.md');
    const claudeFile = path.join(SKILL_DIR, 'claude-code', 'red-team-reviewer.md');
    const opencodeFile = path.join(SKILL_DIR, 'opencode', 'red-team-reviewer.md');
    const antigravityFile = path.join(SKILL_DIR, 'antigravity', 'red-team-review.md');
    for (const file of [skillFile, claudeFile, opencodeFile, antigravityFile]) {
      assert(fs.existsSync(file), `${path.relative(ROOT, file)} exists`);
    }

    const skill = frontmatter(read(skillFile));
    assert(!!skill, 'SKILL.md starts with YAML frontmatter');
    assert(skill.fields.name === 'red-team', 'skill frontmatter name is red-team');
    assert(typeof skill.fields.description === 'string' && skill.fields.description.length > 20, 'skill has a description');
    for (const bit of [
      'Never edit code',
      'Never push',
      'hos where <file>',
      'hos files <box>',
      'hos protected-check',
      'hos lists',
      'hos review',
      'smallest fix',
      'second consecutive fail',
      'Needs you',
      'silent',
      'Skip',
    ]) {
      assert(skill.body.includes(bit), `skill body mentions "${bit}"`);
    }
    assert(/pass/i.test(skill.body) && /fail/i.test(skill.body) && /hold/i.test(skill.body), 'skill defines pass, fail and hold verdicts');
    assert(!/line count|file count threshold/i.test(skill.body), 'skill is judgment based with no size thresholds');

    const claude = frontmatter(read(claudeFile));
    assert(!!claude, 'Claude Code wrapper parses as markdown frontmatter');
    assert(claude.fields.name === 'red-team-reviewer', 'Claude wrapper name is red-team-reviewer');
    assert(!!claude.fields.description, 'Claude wrapper has a description');
    assert(!!claude.fields.tools && !/\b(Write|Edit)\b/.test(claude.fields.tools), 'Claude wrapper tools exclude Write and Edit');
    assert(claude.body.includes('.canvas/skills/red-team/SKILL.md'), 'Claude wrapper points at the skill');
    assert(claude.body.includes('hos review') && /never edit code/i.test(claude.body), 'Claude wrapper records hos review and never edits');

    const opencode = frontmatter(read(opencodeFile));
    assert(!!opencode, 'OpenCode wrapper parses as markdown frontmatter');
    assert(opencode.fields.description, 'OpenCode wrapper has a description');
    assert(opencode.fields.mode === 'subagent', 'OpenCode wrapper mode is subagent');
    assert(/action:\s*edit/.test(opencode.raw) && /effect:\s*deny/.test(opencode.raw), 'OpenCode wrapper denies edit permission');
    assert(opencode.body.includes('.canvas/skills/red-team/SKILL.md'), 'OpenCode wrapper points at the skill');
    assert(opencode.body.includes('hos review') && /never edit code/i.test(opencode.body), 'OpenCode wrapper records hos review and never edits');

    const antigravity = frontmatter(read(antigravityFile));
    assert(!!antigravity, 'Antigravity wrapper parses as markdown frontmatter');
    assert(!!antigravity.fields.description, 'Antigravity wrapper has a description');
    assert(antigravity.body.includes('.canvas/skills/red-team/SKILL.md'), 'Antigravity wrapper points at the skill');
    assert(antigravity.body.includes('hos review') && /do not edit code/i.test(antigravity.body), 'Antigravity wrapper records hos review and never edits');
    for (const text of [claude.body, opencode.body, antigravity.body]) {
      assert(/never push|do not (commit and do not )?push/i.test(text), 'wrapper says the reviewer never pushes');
    }

    // -------------------------------------------------------------------
    console.log('2. tools/protocol.md has the new numbered reviewer rule');
    const protocol = read(PROTOCOL).replace(/\r\n/g, '\n');
    const rules = protocol.split('\n').filter((line) => /^\d+\.\s/.test(line));
    assert(rules.length >= 9, `protocol has at least 9 numbered rules (${rules.length})`);
    assert(/^9\.\s/.test(rules[8]), 'rule 9 is the red-team reviewer rule');
    assert(rules[8].includes('Before you push, spawn a fresh reviewer sub-agent with the red-team skill.'), 'rule 9 says to spawn a fresh reviewer before push');
    assert(rules[8].includes('`hos review <box> pass|skip|fail|hold "<reason>"`'), 'rule 9 names the hos review verdict command');
    assert(rules[8].includes('`hos review <box> skip "<why>"`'), 'rule 9 names the skip recording command');

    // -------------------------------------------------------------------
    console.log('3. rules compiler embeds the rule and writes the skill and wrappers');
    const project = path.join(tmp, 'project');
    fs.mkdirSync(path.join(project, '.git'), { recursive: true });
    fs.mkdirSync(path.join(project, '.canvas', 'data'), { recursive: true });
    fs.writeFileSync(
      path.join(project, '.canvas', 'data', 'map.json'),
      JSON.stringify({ revision: 1, open: true, boxes: [{ id: 'v1', parent: null, title: 'Voice', status: 'solid' }], links: [], slice: [], needs: [] }),
    );
    let r = runNode(RULES, ['--project', project]);
    assert(r.status === 0, `rules.js exits 0 (stderr: ${r.stderr.trim()})`);
    const agents = read(path.join(project, 'AGENTS.md'));
    assert(agents.includes('Before you push, spawn a fresh reviewer sub-agent with the red-team skill.'), 'compiled AGENTS.md contains the new reviewer rule');
    assert(agents.includes('hos review <box> pass|skip|fail|hold'), 'compiled AGENTS.md names hos review');
    const compiled = [
      ['.canvas/skills/red-team/SKILL.md', skillFile],
      ['.claude/agents/red-team-reviewer.md', claudeFile],
      ['.opencode/agents/red-team-reviewer.md', opencodeFile],
      ['.agents/workflows/red-team-review.md', antigravityFile],
    ];
    for (const [dest, src] of compiled) {
      const file = path.join(project, rel(dest));
      assert(fs.existsSync(file), `rules.js writes ${dest}`);
      assert(read(file) === read(src), `${dest} matches the source file`);
    }
    const mtimeBefore = fs.statSync(path.join(project, 'AGENTS.md')).mtimeMs;
    r = runNode(RULES, ['--project', project]);
    assert(r.status === 0 && /no change/.test(r.stdout), 'rules.js second run is a no-op');
    assert(fs.statSync(path.join(project, 'AGENTS.md')).mtimeMs === mtimeBefore, 'rules.js second run leaves AGENTS.md mtime unchanged');

    // -------------------------------------------------------------------
    console.log('4. installer ships the skill tree and harness wrappers (with --dry-run)');
    const distIndex = path.join(ROOT, 'web', 'dist', 'index.html');
    if (!fs.existsSync(distIndex)) {
      fs.mkdirSync(path.dirname(distIndex), { recursive: true });
      fs.writeFileSync(distIndex, '<!doctype html><title>test</title>\n');
      createdDist = true;
    }
    const target = path.join(tmp, 'target');
    fs.mkdirSync(target, { recursive: true });
    r = runNode(INSTALL, [target, '--dry-run']);
    assert(r.status === 0, `install --dry-run exits 0 (stderr: ${r.stderr.trim()})`);
    for (const dest of [
      '.canvas/skills/red-team/SKILL.md',
      '.claude/agents/red-team-reviewer.md',
      '.opencode/agents/red-team-reviewer.md',
      '.agents/workflows/red-team-review.md',
    ]) {
      assert(r.stdout.includes(`[dry-run] would write ${dest}`), `dry-run plans ${dest}`);
    }
    assert(!fs.existsSync(path.join(target, '.canvas')) && !fs.existsSync(path.join(target, '.claude')), 'dry-run writes nothing');

    r = runNode(INSTALL, [target]);
    assert(r.status === 0, `install exits 0 (stderr: ${r.stderr.trim()})`);
    for (const [dest, src] of compiled) {
      const file = path.join(target, rel(dest));
      assert(fs.existsSync(file), `installer writes ${dest}`);
      assert(read(file) === read(src), `installed ${dest} matches source`);
    }
    assert(fs.existsSync(path.join(target, rel('.canvas/skills/red-team/claude-code/red-team-reviewer.md'))), 'installer keeps wrapper sources in .canvas/skills for the installed rules.js');
    assert(fs.readFileSync(path.join(target, '.canvas', 'rules.js')).equals(fs.readFileSync(RULES)), 'installed rules.js is a copy of tools/rules.js');

    // The installed rules.js (running from .canvas/) must also carry the skill and wrappers.
    fs.mkdirSync(path.join(target, '.canvas', 'data'), { recursive: true });
    fs.writeFileSync(
      path.join(target, '.canvas', 'data', 'map.json'),
      JSON.stringify({ revision: 1, open: true, boxes: [{ id: 'v1', parent: null, title: 'Voice', status: 'solid' }], links: [], slice: [], needs: [] }),
    );
    fs.rmSync(path.join(target, rel('.claude/agents/red-team-reviewer.md')));
    fs.rmSync(path.join(target, rel('.opencode/agents/red-team-reviewer.md')));
    r = runNode(path.join(target, '.canvas', 'rules.js'), ['--project', target]);
    assert(r.status === 0, `installed rules.js exits 0 (stderr: ${r.stderr.trim()})`);
    assert(read(path.join(target, rel('.claude/agents/red-team-reviewer.md'))) === read(claudeFile), 'installed rules.js rewrites the Claude wrapper');
    assert(read(path.join(target, rel('.opencode/agents/red-team-reviewer.md'))) === read(opencodeFile), 'installed rules.js rewrites the OpenCode wrapper');
    r = runNode(INSTALL, [target, '--dry-run']);
    assert(r.status === 0 && /\[dry-run\]/.test(r.stdout), 're-install dry-run still succeeds');

    // -------------------------------------------------------------------
    console.log('5. reviewPrompt and the copy-review-prompt UI fallback');
    const { reviewPrompt } = await import(pathToFileURL(path.join(ROOT, 'web', 'src', 'map', 'reviewPrompt.ts')).href);
    const box = {
      id: 'b1',
      parent: null,
      title: 'Waveform',
      note: 'Live level bars while recording and a pause button.',
      x: 40,
      y: 190,
      status: 'building',
      owner: 'Sam-agent',
      branch: 'feat/waveform',
    };
    const prompt = reviewPrompt(box, 'voice/waveform');
    const lines = prompt.split('\n');
    assert(lines[0] === '[hos:voice/waveform]', 'review prompt starts with the box homing tag');
    assert(lines[1] === 'Read AGENTS.md. Report with hos. Stay inside your box.', 'review prompt has the rules reminder');
    assert(prompt.includes('fresh reviewer sub-agent'), 'review prompt tells the agent it is a fresh reviewer');
    assert(prompt.includes('.canvas/skills/red-team/SKILL.md'), 'review prompt points at the red-team skill');
    assert(prompt.includes('Waveform') && prompt.includes('voice/waveform'), 'review prompt names the box title and path');
    assert(prompt.includes(box.note), 'review prompt includes the box note');
    assert(prompt.includes('feat/waveform'), 'review prompt includes the branch');
    for (const cmd of [
      'hos where <file>',
      'hos files voice/waveform',
      'hos protected-check',
      'hos review voice/waveform pass',
      'hos review voice/waveform fail',
      'hos review voice/waveform hold',
      'hos review voice/waveform skip',
    ]) {
      assert(prompt.includes(cmd), `review prompt names "${cmd}"`);
    }
    assert(prompt.includes('Do not edit code') && prompt.includes('do not push'), 'review prompt forbids editing and pushing');
    assert(prompt.includes('two consecutive fails') && prompt.includes('stop after the second fail'), 'review prompt explains the double-fail stop rule');
    assert(!prompt.includes('<box>'), 'review prompt leaves no <box> placeholder behind');
    assert(!prompt.includes('```'), 'review prompt is plain text without code fences');

    const titled = reviewPrompt({ title: 'Quiz brain', note: '' }, '');
    assert(titled.startsWith('[hos:quiz-brain]'), 'review prompt slugifies the title when no box path is given');
    assert(titled.includes('hos review quiz-brain pass'), 'slugified path fills the review command');
    assert(titled.includes('(no note') === false && titled.includes('no note'), 'review prompt says when the box has no note');

    const handoffSrc = read(path.join(ROOT, 'web', 'src', 'map', 'HandoffSection.tsx'));
    assert(handoffSrc.includes('ReviewPromptButton'), 'HandoffSection renders the review prompt button');
    assert(!handoffSrc.includes('if (!isClaimed && !handoff) return null'), 'HandoffSection no longer hides the review button on unclaimed boxes');
    const reviewSectionSrc = read(path.join(ROOT, 'web', 'src', 'map', 'ReviewPromptSection.tsx'));
    assert(reviewSectionSrc.includes('data-testid="copy-review-prompt"'), 'review button has the copy-review-prompt test id');
    assert(reviewSectionSrc.includes('reviewPrompt(') && reviewSectionSrc.includes('Copy review prompt'), 'review button copies reviewPrompt');
    assert(reviewSectionSrc.includes('export function ReviewPromptButton'), 'ReviewPromptButton is exported for reuse');

    const playgroundSrc = read(path.join(ROOT, 'web', 'src', 'playgrounds', 'red-team-reviewer.tsx'));
    assert(/export const meta\s*=/.test(playgroundSrc), 'playground exports meta');
    assert(playgroundSrc.includes('reviewPrompt(') && playgroundSrc.includes('data-testid="copy-review-prompt"'), 'playground shows the copy review prompt button and prompt');
    assert(playgroundSrc.includes("kind: 'pass'") && playgroundSrc.includes("kind: 'fail'") && playgroundSrc.includes("kind: 'hold'"), 'playground mocks pass, fail and hold verdict cards');
    assert(playgroundSrc.includes('data-testid={`verdict-${verdict.kind}`}'), 'playground verdict cards carry data-testid hooks');
    assert(!/fetch\s*\(/.test(playgroundSrc), 'playground uses fake data only (no network)');

    console.log(`\nPASS: ${checks} red-team reviewer checks passed.`);
  } finally {
    if (createdDist) {
      try { fs.rmSync(path.join(ROOT, 'web', 'dist'), { recursive: true, force: true }); } catch {}
    }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
