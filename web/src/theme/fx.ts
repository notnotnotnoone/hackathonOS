// @ts-nocheck (straight port of the JS module; behaviour unchanged)
import { onFrame, quality } from './loop';
import { token } from './token';

const GLYPHS = '!<>-_\\/[]{}=+*^?#';
const $ = (id) => document.getElementById(id);
const SPEC = ['--spec-1', '--spec-2', '--spec-3', '--spec-4', '--spec-5', '--spec-6', '--spec-7', '--spec-8'];
const rnd = (a, b) => a + Math.random() * (b - a);

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- shake + rgb split: transforms and filters on #app ----------
function shake(power = 1) {
  const app = $('app');
  if (!app || !app.animate || still()) return;
  const p = Math.min(1, Math.max(0, power));
  const amp = 4 + p * 22;
  const n = 10;
  const frames = [];
  for (let i = 0; i < n; i++) {
    const k = 1 - i / n;
    frames.push({ transform: `translate(${rnd(-amp, amp) * k}px, ${rnd(-amp, amp) * k}px) rotate(${rnd(-1, 1) * p * k}deg)` });
  }
  frames.push({ transform: 'none' });
  app.animate(frames, { duration: 180 + p * 380, easing: 'linear' });
}

// RGB split: a real chromatic aberration. #app is cloned three times; each clone is multiplied down to one
// channel (pure red / green / blue) and the three are screened back together over black. Aligned, that rebuilds
// the exact picture; offset, red and blue drift apart and the gaps fringe cyan / red /
// yellow like a cheap lens. Pure CSS blending (mix-blend-mode multiply + screen), which iOS Safari renders fine.
// Raw RGB lives here on purpose: it is a Tier 3 payoff and exempt from the palette.
const CHANNELS = [['rgb(255,0,0)', 1], ['rgb(0,255,0)', 0], ['rgb(0,0,255)', -1]];
let split = null;

function rgbSplit(ms = 300) {
  const app = $('app');
  if (!app || !app.animate || still()) return Promise.resolve();
  if (split) split.end();

  const srcAll = app.querySelectorAll('*');
  const srcCanvas = app.querySelectorAll('canvas');
  const bs = getComputedStyle(document.body);
  const layer = document.createElement('div');
  layer.className = 'fx-split';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.background = 'rgb(0,0,0)';

  const n = Math.max(5, Math.round(ms / 34));
  const amp = 16;
  const offs = []; // shared jitter so the channels tear apart symmetrically
  for (let i = 0; i < n; i++) {
    const k = Math.pow(1 - i / n, 1.4);
    offs.push([amp * k * rnd(0.55, 1), amp * k * rnd(-0.3, 0.3)]);
  }

  const chans = [];
  const pairs = [];
  for (const [colour, dir] of CHANNELS) {
    const ch = document.createElement('div');
    ch.className = 'fx-split-ch';
    ch.style.backgroundColor = 'var(--paper)'; // target colour, not a mid-transition snapshot
    ch.style.backgroundImage = bs.backgroundImage;
    ch.style.backgroundSize = bs.backgroundSize;
    ch.style.backgroundPosition = bs.backgroundPosition;
    const root = app.cloneNode(true);
    root.removeAttribute('id');
    root.className = 'fx-split-root';
    root.setAttribute('inert', '');
    const tint = document.createElement('div');
    tint.className = 'fx-split-tint';
    tint.style.background = colour;
    ch.append(root, tint);
    layer.appendChild(ch);
    chans.push([ch, dir]);
    root.querySelectorAll('canvas').forEach((c, i) => { if (srcCanvas[i]) pairs.push([srcCanvas[i], c]); });
  }
  app.appendChild(layer);
  // clones forget scroll positions: copy them across so the split lines up with what is on screen
  for (const [ch] of chans) {
    const dst = ch.firstChild.querySelectorAll('*');
    for (let i = 0; i < srcAll.length && i < dst.length; i++) {
      const s = srcAll[i];
      if (s.scrollTop || s.scrollLeft) { dst[i].scrollTop = s.scrollTop; dst[i].scrollLeft = s.scrollLeft; }
    }
  }

  // keep canvases (grid, sparks) live inside the clones
  const sync = () => {
    for (const [s, d] of pairs) {
      try {
        if (d.width !== s.width || d.height !== s.height) { d.width = s.width; d.height = s.height; }
        const c = d.getContext('2d');
        if (!c) continue;
        c.clearRect(0, 0, d.width, d.height);
        if (s.width && s.height) c.drawImage(s, 0, 0);
      } catch (e) { /* tainted or lost canvas: leave it blank */ }
    }
  };
  sync();
  const offSync = pairs.length ? onFrame(sync) : null;

  const anims = chans.map(([ch, dir]) => {
    const frames = offs.map(([x, y]) => ({
      transform: `translate3d(${(x * dir).toFixed(1)}px, ${(y * dir).toFixed(1)}px, 0)`,
      easing: 'steps(1, end)',
    }));
    frames.push({ transform: 'translate3d(0, 0, 0)' });
    return ch.animate(frames, { duration: ms, easing: 'linear', fill: 'forwards' });
  });

  let done = false;
  const me = {
    end() {
      if (done) return; done = true;
      if (offSync) offSync();
      anims.forEach((a) => a.cancel());
      layer.remove();
      if (split === me) split = null;
    },
  };
  split = me;
  return anims[0].finished.catch(() => {}).then(() => me.end());
}

function flash() {
  if (still()) return;
  const el = document.createElement('div');
  el.className = 'fx-flash';
  document.body.appendChild(el);
  const done = () => el.remove();
  if (!el.animate) { done(); return; }
  el.animate([{ opacity: 0.9 }, { opacity: 0.35, offset: 0.25 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' })
    .finished.then(done, done);
}

// ---------- sparks: one canvas on #fx, drawn only while particles exist ----------
const parts = [];
let ctx2d = null;
let off = null;
let W = 0, H = 0, DPR = 1;

function sizeCanvas() {
  const c = $('fx');
  if (!c) return false;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  const w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * DPR) || c.height !== Math.round(h * DPR)) {
    c.width = Math.round(w * DPR); c.height = Math.round(h * DPR);
  }
  W = w; H = h;
  ctx2d = c.getContext('2d');
  return true;
}

function sparkStep(dt) {
  if (!ctx2d && !sizeCanvas()) { parts.length = 0; return; }
  ctx2d.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx2d.clearRect(0, 0, W, H);
  const spec = SPEC.map(token);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) { parts.splice(i, 1); continue; }
    p.vy += 900 * dt;
    p.vx *= 1 - 2.2 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const a = Math.min(1, p.life / p.max * 1.6);
    ctx2d.globalAlpha = a;
    ctx2d.fillStyle = p.tint ? token(p.tint) : spec[p.c];
    const s = p.size;
    ctx2d.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s); // square dots: lit pixels
  }
  ctx2d.globalAlpha = 1;
  if (!parts.length) { ctx2d.clearRect(0, 0, W, H); off(); off = null; }
}

function sparks(x, y, n = 12, tint = null) {
  if (still() || !sizeCanvas()) return;
  const count = Math.max(1, Math.round(n * quality()));
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const sp = rnd(120, 420) * (0.5 + Math.min(n, 120) / 120);
    const max = rnd(0.35, 0.8);
    parts.push({
      x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 120,
      life: max, max, size: Math.random() < 0.3 ? 4 : 3, c: (Math.random() * 8) | 0, tint,
    });
  }
  if (parts.length > 600) parts.splice(0, parts.length - 600);
  if (!off) off = onFrame(sparkStep);
}
window.addEventListener('resize', () => { ctx2d = null; });

// ---------- glitch: hardware signal corruption on one element ----------
// Six stepped frames (~200ms), no easing: thin horizontal bands of the element tear sideways, the text splits
// into two channels for a frame or two, a scanline/dropout frame flickers, then it snaps clean. The bands are
// light clones placed exactly over the element; the element itself is clipped so the torn bands leave holes.
const STEP = 34; // one frame at ~30fps reads as a hard signal drop, not an animation

function bandSet(count, minH, maxH) {
  const out = [];
  for (let tries = 0; out.length < count && tries < 20; tries++) {
    const h = rnd(minH, maxH), top = rnd(0, 100 - h);
    if (out.some((b) => top < b.top + b.h + 2 && b.top < top + h + 2)) continue;
    out.push({ top, h });
  }
  return out.sort((a, b) => a.top - b.top);
}

function glitchScript(lo) {
  const sgn = () => (Math.random() < 0.5 ? -1 : 1);
  const tear = (count, minH, maxH, a, b) => bandSet(count, minH, maxH).map((x) => ({ ...x, dx: sgn() * rnd(a, b) }));
  return [
    { bands: tear(lo ? 1 : 2, 5, 16, 8, 18), jx: 0, split: 0, scan: false },
    { bands: tear(lo ? 2 : 3, 3, 12, 12, 30), jx: sgn() * 2, split: 3, scan: true },
    { bands: [], jx: sgn() * 3, split: 5, scan: false },
    { bands: tear(1, 2, 6, 20, 38), jx: 0, split: 0, scan: true },
    { bands: tear(1, 6, 20, 3, 6), jx: 0, split: 1.5, scan: false },
    { bands: [], jx: 0, split: 0, scan: false },
  ];
}

// clip-path that keeps the element minus the given bands (degenerate edges down the left side)
function holes(bands) {
  if (!bands.length) return 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)';
  const p = ['0% 0%', '100% 0%'];
  for (const b of bands) {
    const t = b.top.toFixed(2), u = (b.top + b.h).toFixed(2);
    p.push(`100% ${t}%`, `0% ${t}%`, `0% ${u}%`, `100% ${u}%`);
  }
  p.push('100% 100%', '0% 100%');
  return `polygon(${p.join(', ')})`;
}

function overlayOn(el, node) {
  node.setAttribute('aria-hidden', 'true');
  node.setAttribute('inert', '');
  const s = node.style;
  s.position = 'absolute'; s.margin = '0'; s.boxSizing = 'border-box'; s.pointerEvents = 'none';
  s.width = el.offsetWidth + 'px'; s.height = el.offsetHeight + 'px';
  s.left = el.offsetLeft + 'px'; s.top = el.offsetTop + 'px';
  s.zIndex = '2147483000';
  el.after(node);
  // correct for any containing block that is not offsetParent (transforms, tables)
  const a = el.getBoundingClientRect(), b = node.getBoundingClientRect();
  if (Math.abs(a.left - b.left) > 0.5) s.left = el.offsetLeft + a.left - b.left + 'px';
  if (Math.abs(a.top - b.top) > 0.5) s.top = el.offsetTop + a.top - b.top + 'px';
  return node;
}

function glitch(el) {
  if (still() || !el || !el.animate || !el.parentNode || !el.offsetWidth || !el.offsetHeight) return Promise.resolve();
  if (el._glitchOff) el._glitchOff(); // newest call wins
  const script = glitchScript(quality() < 0.75);
  const dur = STEP * script.length;
  const ia = (Math.random() * 8) | 0;
  const ca = token(SPEC[ia]), cb = token(SPEC[(ia + 3 + ((Math.random() * 3) | 0)) % 8]);
  const shadow = (d) => (d ? `${d}px 0 0 ${ca}, ${-d}px 0 0 ${cb}` : 'none');
  const timing = { duration: dur, easing: 'linear' };
  const at = (frames) => frames.map((f, i) => ({ ...f, offset: i / script.length, easing: 'steps(1, end)' }));

  // the element: holes where bands tore away, a hair of jitter, channel split on its text
  const anims = [el.animate([...at(script.map((f) => ({
    clipPath: holes(f.bands), transform: `translateX(${f.jx}px)`, textShadow: shadow(f.split),
  }))), { clipPath: holes([]), transform: 'translateX(0px)', textShadow: 'none', offset: 1 }], timing)];

  // the torn bands: one clone per slot, hidden in frames that do not use it
  const extra = [];
  const slots = Math.max(...script.map((f) => f.bands.length));
  const radius = getComputedStyle(el).borderRadius;
  for (let k = 0; k < slots; k++) {
    // ids stay so #id styles still match; the clones sit after the original, so getElementById finds the real one
    const c = overlayOn(el, el.cloneNode(true));
    extra.push(c);
    anims.push(c.animate([...at(script.map((f) => {
      const b = f.bands[k];
      return b
        ? { clipPath: `inset(${b.top.toFixed(2)}% 0% ${(100 - b.top - b.h).toFixed(2)}% 0%)`, transform: `translateX(${b.dx.toFixed(1)}px)`, textShadow: shadow(f.split || 2) }
        : { clipPath: 'inset(0% 0% 100% 0%)', transform: 'translateX(0px)', textShadow: 'none' };
    })), { clipPath: 'inset(0% 0% 100% 0%)', transform: 'translateX(0px)', textShadow: 'none', offset: 1 }], timing));
  }

  // scanlines + one dropout bar, inverted against whatever is underneath so it reads on paper
  const scan = overlayOn(el, document.createElement('div'));
  scan.className = 'fx-scan';
  scan.style.borderRadius = radius;
  const bar = document.createElement('i');
  scan.appendChild(bar);
  extra.push(scan);
  anims.push(scan.animate([...at(script.map((f) => ({ opacity: f.scan ? 0.4 : 0, backgroundPosition: `0 ${(Math.random() * 3) | 0}px` }))),
    { opacity: 0, backgroundPosition: '0 0', offset: 1 }], timing));
  anims.push(bar.animate([...at(script.map(() => ({ transform: `translateY(${rnd(0, el.offsetHeight - 3).toFixed(0)}px) scaleX(${rnd(0.3, 1).toFixed(2)})` }))),
    { transform: 'translateY(0px) scaleX(0)', offset: 1 }], timing));

  return new Promise((resolve) => {
    let over = false;
    const finish = () => {
      if (over) return; over = true;
      anims.forEach((a) => a.cancel());
      extra.forEach((n) => n.remove());
      if (el._glitchOff === finish) el._glitchOff = null;
      resolve();
    };
    el._glitchOff = finish;
    anims[0].finished.then(finish, finish);
  });
}

// ---------- scramble: ASCII noise resolving into text, left to right ----------
function scramble(el, text, ms = 700) {
  if (!el || still()) return Promise.resolve();
  if (el._scrambleOff) el._scrambleOff(); // newest call wins
  el.classList.add('fx-scramble');
  const chars = [...text];
  const total = Math.max(1, ms / 1000);
  let t0 = null;
  let last = 0;
  return new Promise((resolve) => {
    const finish = (final) => {
      if (el._scrambleOff === stop) el._scrambleOff = null;
      if (final) el.textContent = text;
      resolve();
    };
    const stop = onFrame((dt, t) => {
      if (t0 === null) t0 = t;
      if (t - last < 0.04) return; // ~25 fps churn reads as noise, and it is cheap
      last = t;
      const k = (t - t0) / total;
      if (k >= 1) { stop(); finish(true); return; }
      const locked = Math.floor(k * chars.length);
      let out = '';
      for (let i = 0; i < chars.length; i++) {
        out += i < locked || chars[i] === ' ' ? chars[i] : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
    });
    el._scrambleOff = () => { stop(); finish(false); };
  });
}

export const fx = { shake, flash, rgbSplit, sparks, glitch, scramble };
