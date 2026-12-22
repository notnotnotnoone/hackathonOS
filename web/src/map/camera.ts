import { animate, useMotionValue, useReducedMotion, type AnimationPlaybackControls } from 'motion/react'
import { useCallback, useEffect, useRef } from 'react'
import type { Bounds } from './layout'

// Camera: screen = world * s + (x, y). Every change starts from the live value,
// so a moving view can be grabbed and redirected at any moment.

export const MIN_SCALE = 0.05
export const MAX_SCALE = 2.4
const PAD = 120

/** Apple's projection: where a flick would come to rest (decelerationRate ≈ 0.998). */
const project = (v: number, rate = 0.995) => ((v / 1000) * rate) / (1 - rate)

/** Progressive resistance past an edge instead of a hard stop. */
const rubberband = (over: number, dim: number, c = 0.55) => (over * dim * c) / (dim + c * Math.abs(over))

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export interface CameraInsets {
  /** Space kept clear at the top of the viewport, e.g. for a taller floating bar in demo mode. */
  top?: number
  /** Space kept clear at the bottom of the viewport. */
  bottom?: number
  /** Space kept clear on the left, for the goals rail. Ignored on narrow screens. */
  left?: number
}

export function useCamera(viewport: React.RefObject<HTMLDivElement | null>, bounds: Bounds, insets?: CameraInsets) {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const s = useMotionValue(0.5)
  const reduce = useReducedMotion()
  const topInset = insets?.top
  const bottomInset = insets?.bottom
  const leftInset = insets?.left
  const running = useRef<AnimationPlaybackControls[]>([])
  // True once the user (or a deliberate focus) moves the camera; cleared by Fit.
  const touched = useRef(false)
  const boundsRef = useRef(bounds)
  boundsRef.current = bounds

  const stop = useCallback(() => {
    running.current.forEach((a) => a.stop())
    running.current = []
  }, [])

  const spring = useCallback(
    (to: { x?: number; y?: number; s?: number }, velocity?: { x?: number; y?: number }) => {
      stop()
      const opts = (v?: number) =>
        reduce ? { duration: 0.18, ease: 'easeOut' as const } : { type: 'spring' as const, bounce: 0, visualDuration: 0.42, velocity: v }
      // X and Y run as separate springs so each keeps its own velocity.
      if (to.x !== undefined) running.current.push(animate(x, to.x, opts(velocity?.x)))
      if (to.y !== undefined) running.current.push(animate(y, to.y, opts(velocity?.y)))
      if (to.s !== undefined) running.current.push(animate(s, to.s, opts()))
    },
    [reduce, s, stop, x, y],
  )

  /** Allowed pan range at scale k: some of the tree always stays on screen. */
  const limits = useCallback(
    (k: number) => {
      const el = viewport.current
      const b = boundsRef.current
      const vw = el?.clientWidth ?? 1200
      const vh = el?.clientHeight ?? 800
      return {
        x: [PAD - b.maxX * k, vw - PAD - b.minX * k] as const,
        y: [PAD - b.maxY * k, vh - PAD - b.minY * k] as const,
        vw,
        vh,
      }
    },
    [viewport],
  )

  /** Frame a world rectangle, leaving room for the floating top bar and any open side panel. */
  const frame = useCallback(
    (r: { minX: number; minY: number; maxX: number; maxY: number }, opts: { maxScale?: number; instant?: boolean; right?: number } = {}) => {
      const el = viewport.current
      if (!el) return
      const vw = el.clientWidth
      const vh = el.clientHeight
      const narrow = vw < 640
      const top = topInset ?? (narrow ? 176 : 88)
      const side = narrow ? 16 : 72
      const bottom = bottomInset ?? (narrow ? 72 : 56)
      // Never let the reserved panel space swallow a small viewport.
      const right = Math.min(Math.max(0, opts.right ?? 0), vw * 0.45)
      const left = narrow ? side : Math.min(Math.max(side, leftInset ?? 0), vw * 0.45)
      const availW = Math.max(80, vw - left - right)
      const availH = Math.max(80, vh - top - bottom)
      const k = clamp(
        Math.min(availW / (r.maxX - r.minX), availH / (r.maxY - r.minY)),
        MIN_SCALE,
        opts.maxScale ?? 1.1,
      )
      const tx = left + availW / 2 - ((r.minX + r.maxX) / 2) * k
      const ty = top + availH / 2 - ((r.minY + r.maxY) / 2) * k
      touched.current = true
      if (opts.instant) {
        stop()
        x.set(tx)
        y.set(ty)
        s.set(k)
      } else spring({ x: tx, y: ty, s: k })
    },
    [s, spring, stop, viewport, x, y, topInset, bottomInset, leftInset],
  )

  /** Pan (without zooming) so a world rectangle is visible inside the safe area. */
  const reveal = useCallback(
    (r: { minX: number; minY: number; maxX: number; maxY: number }, opts: { top?: number; right?: number; bottom?: number; left?: number } = {}) => {
      const el = viewport.current
      if (!el) return
      const vw = el.clientWidth
      const vh = el.clientHeight
      const k = s.get()
      const narrow = vw < 640
      const top = opts.top ?? (narrow ? 176 : 88)
      const left = opts.left ?? 24
      const bottom = opts.bottom ?? 24
      const right = Math.min(Math.max(0, opts.right ?? 24), vw * 0.45)
      const availW = Math.max(80, vw - left - right)
      const availH = Math.max(80, vh - top - bottom)
      const tx = x.get()
      const ty = y.get()
      const boxL = tx + r.minX * k
      const boxR = tx + r.maxX * k
      const boxT = ty + r.minY * k
      const boxB = ty + r.maxY * k
      const boxW = boxR - boxL
      const boxH = boxB - boxT
      let dx = 0
      let dy = 0
      if (boxW <= availW) {
        if (boxL < left) dx = left - boxL
        else if (boxR > vw - right) dx = vw - right - boxR
      } else dx = left + (availW - boxW) / 2 - boxL
      if (boxH <= availH) {
        if (boxT < top) dy = top - boxT
        else if (boxB > vh - bottom) dy = vh - bottom - boxB
      } else dy = top + (availH - boxH) / 2 - boxT
      if (dx === 0 && dy === 0) return
      touched.current = true
      spring({ x: tx + dx, y: ty + dy })
    },
    [s, spring, viewport, x, y],
  )

  const zoomAt = useCallback(
    (factor: number, cx: number, cy: number, animated = false) => {
      const k0 = s.get()
      const k = clamp(k0 * factor, MIN_SCALE, MAX_SCALE)
      // Keep the world point under the cursor fixed.
      const wx = (cx - x.get()) / k0
      const wy = (cy - y.get()) / k0
      const tx = cx - wx * k
      const ty = cy - wy * k
      touched.current = true
      if (animated) spring({ x: tx, y: ty, s: k })
      else {
        stop()
        s.set(k)
        x.set(tx)
        y.set(ty)
      }
    },
    [s, spring, stop, x, y],
  )

  // Pointer drag with 1:1 tracking, rubber-banded edges and a momentum hand-off.
  useEffect(() => {
    const el = viewport.current
    if (!el) return
    // A drag can start anywhere, boxes included; only real controls opt out.
    // If the pointer moved, the click that follows is swallowed so it doesn't select.
    let swallowClick = false
    let drag: { id: number; ox: number; oy: number; px: number; py: number; moved: boolean; hist: { x: number; y: number; t: number }[] } | null = null

    const down = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest('[data-no-pan],button,a,input,textarea')) return
      stop() // grab the view mid-flight
      drag = { id: e.pointerId, ox: x.get(), oy: y.get(), px: e.clientX, py: e.clientY, moved: false, hist: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] }
    }
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return
      const dx = e.clientX - drag.px
      const dy = e.clientY - drag.py
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < 4) return
        drag.moved = true
        touched.current = true
        el.setPointerCapture(e.pointerId)
        el.dataset.panning = '1'
      }
      const L = limits(s.get())
      const band = (v: number, [lo, hi]: readonly [number, number], dim: number) =>
        v < lo ? lo + rubberband(v - lo, dim) : v > hi ? hi + rubberband(v - hi, dim) : v
      x.set(band(drag.ox + dx, L.x, L.vw))
      y.set(band(drag.oy + dy, L.y, L.vh))
      drag.hist.push({ x: e.clientX, y: e.clientY, t: e.timeStamp })
      if (drag.hist.length > 6) drag.hist.shift()
    }
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return
      const d = drag
      drag = null
      delete el.dataset.panning
      if (!d.moved) return
      swallowClick = true
      setTimeout(() => (swallowClick = false), 0)
      const a = d.hist[0]
      const b = d.hist[d.hist.length - 1]
      const dt = Math.max(1, b.t - a.t)
      const stale = e.timeStamp - b.t > 80 // finger stopped before lifting: no throw
      const vx = stale ? 0 : ((b.x - a.x) / dt) * 1000
      const vy = stale ? 0 : ((b.y - a.y) / dt) * 1000
      const L = limits(s.get())
      const tx = clamp(x.get() + project(vx), L.x[0], L.x[1])
      const ty = clamp(y.get() + project(vy), L.y[0], L.y[1])
      spring({ x: tx, y: ty }, { x: vx, y: vy })
    }
    // Wheel input. Trackpad two-finger scroll pans, pinch (ctrl+wheel) zooms,
    // a mouse wheel zooms at the cursor and Shift+wheel pans sideways.
    // Windows touchpads report step sizes like a mouse, so each gesture is
    // classified once at its start and only downgraded to "trackpad" later.
    let gesture: { mode: 'mouse' | 'pad'; last: number } | null = null
    let zoomAnim: AnimationPlaybackControls | null = null
    let zoomTarget = 0
    const isMouseStep = (e: WheelEvent) => {
      if (e.deltaMode === 1) return true
      const wd = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY
      const notched = wd === undefined ? Number.isInteger(e.deltaY) : wd !== 0 && Math.abs(wd) % 120 === 0
      return e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && notched
    }
    /** Short eased zoom toward a running target, anchored at the cursor. */
    const zoomToward = (factor: number, cx: number, cy: number) => {
      stop()
      const k0 = s.get()
      const base = zoomAnim ? zoomTarget : k0
      zoomTarget = clamp(base * factor, MIN_SCALE, MAX_SCALE)
      const kT = zoomTarget
      const wx = (cx - x.get()) / k0
      const wy = (cy - y.get()) / k0
      zoomAnim?.stop()
      const apply = (k: number) => {
        s.set(k)
        x.set(cx - wx * k)
        y.set(cy - wy * k)
      }
      if (reduce) return apply(kT)
      zoomAnim = animate(0, 1, {
        duration: 0.16,
        ease: [0.2, 0.8, 0.2, 1],
        onUpdate: (t) => apply(Math.exp(Math.log(k0) + (Math.log(kT) - Math.log(k0)) * t)),
        onComplete: () => (zoomAnim = null),
      })
    }
    const wheel = (e: WheelEvent) => {
      // Panels and controls marked data-no-pan scroll themselves (e.g. the Tune panel).
      if ((e.target as Element | null)?.closest?.('[data-no-pan]')) return
      e.preventDefault()
      touched.current = true
      const rect = el.getBoundingClientRect()
      const cx = e.clientX - rect.left
      const cy = e.clientY - rect.top
      if (e.ctrlKey) {
        // Pinch on a trackpad, or Ctrl+wheel on a mouse: zoom immediately so it tracks the fingers.
        zoomAnim?.stop()
        zoomAnim = null
        zoomAt(Math.exp(-clamp(e.deltaY, -40, 40) * 0.012), cx, cy)
        return
      }
      const now = e.timeStamp
      if (!gesture || now - gesture.last > 220) gesture = { mode: isMouseStep(e) ? 'mouse' : 'pad', last: now }
      else if (gesture.mode === 'mouse' && !isMouseStep(e)) gesture.mode = 'pad'
      gesture.last = now

      if (gesture.mode === 'mouse' && !e.shiftKey) {
        zoomToward(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), cx, cy)
        return
      }
      zoomAnim?.stop()
      zoomAnim = null
      stop()
      const dx = e.shiftKey && gesture.mode === 'mouse' ? e.deltaY : e.deltaX
      const dy = e.shiftKey && gesture.mode === 'mouse' ? 0 : e.deltaY
      const L = limits(s.get())
      x.set(clamp(x.get() - dx, L.x[0], L.x[1]))
      y.set(clamp(y.get() - dy, L.y[0], L.y[1]))
    }
    const click = (e: MouseEvent) => {
      if (swallowClick) {
        e.stopPropagation()
        e.preventDefault()
        swallowClick = false
      }
    }
    el.addEventListener('click', click, true)
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('click', click, true)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
    }
  }, [limits, reduce, s, spring, stop, viewport, x, y, zoomAt])

  return { x, y, s, frame, zoomAt, reveal, touched }
}
