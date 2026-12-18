import type { ServerMap } from './api'

const STATUS_LABEL: Record<string, string> = { ghost: 'Planned', building: 'Being built', solid: 'Built' }

const linkKey = ([a, b]: [string, string]) => [a, b].sort().join('|')

function short(text: string, max = 48): string {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

/** One plain-English line describing the change that turned `from` into `to`. */
export function describeRestore(from: ServerMap, to: ServerMap): string {
  const changes: string[] = []
  const fromBoxes = new Map(from.boxes.map((b) => [b.id, b]))
  const toBoxes = new Map(to.boxes.map((b) => [b.id, b]))

  for (const b of to.boxes) {
    const old = fromBoxes.get(b.id)
    if (!old) {
      changes.push(`added “${b.title || 'Untitled'}”`)
      continue
    }
    if (old.title !== b.title) changes.push(`renamed “${old.title}” to “${b.title}”`)
    else if (old.status !== b.status) changes.push(`marked “${b.title}” as ${STATUS_LABEL[b.status] ?? b.status}`)
    else if (old.note !== b.note) changes.push(`edited the note on “${b.title}”`)
    else if (old.owner !== b.owner) {
      if (!b.owner) changes.push(`released “${b.title}”`)
      else if (!old.owner) changes.push(`claimed “${b.title}”`)
      else changes.push(`changed who is on “${b.title}”`)
    } else if (old.parent !== b.parent) changes.push(`moved “${b.title}”`)
  }
  for (const b of from.boxes) if (!toBoxes.has(b.id)) changes.push(`removed “${b.title}”`)

  if (from.idea !== to.idea) changes.push('changed the idea')
  if (from.open !== to.open) changes.push(to.open ? 'opened the map' : 'closed the map')

  const titleOf = (id: string) => toBoxes.get(id)?.title || fromBoxes.get(id)?.title || id
  const fromLinks = new Set(from.links.map(linkKey))
  const toLinks = new Set(to.links.map(linkKey))
  for (const l of to.links) {
    if (!fromLinks.has(linkKey(l))) changes.push(`linked “${titleOf(l[0])}” and “${titleOf(l[1])}”`)
  }
  for (const l of from.links) {
    if (!toLinks.has(linkKey(l))) changes.push(`unlinked “${titleOf(l[0])}” and “${titleOf(l[1])}”`)
  }
  if (from.slice.join('|') !== to.slice.join('|')) changes.push('changed the traced slice')

  const fromNeeds = new Map(from.needs.map((n) => [n.id, n]))
  const toNeeds = new Map(to.needs.map((n) => [n.id, n]))
  for (const n of to.needs) {
    if (!fromNeeds.has(n.id)) changes.push(`added “${short(n.text)}” to Needs attention`)
  }
  for (const n of from.needs) {
    if (!toNeeds.has(n.id)) changes.push(`resolved “${short(n.text)}”`)
  }

  if (!changes.length) return 'the last change'
  if (changes.length <= 2) return changes.join(' and ')
  return `${changes.slice(0, 2).join(', ')} and ${changes.length - 2} more`
}
