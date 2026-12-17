// @ts-nocheck (straight port of the JS module; behaviour unchanged)
// The one AudioContext. Every sound is a silent no-op until unlock() has run (Review Focus #2).
// Sounds are real recorded CC0 samples (sounds/, see sounds/LICENSE.txt) decoded into this context and played
// through master gain -> compressor with a little random pitch/gain so repeats never sound robotic.
// note() (warm pluck), charge() (turbine) and the sub-bass under boom() are synthesized live.

let ctx = null;
let master = null;
let synthOn = true;
let loading = false;

const PENTA = [0, 2, 4, 7, 9]; // major pentatonic, scale-locked so any drag sounds good
const FILES = ['click', 'tick', 'whoosh', 'boom', 'shred', 'printer', 'thud', 'chime', 'micon'];
const buffers = new Map();
let noiseBuf = null;

function ready() { return ctx && ctx.state === 'running' && !audio.muted; }
function safe(fn) { return (...a) => { if (!ready()) return undefined; try { return fn(...a); } catch (e) { return undefined; } }; }
const rnd = (a, b) => a + Math.random() * (b - a);

function decode(data) {
  return new Promise((res, rej) => {
    const p = ctx.decodeAudioData(data, res, rej); // callback form for older Safari
    if (p && p.then) p.then(res, rej);
  });
}
// fetch + decode every sample once, after unlock; a failed file just stays silent
function preload() {
  if (loading || !ctx) return;
  loading = true;
  FILES.forEach((name) => {
    try {
      fetch('/sounds/' + name + '.mp3')
        .then((r) => r.arrayBuffer())
        .then(decode)
        .then((b) => { buffers.set(name, b); })
        .catch(() => {});
    } catch (e) { /* no fetch: stays silent */ }
  });
}

function noise() {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function play(buffer, gain = 1, { rate = 1, pan = 0, dest = null, when = 0, loop = false } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = loop;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = gain;
  let out = dest || master;
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.min(1, Math.max(-1, pan));
    p.connect(out);
    out = p;
  }
  src.connect(g).connect(out);
  src.start(when || ctx.currentTime);
  return { src, g };
}

// play a loaded sample with +-3% pitch and a little gain variation
function sample(name, gain, extra = {}) {
  const b = buffers.get(name);
  if (!b) return null;
  return play(b, gain * rnd(0.88, 1), { rate: rnd(0.97, 1.03), ...extra });
}

export const audio = {
  muted: false,
  unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
        master = ctx.createGain();
        master.gain.value = 0.8;
        master.connect(comp).connect(ctx.destination);
      }
      if (ctx.state !== 'running') ctx.resume();
      // iOS wants a real sound started inside the gesture
      const b = ctx.createBuffer(1, 1, 22050);
      const s = ctx.createBufferSource();
      s.buffer = b; s.connect(ctx.destination); s.start(0);
      preload();
    } catch (e) { /* audio unavailable: everything stays visual */ }
  },
  setSynth(on) { synthOn = !!on; },
  get ready() { return ready(); },

  // warm scale-locked pluck: sine + soft triangle through a light lowpass, gentle envelope.
  // pitch rises toward the top (y01 = 0), pan from x
  note: safe((x01 = 0.5, y01 = 0.5) => {
    if (!synthOn) return;
    const steps = Math.floor((1 - Math.min(1, Math.max(0, y01))) * 14.99); // 3 octaves
    const semis = PENTA[steps % 5] + 12 * Math.floor(steps / 5);
    const f = 220 * Math.pow(2, semis / 12);
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(0.3, t + 0.012);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.5;
    lp.frequency.setValueAtTime(Math.min(5000, f * 7), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(600, f * 1.6), t + 0.5);
    lp.connect(out);
    let node = out;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = (Math.min(1, Math.max(0, x01)) * 2 - 1) * 0.8;
      p.connect(master);
      node = p;
    } else node.connect(master);
    if (node !== out) out.connect(node);
    [['sine', 1, 1], ['triangle', 1, 0.35], ['sine', 2, 0.08]].forEach(([type, mult, g]) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = type; o.frequency.value = f * mult; o.detune.value = rnd(-4, 4);
      og.gain.value = g;
      o.connect(og).connect(lp);
      o.start(t); o.stop(t + 1.2);
    });
  }),

  click: safe(() => { sample('click', 0.7); }),

  tick: safe(() => { sample('tick', 0.5); }),

  whoosh: safe(() => { sample('whoosh', 0.8); }),

  // rising turbine: detuned saws + a sub through a resonant lowpass that opens, a vibrato that speeds up,
  // and an air bed through a rising highpass. stop() lets it finish softly, cancel() spools it down.
  charge: safe(() => {
    const t = ctx.currentTime;
    const RISE = 1.6;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.26, t + 0.3);
    out.connect(master);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 4;
    lp.frequency.setValueAtTime(180, t);
    lp.frequency.exponentialRampToValueAtTime(2600, t + RISE);
    lp.connect(out);

    const oscs = [];
    const mk = (type, f0, f1, gain, detune = 0) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type; o.detune.value = detune;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + RISE);
      g.gain.value = gain;
      o.connect(g).connect(lp);
      o.start(t); o.stop(t + 6); // hard ceiling so a lost handle never drones forever
      oscs.push(o);
      return o;
    };
    mk('sawtooth', 55, 380, 0.45, -14);
    mk('sawtooth', 55, 380, 0.45, 14);
    mk('sine', 32, 130, 0.9);

    // vibrato that speeds up as it spins
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.setValueAtTime(4, t);
    lfo.frequency.exponentialRampToValueAtTime(18, t + RISE);
    depth.gain.value = 22; // cents
    lfo.connect(depth);
    oscs.forEach((o) => depth.connect(o.detune));
    lfo.start(t); lfo.stop(t + 6);
    oscs.push(lfo);

    // turbine air: band of noise that rises and opens up
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(400, t);
    bp.frequency.exponentialRampToValueAtTime(5000, t + RISE);
    bp.connect(out);
    const air = play(noise(), 0.35, { dest: bp, loop: true });
    air.src.stop(t + 6);
    oscs.push(air.src);

    let done = false;
    const end = (fade) => {
      const n = ctx.currentTime;
      out.gain.cancelScheduledValues(n);
      out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), n);
      out.gain.exponentialRampToValueAtTime(0.0001, n + fade);
      oscs.forEach((o) => { try { o.stop(n + fade + 0.02); } catch (e) { /* already stopped */ } });
      return n;
    };
    return {
      stop() {
        if (done || !ready()) return; done = true;
        end(0.08);
      },
      cancel() {
        if (done || !ready()) return; done = true;
        const n = ctx.currentTime;
        for (const o of oscs.slice(0, 3)) {
          const fr = o.frequency.value;
          o.frequency.cancelScheduledValues(n);
          o.frequency.setValueAtTime(fr, n);
          o.frequency.exponentialRampToValueAtTime(Math.max(20, fr * 0.12), n + 0.35);
        }
        lp.frequency.cancelScheduledValues(n);
        lp.frequency.setValueAtTime(lp.frequency.value, n);
        lp.frequency.exponentialRampToValueAtTime(200, n + 0.35);
        end(0.35);
      },
    };
  }),

  // recorded explosion plus a short synthesized sub-bass drop for weight
  boom: safe(() => {
    sample('boom', 1.0);
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 0.7);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.7, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + 1);
  }),

  shred: safe(() => { sample('shred', 0.7); }),

  // thermal printer chatter for ms milliseconds: the recorded loop, gated by a gain envelope
  printer: safe((ms = 800) => {
    const b = buffers.get('printer');
    if (!b) return;
    const t = ctx.currentTime;
    const dur = Math.max(0.05, ms / 1000);
    const p = play(b, 0.0001, { loop: true, rate: rnd(0.97, 1.03) });
    p.g.gain.setValueAtTime(0.0001, t);
    p.g.gain.exponentialRampToValueAtTime(0.4, t + 0.01);
    p.g.gain.setValueAtTime(0.4, t + Math.max(0.011, dur - 0.03));
    p.g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    p.src.stop(t + dur + 0.02);
  }),

  thud: safe(() => { sample('thud', 0.9); }),

  chime: safe(() => { sample('chime', 0.5); }),
  micOn: safe(() => { sample('micon', 0.7); }),

  // Progressive mechanical hydraulic step click (0 = light snap, 1 = firm clunk, 2 = heavy pressurized squish)
  pressClick: safe((level = 0) => {
    const t = ctx.currentTime;
    sample('click', 0.65);
    if (level <= 0) {
      sample('tick', 0.45);
      return;
    }
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(level >= 2 ? 125 : 155, t);
    o.frequency.exponentialRampToValueAtTime(level >= 2 ? 36 : 54, t + (level >= 2 ? 0.22 : 0.14));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level >= 2 ? 0.55 : 0.32, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (level >= 2 ? 0.26 : 0.16));
    o.connect(g).connect(master);
    o.start(t); o.stop(t + 0.28);

    if (level >= 2) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.16, t + 0.04);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      bp.connect(ng).connect(master);
      const air = play(noise(), 0.7, { dest: bp });
      air.src.stop(t + 0.26);
    }
  }),

  // Deep hydraulic motor strain + metallic grinding ("mmm-grr-mmm-grr...") building pressure before the final slam
  pressStrain: safe((ms = 950) => {
    const t = ctx.currentTime;
    const dur = Math.max(0.25, ms / 1000);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(0.36, t + 0.12);
    out.gain.setValueAtTime(0.36, t + dur);
    out.connect(master);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 3.2;
    lp.frequency.setValueAtTime(140, t);
    lp.frequency.exponentialRampToValueAtTime(420, t + dur);
    lp.connect(out);

    const oscs = [];
    const addOsc = (type, f0, f1, gain) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.linearRampToValueAtTime(f1, t + dur);
      g.gain.value = gain;
      o.connect(g).connect(lp);
      o.start(t); o.stop(t + dur + 1.5);
      oscs.push(o);
      return o;
    };
    const sub = addOsc('sine', 42, 68, 0.9);
    const hum = addOsc('sawtooth', 62, 108, 0.36);

    const grindBp1 = ctx.createBiquadFilter();
    grindBp1.type = 'bandpass'; grindBp1.Q.value = 5.5;
    grindBp1.frequency.setValueAtTime(340, t);
    grindBp1.frequency.linearRampToValueAtTime(860, t + dur);
    const grindBp2 = ctx.createBiquadFilter();
    grindBp2.type = 'bandpass'; grindBp2.Q.value = 3.2;
    grindBp2.frequency.setValueAtTime(1250, t);
    grindBp2.frequency.linearRampToValueAtTime(620, t + dur);
    const grindG = ctx.createGain();
    grindG.gain.setValueAtTime(0.0001, t);
    grindG.gain.linearRampToValueAtTime(0.32, t + 0.14);
    grindG.gain.setValueAtTime(0.38, t + dur);
    grindBp1.connect(grindG).connect(out);
    grindBp2.connect(grindG);
    const grit1 = play(noise(), 0.75, { dest: grindBp1, loop: true });
    const grit2 = play(noise(), 0.45, { dest: grindBp2, loop: true });
    grit1.src.stop(t + dur + 1.5);
    grit2.src.stop(t + dur + 1.5);
    oscs.push(grit1.src, grit2.src);

    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.setValueAtTime(6.5, t);
    lfo.frequency.linearRampToValueAtTime(14, t + dur);
    lfoG.gain.value = 0.16;
    lfo.connect(lfoG).connect(out.gain);
    lfo.start(t); lfo.stop(t + dur + 1.5);
    oscs.push(lfo);

    void sub; void hum;
    let done = false;
    const stopNow = (fade = 0.06) => {
      if (done || !ready()) return;
      done = true;
      const n = ctx.currentTime;
      out.gain.cancelScheduledValues(n);
      out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), n);
      out.gain.exponentialRampToValueAtTime(0.0001, n + fade);
      oscs.forEach((o) => { try { o.stop(n + fade + 0.02); } catch (e) {} });
    };
    return { stop: () => stopNow(0.05), cancel: () => stopNow(0.14) };
  }),

  // Massive hydraulic SLAM + crystal-clear metallic "PING!"
  pressSlamPing: safe(() => {
    const t = ctx.currentTime;
    sample('thud', 1.0);

    const slam = ctx.createOscillator();
    const slamG = ctx.createGain();
    slam.type = 'sine';
    slam.frequency.setValueAtTime(110, t);
    slam.frequency.exponentialRampToValueAtTime(24, t + 0.34);
    slamG.gain.setValueAtTime(0.0001, t);
    slamG.gain.linearRampToValueAtTime(0.85, t + 0.008);
    slamG.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    slam.connect(slamG).connect(master);
    slam.start(t); slam.stop(t + 0.45);

    const pt = t + 0.055;
    sample('chime', 0.45, { when: pt });
    [
      [1318.5, 0.32, 0.95],
      [2637.0, 0.14, 0.55],
      [3951.1, 0.06, 0.32],
    ].forEach(([freq, amp, decay]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, pt);
      g.gain.linearRampToValueAtTime(amp, pt + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, pt + decay);
      o.connect(g).connect(master);
      o.start(pt); o.stop(pt + decay + 0.03);
    });
  }),

  // Smooth conveyor belt whirr + pneumatic release as ingot slides off
  conveyorEject: safe(() => {
    const t = ctx.currentTime;
    sample('whoosh', 0.65);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(320, t);
    bp.frequency.exponentialRampToValueAtTime(740, t + 0.45);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    bp.connect(g).connect(master);
    const belt = play(noise(), 0.6, { dest: bp });
    belt.src.stop(t + 0.58);
  }),

  // Habit charge detent: heavy, slow mechanical spring/coil wind-up with accelerating ratchet ticks
  detentCharge: safe((ms = 1050) => {
    const t = ctx.currentTime;
    const dur = Math.max(0.25, ms / 1000);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(0.24, t + 0.08);
    out.gain.linearRampToValueAtTime(0.32, t + dur);
    out.connect(master);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 4.2;
    lp.frequency.setValueAtTime(220, t);
    lp.frequency.exponentialRampToValueAtTime(2800, t + dur);
    lp.connect(out);

    const oscs = [];
    // Heavy low coil tension body
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(48, t);
    sub.frequency.exponentialRampToValueAtTime(125, t + dur);
    subG.gain.value = 0.65;
    sub.connect(subG).connect(out);
    sub.start(t); sub.stop(t + dur + 0.5);
    oscs.push(sub);

    // Detuned saw/triangle wind-up pair
    [
      ['sawtooth', 95, 360, 0.32, -8],
      ['triangle', 142, 540, 0.42, 7],
      ['sine', 284, 1080, 0.22, 0],
    ].forEach(([type, f0, f1, amp, det]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.detune.value = det;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.value = amp;
      o.connect(g).connect(lp);
      o.start(t); o.stop(t + dur + 0.5);
      oscs.push(o);
    });

    // Accelerating mechanical ratchet ticks scheduled along the wind-up curve
    const tickTimers = [];
    let elapsed = 0.05;
    let idx = 0;
    while (elapsed < dur - 0.04) {
      const frac = elapsed / dur;
      const delayMs = elapsed * 1000;
      const pitch = 0.82 + frac * 0.52;
      const gain = 0.18 + frac * 0.28;
      const tid = window.setTimeout(() => {
        if (!done && ready()) sample('tick', gain, { rate: pitch });
      }, delayMs);
      tickTimers.push(tid);
      // Interval tightens from 115ms down to 38ms as tension builds
      elapsed += Math.max(0.038, 0.115 * Math.pow(1 - frac * 0.72, 1.3));
      if (++idx > 30) break;
    }

    let done = false;
    const clearTicks = () => {
      tickTimers.forEach((id) => window.clearTimeout(id));
      tickTimers.length = 0;
    };
    const end = (fade) => {
      if (done || !ready()) return;
      done = true;
      clearTicks();
      const n = ctx.currentTime;
      out.gain.cancelScheduledValues(n);
      out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), n);
      out.gain.exponentialRampToValueAtTime(0.0001, n + fade);
      oscs.forEach((o) => { try { o.stop(n + fade + 0.02); } catch (e) {} });
    };
    return {
      stop: () => end(0.025),
      cancel: () => {
        if (done || !ready()) return;
        clearTicks();
        const n = ctx.currentTime;
        oscs.forEach((o) => {
          try {
            const fr = o.frequency.value;
            o.frequency.cancelScheduledValues(n);
            o.frequency.setValueAtTime(fr, n);
            o.frequency.exponentialRampToValueAtTime(Math.max(36, fr * 0.38), n + 0.22);
          } catch (e) {}
        });
        end(0.22);
      },
    };
  }),

  // Habit charge detent: heavy vault thud + crisp metallic latch + resonant harmonic chord
  detentSnap: safe(() => {
    const t = ctx.currentTime;
    sample('thud', 0.85, { rate: 0.94 });
    sample('click', 0.95, { rate: 1.04 });

    // Weighted sub-bass vault drop
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(108, t);
    sub.frequency.exponentialRampToValueAtTime(28, t + 0.28);
    subG.gain.setValueAtTime(0.0001, t);
    subG.gain.linearRampToValueAtTime(0.72, t + 0.006);
    subG.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    sub.connect(subG).connect(master);
    sub.start(t); sub.stop(t + 0.38);

    // Crisp mechanical detent latch body
    const snap = ctx.createOscillator();
    const snapG = ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(520, t);
    snap.frequency.exponentialRampToValueAtTime(125, t + 0.055);
    snapG.gain.setValueAtTime(0.0001, t);
    snapG.gain.linearRampToValueAtTime(0.42, t + 0.004);
    snapG.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    snap.connect(snapG).connect(master);
    snap.start(t); snap.stop(t + 0.08);

    // Triumphant resonant bell triad (A5 + C#6 + E6)
    const ct = t + 0.032;
    sample('chime', 0.42, { when: ct, rate: 1.02 });
    [
      [880.0, 0.22, 0.72],
      [1108.7, 0.14, 0.62],
      [1318.5, 0.16, 0.56],
      [1760.0, 0.07, 0.38],
    ].forEach(([freq, amp, decay]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, ct);
      g.gain.linearRampToValueAtTime(amp, ct + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, ct + decay);
      o.connect(g).connect(master);
      o.start(ct); o.stop(ct + decay + 0.03);
    });
  }),

  // BringFace: magnetic tractor-beam yank + crisp clack
  magYank: safe(() => {
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(760, t + 0.13);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + 0.18);
    sample('click', 0.75, { when: t + 0.11, rate: 1.15 });
  }),

  // QuestFace: dry metallic cam rattle when locked column refuses to budge
  camRattle: safe(() => {
    const t = ctx.currentTime;
    [0, 0.055, 0.11].forEach((dt, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(175 - i * 18, t + dt);
      o.frequency.exponentialRampToValueAtTime(92, t + dt + 0.035);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 3;
      g.gain.setValueAtTime(0.0001, t + dt);
      g.gain.linearRampToValueAtTime(0.18, t + dt + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.04);
      o.connect(bp).connect(g).connect(master);
      o.start(t + dt); o.stop(t + dt + 0.045);
    });
  }),

  // QuestFace: heavy CNC cam lock-in clunk (+ optional full-rail bolt throw)
  camLock: safe((bolted = false) => {
    const t = ctx.currentTime;
    sample('click', 0.9, { rate: 0.92 });
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(340, t);
    o.frequency.exponentialRampToValueAtTime(72, t + 0.09);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.42, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + 0.14);
    if (bolted) {
      const bt = t + 0.09;
      sample('thud', 0.8, { when: bt, rate: 1.05 });
      sample('chime', 0.45, { when: bt + 0.03 });
    }
  }),

  // DrillFace: violent motorized paper-jam bind & shudder
  jamGrind: safe(() => {
    const t = ctx.currentTime;
    sample('thud', 0.75, { rate: 1.15 });
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const bp = ctx.createBiquadFilter();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(130, t);
    o.frequency.linearRampToValueAtTime(68, t + 0.24);
    bp.type = 'bandpass'; bp.frequency.value = 480; bp.Q.value = 2.8;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(bp).connect(g).connect(master);
    o.start(t); o.stop(t + 0.3);
  }),

  // CasDish: glossy liquid droplet bloop
  liquidDrop: safe(() => {
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(310, t);
    o.frequency.exponentialRampToValueAtTime(780, t + 0.11);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + 0.18);
  }),
};

// First tap anywhere unlocks audio (capture so nothing can swallow it).
const events = ['pointerdown', 'touchend', 'mousedown', 'keydown'];
function arm() {
  audio.unlock();
  if (ready()) events.forEach((e) => window.removeEventListener(e, arm, true));
  else if (ctx) ctx.addEventListener?.('statechange', () => { if (ready()) events.forEach((e) => window.removeEventListener(e, arm, true)); });
}
events.forEach((e) => window.addEventListener(e, arm, true));
