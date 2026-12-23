// Fixed data contract for Spin's task roulette (0.7.0).
export type BoxKind = 'frontend' | 'backend'
export type Importance = 'hero' | 'core' | 'sidequest'
export type BoxTraits = { kind?: BoxKind; importance?: Importance; category?: string; tasteLocked?: boolean; sealed?: boolean }
export type Appetite = 'quick' | 'open'
export type Score = { total: number; importance: number; rubric: number; hunger: number; bounty: number; level: number }
export type Pick = { id: string; title: string; path: string; score: Score; why: string }
