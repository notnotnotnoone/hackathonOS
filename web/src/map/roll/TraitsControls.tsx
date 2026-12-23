// Plain controls for a box's traits in the detail panel (Spin 0.7.0).
// Every change sends one `traits` op through the map's own queue.

import { useState } from 'react'
import type { RubricCategory } from '../goalTypes'
import type { BoxTraits } from './types'
import {
  IMPORTANCE_OPTIONS,
  KIND_OPTIONS,
  categoryChoices,
  categoryValue,
  resolveTraits,
  sealLabel,
  traitPatch,
  type TraitField,
  type TraitPatch,
} from './traitsView'

const FIELD = 'min-h-11 w-full rounded-[6px] border border-border bg-card px-2.5 text-xs select-text'
const KEY =
  'press inline-flex min-h-11 items-center rounded-[6px] border border-border bg-card px-3 py-2 text-xs font-medium hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const ON = 'border-transparent bg-foreground text-white hover:bg-foreground/90'

export function TraitsSection({
  box,
  rubric = [],
  onTraits,
}: {
  /** The box's current traits; absent fields mean the defaults. */
  box: BoxTraits
  /** Categories from GET /api/goals `rubric`. */
  rubric?: readonly RubricCategory[]
  /** Send one traits change; resolves false when it could not be saved. */
  onTraits: (patch: TraitPatch) => Promise<boolean>
}) {
  // Picked values that are still on their way; everything else follows the box.
  const [pending, setPending] = useState<TraitPatch>({})
  const [error, setError] = useState('')
  const local = resolveTraits({ ...box, ...pending } as BoxTraits)
  const saving = Object.keys(pending).length > 0

  const save = async (field: TraitField, value: unknown) => {
    const patch = traitPatch(field, value)
    if (!patch) return
    setPending((p) => ({ ...p, ...patch }))
    setError('')
    const ok = await onTraits(patch)
    setPending((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !(k in patch))) as TraitPatch)
    if (!ok) setError('Could not save that change. Check the server, then try again.')
  }

  const choices = categoryChoices(rubric, local.category)
  const category = categoryValue(choices, local.category)
  const seal = sealLabel(local)

  return (
    <div className="mt-4 border-t border-border pt-3" data-testid="traits-controls">
      <p className="text-xs font-medium text-muted-foreground">Traits</p>
      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
        Kind, importance and category shape this box&rsquo;s score in the roll.
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
          Kind
          <select
            aria-label="Box kind"
            value={local.kind}
            onChange={(e) => void save('kind', e.target.value)}
            className={FIELD}
          >
            {KIND_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
          Importance
          <select
            aria-label="Box importance"
            value={local.importance}
            onChange={(e) => void save('importance', e.target.value)}
            className={FIELD}
          >
            {IMPORTANCE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="mt-2 flex flex-col gap-1 text-[11px] text-muted-foreground">
        Category
        <select
          aria-label="Box category"
          value={category}
          onChange={(e) => void save('category', e.target.value)}
          className={FIELD}
        >
          <option value="">Not set</option>
          {choices.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-pressed={local.tasteLocked}
          onClick={() => void save('tasteLocked', !local.tasteLocked)}
          className={`${KEY} ${local.tasteLocked ? ON : ''}`}
          title="Taste-locked frontend boxes are left out of the roll, so agents leave visual work to the owner."
        >
          {local.tasteLocked ? 'Taste locked' : 'Taste lock'}
        </button>
        {seal && (
          <button
            type="button"
            onClick={() => void save('sealed', !local.sealed)}
            className={`${KEY} ${local.sealed ? ON : ''}`}
            title="Sealed backend boxes stay out of the roll until their behaviors change."
          >
            {seal}
          </button>
        )}
      </div>
      <p className="mt-1.5 min-h-4 text-[11px] leading-relaxed text-muted-foreground" aria-live="polite">
        {error ? (
          <span className="text-destructive">{error}</span>
        ) : saving ? (
          'Saving…'
        ) : seal && local.sealed ? (
          'Sealed: left out of the roll.'
        ) : (
          ''
        )}
      </p>
    </div>
  )
}
