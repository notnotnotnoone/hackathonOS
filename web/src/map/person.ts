// One identity model for the whole team: names are free-form, and a name
// deterministically picks an accessible colour and initial. No hard-coded people.

export const NAME_KEY = 'hos-name'
export const MAX_NAME = 40

/** Normalise a typed name: trim ends, collapse inner whitespace, cap at 40 chars. */
export function cleanName(raw: string): string {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME)
}

// Non-empty fallback used only when localStorage blocks writes.
let fallbackName: string | null = null

/** Read the stored name. Never throws when storage is blocked. */
export function storedName(): string {
  try {
    if (fallbackName !== null) return fallbackName
    return cleanName(localStorage.getItem(NAME_KEY) ?? '')
  } catch {
    return fallbackName ?? ''
  }
}

/** Save (or clear) the name. Never throws when storage is blocked. */
export function saveStoredName(name: string): void {
  const next = cleanName(name)
  try {
    if (next) localStorage.setItem(NAME_KEY, next)
    else localStorage.removeItem(NAME_KEY)
    fallbackName = null
  } catch {
    fallbackName = next
  }
}

/** Ten accessible saturated backgrounds; white text clears WCAG AA on every one. */
export const PERSON_PALETTE = [
  '#1d5fd8',
  '#0f766e',
  '#b45309',
  '#7c3aed',
  '#be123c',
  '#15803d',
  '#0369a1',
  '#c2410c',
  '#4338ca',
  '#9d174d',
] as const

export interface PersonStyle {
  initial: string
  color: string
  text: string
}

/** Stable 32-bit FNV-1a hash over the trimmed lowercase name. */
export function hashName(name: string): number {
  const s = cleanName(name).toLowerCase()
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Colour and initial come from the name itself. */
export function personOf(name: string): PersonStyle {
  const clean = cleanName(name)
  const initial = clean ? (Array.from(clean)[0] ?? '').toUpperCase() : ''
  return {
    initial,
    color: PERSON_PALETTE[hashName(clean) % PERSON_PALETTE.length],
    text: '#ffffff',
  }
}

/** Best-effort epoch milliseconds from a number, seconds, or ISO timestamp. */
export function lastSeenMs(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value > 1e12 ? value : value * 1000
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value)
    if (Number.isFinite(n)) return n > 1e12 ? n : n * 1000
    const parsed = Date.parse(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

/** Short human relative time for a last-seen value. */
export function formatLastSeen(value: unknown, now = Date.now()): string {
  const ms = lastSeenMs(value)
  if (ms === null) return 'a while ago'
  const seconds = Math.max(0, Math.round((now - ms) / 1000))
  if (seconds < 45) return 'just now'
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))}m ago`
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`
  return `${Math.round(seconds / 86400)}d ago`
}
