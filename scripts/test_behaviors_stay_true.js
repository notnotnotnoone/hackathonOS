// Plain-node checks for behaviors-stay-true (0.4.0 Laws): the compiled rules
// tell agents to keep behaviors true and list per-box behaviors, and the
// red-team stay-true check fails drift, flags behavior edits beside code,
// hints at typed numbers, and passes clean/plumbing/unlisted cases.
// Run with: node scripts/test_behaviors_stay_true.js
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const RULES = path.join(ROOT, 'tools', 'rules.js');
const STAY = path.join(ROOT, 'tools', 'behaviors-stay-true.js');
const SKILL = path.join(ROOT, 'tools', 'skills', 'red-team', 'SKILL.md');
const {
  checkStayTrue,
  formatResult,
  findKnobHints,
  parseBehaviorFile,
  boxesWithPaths,
} = require(STAY);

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

function runGit(args, cwd) {
  const res = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (res.error) throw res.error;
  return res;
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

const BOXES = [
  { id: 'v1', parent: null, title: 'Voice', status: 'solid', folder: 'voice', note: 'Hold to talk.' },
  { id: 'w1', parent: 'v1', title: 'Waveform', status: 'building', folder: 'voice/waveform', note: 'Live bars.' },
  { id: 'q1', parent: null, title: 'Quiz', status: 'building', folder: 'quiz' },
  { id: 's1', parent: null, title: 'Screen', status: 'solid', folder: 'screen' },
  { id: 'st1', parent: null, title: 'Settings', status: 'building', folder: 'settings' },
  { id: 't1', parent: null, title: 'Timer', status: 'solid', folder: 'timer' },
  { id: 'a1', parent: null, title: 'Auth', status: 'building', folder: 'auth', files: ['src/auth/**'] },
];

const BEHAVIORS = {
  'voice-submit.md': `---
home: voice
---
# Voice submit

ON @Voice.release(audio):
  IF @Quiz.canSave():
    @Quiz.saveDraft(audio)
    RETURN
  @Screen.show(@Quiz.next(audio.transcript))
`,
  'quiz-next.md': `---
home: quiz
---
# Quiz next

ON @Quiz.next():
  RETURN
`,
  'waveform-bars.md': `---
home: waveform
---
# Waveform bars

ON @voice/waveform.tick(mic):
  RETURN
`,
  'settings-home.md': `---
home: settings
---
# Settings home

ON @Voice.openSettings():
  RETURN
`,
  'auth-token.md': `---
home: auth
---
# Auth token

ON @Auth.check(token):
  RETURN
`,
};

const FOLDERS = ['voice', 'voice/waveform', 'quiz', 'screen', 'settings', 'timer', 'auth'];

function makeProject(tmp, name, boxes, behaviors, folders) {
  const dir = path.join(tmp, name);
  fs.mkdirSync(path.join(dir, '.git'), { recursive: true });
  fs.mkdirSync(path.join(dir, '.canvas', 'data', 'behaviors'), { recursive: true });
  const map = { revision: 1, open: true, boxes, links: [], slice: [], needs: [] };
  fs.writeFileSync(path.join(dir, '.canvas', 'data', 'map.json'), JSON.stringify(map, null, 2) + '\n');
  for (const [fileName, content] of Object.entries(behaviors || {})) {
    fs.writeFileSync(path.join(dir, '.canvas', 'data', 'behaviors', fileName), content);
  }
  for (const folder of folders || []) fs.mkdirSync(path.join(dir, folder), { recursive: true });
  return { dir, map };
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hos-stay-true-'));
  try {
    // -------------------------------------------------------------------
    console.log('1. behavior file parser reads front matter home, title and text');
    const parsed = parseBehaviorFile('voice-submit.md', '---\nhome: "voice"\n---\n# Voice submit\n\nON @Voice.go():\n  RETURN\n');
    assert(parsed.name === 'voice-submit' && parsed.title === 'Voice submit', 'parser derives name and heading title');
    assert(parsed.home === 'voice', 'parser reads quoted front matter home');
    assert(parsed.text.includes('ON @Voice.go():'), 'parser keeps the behavior text');

    // -------------------------------------------------------------------
    console.log('2. rules compiler adds the behavior rule and per-box behavior lists');
    const rulesProj = makeProject(tmp, 'rules-project', BOXES, BEHAVIORS, FOLDERS);
    let r = runNode(RULES, ['--project', rulesProj.dir]);
    assert(r.status === 0, `rules.js exits 0 with behaviors (stderr: ${r.stderr.trim()})`);
    const rootAgents = read(path.join(rulesProj.dir, 'AGENTS.md'));
    assert(rootAgents.includes('hos behavior-save <name> <file>'), 'root AGENTS.md names hos behavior-save');
    assert(rootAgents.includes('.canvas/data/behaviors/'), 'root AGENTS.md allows editing .canvas/data/behaviors/ directly');
    assert(rootAgents.includes('SAME change'), 'root AGENTS.md says update in the SAME change');
    const voiceAgents = read(path.join(rulesProj.dir, 'voice', 'AGENTS.md'));
    assert(voiceAgents.includes('hos behavior-save <name> <file>') && voiceAgents.includes('.canvas/data/behaviors/'), 'folder file carries the behavior rule');
    assert(voiceAgents.includes('- voice-submit — .canvas/data/behaviors/voice-submit.md'), 'voice folder lists a behavior that mentions @Voice');
    assert(voiceAgents.includes('- settings-home — '), 'voice folder lists a behavior that mentions @Voice from another home');
    assert(!voiceAgents.includes('quiz-next') && !voiceAgents.includes('waveform-bars'), 'voice folder omits behaviors for other boxes');
    const quizAgents = read(path.join(rulesProj.dir, 'quiz', 'AGENTS.md'));
    assert(quizAgents.includes('- voice-submit — ') && quizAgents.includes('- quiz-next — '), 'quiz folder lists every behavior that mentions @Quiz');
    const waveformAgents = read(path.join(rulesProj.dir, 'voice', 'waveform', 'AGENTS.md'));
    assert(waveformAgents.includes('- waveform-bars — '), 'child folder lists a behavior that names the box by path');
    const settingsAgents = read(path.join(rulesProj.dir, 'settings', 'AGENTS.md'));
    assert(settingsAgents.includes('- settings-home — '), 'folder lists a behavior whose front matter homes there');
    const timerAgents = read(path.join(rulesProj.dir, 'timer', 'AGENTS.md'));
    assert(timerAgents.includes('(none yet)') && !timerAgents.includes('\n- '), 'folder with no behaviors says none yet');
    const authAgents = read(path.join(rulesProj.dir, 'auth', 'AGENTS.md'));
    assert(authAgents.includes('- auth-token — '), 'folder lists a behavior that mentions its box');

    // Idempotence: unchanged map and behaviors write nothing.
    const oldTime = new Date('2020-01-02T03:04:05.000Z');
    const rootFile = path.join(rulesProj.dir, 'AGENTS.md');
    const voiceFile = path.join(rulesProj.dir, 'voice', 'AGENTS.md');
    fs.utimesSync(rootFile, oldTime, oldTime);
    fs.utimesSync(voiceFile, oldTime, oldTime);
    const rootMtime = fs.statSync(rootFile).mtimeMs;
    const voiceMtime = fs.statSync(voiceFile).mtimeMs;
    r = runNode(RULES, ['--project', rulesProj.dir]);
    assert(r.status === 0 && /no change/.test(r.stdout), 'rules.js second run is a no-op');
    assert(fs.statSync(rootFile).mtimeMs === rootMtime && fs.statSync(voiceFile).mtimeMs === voiceMtime, 'second run leaves AGENTS.md mtimes unchanged');

    // Adding a behavior file updates only the affected folder block.
    fs.writeFileSync(
      path.join(rulesProj.dir, '.canvas', 'data', 'behaviors', 'timer-beep.md'),
      '---\nhome: timer\n---\n# Timer beep\n\nON @Timer.tick():\n  RETURN\n',
    );
    r = runNode(RULES, ['--project', rulesProj.dir]);
    assert(r.status === 0 && /write timer\/AGENTS\.md/.test(r.stdout.replace(/\\/g, '/')), 'new behavior updates the matching folder file');
    const timerAgents2 = read(path.join(rulesProj.dir, 'timer', 'AGENTS.md'));
    assert(timerAgents2.includes('- timer-beep — .canvas/data/behaviors/timer-beep.md'), 'folder list reflects the new behavior file from disk');
    r = runNode(RULES, ['--project', rulesProj.dir]);
    assert(r.status === 0 && /no change/.test(r.stdout), 'rules compiler stays idempotent after behavior change');

    // A project with no behaviors folder still gets the rule.
    const noBeh = makeProject(tmp, 'rules-no-behaviors', [{ id: 'n1', parent: null, title: 'Plain', status: 'solid', folder: 'plain' }], {}, ['plain']);
    fs.rmSync(path.join(noBeh.dir, '.canvas', 'data', 'behaviors'), { recursive: true, force: true });
    r = runNode(RULES, ['--project', noBeh.dir]);
    assert(r.status === 0, 'rules.js exits 0 without a behaviors folder');
    assert(read(path.join(noBeh.dir, 'AGENTS.md')).includes('hos behavior-save <name> <file>'), 'root rule is present with no behaviors yet');
    assert(read(path.join(noBeh.dir, 'plain', 'AGENTS.md')).includes('(none yet)'), 'folder says none yet when no behaviors exist');

    // -------------------------------------------------------------------
    console.log('3. stay-true check: code changed without behavior change fails');
    const proj = makeProject(tmp, 'stay-true', BOXES, BEHAVIORS, FOLDERS);
    const map = proj.map;
    assert(boxesWithPaths(map).length === BOXES.length, 'ownership paths resolve every box');
    const drift = checkStayTrue({ project: proj.dir, map, changedFiles: ['voice/agent.js'] });
    assert(!drift.ok && drift.fail.length === 1, 'code change with no behavior edit fails');
    assert(drift.fail[0].boxPath === 'voice', 'fail names the touched box path');
    assert(drift.fail[0].behaviors.some((b) => b.name === 'voice-submit'), 'fail names the behavior file that must change');
    const driftOut = formatResult(drift);
    assert(/^FAIL:/.test(driftOut) && driftOut.includes('hos behavior-save <name> <file>'), 'fail output is plain and names the save command');

    let cli = runNode(STAY, ['--project', proj.dir, '--changed', 'voice/agent.js']);
    assert(cli.status === 1, 'CLI exits 1 on a stay-true failure');
    assert(/FAIL:/.test(cli.stdout) && cli.stdout.includes('voice-submit'), 'CLI prints the failure');

    // Declared box files map through tools/ownership.js too.
    const declared = checkStayTrue({ project: proj.dir, map, changedFiles: ['src/auth/token.js'] });
    assert(!declared.ok && declared.fail.some((f) => f.boxPath === 'auth' && f.behaviors.some((b) => b.name === 'auth-token')), 'declared box.files globs map changed code to the box');

    // A behavior homed at a box counts even when its text mentions another box.
    const homedOnly = checkStayTrue({ project: proj.dir, map, changedFiles: ['settings/store.js'] });
    assert(!homedOnly.ok && homedOnly.fail.some((f) => f.boxPath === 'settings' && f.behaviors.some((b) => b.name === 'settings-home')), 'behavior homed at the box counts for that box');

    // -------------------------------------------------------------------
    console.log('4. code + behavior change passes and flags the owner glance note');
    const together = checkStayTrue({
      project: proj.dir,
      map,
      changedFiles: ['voice/agent.js', '.canvas/data/behaviors/voice-submit.md'],
    });
    assert(together.ok && together.fail.length === 0, 'code plus its behavior edit passes');
    assert(!!together.flag && together.flag.behaviors.some((b) => b.name === 'voice-submit'), 'code plus behavior edit raises the glance flag');
    const togetherOut = formatResult(together);
    assert(/^FLAG:/m.test(togetherOut) && !/^FAIL:/m.test(togetherOut), 'flag is a visible note, not a fail');
    assert(/owner/i.test(togetherOut), 'flag tells the owner to glance at the edit');
    cli = runNode(STAY, ['--project', proj.dir, '--changed', 'voice/agent.js', '--changed', '.canvas/data/behaviors/voice-submit.md']);
    assert(cli.status === 0 && /^FLAG:/m.test(cli.stdout) && !/^FAIL:/m.test(cli.stdout), 'CLI exits 0 and prints the flag');

    // -------------------------------------------------------------------
    console.log('5. behavior-only edit passes silently; no-behavior and plumbing changes pass');
    const onlyBehavior = checkStayTrue({ project: proj.dir, map, changedFiles: ['.canvas/data/behaviors/voice-submit.md'] });
    assert(onlyBehavior.ok && onlyBehavior.fail.length === 0, 'behavior-only edit passes');
    assert(onlyBehavior.flag === null, 'behavior-only edit does not raise the glance flag');
    assert(formatResult(onlyBehavior).length === 0, 'behavior-only edit is silent');
    cli = runNode(STAY, ['--project', proj.dir, '--changed', '.canvas/data/behaviors/voice-submit.md']);
    assert(cli.status === 0 && cli.stdout.trim() === '', 'CLI is silent on a behavior-only edit');

    const noBehaviors = checkStayTrue({ project: proj.dir, map, changedFiles: ['timer/clock.js'] });
    assert(noBehaviors.ok && formatResult(noBehaviors).length === 0, 'box with no behaviors passes silently');

    const plumbing = checkStayTrue({ project: proj.dir, map, changedFiles: ['voice/index.css', 'package.json'] });
    assert(plumbing.ok && formatResult(plumbing).length === 0, 'never-lock/plumbing files pass silently even in a box with behaviors');

    // -------------------------------------------------------------------
    console.log('6. number literals in ON/IF lines give a quiet knob hint');
    const NUM_BOXES = [
      { id: 'v1', parent: null, title: 'Voice', status: 'solid', folder: 'voice' },
    ];
    const NUM_BEHAVIORS = {
      'voice-volume.md': `---
home: voice
---
# Voice volume

ON @Voice.release(audio):
  IF audio.volume 0.7:
    @Voice.setVolume(0.7)
    RETURN
  IF timeout 30s:
    RETURN
`,
      'voice-clean.md': `# Clean references

ON @Voice.release():
  IF version v1.2.3:
    RETURN
  IF version 2.0:
    RETURN
  IF version == 2:
    RETURN
  IF @Voice.version >= 1.2.3:
    RETURN
  IF line 42:
    RETURN
  IF lines 10-12:
    RETURN
`,
    };
    const numProj = makeProject(tmp, 'numbers', NUM_BOXES, NUM_BEHAVIORS, ['voice']);
    const volumeHints = findKnobHints(parseBehaviorFile('voice-volume.md', NUM_BEHAVIORS['voice-volume.md']));
    assert(volumeHints.length === 2, 'two typed numbers found, numbers inside @ references ignored');
    assert(volumeHints.some((h) => h.literal === '0.7') && volumeHints.some((h) => h.literal === '30'), 'volume and timeout numbers are detected');
    const cleanHints = findKnobHints(parseBehaviorFile('voice-clean.md', NUM_BEHAVIORS['voice-clean.md']));
    assert(cleanHints.length === 0, 'versions and line numbers do not trigger knob hints');
    const hinted = checkStayTrue({
      project: numProj.dir,
      map: numProj.map,
      changedFiles: [
        'voice/agent.js',
        '.canvas/data/behaviors/voice-volume.md',
        '.canvas/data/behaviors/voice-clean.md',
      ],
    });
    assert(hinted.ok, 'knob hint is not a failure');
    assert(hinted.hints.length === 2 && hinted.hints.every((h) => h.behavior === 'voice-volume'), 'check reports only the real number lines');
    const hintedOut = formatResult(hinted);
    assert(/^hint:.*knob/m.test(hintedOut) && hintedOut.includes('0.7') && hintedOut.includes('30'), 'hint is a one-line knob suggestion with the number');
    assert(hintedOut.split('\n').filter((line) => /^hint:/.test(line)).length === 2, 'one hint line per typed number');
    cli = runNode(STAY, [
      '--project', numProj.dir,
      '--changed', 'voice/agent.js',
      '--changed', '.canvas/data/behaviors/voice-volume.md',
      '--changed', '.canvas/data/behaviors/voice-clean.md',
    ]);
    assert(cli.status === 0 && /^hint:.*knob/m.test(cli.stdout), 'CLI prints the knob hint and exits 0');

    // -------------------------------------------------------------------
    console.log('7. CLI can read changed files from git');
    const gitProj = makeProject(tmp, 'git-project', NUM_BOXES, NUM_BEHAVIORS, ['voice']);
    fs.writeFileSync(path.join(gitProj.dir, 'voice', 'agent.js'), 'module.exports = 1;\n');
    runGit(['init', '-q'], gitProj.dir);
    runGit(['config', 'user.email', 'test@example.com'], gitProj.dir);
    runGit(['config', 'user.name', 'Test User'], gitProj.dir);
    runGit(['add', '-A'], gitProj.dir);
    let g = runGit(['commit', '-q', '-m', 'base'], gitProj.dir);
    assert(g.status === 0, 'git fixture commits the base');
    fs.writeFileSync(path.join(gitProj.dir, 'voice', 'agent.js'), 'module.exports = 2;\n');
    runGit(['add', '-A'], gitProj.dir);
    g = runGit(['commit', '-q', '-m', 'change'], gitProj.dir);
    assert(g.status === 0, 'git fixture commits the code change');
    cli = runNode(STAY, ['--project', gitProj.dir, '--base', 'HEAD~1']);
    assert(cli.status === 1 && /^FAIL:/.test(cli.stdout) && cli.stdout.includes('voice'), 'CLI diffs against --base and fails drift');
    fs.writeFileSync(path.join(gitProj.dir, '.canvas', 'data', 'behaviors', 'voice-volume.md'), read(path.join(gitProj.dir, '.canvas', 'data', 'behaviors', 'voice-volume.md')) + '\n');
    cli = runNode(STAY, ['--project', gitProj.dir, '--base', 'HEAD~1']);
    assert(cli.status === 0 && /^FLAG:/m.test(cli.stdout), 'CLI includes uncommitted behavior edits and flags them');

    // -------------------------------------------------------------------
    console.log('8. red-team skill points the reviewer at the stay-true check');
    const skill = read(SKILL);
    assert(skill.includes('behaviors-stay-true.js'), 'red-team skill runs the stay-true script');
    assert(/never-lock|plumbing/i.test(skill) && /flag/i.test(skill) && /knob/i.test(skill), 'skill describes fail, flag and knob hint behavior');

    console.log(`\nPASS: ${checks} behaviors-stay-true checks passed.`);
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

main().catch((e) => {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
});
