// @ts-nocheck (straight port of the JS module; behaviour unchanged)
// One requestAnimationFrame loop for the whole app, with adaptive quality.
const fns = new Set();
let raf = 0;
let last = 0;
let q = 1;
let acc = 0;      // seconds since the last quality decision
let frames = 0;
let warm = 1;     // ignore the first second (page load jank)

function tick(now) {
  raf = requestAnimationFrame(tick);
  let dt = (now - last) / 1000;
  last = now;
  if (dt <= 0) return;
  if (dt > 0.25) { acc = 0; frames = 0; dt = 1 / 60; } // tab was hidden: don't judge it
  const t = now / 1000;

  acc += dt; frames++;
  if (warm > 0) { warm -= dt; acc = 0; frames = 0; }
  else if (acc >= 0.5) {
    const fps = frames / acc;
    if (fps < 50) q = Math.max(0.5, q - 0.1);
    else if (fps > 57) q = Math.min(1, q + 0.02);
    acc = 0; frames = 0;
  }

  dt = Math.min(dt, 0.1);
  for (const fn of [...fns]) {
    try { fn(dt, t); } catch (e) { console.error('[loop]', e); }
  }
  if (!fns.size) { cancelAnimationFrame(raf); raf = 0; }
}

export function onFrame(fn) {
  fns.add(fn);
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  return () => fns.delete(fn);
}

export function quality() { return q; }
