// Prompt builders for the North Star goals, rubric and bounty work.
// No DOM or network access, so plain Node can import this file in tests.
// The marker on the first line is the homing tag; only the fenced goal prompt
// changes code, so only it carries the shared report-protocol footer.

import type { Bounty, Goal } from './goalTypes'
import { RULES_REMINDER, reportProtocolFooter } from './prompts.ts'

export type FencedBox = { id: string; title: string; kind: 'direct' | 'ripple'; why: string }

/** Collapse whitespace (including newlines) so a title, id or reason stays on one line. */
function oneLine(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function goalId(goal: Goal): string {
  return oneLine(goal.id) || 'goal'
}

function goalLabel(goal: Goal): string {
  return `"${oneLine(goal.title) || 'Untitled'}"`
}

export function blastRadiusPrompt(goal: Goal): string {
  const id = goalId(goal)
  const subGoals = (goal.children ?? [])
    .map((child) => oneLine(child?.title))
    .filter(Boolean)
    .map((title) => `"${title}"`)
  const lines = [`[hos:goals/${id}]`, RULES_REMINDER, '', `Goal: ${goalLabel(goal)}`]
  if (subGoals.length) lines.push(`Sub-goals: ${subGoals.join(', ')}`)
  lines.push(
    'Work out which parts of our app this goal would change. Write no app code and do not edit any files.',
    '',
    'Read, in this order:',
    '1. The map boxes with `hos boxes`, and the goals with `hos goals`.',
    '2. The behaviors that mention those boxes, each with `hos behavior-show <name>`. Names are listed under "Behaviors for this box" in the AGENTS.md of each box folder (take only the name from there); an unknown name with no near match makes the command print the known names.',
    '3. The code the boxes and behaviors point to.',
    'Use the `hos` commands for map and behavior data; do not read local data files directly because other laptops do not have them.',
    '',
    'Return two lists:',
    '- direct: boxes whose code must change to meet the goal.',
    '- ripple: boxes that do not need to change but could break or behave differently because of the direct changes (timing, loading states, shared data, the demo path).',
    'Give one line of reason per box: why it changes (direct) or how the direct changes could affect it (ripple).',
    `Prefer fewer, surer entries. If nothing qualifies at all, save that with \`hos goal-touch ${id} --clear\`.',`,
    '',
    'Save with:',
    `  hos goal-touch ${id} --direct a,b --ripple c --why "c: reason"`,
    'Use the box ids from `hos boxes` in place of a, b and c, and repeat `--why "<box>: <reason>"` once for every box you list. A box in both lists counts as direct. Leave out `--direct` or `--ripple` entirely when that list is empty.',
    'Report the saved direct and ripple boxes with their reasons and the exact result from `hos goal-touch`. Do not edit any map or goal files by hand.',
  )
  return lines.join('\n')
}

export function fencedGoalPrompt(goal: Goal, boxes: FencedBox[]): string {
  const id = goalId(goal)
  const listed = boxes.length
    ? boxes
        .map((box) => {
          const boxId = oneLine(box.id) || 'box'
          const title = oneLine(box.title) || 'Untitled'
          const why = oneLine(box.why) || '(no reason given)'
          return `- ${boxId} "${title}" (${box.kind}): ${why}`
        })
        .join('\n')
    : '- (none listed yet: stop and report that this goal has no boxes)'

  return [
    `[hos:goals/${id}]`,
    RULES_REMINDER,
    '',
    `Goal: ${goalLabel(goal)}`,
    'Work on this goal: change only these boxes; if another box must change, stop and run `hos need "<question>"` instead of editing it.',
    '',
    'BOXES IN SCOPE (direct boxes must change; ripple boxes could break, so check them and edit only if needed):',
    listed,
    '',
    'Start of work:',
    '1. Read AGENTS.md and the code for each listed box.',
    '2. Always claim a box before editing it: run `hos claim <box id>` (the id at the start of each line above, not the title). Do not claim a ripple box you will not edit. If a claim fails because the box is held or the server is unreachable, stop and tell the human.',
    '3. Do not edit any box not listed above. If another box must change, stop and ask with `hos need "<question>"`.',
    '4. Update each box with `hos update <box id> --pct <0-100> "<what is done>" "<what is next>"` after every major step, and finish with `hos done <box id>` when it is verified.',
    '',
    reportProtocolFooter(),
  ].join('\n')
}

export function bountyTagPrompt(bounties: Bounty[]): string {
  const list = bounties.length
    ? bounties
        .map((bounty) => {
          const id = oneLine(bounty.id) || 'prize'
          const sponsor = oneLine(bounty.sponsor) || '(no sponsor)'
          const prize = oneLine(bounty.prize) || '(no prize)'
          const requirement = oneLine(bounty.requirement) || '(no requirement text)'
          return `- ${id}: ${sponsor} — ${prize}. Requirement: ${requirement}`
        })
        .join('\n')
    : '- (no prizes loaded yet)'

  return [
    '[hos:bounties]',
    RULES_REMINDER,
    '',
    'PRIZES:',
    list,
    '',
    'For each prize, work out which boxes could qualify. Write no app code and do not edit any files.',
    'Read the map with `hos boxes` and read the code of candidate boxes before deciding.',
    '',
    'Name boxes in two groups for each prize:',
    '- ready: boxes that already qualify as they are now (`--ready`).',
    '- near: boxes that nearly qualify (`--near`), with the smallest extra work that would make us eligible (`--work`).',
    'Use exact box ids from `hos boxes`. Give one line of smallest extra work per near box.',
    'If no box is ready or near, say so in your report and skip that prize. If it already has tags that no longer apply, clear them with `hos bounty-tag <prize id> --clear`.',
    'If a prize would need a new top-level system, do not tag it: list it separately for the owner.',
    '',
    'Save each tagged prize with:',
    '  hos bounty-tag b1 --ready a,b --near c --work "c: smallest extra work"',
    'Replace b1 with the prize id above, and repeat `--work "<box>: <smallest extra work>"` once per near box.',
    'Report every prize you tagged with its ready and near boxes, and list the prizes that need a new top-level system for the owner.',
  ].join('\n')
}

export function rubricImportPrompt(kind: 'rubric' | 'prizes'): string {
  if (kind === 'prizes') {
    return [
      '[hos:prizes]',
      RULES_REMINDER,
      '',
      'The owner will paste the sponsor prize list below this prompt. Turn that pasted text into our bounty list. Write no app code and do not edit any map files by hand.',
      '',
      'Rules:',
      '- Read the pasted prize list word for word. Keep every sponsor requirement text word for word; never paraphrase, shorten or tidy the wording.',
      '- Run `hos goals` first to see the existing bounties and their ids. Existing bounties keep their id: if a sponsor and prize already exist, reuse the same id in the JSON. Leave "id" out for a new bounty so the server assigns one.',
      '- `hos bounties-set` replaces the whole list. Include every existing bounty from `hos goals`, with its id and exact text, plus the new ones. Remove one only if the owner asks.',
      '- If a sponsor or prize name is over 200 characters or a requirement over 1000, ask the owner what to do; never cut it yourself.',
      '- Keep each prize as one object with "sponsor", "prize" and "requirement" (and "id" only for existing bounties). Do not add boxes or tags; bounty tagging comes later with `hos bounty-tag`.',
      '- Write the JSON array to a file outside the repo (for example in your temp directory); never write it inside the repo.',
      '- The JSON must be an array, for example:',
      '  [{"id":"b1","sponsor":"Sponsor name","prize":"Prize name","requirement":"Sponsor requirement text, exactly as written."}]',
      '  Omit "id" for every new prize.',
      '',
      'Save with:',
      '  hos bounties-set <file>',
      'Then report the saved prizes with their ids and the exact result from `hos bounties-set`.',
      '',
      'PASTED PRIZE LIST (the owner pastes it below this prompt):',
    ].join('\n')
  }

  return [
    '[hos:rubric]',
    RULES_REMINDER,
    '',
    'The owner will paste the event judging rubric below this prompt. Turn that pasted text into our judging rubric. Write no app code and do not edit any map files by hand.',
    '',
    'Rules:',
    '- Read the pasted text word for word and split it into the rubric categories it names, keeping each category name as written.',
    '- Each category has a percentage weight. Keep the weights summing to 100.',
    '- If the weights do not sum to 100, or a weight is missing or unclear, ask the owner in chat and stop: do not guess a weight and do not save anything until they answer.',
    '- Write the JSON array to a file outside the repo (for example in your temp directory); never write it inside the repo.',
    '- The JSON must be an array of objects with exactly "name" (string) and "weight" (number), for example:',
    '  [{"name":"Working demo","weight":40},{"name":"Design","weight":30},{"name":"Technical depth","weight":30}]',
    '',
    'Save with:',
    '  hos rubric-set <file>',
    'Then report the saved categories, their weights and the exact result from `hos rubric-set`.',
    '',
    'PASTED RUBRIC TEXT (the owner pastes it below this prompt):',
  ].join('\n')
}
