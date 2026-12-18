// Prompts to leave and to continue from a handoff note. No runtime imports, so
// plain Node can import this file in tests without a build step.

import type { ServerBox } from './api'

/** The handoff note fields the map stores on a box (the api shape is added in parallel). */
export interface HandoffNote {
  done?: string
  next?: string
  gotchas?: string
  branch?: string
  commit?: string
}

/** The server stores `{ note: {done,next,gotchas}, branch, commit, who, at }`; the flat shape is also accepted. */
type RawHandoff = HandoffNote & { note?: HandoffNote | null }

type BoxWithHandoff = Omit<ServerBox, 'handoff'> & {
  handoff?: RawHandoff | null
  /** Optional precomputed box path, if the page ever supplies one. */
  path?: string
}

const RULES_REMINDER = 'Read AGENTS.md. Report with hos. Stay inside your box.'
const NOT_STATED = '(not stated)'

/** Collapse whitespace (including newlines) so a title or note stays on one line. */
function oneLine(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

/** Same slug rule as `hos`: lowercase words joined by hyphens. */
function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'box'
}

function boxTitle(box: ServerBox): string {
  return oneLine(box.title) || 'Untitled'
}

function boxPath(box: ServerBox): string {
  const explicit = oneLine((box as BoxWithHandoff).path)
  return explicit || slugify(oneLine(box.title))
}

function handoffNote(box: ServerBox): HandoffNote | null {
  const raw = (box as BoxWithHandoff).handoff
  if (!raw || typeof raw !== 'object') return null
  const inner = raw.note && typeof raw.note === 'object' ? raw.note : raw
  const note: HandoffNote = {
    done: oneLine(inner.done),
    next: oneLine(inner.next),
    gotchas: oneLine(inner.gotchas),
    branch: oneLine(raw.branch),
    commit: oneLine(raw.commit),
  }
  const hasAny = note.done || note.next || note.gotchas || note.branch || note.commit
  return hasAny ? note : null
}

function field(note: HandoffNote, key: keyof HandoffNote): string {
  return oneLine(note[key]) || NOT_STATED
}

/**
 * Copyable prompt for the agent currently holding `box`: stop cleanly, commit
 * and push the branch, then leave a handoff note with `hos handoff`.
 */
export function leavePrompt(box: ServerBox): string {
  const title = boxTitle(box)
  const path = boxPath(box)
  return `[hos:${path}]
${RULES_REMINDER}

You are the agent holding the box "${title}" (box path: ${path}).
Finish the work, or stop at a clean point that another agent can pick up.

When you stop:
1. Commit all your work on the current branch and push it to the remote. Never force-push.
2. Run this command with honest notes:
hos handoff ${path} --done "<what is done>" --next "<what is next>" --gotchas "<traps and gotchas>"
Replace each quoted placeholder with a short, specific sentence; write "none" if there is nothing to report.
3. If hos refuses because something is uncommitted or unpushed, fix that and run the same command again.
4. If hos cannot find the box name, choose from the names it suggests and run it again. Do not guess box names.

Do not mark the box done and do not release it yourself.
Reply with the box title, the branch and commit you pushed, and the exact result from hos handoff.`
}

/**
 * Copyable prompt that starts a new agent from the handoff note on `box`.
 * Falls back to a normal claim-first start when the box has no note.
 */
export function continuePrompt(box: ServerBox): string {
  const title = boxTitle(box)
  const path = boxPath(box)
  const note = handoffNote(box)

  if (!note) {
    const description = oneLine(box.note)
    const lines = [
      `[hos:${path}]`,
      RULES_REMINDER,
      '',
      `The box "${title}" (box path: ${path}) has no handoff note yet.`,
      'Start it normally from the beginning instead of from a note.',
    ]
    if (description) lines.push(`Box description: ${description}`)
    lines.push(
      'Claim the box first:',
      `hos claim ${path}`,
      'If claim fails because the box is already held or the server is unreachable, stop and tell the human.',
      '',
      'Work the box from start to finish:',
      '1. Read AGENTS.md and the box description before editing anything.',
      `2. After every major step run: hos update ${path} --pct <0-100> "<what is done>" "<what is next>"`,
      `3. When the box is finished and verified, run: hos done ${path}`,
      'If blocked or you need a change outside the box, run hos need "<question>" and say what you need.',
    )
    return lines.join('\n')
  }

  const { branch, commit } = note
  let checkoutLine: string
  if (branch && commit) {
    checkoutLine = `Check out branch ${branch} at commit ${commit}: run git checkout ${branch}, then git reset --hard ${commit} if HEAD is not that commit.`
  } else if (branch) {
    checkoutLine = `Check out branch ${branch}: run git checkout ${branch}.`
  } else if (commit) {
    checkoutLine = `Check out commit ${commit}: run git checkout ${commit}.`
  } else {
    checkoutLine = 'No branch or commit was named in the note; stay on the current branch and inspect git log -5.'
  }

  return `[hos:${path}]
${RULES_REMINDER}

Another agent worked on the box "${title}" (box path: ${path}) and left a handoff note.
Claim the box first:
hos claim ${path}
If claim fails because the box is already held or the server is unreachable, stop and tell the human.

Handoff note:
- Done: ${field(note, 'done')}
- Next: ${field(note, 'next')}
- Gotchas: ${field(note, 'gotchas')}
- Branch: ${field(note, 'branch')}
- Commit: ${field(note, 'commit')}

Start of work:
1. Run git fetch.
2. ${checkoutLine} If that branch or commit is missing, stop and tell the human instead of guessing.
3. Read the code and check it matches the note. If they disagree, trust the code and say so in your first update.
4. Continue from "Next" above. Do not redo what is marked done.
5. After every major step run: hos update ${path} --pct <0-100> "<what is done>" "<what is next>"
6. When the box is finished and verified, run: hos done ${path}
If blocked or you need a change outside the box, run hos need "<question>" and say what you need.`
}
