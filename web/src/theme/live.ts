// STUDIO/0's living grid (its grid.ts + field.ts), painted onto one big canvas that sits in the same transformed
// layer as the boxes. Panning and zooming move the finished picture, so it cannot trail them: nothing is redrawn.
// The loop only repaints cells that the drift or the water actually changed, and only the ones on screen.
// Field space is world space scaled by F, so the field's own distances stay the size they were designed for.
import { field, sample, buildPalette, pal, paperCol, sI, sH, sW, BAYER, HUE_N, LEVELS, LV_SIZE, tune } from './field'
import { onFrame } from './loop'
import { settings } from './settings'
import { token } from './token'

const F = 0.37
/** Backing pixels per cell. */
const P = 14
const smooth = (v: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** Milliseconds of repainting allowed per frame; rows left over wait for the next one. */
const BUDGET = 4
type Rect = { minX: number; minY: number; maxX: number; maxY: number }
type Cam = () => { x: number; y: number; k: number }

let ox = 0
let oy = 0
let mounted = false
let repaint = true
const colours = new Map<string, string>()

const fx = (worldX: number) => (worldX - ox) * F
const fy = (worldY: number) => (worldY - oy) * F
const cellSize = () => Math.max(6, Math.round(tune.cell * 1.4))

export const grid = {
  /** ripple out from a point in world units */
  ripple(wx: number, wy: number) {
    if (!mounted || !settings.effects) return
    field.ring(fx(wx), fy(wy), 420, cellSize() * 2, 14)
    field.splash(fx(wx), fy(wy), 1.2, 1.8)
  },
  /** the big one: shoves the colour outward across the whole map */
  shockwave(wx: number, wy: number) {
    if (!mounted || !settings.effects) return
    field.ring(fx(wx), fy(wy), 1500, cellSize() * 6, 70)
    field.splash(fx(wx), fy(wy), 1.8, 3)
  },
  /** a section folder as a colour source; progress 0..1 grows its reach and blooms when it rises */
  source(id: string, r: Rect, colour: string, progress: number) {
    field.source(id, null, { x0: fx(r.minX), y0: fy(r.minY), x1: fx(r.maxX), y1: fy(r.maxY) }, colour)
    field.progress(id, progress)
    if (colours.get(id) !== colour) repaint = true
    colours.set(id, colour)
  },
}

/** `world` is the area the canvas covers, in world units; `host` is the on-screen viewport. */
export function mountGrid(canvas: HTMLCanvasElement, host: HTMLElement, world: Rect, cam: Cam): () => void {
  const ctx = canvas.getContext('2d', { alpha: false })!
  ox = world.minX
  oy = world.minY
  mounted = true
  buildPalette()
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let cell = 0
  let cols = 0
  let rows = 0
  let painted = new Int32Array(0)
  let row = 0
  let seen = ''
  let movedAt = -1

  const build = () => {
    cell = cellSize()
    cols = Math.ceil(fx(world.maxX) / cell)
    rows = Math.ceil(fy(world.maxY) / cell)
    field.resize(cols * cell, rows * cell, cell, 0, 0)
    canvas.width = cols * P
    canvas.height = rows * P
    canvas.style.left = `${world.minX}px`
    canvas.style.top = `${world.minY}px`
    canvas.style.width = `${(cols * cell) / F}px`
    canvas.style.height = `${(rows * cell) / F}px`
    painted = new Int32Array(cols * rows)
    repaint = true
  }

  const L1 = LEVELS + 1
  const paint = (r0: number, r1: number, c0: number, c1: number) => {
    const line = token('--grid-line')
    const major = token('--grid-line-major')
    for (let r = r0; r < r1; r++) {
      const brow = (r & 3) << 2
      for (let c = c0; c < c1; c++) {
        sample((c + 0.5) * cell, (r + 0.5) * cell, -1, BAYER[(((r + 2) & 3) << 2) | ((c + 1) & 3)])
        let lv = sI < 0.03 ? 0 : (sI * (LEVELS + 0.55) + BAYER[brow | (c & 3)] - 0.5) | 0
        if (lv > LEVELS) lv = LEVELS
        let sz = 0
        let colour = 0
        if (lv > 0) {
          // water: crests swell the dot (up to touching its neighbours), troughs shrink it
          sz = Math.round(Math.min(P, (P - 1) * LV_SIZE[lv] * Math.max(0.3, 1 + sW * 0.75)))
          colour = ((sH * (HUE_N - 1) + 0.5) | 0) * L1 + lv
        }
        const key = colour * 32 + sz + 1
        const i = r * cols + c
        if (painted[i] === key) continue
        painted[i] = key
        const x = c * P
        const y = r * P
        ctx.fillStyle = paperCol
        ctx.fillRect(x, y, P, P)
        ctx.fillStyle = c % 4 === 0 ? major : line
        ctx.fillRect(x, y, 1, P)
        ctx.fillStyle = r % 4 === 0 ? major : line
        ctx.fillRect(x, y, P, 1)
        if (sz > 0) {
          const pad = (P - sz) >> 1
          ctx.fillStyle = pal[colour]
          ctx.fillRect(x + pad, y + pad, sz, sz)
        }
      }
    }
  }

  build()

  // ---- water input, in field space. Passive: never blocks the map. ----
  const toField = (e: PointerEvent) => {
    const box = host.getBoundingClientRect()
    const c = cam()
    return { x: fx((e.clientX - box.left - c.x) / c.k), y: fy((e.clientY - box.top - c.y) / c.k) }
  }
  let last: { x: number; y: number } | null = null
  const move = (e: PointerEvent) => {
    const p = toField(e)
    if (last && settings.effects && !still) field.wake(last.x, last.y, p.x, p.y, e.buttons & 1 ? 0.4 : 0.15)
    last = p
  }
  const down = (e: PointerEvent) => {
    const p = toField(e)
    last = p
    if (settings.effects && !still) field.splash(p.x, p.y, 0.55, 1.4)
  }
  const leave = () => (last = null)
  host.addEventListener('pointermove', move, { passive: true })
  host.addEventListener('pointerdown', down, { passive: true })
  host.addEventListener('pointerleave', leave)

  const off = onFrame((dt: number, t: number) => {
    if (cellSize() !== cell) build()
    const { x, y, k } = cam()
    // The colour field stays quiet behind status: softer overall, and softer still when zoomed in.
    tune.intensity = settings.intensity * (1 - 0.5 * smooth(k, 0.65, 1.8))
    // While the camera moves, do nothing: the picture already moves with the boxes, and every millisecond
    // belongs to the scroll. The breathing folders pause too (see [data-moving] in the stylesheet).
    const view = `${x}|${y}|${k}`
    if (view !== seen) {
      if (seen) movedAt = t
      seen = view
    }
    const moving = t - movedAt < 0.2 && movedAt >= 0
    if (moving !== 'moving' in host.dataset) host.toggleAttribute('data-moving', moving)
    if (moving && !repaint) return
    field.setSettle(1.5)
    field.update(still ? 0 : dt, t)
    if (repaint) {
      // first paint, or new colours: the whole canvas once
      repaint = false
      buildPalette()
      painted.fill(0)
      paint(0, rows, 0, cols)
      return
    }
    const px = (cell / F) * k // screen px per cell
    const c0 = Math.max(0, Math.floor(fx(-x / k) / cell))
    const r0 = Math.max(0, Math.floor(fy(-y / k) / cell))
    const c1 = Math.min(cols, c0 + Math.ceil(host.clientWidth / px) + 2)
    const r1 = Math.min(rows, r0 + Math.ceil(host.clientHeight / px) + 2)
    const start = performance.now()
    for (let done = r0; done < r1 && performance.now() - start < BUDGET; done++) {
      if (row < r0 || row >= r1) row = r0
      paint(row, row + 1, c0, c1)
      row++
    }
  }) as () => void

  return () => {
    mounted = false
    off()
    host.removeEventListener('pointermove', move)
    host.removeEventListener('pointerdown', down)
    host.removeEventListener('pointerleave', leave)
  }
}
