// Copyable prompts and display-time helpers for quiet claims, pings and handoffs.
// Paths mirror tools/hos.js so the prompts agents receive name boxes the same way `hos` does.
import { useEffect, useState } from 'react'
import type { ServerBox, LaptopSnapshot } from './api'
import { lastSeenMs } from './person'

/** Same slug rule as `hos`: lowercase, runs of non-alphanumerics become one dash. */
export function slugify(value: unknown): string {
  return (
    String(value ?? '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'box'
  )
}

/** Box id -> path like `voice/waveform`, built from parent links and titles. */
export function boxPathMap(boxes: ServerBox[]): Map<string, string> {
  const byId = new Map(boxes.map((b) => [b.id, b]))
  const cache = new Map<string, string>()
  const pathOf = (box: ServerBox, seen: Set<string>): string => {
    const known = cache.get(box.id)
    if (known !== undefined) return known
    if (seen.has(box.id)) return slugify(box.title)
    seen.add(box.id)
    const parent = box.parent ? byId.get(box.parent) : undefined
    const path = parent ? `${pathOf(parent, seen)}/${slugify(box.title)}` : slugify(box.title)
    cache.set(box.id, path)
    return path
  }
  for (const box of boxes) pathOf(box, new Set())
  return cache
}

/** Prompt that nudges the agent holding a quiet claim to report now. */
export function nudgePrompt(path: string): string {
  const ref = path.trim() || 'box'
  return `Run \`hos update ${ref} --pct N "done" "next"\` now and say what you are doing.`
}

/** Short reply prompt for a ping: gives the context and points at hos need / hos update. */
export function replyPrompt(ping: { from: string; text: string; boxPath?: string | null }): string {
  const from = ping.from.trim() || 'A teammate'
  const box = ping.boxPath?.trim() || null
  const context = box
    ? `${from} pinged you about ${box}: "${ping.text.trim()}"`
    : `${from} pinged you: "${ping.text.trim()}"`
  const reply = box
    ? `Reply from your agent: run \`hos need "<answer>"\` to answer ${from} for the whole team, or \`hos update ${box} --pct N "done" "next"\` if this is your box. Say what you are doing.`
    : `Reply from your agent: run \`hos need "<answer>"\` to answer ${from} for the whole team, or \`hos update <your box> --pct N "done" "next"\` if it is about a box you hold. Say what you are doing.`
  return `${context}\n${reply}`
}

/** Case-insensitive trimmed name match, used for pings addressed to the current person. */
export function sameName(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = (a ?? '').trim().toLowerCase()
  const y = (b ?? '').trim().toLowerCase()
  return !!x && x === y
}

/** Milliseconds from any timestamp shape the server sends (ISO text, seconds or ms). */
export function timestampMs(value: string | number | null | undefined): number | null {
  return lastSeenMs(value)
}

/** Whole minutes between a data timestamp and now, or null when the value is missing or malformed. */
export function minutesSince(at: string | number | null | undefined, now: number): number | null {
  const ms = timestampMs(at)
  if (ms === null) return null
  return Math.max(0, Math.floor((now - ms) / 60_000))
}

/** Short relative time from a data timestamp: "just now", "4 min ago", "2h ago", "3d ago". */
export function formatAgo(at: string | number | null | undefined, now: number): string {
  const ms = timestampMs(at)
  if (ms === null) return ''
  const seconds = Math.max(0, Math.round((now - ms) / 1000))
  if (seconds < 45) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

/** Countdown line for a quiet claim whose release time is known. */
export function releaseCountdown(releaseAt: string | null | undefined, now: number): string | null {
  const ms = timestampMs(releaseAt)
  if (ms === null) return null
  const remaining = ms - now
  if (remaining <= 0) return 'will be released now'
  return `will be released in ${Math.max(1, Math.ceil(remaining / 60_000))} min`
}

/**
 * Re-render on a slow interval so relative labels ("4 min ago", countdowns) stay fresh.
 * Display times are still computed only from timestamps in the data against this clock.
 */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (intervalMs <= 0) return
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

/** Commit count one person's laptop is behind origin/main, or 0 when unknown. */
export function laptopBehind(
  laptops: Record<string, LaptopSnapshot> | null | undefined,
  person: string | null | undefined,
): number {
  const name = (person ?? '').trim()
  if (!name || !laptops) return 0
  const key = Object.keys(laptops).find((k) => sameName(k, name))
  const behind = key ? laptops[key]?.behind : 0
  return typeof behind === 'number' && Number.isFinite(behind) && behind > 0 ? Math.floor(behind) : 0
}
