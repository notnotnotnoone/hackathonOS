import type { Bounty, Goal } from './goalTypes'

export type FencedBox = { id: string; title: string; kind: 'direct' | 'ripple'; why: string }

export function blastRadiusPrompt(goal: Goal): string {
  return `[hos:goals/${goal.id}]`
}

export function fencedGoalPrompt(goal: Goal, boxes: FencedBox[]): string {
  return `[hos:goals/${goal.id}]\n${boxes.map((b) => b.id).join(', ')}`
}

export function bountyTagPrompt(bounties: Bounty[]): string {
  return `[hos:bounties]\n${bounties.map((b) => b.id).join(', ')}`
}

export function rubricImportPrompt(kind: 'rubric' | 'prizes'): string {
  return `[hos:${kind}]`
}
