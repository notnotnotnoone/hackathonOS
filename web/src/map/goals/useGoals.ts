// Goals data for one map api, plus what the rail has open, hovered and locked.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { GoalOp, MapApi } from '../api'
import type { GoalsData } from '../goalTypes'
import { findGoal } from './goalsView'

const POLL_MS = 5000
/** No good answer for this long and the list is marked old, even if nothing has failed yet. */
const STALE_MS = 12_000

export function useGoals(api: MapApi, reachable: boolean) {
  const available = typeof api.goals === 'function'
  const [data, setData] = useState<GoalsData | null>(null)
  const [failed, setFailed] = useState(false)
  const [late, setLate] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 900)
  const [lockedId, setLockedId] = useState<string | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const lastGood = useRef(0)
  /** Bumped by every pushed or saved answer, so a slower poll cannot put an older list back. */
  const version = useRef(0)
  const current = useRef(api)
  current.current = api

  const receive = useCallback((next: GoalsData) => {
    version.current++
    lastGood.current = Date.now()
    setData(next)
    setFailed(false)
    setLate(false)
  }, [])

  useEffect(() => {
    setData(null)
    setFailed(false)
    setLate(false)
    setError(null)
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
        lastGood.current = Date.now()
        setFailed(false)
        setLate(false)
        if (before === version.current) setData(next)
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
  }, [api])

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
        setError(timedOut ? 'The server did not answer. Check it and try again.' : e instanceof Error ? e.message : 'Could not save that.')
        return false
      }
    },
    [api, receive],
  )

  const locked = data ? findGoal(data.goals, lockedId) : null
  const preview = data ? findGoal(data.goals, previewId) : null

  return {
    available,
    data,
    stale: !!data && (failed || late || !reachable),
    failed,
    error,
    clearError: () => setError(null),
    receive,
    send,
    open,
    setOpen: useCallback((next: boolean) => {
      setOpen(next)
      setLockedId(null)
      setPreviewId(null)
    }, []),
    locked,
    lock: useCallback((id: string | null) => {
      setError(null)
      setPreviewId(null)
      setLockedId(id)
    }, []),
    setPreviewId,
    /** The goal whose threads are on the map: the one under the pointer or focus, else the locked one. */
    shown: preview ?? locked,
  }
}

export type GoalsState = ReturnType<typeof useGoals>
