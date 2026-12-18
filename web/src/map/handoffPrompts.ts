// Prompts to leave and to continue from a handoff note. STUB: the handoff-prompts task replaces
// the bodies; the signatures stay so the UI can import them now.
import type { ServerBox } from './api'

/** Copyable prompt that asks the agent holding `box` to commit, push and run hos handoff. */
export function leavePrompt(_box: ServerBox): string {
  return 'TODO handoff-prompts task'
}

/** Copyable prompt that starts a new agent from the handoff note on `box`. */
export function continuePrompt(_box: ServerBox): string {
  return 'TODO handoff-prompts task'
}
