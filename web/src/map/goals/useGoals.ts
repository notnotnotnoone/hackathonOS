// Goals data for one map api, plus what the rail has open, hovered and locked.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { GoalOp, MapApi } from '../api'
import type { GoalsData } from '../goalTypes'
import { findGoal } from './goalsView'

const POLL_MS = 5000
/** No good answer for this long and the list is marked old, even if nothing has failed yet. */
const STALE_MS = 12_000
/** A refusal stays readable at least this long, even while the server keeps answering. */
const REFUSAL_MS = 8000

/** The same answer keeps the same object, so a quiet poll does not re-render the map. */
const keep = (prev: GoalsData | null, next: GoalsData) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next)

export function useGoals(api: MapApi, reachable: boolean) {
  const available = typeof api.goals === 'function'
  const [data, setData] = useState<GoalsData | null>(null)
  const [failed, setFailed] = useState(false)
  const [late, setLate] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Until when a good answer leaves the error alone. */
  const errorHeld = useRef(0)
  /** Typed but unsaved titles, kept here so no form that goes away takes the words with it. */
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<Record<string, boolean>>({})
  const inFlight = useRef(new Set<string>())
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 900)
  const [lockedId, setLockedId] = useState<string | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const lastGood = useRef(0)
  /** Bumped by every pushed or saved answer, so a slower poll cannot put an older list back. */
  const version = useRef(0)
  const current = useRef(api)
  current.current = api

  const answered = useCallback(() => {
    lastGood.current = Date.now()
    setFailed(false)
    setLate(false)
    if (Date.now() >= errorHeld.current) setError(null)
  }, [])

  const receive = useCallback((next: GoalsData) => {
    version.current++
    setData((prev) => keep(prev, next))
    answered()
  }, [answered])

  useEffect(() => {
    setData(null)
    setFailed(false)
    setLate(false)
    setError(null)
    setDrafts({})
    setSaving({})
    inFlight.current.clear()
    setLockedId(null)
    setPreviewId(null)
    const read = api.goals?.bind(api)
    if (!read) return
    let alive = true
    let loading = false
    lastGood.current = Date.now()
    const pull = async () => {
      if (loading) return
      loading = true
      const before = version.current
      try {
        const next = await read()
        if (!alive) return
        answered()
        if (before === version.current) setData((prev) => keep(prev, next))
      } catch {
        if (alive) setFailed(true)
      } finally {
        loading = false
      }
    }
    void pull()
    const poll = window.setInterval(() => void pull(), POLL_MS)
    const clock = window.setInterval(() => setLate(Date.now() - lastGood.current > STALE_MS), 2000)
    return () => {
      alive = false
      window.clearInterval(poll)
      window.clearInterval(clock)
    }
  }, [api, answered])

  /** Resolves true when the change was saved; otherwise `error` says why. */
  const send = useCallback(
    async (op: GoalOp): Promise<boolean> => {
      if (!api.sendGoal) return false
      setError(null)
      try {
        const next = await api.sendGoal(op)
        if (current.current !== api) return false
        receive(next)
        return true
      } catch (e) {
        if (current.current !== api) return false
        const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError' || e.name === 'TypeError')
        errorHeld.current = timedOut ? 0 : Date.now() + REFUSAL_MS
        setError(timedOut ? 'The server did not answer. Check it and try again.' : e instanceof Error ? e.message : 'Could not save that.')
        return false
      }
    },
    [api, receive],
  )

  const setDraft = useCallback((key: string, value: string | null) => {
    setDrafts((all) => {
      const next = { ...all }
      if (value === null) delete next[key]
      else next[key] = value
      return next
    })
  }, [])

  /** Send a typed title. The words are dropped only once the server has them. */
  const saveDraft = useCallback(
    async (key: string, op: GoalOp) => {
      if (inFlight.current.has(key)) return false
      inFlight.current.add(key)
      setSaving((all) => ({ ...all, [key]: true }))
      const ok = await send(op)
      inFlight.current.delete(key)
      setSaving((all) => ({ ...all, [key]: false }))
      if (ok) setDraft(key, null)
      return ok
    },
    [send, setDraft],
  )

  const locked = data ? findGoal(data.goals, lockedId) : null
  const preview = data ? findGoal(data.goals, previewId) : null

  return {
    available,
    data,
    stale: !!data && (failed || late || !reachable),
    failed,
    error,
    receive,
    send,
    drafts,
    saving,
    setDraft,
    saveDraft,
    open,
    /** The viewer opens or collapses the rail. Collapsing it also lets go of the locked goal. */
    setOpen: useCallback((next: boolean) => {
      setOpen(next)
      setPreviewId(null)
      if (!next) setLockedId(null)
    }, []),
    /** Out of the way for a phone-sized panel; the locked goal and its rings stay. */
    fold: useCallback(() => {
      setOpen(false)
      setPreviewId(null)
    }, []),
    locked,
    lock: useCallback((id: string | null) => {
      setError(null)
      setPreviewId(null)
      setLockedId(id)
    }, []),
    setPreviewId,
    /** The goal whose parts are tagged on the map: the one under the pointer or focus, else the locked one. */
    shown: preview ?? locked,
  }
}

export type GoalsState = ReturnType<typeof useGoals>
