// Command overview grouping and state rules. Run: node scripts/test_session_view.mjs
// Needs Node 22.18 or newer: it imports the .ts file directly. Older Node 22 fails on the import.
import assert from 'node:assert/strict'
import { fuelText, groupSessions, normalizeSessions, sessionState, silentFor } from '../web/src/map/sessionsView.ts'

const now = Date.parse('2026-12-22T12:00:00Z')
const ago = (minutes) => new Date(now - minutes * 60_000).toISOString()

assert.equal(sessionState(ago(1.9), now), 'live')
assert.equal(sessionState(ago(2), now), 'idle')
assert.equal(sessionState(ago(19.9), now), 'idle')
assert.equal(sessionState(ago(20), now), 'quiet')
assert.equal(sessionState(ago(24 * 60 - 1), now), 'quiet')
assert.equal(sessionState(ago(24 * 60), now), 'past')
console.log('  ok  state boundaries')

assert.equal(silentFor(ago(0.5), now), 'now')
assert.equal(silentFor(ago(12), now), '12m')
assert.equal(silentFor(ago(200), now), '3h')
assert.equal(silentFor(ago(3000), now), '2d')
assert.equal(fuelText({ input: 0, output: 0 }), 'no token data')
assert.equal(fuelText({ input: 48_200, output: 900 }), 'used 48k in, 900 out')
assert.equal(fuelText({ input: 1_250_000, output: 999_900 }), 'used 1.3M in, 1.0M out')
console.log('  ok  silence and fuel text')

const s = (id, person, box, minutes) => ({ id, person, box, lastActivityAt: ago(minutes) })
const payload = normalizeSessions({
  now: ago(0),
  sessions: [
    s('claude:old', 'Ann', 'a', 5000),
    s('claude:1', 'Jon', 'quiz', 30),
    s('opencode:2', 'Maya', 'voice', 1),
    s('claude:3', 'Maya', null, 10),
    s('claude:4', 'Maya', 'voice', 40),
    s('claude:5', 'Maya', 'voice', 3000),
    { id: 'claude:bad' },
    null,
  ],
})
assert.equal(payload.sessions.length, 6)
assert.equal(payload.sessions[2].harness, 'opencode')
const groups = groupSessions(payload.sessions, now)
assert.deepEqual(groups.map((g) => g.person), ['Maya', 'Jon', 'Ann'])
assert.deepEqual(groups[0].boxes.map((b) => [b.box, b.sessions.map((x) => x.id)]), [
  ['voice', ['opencode:2', 'claude:4']],
  [null, ['claude:3']],
])
assert.deepEqual(groups[0].past.map((x) => x.id), ['claude:5'])
assert.equal(groups[2].boxes.length, 0)
assert.deepEqual(normalizeSessions(null).sessions, [])
console.log('  ok  grouping by person then box, past split off')
console.log('session view tests passed')
