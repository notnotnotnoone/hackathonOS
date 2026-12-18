// Helpers over the live MapNode tree: who is here, who holds what, and the
// copy-paste prompt for one box. State comes from the server via api.ts.

import { PEOPLE, type MapNode } from './data'
import { find } from './sim'

export interface Need {
  id: string
  from: string
  box: string | null
  text: string
  /** Person who created the entry (from the key on shared servers). */
  by?: string
}

export interface Worker {
  box: string
  who: string
  stale: boolean
  silentFor?: number
}

const KEY = 'hos-who'
export const loadWho = () => {
  try {
    const v = localStorage.getItem(KEY)
    return v && v in PEOPLE ? v : 'Owner'
  } catch {
    return 'Owner'
  }
}
export const saveWho = (who: string) => {
  try {
    localStorage.setItem(KEY, who)
  } catch {
    /* storage blocked: the choice lasts until reload */
  }
}

/** For every box, who is working on it or anywhere under it. Claims roll up to the top. */
export function workers(root: MapNode) {
  const out = new Map<string, Worker[]>()
  const walk = (n: MapNode): Worker[] => {
    const own: Worker[] = n.claim
      ? [{ box: n.id, who: n.claim.who, stale: !!n.claim.silentFor, silentFor: n.claim.silentFor }]
      : []
    const all = own.concat((n.children ?? []).flatMap(walk))
    if (all.length) out.set(n.id, all)
    return all
  }
  walk(root)
  return out
}

/** Ids from the app down to this box. */
export function trail(root: MapNode, id: string): MapNode[] {
  if (root.id === id) return [root]
  for (const c of root.children ?? []) {
    const rest = trail(c, id)
    if (rest.length) return [root, ...rest]
  }
  return []
}

/** The app and its sections are the owner's; parts below them can be claimed. */
export const ownerHeld = (root: MapNode, id: string) => trail(root, id).length <= 2

export function canClaim(root: MapNode, id: string) {
  const path = trail(root, id)
  const node = path[path.length - 1]
  if (!node || path.length <= 2 || node.state === 'built') return false
  return !path.some((n) => n.claim) && !workers(node).has(id)
}

export function boxPrompt(root: MapNode, links: [string, string][], id: string) {
  const path = trail(root, id)
  const node = path[path.length - 1]
  const connects = links
    .filter((l) => l.includes(id))
    .map(([a, b]) => find(root, a === id ? b : a)?.title)
    .filter(Boolean)
  const describe = (n: MapNode) => `- ${n.title}${n.note ? `: ${n.note}` : ' (no note, you decide)'}`
  return `Work on one part of our app.

IDEA: ${root.note ?? '(none written)'}

YOUR PART: ${path.map((n) => n.title).join(' > ')}
${[node, ...(node.children ?? [])].map(describe).join('\n')}
${connects.length ? `CONNECTS TO: ${connects.join(', ')}\n` : ''}
Read AGENTS.md first and copy the structure and look of the working code. Stay inside your part. If you need to change another part, a connection or a shared data shape, stop and tell me so I can flag it to the owner.`
}
