#!/usr/bin/env node
// HackathonOS pre-push gate. Dependency-free Node.
// Git runs this hook with one line on stdin per ref being pushed:
//   <local ref> <local sha> <remote ref> <remote sha>
// The gate asks the team server whether a pass or skip verdict exists for the
// exact git tree being pushed. It refuses silence, not skips. If the server
// cannot be reached it blocks and names the team's emergency escape.
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const https = require('https');
const { execFileSync } = require('child_process');

const HOME = process.env.HOME || process.env.USERPROFILE || os.homedir();
const CONFIG_FILE = path.join(HOME, '.hos.json');
const TIMEOUT_MS = (() => {
  const n = Number(process.env.HOS_GATE_TIMEOUT_MS);
  return Number.isFinite(n) && n > 0 ? n : 4000;
})();

function readConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function settings() {
  const cfg = readConfig();
  return {
    url: String(process.env.HOS_URL || cfg.url || '').trim().replace(/\/+$/, ''),
    key: String(process.env.HOS_KEY || cfg.key || '1'),
    who: String(process.env.HOS_WHO || cfg.who || '').trim().slice(0, 40),
  };
}

function readStdin() {
  try { return fs.readFileSync(0, 'utf8'); } catch { return ''; }
}

function treeFor(sha) {
  try {
    const out = execFileSync('git', ['rev-parse', `${sha}^{tree}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const v = String(out || '').trim().toLowerCase();
    return v || null;
  } catch {
    return null;
  }
}

function reviewStatus(s, tree) {
  return new Promise((resolve) => {
    let u;
    try {
      u = new URL(s.url + `/api/review-status?tree=${encodeURIComponent(tree)}`);
    } catch {
      resolve({ ok: false, offline: true, error: 'bad url' });
      return;
    }
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request(u, {
      method: 'GET',
      headers: { 'x-hos': s.key || '1', 'x-hos-name': s.who || '' },
      timeout: TIMEOUT_MS,
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch { /* non-json body */ }
        if (res.statusCode >= 200 && res.statusCode < 300) {
          if (json === null) resolve({ ok: false, offline: true, error: 'the reply was not from the team server' });
          else resolve({ ok: true, data: json });
        }
        else resolve({ ok: false, offline: false, status: res.statusCode });
      });
      // A reply cut off half way must block the push, never let it through.
      res.on('error', () => resolve({ ok: false, offline: true, error: 'connection lost' }));
      res.on('close', () => { if (!res.complete) resolve({ ok: false, offline: true, error: 'connection lost' }); });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => resolve({ ok: false, offline: true, error: e.code || e.message }));
    req.end();
  });
}

function isDeleteRef(sha) {
  return /^0+$/.test(sha);
}

function blockUnreachable(s, why) {
  process.stderr.write(
    `HackathonOS review gate: the team server cannot be reached${s.url ? ` at ${s.url}` : ' (no team link is set)'} (${why || 'offline'}). Push blocked.\n`
  );
  process.stderr.write("The team's emergency escape is: git push --no-verify\n");
}

async function main() {
  const lines = readStdin().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return 0;
  const s = settings();
  const trees = [];
  for (const line of lines) {
    const parts = line.split(/\s+/);
    const localRef = parts[0] || '';
    const localSha = parts[1] || '';
    if (!localRef || !localSha) continue;
    // Deleting a remote branch (all-zero local sha) is always allowed.
    if (isDeleteRef(localSha)) continue;
    const tree = treeFor(localSha);
    if (!tree) {
      process.stderr.write(
        `HackathonOS review gate: could not read the git tree for ${localRef} (${localSha.slice(0, 7)}). Push blocked.\n`
      );
      return 1;
    }
    if (!trees.includes(tree)) trees.push(tree);
  }
  if (!trees.length) return 0;

  if (!s.url) {
    blockUnreachable(s, 'no url');
    return 1;
  }
  for (const tree of trees) {
    const res = await reviewStatus(s, tree);
    if (!res.ok) {
      if (res.offline) {
        blockUnreachable(s, res.error);
      } else {
        process.stderr.write(
          `HackathonOS review gate: the team server answered with an error (HTTP ${res.status || '?'}). Push blocked.\n`
        );
        process.stderr.write("The team's emergency escape is: git push --no-verify\n");
      }
      return 1;
    }
    const d = res.data || {};
    if (!(d.ok === true && (d.verdict === 'pass' || d.verdict === 'skip'))) {
      process.stderr.write(
        'No review recorded for this change. Run the red-team review, or record `hos review <box> skip "why"`.\n' +
          '(A verdict belongs to the exact content you push: after an edit, or a rebase onto newer main, review again from this checkout.)\n'
      );
      return 1;
    }
  }
  return 0;
}

main()
  .then((code) => { process.exitCode = code; })
  .catch((e) => {
    process.stderr.write(`HackathonOS review gate failed: ${e && e.message ? e.message : e}\n`);
    process.exitCode = 1;
  });
