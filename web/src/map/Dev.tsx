// The dev panel: STUDIO/0's field lab sliders (labfield/FieldLab.tsx) plus HackathonOS's own switches.
// Press D or the TUNE key. Values apply live and persist.
import { X } from 'lucide-react'
import { useState } from 'react'
import { TUNE_DEFAULTS, tune } from '@/theme/field'
import { DEFAULTS, saveSettings, settings, type Settings } from '@/theme/settings'

type NumKey = Exclude<keyof Settings, 'colours'>
const GROUPS: [string, [NumKey, string, number, number, number][]][] = [
  ['Water', [
    ['water', 'Water strength', 0, 2, 0.05],
    ['waveC', 'Wave speed', 4, 30, 0.5],
    ['damp', 'Wave damping', 0.2, 4, 0.05],
    ['splash', 'Tap splash size', 0, 3, 0.05],
    ['wake', 'Drag wake strength', 0, 3, 0.05],
    ['dots', 'Dot size response', 0, 3, 0.05],
    ['refract', 'Colour shift', 0, 2, 0.05],
  ]],
  ['Colour', [
    ['colour', 'Colour reach', 0.3, 4, 0.05],
    ['intensity', 'Colour intensity', 0.3, 2, 0.05],
    ['noise', 'Shade noise', 0, 3, 0.05],
    ['drift', 'Drift speed', 0, 4, 0.05],
    ['blend', 'Blend width', 0.2, 4, 0.05],
  ]],
  ['Grid', [
    ['cell', 'Cell size', 8, 32, 1],
  ]],
  ['Motion and sound', [
    ['breathe', 'Folder breathing', 0, 2, 0.1],
    ['effects', 'Effects', 0, 1, 1],
    ['sound', 'Sound', 0, 1, 1],
  ]],
]

/** Push the stored values into the engine and the stylesheet. */
export function applySettings(s: Settings) {
  for (const k in TUNE_DEFAULTS) tune[k as keyof typeof TUNE_DEFAULTS] = s[k as keyof typeof TUNE_DEFAULTS]
  document.documentElement.style.setProperty('--breathe', String(s.breathe))
}

export function Dev({ sections, onChange, onClose, tests }: {
  sections: { id: string; title: string; colour: string }[]
  onChange: () => void
  onClose: () => void
  tests: [string, () => void][]
}) {
  const [vals, setVals] = useState<Settings>({ ...settings })
  const [copied, setCopied] = useState(false)
  const apply = (next: Settings) => {
    saveSettings(next)
    applySettings(next)
    setVals(next)
    onChange()
  }
  const json = JSON.stringify(vals)
  return (
    <aside data-no-pan className="material absolute top-[124px] bottom-16 left-4 flex w-72 flex-col rounded-[14px] text-xs">
      <header className="flex items-center justify-between px-3 py-2">
        <h2 className="font-dot text-base font-black tracking-[0.14em] uppercase">Tune</h2>
        <button aria-label="Close" onClick={onClose} className="press grid size-7 place-items-center rounded-[6px]">
          <X className="size-4" />
        </button>
      </header>
      <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-3" onWheel={(e) => e.stopPropagation()}>
        {GROUPS.map(([name, rows]) => (
          <section key={name} className="mt-2 border-t border-border pt-2">
            <h3 className="mb-1 font-bold tracking-[0.14em] text-muted-foreground uppercase">{name}</h3>
            {rows.map(([k, label, min, max, step]) => (
              <label key={k} className="mt-1.5 block">
                <span className="flex justify-between">
                  <button type="button" title="Reset" onClick={() => apply({ ...vals, [k]: DEFAULTS[k] })}>{label}</button>
                  <output className="font-bold tabular-nums">{vals[k].toFixed(step >= 1 ? 0 : 2)}</output>
                </span>
                <input type="range" className="w-full accent-foreground" min={min} max={max} step={step} value={vals[k]}
                  onChange={(e) => apply({ ...vals, [k]: +e.target.value })} />
              </label>
            ))}
          </section>
        ))}
        <section className="mt-2 border-t border-border pt-2">
          <h3 className="mb-1 font-bold tracking-[0.14em] text-muted-foreground uppercase">Folder colours</h3>
          {sections.map((s) => (
            <label key={s.id} className="mt-1 flex items-center justify-between">
              {s.title}
              <input type="color" value={vals.colours[s.id] ?? s.colour} onChange={(e) => apply({ ...vals, colours: { ...vals.colours, [s.id]: e.target.value } })} />
            </label>
          ))}
        </section>
        <section className="mt-2 flex flex-wrap gap-2 border-t border-border pt-2">
          {tests.map(([label, run]) => (
            <button key={label} type="button" className="press rounded-[6px] border border-border bg-card px-2 py-1 shadow-[0_2px_0_var(--plastic-edge)]" onClick={run}>{label}</button>
          ))}
        </section>
        <section className="mt-3 flex gap-2">
          <button type="button" className="press key" onClick={() => navigator.clipboard?.writeText(json).then(() => setCopied(true), () => setCopied(false))}>
            {copied ? 'Copied' : 'Copy'}<span className="cap">▸</span>
          </button>
          <button type="button" className="press key" style={{ ['--kc' as string]: 'var(--spec-8)' }} onClick={() => apply({ ...DEFAULTS, colours: {} })}>
            Reset<span className="cap">▸</span>
          </button>
        </section>
        <p className="mt-2 break-all text-[10px] text-muted-foreground select-text">{json}</p>
      </div>
    </aside>
  )
}
