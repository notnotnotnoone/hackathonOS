import type { MapNode } from './data'

/** Box size per tree depth. Higher levels are bigger and carry notes. */
export const SIZE = [
  { w: 900, h: 360 },
  { w: 680, h: 320 },
  { w: 320, h: 200 },
  { w: 270, h: 44 },
]
export const sizeAt = (depth: number) => SIZE[Math.min(depth, SIZE.length - 1)]

const SIBLING_GAP = [0, 220, 72, 0]
const LEVEL_GAP = [220, 120, 0, 0]
const COLUMN = { top: 48, gap: 14, indent: 30, spine: 14 }
/** Parts of a section sit two to a row, so boxes stay large when the whole map is in view. */
const GRID = { cols: 2, rowGap: 72 }

export interface LaidNode {
  id: string
  node: MapNode
  depth: number
  parentId?: string
  /** Centre x and top y in world units. */
  x: number
  y: number
  w: number
  h: number
  /** Children stack as a column under this box instead of spreading sideways. */
  column: boolean
  hasChildren: boolean
}

export interface LaidEdge {
  id: string
  from: string
  to: string
  d: string
  /** The same path collapsed to the parent's anchor, for grow and shrink. */
  dFrom: string
}

const isColumn = (n: MapNode) => !!n.children?.length && n.children.every((c) => !c.children?.length)

export function layoutTree(root: MapNode, expanded: Set<string>) {
  const nodes: LaidNode[] = []
  const edges: LaidEdge[] = []

  const open = (n: MapNode) => !!n.children?.length && expanded.has(n.id)

  const isGrid = (n: MapNode, depth: number) => depth === 1 && !isColumn(n)

  /** Height of a box together with everything open under it. */
  const height = (n: MapNode, depth: number): number => {
    const own = sizeAt(depth).h
    if (!open(n)) return own
    const kids = n.children!.map((c) => height(c, depth + 1))
    if (isColumn(n)) return own + COLUMN.top + kids.reduce((a, b) => a + b + COLUMN.gap, -COLUMN.gap)
    return own + LEVEL_GAP[Math.min(depth, 3)] + Math.max(...kids)
  }

  const width = (n: MapNode, depth: number): number => {
    const own = sizeAt(depth).w
    if (!open(n) || isColumn(n)) return own
    if (isGrid(n, depth)) {
      const cell = sizeAt(depth + 1).w
      return Math.max(own, cell * GRID.cols + SIBLING_GAP[2] * (GRID.cols - 1))
    }
    const kids = n.children!.map((c) => width(c, depth + 1))
    const total = kids.reduce((a, b) => a + b, 0) + SIBLING_GAP[Math.min(depth + 1, 3)] * (kids.length - 1)
    return Math.max(own, total)
  }

  const curve = (x1: number, y1: number, x2: number, y2: number) => {
    const my = (y1 + y2) / 2
    return `M ${x1} ${y1} C ${x1} ${my} ${x2} ${my} ${x2} ${y2}`
  }
  const elbow = (x1: number, y1: number, x2: number, y2: number) =>
    `M ${x1} ${y1} C ${x1} ${y2} ${x1 + 2} ${y2} ${x2} ${y2}`
  const point = (x: number, y: number) => `M ${x} ${y} C ${x} ${y} ${x} ${y} ${x} ${y}`

  const place = (n: MapNode, depth: number, cx: number, y: number, parentId?: string) => {
    const { w, h } = sizeAt(depth)
    const column = isColumn(n)
    nodes.push({ id: n.id, node: n, depth, parentId, x: cx, y, w, h, column, hasChildren: !!n.children?.length })
    if (!open(n)) return
    const bottom = y + h

    if (column) {
      const spineX = cx - w / 2 + COLUMN.spine
      let cy = bottom + COLUMN.top
      for (const c of n.children!) {
        const cs = sizeAt(depth + 1)
        const left = cx - w / 2 + COLUMN.indent
        place(c, depth + 1, left + cs.w / 2, cy, n.id)
        edges.push({
          id: `${n.id}>${c.id}`,
          from: n.id,
          to: c.id,
          d: elbow(spineX, bottom, left, cy + cs.h / 2),
          dFrom: point(spineX, bottom),
        })
        cy += cs.h + COLUMN.gap
      }
      return
    }

    if (isGrid(n, depth)) {
      const cs = sizeAt(depth + 1)
      const kids = n.children!
      let rowY = bottom + LEVEL_GAP[1]
      for (let i = 0; i < kids.length; i += GRID.cols) {
        const row = kids.slice(i, i + GRID.cols)
        row.forEach((c, j) => {
          const alone = row.length === 1
          const side = j === 0 ? -1 : 1
          const ccx = alone ? cx : cx + side * (cs.w / 2 + SIBLING_GAP[2] / 2)
          place(c, depth + 1, ccx, rowY, n.id)
          // A trunk runs down the middle gutter and branches into each box.
          edges.push({
            id: `${n.id}>${c.id}`,
            from: n.id,
            to: c.id,
            d: alone ? curve(cx, bottom, cx, rowY) : elbow(cx, bottom, ccx - side * (cs.w / 2), rowY + cs.h / 2),
            dFrom: point(cx, bottom),
          })
        })
        rowY += Math.max(...row.map((c) => height(c, depth + 1))) + GRID.rowGap
      }
      return
    }

    const gap = SIBLING_GAP[Math.min(depth + 1, 3)]
    const widths = n.children!.map((c) => width(c, depth + 1))
    const total = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1)
    let left = cx - total / 2
    const childY = bottom + LEVEL_GAP[Math.min(depth, 3)]
    n.children!.forEach((c, i) => {
      const ccx = left + widths[i] / 2
      place(c, depth + 1, ccx, childY, n.id)
      edges.push({
        id: `${n.id}>${c.id}`,
        from: n.id,
        to: c.id,
        d: curve(cx, bottom, ccx, childY),
        dFrom: point(cx, bottom),
      })
      left += widths[i] + gap
    })
  }

  place(root, 0, 0, 0)

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const b of nodes) {
    minX = Math.min(minX, b.x - b.w / 2)
    maxX = Math.max(maxX, b.x + b.w / 2)
    minY = Math.min(minY, b.y)
    maxY = Math.max(maxY, b.y + b.h)
  }
  return { nodes, edges, bounds: { minX, minY, maxX, maxY } }
}

export type Bounds = ReturnType<typeof layoutTree>['bounds']
