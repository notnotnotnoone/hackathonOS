// Pure logic for the command overview: parse /api/sessions, derive state, group by person then box.
// No imports, so plain Node can test it (scripts/test_session_view.mjs).

export type SessionState = 'live' | 'idle' | 'quiet' | 'past'

export interface AgentSession {
  id: string
  harness: string
  person: string
  laptop: string
  box: string | null
  branch: string | null
  lastActivityAt: string
  model: string | null
  tokens: { input: number; output: number }
}

export interface SessionsPayload {
  now: string
  sessions: AgentSession[]
}

export interface BoxGroup {
  box: string | null
  sessions: AgentSession[]
}

export interface PersonGroup {
  person: string
  /** Sessions active in the last 24 hours, grouped by box, most recent first. */
  boxes: BoxGroup[]
  /** Older sessions, most recent first. */
  past: AgentSession[]
}

const MINUTE = 60_000

export function sessionState(lastActivityAt: string, now: number): SessionState {
  const silent = now - Date.parse(lastActivityAt)
  if (silent < 2 * MINUTE) return 'live'
  if (silent < 20 * MINUTE) return 'idle'
  if (silent < 24 * 60 * MINUTE) return 'quiet'
  return 'past'
}

/** "now", "12m", "3h", "2d". */
export function silentFor(lastActivityAt: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(lastActivityAt)) / MINUTE))
  if (minutes < 1) return 'now'
  if (minutes < 60) return `${minutes}m`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h`
  return `${Math.floor(minutes / (24 * 60))}d`
}

function short(n: number): string {
  if (n < 1000) return String(n)
  if (n < 999_500) return `${Math.round(n / 1000)}k`
  return `${(n / 1_000_000).toFixed(1)}M`
}

/** What was used, never what is left. Harnesses without token logs say so instead of showing 0. */
export function fuelText(tokens: AgentSession['tokens']): string {
  if (!tokens.input && !tokens.output) return 'no token data'
  return `used ${short(tokens.input)} in, ${short(tokens.output)} out`
}

const HARNESS: Record<string, string> = { claude: 'Claude Code', opencode: 'OpenCode', antigravity: 'Antigravity' }
export const harnessName = (harness: string) => HARNESS[harness] ?? harness

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)
const count = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0)

export function normalizeSessions(raw: unknown): SessionsPayload {
  const body = (raw && typeof raw === 'object' ? raw : {}) as { now?: unknown; sessions?: unknown }
  const sessions: AgentSession[] = []
  for (const item of Array.isArray(body.sessions) ? body.sessions : []) {
    const s = (item ?? {}) as Record<string, unknown>
    const id = text(s.id)
    const lastActivityAt = text(s.lastActivityAt)
    if (!id || !lastActivityAt || Number.isNaN(Date.parse(lastActivityAt))) continue
    const tokens = (s.tokens ?? {}) as Record<string, unknown>
    sessions.push({
      id,
      harness: text(s.harness) ?? id.split(':')[0],
      person: text(s.person) ?? 'Unknown',
      laptop: text(s.laptop) ?? '',
      box: text(s.box),
      branch: text(s.branch),
      lastActivityAt,
      model: text(s.model),
      tokens: { input: count(tokens.input), output: count(tokens.output) },
    })
  }
  const now = text(body.now)
  return { now: now && !Number.isNaN(Date.parse(now)) ? now : new Date().toISOString(), sessions }
}

/** Person, then box. People and boxes are ordered by their latest activity. */
export function groupSessions(sessions: AgentSession[], now: number): PersonGroup[] {
  const newest = [...sessions].sort((a, b) => Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt))
  const people = new Map<string, PersonGroup>()
  for (const s of newest) {
    let group = people.get(s.person)
    if (!group) people.set(s.person, (group = { person: s.person, boxes: [], past: [] }))
    if (sessionState(s.lastActivityAt, now) === 'past') {
      group.past.push(s)
      continue
    }
    let box = group.boxes.find((b) => b.box === s.box)
    if (!box) group.boxes.push((box = { box: s.box, sessions: [] }))
    box.sessions.push(s)
  }
  // Someone with only past sessions goes below everyone active.
  return [...people.values()].sort((a, b) => Number(!a.boxes.length) - Number(!b.boxes.length))
}
