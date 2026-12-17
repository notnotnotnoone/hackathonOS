// The colour field: colour flowing OUT of the three folders and filling the whole screen. Shared by the background
// grid (grid.ts) and anything else that wants to sample it.
//
// - Colour everywhere: every point belongs to the folder territories (TASKS warm, CAS green, DECKS cool), each a
//   family of neighbouring shades on the spectrum path (orange..sunshine, teal..lime, aqua..sky..deep blue) that
//   drifts slowly. Near a folder the colour runs deeper (a halo whose reach grows with progress); far away it is a
//   lighter wash, so the paper grid still reads as texture.
// - Blends happen in open space: the blend width grows with distance from the folders. In the narrow gaps between
//   folders the territories meet as a dithered edge of their own colours instead of averaging through the path,
//   so green never gets squeezed between TASKS and DECKS. Blends average path positions, so orange + blue meet
//   through yellow / green / aqua (around the hue wheel, never through grey). Path colours are OKLCH-interpolated.
// - Water: a damped wave equation on the cell grid. A finger moving through it leaves a wake; a tap drops a ripple;
//   waves keep rolling, bounce off the screen edges and settle on their own. Cells read the surface as dot size /
//   depth (crests deeper, troughs lighter) and refraction (the colour underneath shifts with the slope).
// - A coarse displacement grid (typed arrays) carries shockwaves and pulls, then settles.
// - Sources are general: any number of named folders, each optionally with its own colour (the lab's playground).
//   With no custom colours the app's three use the hand-tuned spectrum path; once a colour is given, the path is
//   rebuilt around the hue wheel through every source's colour (cut where no folder sits, preferring the
//   pink/violet side), so blends still go around the wheel and never through grey.
// - field.tune scales the water (input and dot response) and the colour reach / strength; 1 = the app's defaults.
// - sample(x, y, own, th) writes intensity (sI) and path position (sH) for a point in grid-canvas px. No allocations.
import { token } from './token'

export type Src = 'tasks' | 'decks' | 'cas'
export const SRC: Src[] = ['tasks', 'decks', 'cas']
const DEFAULT_TOKEN = ['--field-tasks', '--field-decks', '--field-cas']
export const MAX_SRC = 16
// each folder's family on the path: centre and how far the slow hue drift wanders (tasks, decks, cas defaults)
const FAM_C0 = [0.055, 0.86, 0.47]
const FAM_A0 = [0.075, 0.14, 0.15]
const famC = new Float32Array(MAX_SRC)
const famA = new Float32Array(MAX_SRC)
famC.set(FAM_C0); famA.set(FAM_A0)
/** live tuning (the lab's sliders). 1 = the app's defaults. */
export const TUNE_DEFAULTS = {
  water: 0.4,      // overall water strength (taps, wakes, dot response); 0 = off
  waveC: 13,       // wave speed, cells per second
  damp: 1.3,       // velocity damping per second (how long waves keep rolling after the finger lifts)
  splash: 1,       // tap splash size
  wake: 1,         // drag wake strength
  dots: 1,         // dot size response to the surface
  refract: 0.5,    // colour shift per unit of slope, in cells
  colour: 0.4,     // colour reach
  intensity: 0.3,  // colour strength (quiet by default; lowers further when zoomed in)
  noise: 0.8,      // shade variety / texture amount
  drift: 0.5,      // ambient drift / breathing speed
  blend: 1.1,      // blend width between folders
  cell: 12,        // grid cell size, px
}
export const tune = { ...TUNE_DEFAULTS }
const WAVE_SINK = 0.15   // the surface level drifts back to rest
const MAX_RINGS = 8

// ---- path colours (OKLCH) ----
type RGB = [number, number, number]
const toLin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
const toSrgb = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
function rgbToLch([r, g, b]: RGB): RGB {
  const R = toLin(r), G = toLin(g), B = toLin(b)
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [L, Math.hypot(a, bb), Math.atan2(bb, a)]
}
function lchToRgb(L: number, C: number, h: number): RGB | null {
  const a = C * Math.cos(h), b = C * Math.sin(h)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const r = toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)
  const g = toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)
  const bl = toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  if (r < -0.5 || g < -0.5 || bl < -0.5 || r > 255.5 || g > 255.5 || bl > 255.5) return null
  return [r, g, bl]
}
export function parseHex(s: string): RGB {
  const m = s.trim().match(/^#([0-9a-f]{6}|[0-9a-f]{3})/i)
  if (!m) return [200, 200, 200]
  let h = m[1]
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

// stops along the path (token, position): the spectrum, warm -> cool. TASKS / CAS / DECKS are the folder colours.
const STOPS: [string, number][] = [
  ['--field-tasks', 0], ['--field-sun', 0.15], ['--field-lime', 0.31], ['--field-cas', 0.46],
  ['--field-teal', 0.6], ['--field-aqua', 0.72], ['--field-decks', 0.86], ['--field-deep', 1],
]
export let HUE_N = 72
export const LEVELS = 8
// level -> how far from paper toward the full colour, and how much of the cell the dot fills.
// The top level is the colour a shade deeper (OKLCH lightness down), so full regions have real depth.
export const LV_MIX = [0, 0.13, 0.24, 0.36, 0.48, 0.6, 0.73, 0.87, 1]
export const LV_SIZE = [0, 0.3, 0.4, 0.5, 0.6, 0.69, 0.77, 0.84, 0.88]
const DEEPEN = 0.075
/** pal[h * (LEVELS + 1) + level] : rgb strings, built once */
export const pal: string[] = []
export let paperCol = '#f7fbfd'

function fit(L: number, C: number, h: number): RGB | null {
  let c = lchToRgb(L, C, h)
  while (!c && C > 0.01) { C *= 0.95; c = lchToRgb(L, C, h) } // pull chroma in until it fits sRGB
  return c
}
const SPECTRUM = ['--spec-1', '--spec-2', '--spec-3', '--spec-4', '--spec-5', '--spec-6', '--spec-7', '--spec-8']
const TAU = Math.PI * 2
let customPath = false
let built = false

export function buildPalette() {
  built = true
  paperCol = token('--paper') || paperCol
  if (customPath) { buildCustom(); return }
  HUE_N = 72
  famC.set(FAM_C0); famA.set(FAM_A0)
  const paper = parseHex(paperCol)
  const st = STOPS.map(([t, p]) => ({ lch: rgbToLch(parseHex(token(t))), p }))
  pal.length = 0
  const clamp = (v: number) => Math.round(Math.min(255, Math.max(0, v)))
  for (let h = 0; h < HUE_N; h++) {
    const u = h / (HUE_N - 1)
    let j = 0
    while (j < st.length - 2 && u > st[j + 1].p) j++
    const A = st[j], B = st[j + 1]
    const f = Math.min(1, Math.max(0, (u - A.p) / (B.p - A.p)))
    let dh = B.lch[2] - A.lch[2]
    if (dh > Math.PI) dh -= Math.PI * 2
    if (dh < -Math.PI) dh += Math.PI * 2
    const L = A.lch[0] + (B.lch[0] - A.lch[0]) * f
    const C = A.lch[1] + (B.lch[1] - A.lch[1]) * f
    const hh = A.lch[2] + dh * f
    const rgb = fit(L, C, hh) || paper
    const deep = fit(L - DEEPEN, C * 1.04, hh) || rgb
    for (let k = 0; k <= LEVELS; k++) {
      const c = k === LEVELS ? deep : rgb
      const m = LV_MIX[k]
      pal.push(`rgb(${clamp(paper[0] + (c[0] - paper[0]) * m)},${clamp(paper[1] + (c[1] - paper[1]) * m)},${clamp(paper[2] + (c[2] - paper[2]) * m)})`)
    }
  }
}

/** a path around the hue wheel through every source's own colour (plus the spectrum between them) */
function buildCustom() {
  const paper = parseHex(paperCol)
  const clamp = (v: number) => Math.round(Math.min(255, Math.max(0, v)))
  const act: { k: number; lch: RGB }[] = []
  for (let k = 0; k < nSrc; k++) {
    if (!used[k]) continue
    const c = colour[k] ?? (k < 3 ? parseHex(token(DEFAULT_TOKEN[k])) : null)
    if (c) act.push({ k, lch: rgbToLch(c) })
  }
  // cut the wheel in the widest gap between folders; a gap over pink / violet counts as much wider
  const PINK = (330 / 360) * TAU
  let cut = PINK
  if (act.length > 1) {
    const hs = act.map((a) => ((a.lch[2] % TAU) + TAU) % TAU).sort((a, b) => a - b)
    let best = -1
    for (let i = 0; i < hs.length; i++) {
      const a = hs[i], b = i + 1 < hs.length ? hs[i + 1] : hs[0] + TAU
      const inPink = (PINK >= a && PINK <= b) || (PINK + TAU >= a && PINK + TAU <= b)
      const score = b - a + (inPink ? (120 / 360) * TAU : 0)
      if (score > best) { best = score; cut = (a + b) / 2 }
    }
  }
  const pos = (h: number) => ((((h - cut) % TAU) + TAU) % TAU) / TAU
  type Stop = { p: number; L: number; C: number }
  const stops: Stop[] = []
  for (const a of act) {
    let p = pos(a.lch[2])
    while (stops.some((s) => Math.abs(s.p - p) < 0.004)) p += 0.005 // two folders on one hue: keep both colours
    stops.push({ p, L: a.lch[0], C: a.lch[1] })
    famC[a.k] = p
    famA[a.k] = 0.045
  }
  if (!stops.length) { customPath = false; buildPalette(); return }
  const lo = Math.min(...stops.map((s) => s.p)), hi = Math.max(...stops.map((s) => s.p))
  for (const t of SPECTRUM) {
    const lch = rgbToLch(parseHex(token(t)))
    const p = pos(lch[2])
    if (p <= lo || p >= hi || stops.some((s) => Math.abs(s.p - p) < 0.025)) continue
    stops.push({ p, L: lch[0], C: lch[1] })
  }
  stops.sort((a, b) => a.p - b.p)
  HUE_N = 120
  pal.length = 0
  for (let h = 0; h < HUE_N; h++) {
    const u = h / (HUE_N - 1)
    let j = 0
    while (j < stops.length - 1 && u > stops[j + 1].p) j++
    const A = stops[j], B = stops[Math.min(j + 1, stops.length - 1)]
    const f = B.p > A.p ? Math.min(1, Math.max(0, (u - A.p) / (B.p - A.p))) : 0
    const L = A.L + (B.L - A.L) * f, C = A.C + (B.C - A.C) * f, hh = cut + u * TAU
    const rgb = fit(L, C, hh) || paper
    const deep = fit(L - DEEPEN, C * 1.04, hh) || rgb
    for (let k = 0; k <= LEVELS; k++) {
      const c = k === LEVELS ? deep : rgb
      const m = LV_MIX[k]
      pal.push(`rgb(${clamp(paper[0] + (c[0] - paper[0]) * m)},${clamp(paper[1] + (c[1] - paper[1]) * m)},${clamp(paper[2] + (c[2] - paper[2]) * m)})`)
    }
  }
}

// 4x4 ordered dither thresholds (0..1)
export const BAYER = new Float32Array([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16))

// ---- state (module level: no allocations per frame) ----
let fcols = 0, frows = 0, fcell = 14, FW = 0, FH = 0
let dX = new Float32Array(0), dY = new Float32Array(0), tX = new Float32Array(0), tY = new Float32Array(0)
let stirred = false
let t = 0
let td = 0   // drift clock: advances at tune.drift x real time

type Box = { x0: number; y0: number; x1: number; y1: number }
type Source = { el: HTMLElement | null; box: Box | null }
const srcs: Source[] = Array.from({ length: MAX_SRC }, () => ({ el: null, box: null }))
const names = new Map<string, number>(SRC.map((n, i) => [n, i]))
const used = new Uint8Array(MAX_SRC).fill(1, 0, 3)
const colour: (RGB | null)[] = Array(MAX_SRC).fill(null)
let nSrc = 3
const rx0 = new Float32Array(MAX_SRC), ry0 = new Float32Array(MAX_SRC), rx1 = new Float32Array(MAX_SRC), ry1 = new Float32Array(MAX_SRC)
const has = new Uint8Array(MAX_SRC)
const pres = new Float32Array(MAX_SRC)    // eased presence 0..1 (follows the folder's opacity)
const presT = new Float32Array(MAX_SRC)
const pTar = new Float32Array(MAX_SRC).fill(0.3)
const pCur = new Float32Array(MAX_SRC).fill(0.3)
const bloom = new Float32Array(MAX_SRC)
const reach = new Float32Array(MAX_SRC)
const gain = new Float32Array(MAX_SRC)
function slotFor(name: string, create: boolean) {
  let k = names.get(name)
  if (k !== undefined || !create) return k
  for (let i = 3; i < MAX_SRC; i++) {
    if (used[i] || pres[i] > 0.01) continue // a removed folder's colour is still fading out
    names.set(name, i); used[i] = 1; has[i] = 0; pres[i] = 0; pTar[i] = pCur[i] = 0.3; bloom[i] = 0
    srcs[i].el = null; srcs[i].box = null
    if (i >= nSrc) nSrc = i + 1
    return i
  }
  return undefined
}
function refreshPath() {
  const any = colour.some((c, i) => c && used[i])
  if (any || customPath) { customPath = any; if (built) buildPalette() }
}
let pollAcc = 1
let originX = 0, originY = 0       // grid canvas offset in client px

// rings: x, y, r, speed, width, amp
const rings = new Float32Array(MAX_RINGS * 6)
const ringOn = new Uint8Array(MAX_RINGS)
let ringNext = 0
let pullS = 0, pullX = 0, pullY = 0, pullHeld = 0
let settle = 1.5
let wH = new Float32Array(0), wV = new Float32Array(0)
let wet = false
const EK = new Float32Array(MAX_SRC), TW = new Float32Array(MAX_SRC)
// bobbing sources (a drop keeps bouncing for a moment, so the water sends out a train of rings): x, y, age, amp, rad
const MAX_BOB = 6, BOB_DUR = 0.6, BOB_W = Math.PI * 2 * 2.4
const bobs = new Float32Array(MAX_BOB * 5)
const bobOn = new Uint8Array(MAX_BOB)
let bobNext = 0

function stampDrop(x: number, y: number, amp: number, rad: number) {
  const R = rad * 2.4
  const c0 = Math.max(0, Math.floor((x - R) / fcell)), c1 = Math.min(fcols - 1, Math.floor((x + R) / fcell))
  const r0 = Math.max(0, Math.floor((y - R) / fcell)), r1 = Math.min(frows - 1, Math.floor((y + R) / fcell))
  const k = 1 / (rad * rad)
  for (let ri = r0; ri <= r1; ri++) {
    const dy = (ri + 0.5) * fcell - y
    for (let ci = c0; ci <= c1; ci++) {
      const dx = (ci + 0.5) * fcell - x
      const q = (dx * dx + dy * dy) * k
      if (q > 5.8) continue
      const i = ri * fcols + ci
      // zero-volume stamp (a dip ringed by a lip), so nothing lingers as a trail once the waves have passed
      let h = wH[i] + amp * (q - 1) * Math.exp(-q)
      if (h < -3) h = -3; else if (h > 3) h = 3
      wH[i] = h
    }
  }
  wet = true
}

export const field = {
  resize(w: number, h: number, cell: number, left: number, top: number) {
    FW = w; FH = h; fcell = cell; originX = left; originY = top
    const nc = Math.ceil(w / cell), nr = Math.ceil(h / cell)
    if (nc !== fcols || nr !== frows) {
      fcols = nc; frows = nr
      const n = nc * nr
      dX = new Float32Array(n); dY = new Float32Array(n); tX = new Float32Array(n); tY = new Float32Array(n)
      wH = new Float32Array(n); wV = new Float32Array(n)
      stirred = false; wet = false
    }
  },
  /**
   * register a folder (or any element / fixed client-px box) as a colour source; null removes it.
   * Any name works (the app uses tasks / decks / cas). colour: '#rrggbb' gives the source its own colour.
   */
  source(name: string, el: HTMLElement | null, box?: Box, col?: string | null) {
    const k = slotFor(name, !!(el || box))
    if (k === undefined) return
    srcs[k].el = el
    srcs[k].box = box ?? null
    if (!el && !box) {
      has[k] = 0; presT[k] = 0
      if (k >= 3) { names.delete(name); used[k] = 0; if (colour[k]) { colour[k] = null; refreshPath() } }
      return
    }
    if (box) setBox(k, box.x0 - originX, box.y0 - originY, box.x1 - originX, box.y1 - originY, 1)
    if (col !== undefined) field.colour(name, col)
    pollAcc = 1
  },
  /** give a source its own colour ('#rrggbb'), or null for its default */
  colour(name: string, col: string | null) {
    const k = names.get(name)
    if (k === undefined) return
    const c = col ? parseHex(col) : null
    const o = colour[k]
    if (c && o && c[0] === o[0] && c[1] === o[1] && c[2] === o[2]) return
    if (!c && !o) return
    colour[k] = c
    refreshPath()
  },
  /** progress per folder, 0..1. Increases bloom; decreases (WIPE) just ease back. */
  setProgress(p: Partial<Record<Src, number>>) {
    for (let k = 0; k < 3; k++) {
      const v = p[SRC[k]]
      if (v === undefined || !Number.isFinite(v)) continue
      const nv = Math.min(1, Math.max(0, v))
      if (nv > pTar[k] + 0.004) bloom[k] = 1
      pTar[k] = nv
    }
  },
  /** progress for any named source (HackathonOS sections): grows its reach, blooms when it rises */
  progress(name: string, v: number) {
    const k = names.get(name)
    if (k === undefined) return
    const nv = Math.min(1, Math.max(0, v))
    if (nv > pTar[k] + 0.004) bloom[k] = 1
    pTar[k] = nv
  },
  getProgress: () => ({ tasks: pTar[0], decks: pTar[1], cas: pTar[2] }),
  setSettle(s: number) { settle = Math.max(0.4, s) },
  /** a drop into the water at client (x, y): amp ~0.3 (nudge) .. 1.5 (splash), radius in cells */
  drop(x: number, y: number, amp = 1, radius = 1.3) {
    if (!fcols || tune.water <= 0) return
    amp *= tune.water
    stampDrop(x - originX, y - originY, amp, radius * fcell)
  },
  /** a tap: a drop plus a short bob that sends a train of rings out across the screen */
  splash(x: number, y: number, amp = 1, radius = 1.6) {
    if (!fcols || tune.water <= 0) return
    amp *= tune.water * tune.splash
    x -= originX; y -= originY
    stampDrop(x, y, amp * 1.6, radius * fcell)
    const o = bobNext * 5
    bobs[o] = x; bobs[o + 1] = y; bobs[o + 2] = 0; bobs[o + 3] = amp; bobs[o + 4] = radius * fcell
    bobOn[bobNext] = 1
    bobNext = (bobNext + 1) % MAX_BOB
  },
  /** something moving through the water from (x0, y0) to (x1, y1), client px: leaves a wake behind it */
  wake(x0: number, y0: number, x1: number, y1: number, strength = 1, radius = 1.7) {
    if (!fcols || tune.water <= 0) return
    strength *= tune.water * tune.wake
    x0 -= originX; y0 -= originY; x1 -= originX; y1 -= originY
    const vx = x1 - x0, vy = y1 - y0
    const len = Math.hypot(vx, vy)
    if (len < 0.5) return
    const steps = Math.min(40, Math.max(1, Math.ceil(len / (fcell * 0.5))))
    const amp = Math.min(0.9, (len / steps) * 0.06) * strength
    for (let s = 1; s <= steps; s++) stampDrop(x0 + (vx * s) / steps, y0 + (vy * s) / steps, amp, fcell * radius)
  },
  /** kept for callers: a drag segment now moves through the water */
  stir(x0: number, y0: number, x1: number, y1: number) { field.wake(x0, y0, x1, y1, 1) },
  ring(x: number, y: number, speed: number, width: number, amp: number) {
    const i = ringNext
    ringNext = (ringNext + 1) % MAX_RINGS
    const o = i * 6
    rings[o] = x - originX; rings[o + 1] = y - originY; rings[o + 2] = 0; rings[o + 3] = speed; rings[o + 4] = width; rings[o + 5] = amp
    ringOn[i] = 1
  },
  pull(x: number, y: number, s: number) {
    pullX = x - originX; pullY = y - originY
    pullS = Math.max(pullS, Math.min(1, Math.max(0, s)))
    pullHeld = 0.12
  },

  update(dt: number, now: number) {
    // the app clock is not used: everything slow runs on the drift clock (td)
    td += dt * tune.drift
    t = now = td
    // sources: read rects ~15x a second, ease toward them
    pollAcc += dt
    if (pollAcc > 0.066) {
      pollAcc = 0
      for (let k = 0; k < nSrc; k++) {
        if (!used[k]) { presT[k] = 0; continue }
        const s = srcs[k]
        if (s.box) { setBox(k, s.box.x0 - originX, s.box.y0 - originY, s.box.x1 - originX, s.box.y1 - originY, 1); continue }
        if (!s.el || !s.el.isConnected) { presT[k] = 0; continue }
        const r = s.el.getBoundingClientRect()
        if (r.width < 4) { presT[k] = 0; continue }
        const slot = s.el.closest('.fslot') as HTMLElement | null
        const op = slot ? parseFloat(getComputedStyle(slot).opacity) : 1
        setBox(k, r.left - originX, r.top - originY, r.right - originX, r.bottom - originY, Number.isFinite(op) ? op : 1)
      }
    }
    const ease = 1 - Math.exp(-dt * 10)
    for (let k = 0; k < nSrc; k++) {
      if (has[k] === 2) { // snapping a freshly-seen box
        rx0[k] = tb[k * 4]; ry0[k] = tb[k * 4 + 1]; rx1[k] = tb[k * 4 + 2]; ry1[k] = tb[k * 4 + 3]; has[k] = 1
      } else if (has[k]) {
        rx0[k] += (tb[k * 4] - rx0[k]) * ease; ry0[k] += (tb[k * 4 + 1] - ry0[k]) * ease
        rx1[k] += (tb[k * 4 + 2] - rx1[k]) * ease; ry1[k] += (tb[k * 4 + 3] - ry1[k]) * ease
      }
      pres[k] += (presT[k] - pres[k]) * (1 - Math.exp(-dt * 2.2))
      pCur[k] += (pTar[k] - pCur[k]) * (1 - Math.exp(-dt * 1.6))
      bloom[k] = Math.max(0, bloom[k] - dt / 1.4)
      const b = bloom[k] * bloom[k] * (3 - 2 * bloom[k])
      const breathe = 1 + 0.08 * Math.sin(now * 0.55 + k * 2.1) + 0.04 * Math.sin(now * 0.23 + k * 4.7)
      reach[k] = (fcell * (2.6 + 10 * pCur[k]) * breathe + fcell * 4 * b) * tune.colour
      gain[k] = pres[k] * (0.6 + 0.3 * pCur[k] + 0.2 * b)
    }

    // water: damped wave equation (9-point Laplacian so rings stay round), reflecting edges
    if (fcols) {
      for (let k = 0; k < MAX_BOB; k++) {
        if (!bobOn[k]) continue
        const o = k * 5
        const a = (bobs[o + 2] += dt)
        if (a > BOB_DUR) { bobOn[k] = 0; continue }
        const env = (1 - a / BOB_DUR) ** 2
        // drive the surface like sin(w t): add its change over this frame
        stampDrop(bobs[o], bobs[o + 1], -bobs[o + 3] * env * BOB_W * Math.cos(BOB_W * a) * dt, bobs[o + 4])
      }
    }
    if (wet && fcols) stepWater(dt)

    // rings push the field outward as they pass
    if (fcols) {
      const maxD = Math.hypot(FW, FH)
      for (let k = 0; k < MAX_RINGS; k++) {
        if (!ringOn[k]) continue
        const o = k * 6
        const cxr = rings[o], cyr = rings[o + 1], w = rings[o + 4], amp = rings[o + 5]
        const r = (rings[o + 2] += rings[o + 3] * dt)
        const fade = Math.max(0, 1 - r / (maxD * 0.9))
        if (r - w > maxD || fade <= 0) { ringOn[k] = 0; continue }
        const push = amp * fade * rings[o + 3] * dt / w
        const c0 = Math.max(0, Math.floor((cxr - r - w) / fcell)), c1 = Math.min(fcols - 1, Math.floor((cxr + r + w) / fcell))
        const r0 = Math.max(0, Math.floor((cyr - r - w) / fcell)), r1 = Math.min(frows - 1, Math.floor((cyr + r + w) / fcell))
        for (let ri = r0; ri <= r1; ri++) {
          const cy = (ri + 0.5) * fcell - cyr
          for (let ci = c0; ci <= c1; ci++) {
            const cx = (ci + 0.5) * fcell - cxr
            const d = Math.sqrt(cx * cx + cy * cy)
            const e = Math.abs(d - r)
            if (e >= w || d < 1) continue
            const f = (1 - e / w) * push / d
            const i = ri * fcols + ci
            dX[i] += cx * f; dY[i] += cy * f
          }
        }
        stirred = true
      }

      // pull: drag the field toward a point while held
      if (pullHeld > 0) pullHeld -= dt
      else pullS = Math.max(0, pullS - dt * 4)
      if (pullS > 0.02) {
        const R = 170
        const c0 = Math.max(0, Math.floor((pullX - R) / fcell)), c1 = Math.min(fcols - 1, Math.floor((pullX + R) / fcell))
        const r0 = Math.max(0, Math.floor((pullY - R) / fcell)), r1 = Math.min(frows - 1, Math.floor((pullY + R) / fcell))
        const k = 1 - Math.exp(-dt * 8)
        for (let ri = r0; ri <= r1; ri++) {
          for (let ci = c0; ci <= c1; ci++) {
            const dx = pullX - (ci + 0.5) * fcell, dy = pullY - (ri + 0.5) * fcell
            const d = Math.sqrt(dx * dx + dy * dy)
            if (d >= R) continue
            const s = pullS * 0.55 * (1 - d / R)
            const i = ri * fcols + ci
            dX[i] += (dx * s - dX[i]) * k; dY[i] += (dy * s - dY[i]) * k
          }
        }
        stirred = true
      }

      // settle: decay + a little diffusion so the stir reads as liquid, not a smear
      if (stirred) {
        const decay = Math.exp(-dt / settle)
        let mx = 0
        const n = fcols * frows
        for (let ri = 0; ri < frows; ri++) {
          for (let ci = 0; ci < fcols; ci++) {
            const i = ri * fcols + ci
            const l = ci > 0 ? i - 1 : i, r = ci < fcols - 1 ? i + 1 : i
            const u = ri > 0 ? i - fcols : i, d = ri < frows - 1 ? i + fcols : i
            tX[i] = (dX[i] * 0.6 + (dX[l] + dX[r] + dX[u] + dX[d]) * 0.1) * decay
            tY[i] = (dY[i] * 0.6 + (dY[l] + dY[r] + dY[u] + dY[d]) * 0.1) * decay
          }
        }
        for (let i = 0; i < n; i++) {
          let x = tX[i], y = tY[i]
          const m = x * x + y * y
          if (m > 25600) { const s = 160 / Math.sqrt(m); x *= s; y *= s }
          dX[i] = x; dY[i] = y
          if (m > mx) mx = m
        }
        if (mx < 0.01) { dX.fill(0); dY.fill(0); stirred = false }
      }
    }
  },
}

function stepWater(dt: number) {
  const WAVE_C = tune.waveC
  const steps = Math.max(1, Math.ceil((dt * WAVE_C) / 0.45))
  const h = dt / steps
  const k = (WAVE_C * WAVE_C * h) / 6
  const damp = Math.exp(-tune.damp * h)
  const sink = 1 - WAVE_SINK * h
  const last = fcols - 1, lastR = frows - 1
  let mx = 0
  for (let s = 0; s < steps; s++) {
    for (let ri = 0; ri < frows; ri++) {
      const up = ri > 0 ? -fcols : 0, dn = ri < lastR ? fcols : 0
      for (let ci = 0; ci < fcols; ci++) {
        const i = ri * fcols + ci
        const l = ci > 0 ? -1 : 0, r = ci < last ? 1 : 0
        const lap = 4 * (wH[i + l] + wH[i + r] + wH[i + up] + wH[i + dn]) +
          wH[i + up + l] + wH[i + up + r] + wH[i + dn + l] + wH[i + dn + r] - 20 * wH[i]
        wV[i] = (wV[i] + k * lap) * damp
      }
    }
    const n = fcols * frows
    for (let i = 0; i < n; i++) {
      const v = (wH[i] + wV[i] * h) * sink
      wH[i] = v
      if (s === steps - 1) { const m = (v < 0 ? -v : v) + (wV[i] < 0 ? -wV[i] : wV[i]) * 0.05; if (m > mx) mx = m }
    }
  }
  if (mx < 0.004) { wH.fill(0); wV.fill(0); wet = false }
}

const tb = new Float32Array(MAX_SRC * 4)
function setBox(k: number, x0: number, y0: number, x1: number, y1: number, op: number) {
  tb[k * 4] = x0; tb[k * 4 + 1] = y0; tb[k * 4 + 2] = x1; tb[k * 4 + 3] = y1
  if (!has[k]) has[k] = 2
  presT[k] = op
}

// ---- sampling ----
export let sI = 0
export let sH = 0
/** water at the sampled point, signed and square-rooted (crest > 0, trough < 0): the grid swells / shrinks the dot */
export let sW = 0
/**
 * Field at (x, y) in grid-canvas px. own = -1 for the background, or a folder index (0 tasks, 1 decks, 2 cas)
 * for that folder's pocket (denser and brighter inside its own folder). th (0..1) is a dither threshold: where
 * folders sit close together it decides which folder's colour this cell takes.
 */
export function sample(x: number, y: number, own: number, th = 0.5) {
  let wh = 0
  sW = 0
  if (fcols) {
    let ci = (x / fcell) | 0, ri = (y / fcell) | 0
    if (ci < 0) ci = 0; else if (ci >= fcols) ci = fcols - 1
    if (ri < 0) ri = 0; else if (ri >= frows) ri = frows - 1
    const i = ri * fcols + ci
    // stir: the colour here came from (x, y) - D
    x -= dX[i]; y -= dY[i]
    if (wet) {
      // refraction: the colour underneath shifts with the slope of the surface
      const l = ci > 0 ? i - 1 : i, r = ci < fcols - 1 ? i + 1 : i
      const u = ri > 0 ? i - fcols : i, d = ri < frows - 1 ? i + fcols : i
      x -= (wH[r] - wH[l]) * tune.refract * fcell
      y -= (wH[d] - wH[u]) * tune.refract * fcell
      wh = wH[i]
    }
  }
  // slow organic drift (domain warp)
  const wx = x + 13 * Math.sin(y * 0.0105 + t * 0.21) + 7 * Math.sin((x + y) * 0.0063 - t * 0.15)
  const wy = y + 13 * Math.sin(x * 0.0121 - t * 0.17) + 7 * Math.sin((x - y) * 0.0071 + t * 0.12)

  // distance to each folder, in units of its reach
  let emin = 1e9, pmax = 0
  for (let k = 0; k < nSrc; k++) {
    EK[k] = -1
    if (pres[k] < 0.01) continue
    const dx = wx < rx0[k] ? rx0[k] - wx : wx > rx1[k] ? wx - rx1[k] : 0
    const dy = wy < ry0[k] ? ry0[k] - wy : wy > ry1[k] ? wy - ry1[k] : 0
    const e = Math.sqrt(dx * dx + dy * dy) / reach[k]
    EK[k] = e
    if (e < emin) emin = e
    if (pres[k] > pmax) pmax = pres[k]
  }
  if (pmax <= 0) { sI = 0; sH = 0; sW = 0; return }

  // slow, large-scale variation: shade (n1) and hue within the family (n2), plus a finer texture (nf)
  const nz = tune.noise
  const n1 = (Math.sin(wx * 0.017 + t * 0.13) * Math.sin(wy * 0.014 - t * 0.1) * 0.6 + Math.sin((wx - wy) * 0.009 + t * 0.07) * 0.4) * nz
  const n2 = (Math.sin(wx * 0.021 - wy * 0.007 - t * 0.09 + 1.3) * 0.55 + Math.sin(wy * 0.017 + wx * 0.009 + t * 0.11 + 0.4) * 0.45) * nz
  const nf = Math.sin(wx * 0.031 + t * 0.4) * Math.sin(wy * 0.027 - t * 0.33) * nz

  // territories: sharp where folders are close (small emin), wide soft blends out in open space
  const tau = (0.06 + 0.09 * emin) * tune.blend
  let sw = 0, sh = 0, inv = 1
  for (let k = 0; k < nSrc; k++) {
    const e = EK[k]
    if (e < 0) { TW[k] = 0; continue }
    const w = pres[k] * Math.exp(-(e - emin) / tau)
    TW[k] = w
    sw += w
    sh += w * (famC[k] + famA[k] * n2)
    const g = gain[k] * Math.exp(-e * e * 0.7) // the deeper halo right around the folder
    inv *= 1 - g
  }
  let H = sh / sw
  let snap = 1 - emin / 0.9
  if (snap > 0) {
    // close to the folders: each cell takes one folder's own colour (dithered), never the in-between path
    snap *= snap
    let acc = 0, k = 0, last = 0
    const pick = th * sw
    for (; k < nSrc; k++) { if (TW[k] <= 0) continue; last = k; acc += TW[k]; if (acc > pick) break }
    if (k >= nSrc) k = last
    const hp = famC[k] + famA[k] * n2
    H += (hp - H) * snap
  }

  const base = pmax * (0.65 + 0.1 * n1 + 0.05 * nf) * (tune.intensity === 1 ? 1 : 0.4 + 0.6 * tune.intensity)
  let I = 1 - (1 - base) * inv
  if (own >= 0) {
    I = Math.max(I, pres[own] * (0.66 + 0.34 * pCur[own])) * (0.84 + 0.16 * nf) + 0.18 * bloom[own]
    H += nf * 0.05
  } else {
    I *= 0.9 + 0.1 * nf
    H += nf * 0.02
  }
  // water: crests run deeper and bigger, troughs lighter
  // (square-root response: far, faint rings stay readable; big splashes don't blow out)
  if (wh !== 0) { const ws = tune.water, r = Math.sqrt(wh < 0 ? -wh : wh) * ws; sW = (wh > 0 ? r : -r) * 0.55 * tune.dots; I += wh > 0 ? r * 0.16 : -r * 0.08; H += wh * 0.015 * ws }
  sI = I < 0 ? 0 : I > 1 ? 1 : I
  sH = H < 0 ? 0 : H > 1 ? 1 : H
}
