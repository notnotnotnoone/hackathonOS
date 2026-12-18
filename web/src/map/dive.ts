// Camera-only dive and climb helpers. Nothing here changes what the map shows:
// a dive frames a box with its children, a climb frames the parent box.

import { useEffect, type RefObject } from 'react'
import type { MapNode } from './data'
import type { Bounds, LaidNode } from './layout'
import { trail } from './team'

/** Most zoom a dive into a box with children will use, so its subtree fills the screen. */
export const DIVE_MAX_SCALE = 1.2
/** Leaf boxes have no children to frame, so a dive brings them close up to this scale. */
export const LEAF_MAX_SCALE = 1.8

export const hasChildren = (node: MapNode | undefined) => !!node?.children?.length

/** World rectangle of a box and every laid-out box under it. */
export function boundsOfSubtree(nodes: LaidNode[], id: string): Bounds | null {
  const byId = new Map(nodes.map((b) => [b.id, b]))
  const members = nodes.filter((b) => {
    let cur: LaidNode | undefined = b
    while (cur) {
      if (cur.id === id) return true
      cur = cur.parentId ? byId.get(cur.parentId) : undefined
    }
    return false
  })
  if (!members.length) return null
  return {
    minX: Math.min(...members.map((b) => b.x - b.w / 2)),
    maxX: Math.max(...members.map((b) => b.x + b.w / 2)),
    minY: Math.min(...members.map((b) => b.y)),
    maxY: Math.max(...members.map((b) => b.y + b.h)),
  }
}

/** Dive framing: children fill the screen; a leaf stops at a comfortable close-up. */
export function diveMaxScale(node: MapNode | undefined): number {
  return hasChildren(node) ? DIVE_MAX_SCALE : LEAF_MAX_SCALE
}

export interface ClimbTarget {
  /** Fit the whole map instead of a box. */
  wholeMap: boolean
  /** Box to frame when wholeMap is false; null for the whole map. */
  box: string | null
}

/**
 * One Escape climb: the parent of the box currently framed. A top-level box
 * (or the whole map already) climbs to the whole map.
 */
export function climbTarget(root: MapNode, from: string | null): ClimbTarget {
  if (!from) return { wholeMap: true, box: null }
  const path = trail(root, from)
  if (path.length <= 1) return { wholeMap: true, box: null }
  const parent = path[path.length - 2]
  if (parent.id === root.id) return { wholeMap: true, box: null }
  return { wholeMap: false, box: parent.id }
}

/** Should a dive open a folded box first so its children can be framed? */
export function needsExpandForDive(node: MapNode | undefined, expanded: Set<string>): boolean {
  return hasChildren(node) && !expanded.has(node!.id)
}

const DOUBLE_CLICK_MS = 600
const DOUBLE_CLICK_SLOP = 8

/**
 * Double-click handled at the second press, so the first click can still act at
 * once (select, nudge, open panel) without the moving box or the panel it opens
 * swallowing the second press. The dive fires on the box the first press hit;
 * the rest of that gesture's click events are swallowed.
 */
export function useDoubleClickDive(viewport: RefObject<HTMLDivElement | null>, onDive: (id: string) => void) {
  useEffect(() => {
    const el = viewport.current
    if (!el) return
    let pending: { id: string; x: number; y: number; t: number } | null = null
    let swallow = false
    let clearTimer = 0

    const down = (e: PointerEvent) => {
      if (e.button !== 0) return
      const now = performance.now()
      if (pending && now - pending.t <= DOUBLE_CLICK_MS && Math.hypot(e.clientX - pending.x, e.clientY - pending.y) <= DOUBLE_CLICK_SLOP) {
        const id = pending.id
        pending = null
        swallow = true
        // Keep this press from reaching the map's drag handler, which would stop the dive spring.
        e.stopPropagation()
        onDive(id)
        return
      }
      const target = e.target as HTMLElement | null
      const face = target?.closest?.('[data-box] [role="button"]')
      const box = face?.closest('[data-box]')
      const id = box?.getAttribute('data-box')
      if (!face || !id || target?.closest?.('button,a,input,textarea')) {
        pending = null
        return
      }
      pending = { id, x: e.clientX, y: e.clientY, t: now }
    }
    const move = (e: PointerEvent) => {
      if (!pending || !(e.buttons & 1)) return
      if (Math.hypot(e.clientX - pending.x, e.clientY - pending.y) > 4) pending = null
    }
    const up = () => {
      if (!swallow) return
      window.clearTimeout(clearTimer)
      // Let the click and double-click of this same gesture pass, then re-arm.
      clearTimer = window.setTimeout(() => (swallow = false), 0)
    }
    const swallowClick = (e: MouseEvent) => {
      if (!swallow) return
      e.stopPropagation()
      e.preventDefault()
    }
    el.addEventListener('pointerdown', down, true)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    el.addEventListener('click', swallowClick, true)
    el.addEventListener('dblclick', swallowClick, true)
    return () => {
      window.clearTimeout(clearTimer)
      el.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
      el.removeEventListener('click', swallowClick, true)
      el.removeEventListener('dblclick', swallowClick, true)
    }
  }, [viewport, onDive])
}
