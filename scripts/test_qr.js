// Plain-node check for the dependency-free QR encoder in qr.js.
// Run with: node scripts/test_qr.js
'use strict';

const crypto = require('crypto');
const qr = require('../qr');

let checks = 0;
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
  checks += 1;
  console.log(`  ok - ${msg}`);
}

const hashMatrix = (modules) =>
  crypto.createHash('sha256').update(modules.map((row) => row.map((v) => (v ? '1' : '0')).join('')).join('\n')).digest('hex');

function finderOk(m, r0, c0) {
  for (let dr = 0; dr < 7; dr++) {
    for (let dc = 0; dc < 7; dc++) {
      const dark = dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
      if (m[r0 + dr][c0 + dc] !== dark) return false;
    }
  }
  return true;
}

function main() {
  console.log('1. versions and sizes follow byte-mode capacity');
  const expected = [
    [1, 1], [17, 1], [18, 2], [32, 2], [33, 3], [53, 3], [54, 4], [78, 4], [79, 5], [106, 5],
    [107, 6], [134, 6], [135, 7], [154, 7], [155, 8], [192, 8], [193, 9], [230, 9], [231, 10], [271, 10],
  ];
  for (const [len, version] of expected) {
    const e = qr.encode('a'.repeat(len));
    assert(e.version === version && e.size === 17 + 4 * version && e.modules.length === e.size, `${len} bytes -> version ${version}, ${e.size}x${e.size}`);
  }
  let threw = false;
  try {
    qr.encode('a'.repeat(272));
  } catch {
    threw = true;
  }
  assert(threw, '272 bytes is rejected as too long');
  const utf8 = qr.encode('http://192.168.1.5:4000/#café');
  assert(utf8.version === 2, 'UTF-8 text counts bytes, not characters (é adds one extra byte)');

  console.log('2. matrices have valid function patterns');
  for (const text of ['A', 'http://192.168.1.5:4000/#a1b2c3d4', 'b'.repeat(120), 'c'.repeat(240)]) {
    const e = qr.encode(text);
    const m = e.modules;
    const n = e.size;
    assert(finderOk(m, 0, 0) && finderOk(m, 0, n - 7) && finderOk(m, n - 7, 0), `v${e.version}: three finder patterns are intact`);
    let timing = true;
    for (let i = 8; i < n - 8; i++) if (m[6][i] !== (i % 2 === 0) || m[i][6] !== (i % 2 === 0)) timing = false;
    assert(timing, `v${e.version}: timing patterns alternate`);
    assert(m[n - 8][8] === true, `v${e.version}: fixed dark module is set`);
    assert(e.mask >= 0 && e.mask <= 7, `v${e.version}: mask ${e.mask} is in range`);
  }

  console.log('3. fixed matrix hashes lock in reference-verified output');
  const base = 'http://192.168.1.5:4000/#a1b2c3d4';
  const vectors = [
    ['A', 1, 0, 'f195dbbdf146dae0ddeba600cfb966e631eeab6cbf78410286bda1914ca89458'],
    [base, 3, 2, '84f9be77ebb50fea56a51b23cc1af8dcfa57e012f99a74d085785d3214a05ef1'],
    [`${base}${'x'.repeat(100)}`, 6, 3, '569d217c26be87dd88099c8ecc436966bb8b4141781de03fdacc748c84555d3b'],
    ['http://192.168.1.5:4000/#café', 2, 4, '6fcddf3506079ec96cfcb58dbbcd390d5e4d30862c4f68363692f13671703f14'],
  ];
  for (const [text, version, mask, hash] of vectors) {
    const e = qr.encode(text);
    assert(e.version === version && e.mask === mask && hashMatrix(e.modules) === hash, `matrix for ${JSON.stringify(text.slice(0, 28))} matches v${version} mask ${mask}`);
  }

  console.log('4. terminal output is rectangular with a quiet zone');
  const plain = qr.terminal(base).split('\n');
  const e = qr.encode(base);
  const width = e.size + 8;
  assert(plain.length === Math.ceil(width / 2), `plain QR has ${plain.length} lines for width ${width}`);
  assert(plain.every((line) => line.length === width), 'every plain line has the same width');
  assert(plain[0].trim() === '' && plain[1].trim() === '', 'top quiet zone is blank');
  assert(plain.some((line) => /[█▀▄]/.test(line)), 'plain QR contains block characters');
  const ansi = qr.terminal(base, { ansi: true }).split('\n');
  assert(ansi.length === plain.length && ansi.every((line) => line.includes('\x1b[30;') || line.includes('\x1b[37;')), 'ANSI QR paints explicit black/white modules');
  const stripped = ansi.map((line) => line.replace(/\x1b\[[0-9;]*m/g, ''));
  assert(stripped.every((line) => line.length === width), 'ANSI QR aligns to the same width after stripping codes');

  console.log('5. SVG output is compact, black on white, with the right viewBox');
  const svg = qr.svg(base);
  assert(svg.startsWith('<svg ') && svg.endsWith('</svg>'), 'SVG root is present');
  assert(svg.includes(`viewBox="0 0 ${e.size + 8} ${e.size + 8}"`), 'viewBox includes the 4-module quiet zone');
  assert(svg.includes('fill="#fff"') && svg.includes('fill="#000"'), 'SVG is black modules on a white background');
  assert(qr.svg('a'.repeat(271)).length > svg.length, 'SVG grows for denser codes');

  console.log(`\nPASS: ${checks} QR checks passed.`);
}

try {
  main();
} catch (e) {
  console.error(e && e.stack ? e.stack : e);
  process.exitCode = 1;
}
