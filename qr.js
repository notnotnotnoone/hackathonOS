// Dependency-free QR Code generator for share-mode links.
// Byte mode, ECC level L, versions 1-10 (up to ~270 bytes, far beyond a team link).
// Used by server.js to print scannable codes in the terminal and serve SVG codes
// to the owner's Share dialog. Plain Node, no packages.
'use strict';

// Format-info ECC indicator for level L (binary 01).
const ECC_L = 1;

// Per version: [ecc codewords per block, [[block count, total codewords per block], ...]]
// Blocks are listed shortest first, as the QR spec requires for interleaving.
const BLOCKS_L = {
  1: [7, [[1, 26]]],
  2: [10, [[1, 44]]],
  3: [15, [[1, 70]]],
  4: [20, [[1, 100]]],
  5: [26, [[1, 134]]],
  6: [18, [[2, 86]]],
  7: [20, [[2, 98]]],
  8: [24, [[2, 121]]],
  9: [30, [[2, 146]]],
  10: [18, [[2, 86], [2, 87]]],
};

const ALIGN = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

// ---- Galois field (256) arithmetic and Reed-Solomon -------------------------

function gfMul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

const generatorCache = new Map();

/** Generator polynomial for `degree` error-correction codewords, highest degree first. */
function rsGenerator(degree) {
  if (generatorCache.has(degree)) return generatorCache.get(degree);
  let poly = [1];
  let root = 1;
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
    root = gfMul(root, 2);
  }
  generatorCache.set(degree, poly);
  return poly;
}

function rsRemainder(data, gen) {
  const res = data.concat(new Array(gen.length - 1).fill(0));
  for (let i = 0; i < data.length; i++) {
    const factor = res[i];
    if (factor === 0) continue;
    for (let j = 0; j < gen.length; j++) res[i + j] ^= gfMul(gen[j], factor);
  }
  return res.slice(data.length);
}

// ---- Encoding ---------------------------------------------------------------

function dataCodewordCount(version) {
  const [eccLen, groups] = BLOCKS_L[version];
  return groups.reduce((n, [count, total]) => n + count * (total - eccLen), 0);
}

function pickVersion(byteLength) {
  for (let v = 1; v <= 10; v++) {
    const countBits = v <= 9 ? 8 : 16;
    const neededBits = 4 + countBits + byteLength * 8;
    if (neededBits <= dataCodewordCount(v) * 8) return v;
  }
  throw new Error(`QR: text is too long (${byteLength} bytes; max 271)`);
}

function buildCodewords(bytes, version) {
  const [eccLen, groups] = BLOCKS_L[version];
  const totalData = dataCodewordCount(version);
  const bits = [];
  const pushBits = (value, length) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  pushBits(0b0100, 4); // byte mode
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);

  const capacity = totalData * 8;
  for (let i = 0; i < Math.min(4, capacity - bits.length); i++) bits.push(0);
  while (bits.length % 8) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    data.push(b);
  }
  const pads = [0xec, 0x11];
  let pad = 0;
  while (data.length < totalData) data.push(pads[pad++ % 2]);

  const blocks = [];
  let offset = 0;
  for (const [count, total] of groups) {
    const dataLen = total - eccLen;
    for (let i = 0; i < count; i++) {
      const chunk = data.slice(offset, offset + dataLen);
      offset += dataLen;
      blocks.push({ data: chunk, ecc: rsRemainder(chunk, rsGenerator(eccLen)) });
    }
  }

  const codewords = [];
  const maxData = Math.max(...blocks.map((b) => b.data.length));
  for (let i = 0; i < maxData; i++) {
    for (const b of blocks) if (i < b.data.length) codewords.push(b.data[i]);
  }
  for (let i = 0; i < eccLen; i++) {
    for (const b of blocks) codewords.push(b.ecc[i]);
  }
  return codewords;
}

// ---- Matrix construction ----------------------------------------------------

function buildBaseMatrix(version, codewords) {
  const size = 17 + 4 * version;
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (r, c, dark) => {
    modules[r][c] = !!dark;
    fn[r][c] = true;
  };

  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inside && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        set(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    set(6, i, dark);
    set(i, 6, dark);
  }

  const align = ALIGN[version];
  const last = size - 7;
  for (const r of align) {
    for (const c of align) {
      if ((r === 6 && c === 6) || (r === 6 && c === last) || (r === last && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          set(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Reserve the format-info strips and the fixed dark module.
  for (let i = 0; i <= 8; i++) {
    if (i === 6) continue;
    set(8, i, false);
    set(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    set(8, size - 1 - i, false);
    set(size - 1 - i, 8, false);
  }
  set(size - 8, 8, true);

  // Version info (two 3x6 blocks) for version 7 and up.
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      set(a, b, dark);
      set(b, a, dark);
    }
  }

  // Zigzag data placement from the bottom-right corner, skipping column 6.
  const dataBits = [];
  for (const cw of codewords) for (let i = 7; i >= 0; i--) dataBits.push((cw >>> i) & 1);
  let bi = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const y = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        if (fn[y][x]) continue;
        modules[y][x] = bi < dataBits.length ? dataBits[bi++] === 1 : false;
      }
    }
    upward = !upward;
  }

  return { modules, fn, size };
}

function maskHit(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function drawFormat(mod, size, mask) {
  const data = (ECC_L << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;
  const bit = (i) => ((bits >>> i) & 1) === 1;

  // First copy: around the top-left finder.
  for (let i = 0; i <= 5; i++) mod[i][8] = bit(i);
  mod[7][8] = bit(6);
  mod[8][8] = bit(7);
  mod[8][7] = bit(8);
  for (let i = 9; i < 15; i++) mod[8][14 - i] = bit(i);

  // Second copy: split between the top-right and bottom-left corners.
  for (let i = 0; i < 8; i++) mod[8][size - 1 - i] = bit(i);
  for (let i = 8; i < 15; i++) mod[size - 15 + i][8] = bit(i);
  mod[size - 8][8] = true;
}

function applyMask(base, mask) {
  const { modules, fn, size } = base;
  const mod = modules.map((row) => row.slice());
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!fn[r][c] && maskHit(mask, r, c)) mod[r][c] = !mod[r][c];
    }
  }
  drawFormat(mod, size, mask);
  return mod;
}

function penalty(mod) {
  const n = mod.length;
  let score = 0;

  const runs = (get) => {
    let run = 1;
    let prev = get(0);
    for (let i = 1; i < n; i++) {
      const v = get(i);
      if (v === prev) {
        run++;
      } else {
        if (run >= 5) score += run - 2;
        run = 1;
        prev = v;
      }
    }
    if (run >= 5) score += run - 2;
  };

  for (let r = 0; r < n; r++) runs((c) => mod[r][c]);
  for (let c = 0; c < n; c++) runs((r) => mod[r][c]);

  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = mod[r][c];
      if (v === mod[r][c + 1] && v === mod[r + 1][c] && v === mod[r + 1][c + 1]) score += 3;
    }
  }

  const finderLike = (get) => {
    const a = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const b = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    for (let i = 0; i <= n - 11; i++) {
      let matchA = true;
      let matchB = true;
      for (let j = 0; j < 11; j++) {
        const v = get(i + j);
        if (v !== (a[j] === 1)) matchA = false;
        if (v !== (b[j] === 1)) matchB = false;
        if (!matchA && !matchB) break;
      }
      if (matchA) score += 40;
      if (matchB) score += 40;
    }
  };
  for (let r = 0; r < n; r++) finderLike((c) => mod[r][c]);
  for (let c = 0; c < n; c++) finderLike((r) => mod[r][c]);

  // Smallest k >= 0 such that (45 - 5k)% <= dark share <= (55 + 5k)%.
  let dark = 0;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (mod[r][c]) dark++;
  const total = n * n;
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
  score += k * 10;
  return score;
}

/** Encode text and return { version, size, mask, modules }. */
function encode(text) {
  const bytes = Buffer.from(String(text), 'utf8');
  const version = pickVersion(bytes.length);
  const codewords = buildCodewords(bytes, version);
  const base = buildBaseMatrix(version, codewords);
  let best = null;
  for (let mask = 0; mask < 8; mask++) {
    const mod = applyMask(base, mask);
    const score = penalty(mod);
    if (!best || score < best.score) best = { mask, score, modules: mod };
  }
  return { version, size: best.modules.length, mask: best.mask, modules: best.modules };
}

/**
 * Terminal rendering with a 4-module quiet zone and two rows per text line.
 * `ansi: true` paints guaranteed black-on-white modules (for live terminals);
 * plain mode uses Unicode half-blocks so logs and tests stay text-only.
 */
function terminal(text, options = {}) {
  const { ansi = false, margin = 4 } = options;
  const { modules } = encode(text);
  const n = modules.length;
  const width = n + margin * 2;
  const dark = (r, c) => r >= 0 && r < n && c >= 0 && c < n && modules[r][c];
  const lines = [];
  for (let y = 0; y < width; y += 2) {
    let line = '';
    for (let x = 0; x < width; x++) {
      const top = dark(y - margin, x - margin);
      const bottom = dark(y + 1 - margin, x - margin);
      if (ansi) {
        line += `\x1b[${top ? 30 : 37};${bottom ? 40 : 47}m\u2580`;
      } else {
        line += top && bottom ? '\u2588' : top ? '\u2580' : bottom ? '\u2584' : ' ';
      }
    }
    lines.push(ansi ? line + '\x1b[0m' : line);
  }
  return lines.join('\n');
}

/** Compact black-on-white SVG for the Share dialog. */
function svg(text, options = {}) {
  const { margin = 4 } = options;
  const { modules } = encode(text);
  const n = modules.length;
  const dim = n + margin * 2;
  let path = '';
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!modules[r][c]) {
        c++;
        continue;
      }
      const start = c;
      while (c < n && modules[r][c]) c++;
      path += `M${start + margin} ${r + margin}h${c - start}v1h-${c - start}z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

module.exports = { encode, terminal, svg };
