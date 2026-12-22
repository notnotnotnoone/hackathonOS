export type Touch = { direct: string[]; ripple: string[]; why: Record<string, string>; at: string }
export type Goal = { id: string; title: string; children: Goal[]; touch: Touch | null }
export type RubricCategory = { name: string; weight: number }
export type BountyTag = { box: string; fit: 'ready' | 'near'; work: string }
export type Bounty = { id: string; sponsor: string; prize: string; requirement: string; boxes: BountyTag[] }
export type GoalsData = { goals: Goal[]; rubric: RubricCategory[]; bounties: Bounty[]; problems: string[] }
