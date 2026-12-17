// Everything the dev panel can tune, kept in localStorage.
import { TUNE_DEFAULTS } from './field'

export const DEFAULTS = {
  ...TUNE_DEFAULTS,
  breathe: 1,      // idle folder breathing, 0..2
  sound: 0,          // off: three laptops share one table
  effects: 1,      // sparks, ripples, shake, glitch
  colours: {} as Record<string, string>, // section id -> '#rrggbb'
}
export type Settings = typeof DEFAULTS

const KEY = 'hos-dev'
function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return { ...DEFAULTS, ...raw, colours: { ...raw.colours } }
  } catch {
    return { ...DEFAULTS, colours: {} }
  }
}
/** The live values: read every frame, so no React re-render is needed to apply them. */
export const settings: Settings = load()
export function saveSettings(next: Settings) {
  Object.assign(settings, next)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* storage blocked: the values still apply until reload */
  }
}
