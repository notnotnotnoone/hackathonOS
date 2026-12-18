// The dev panel: STUDIO/0's field lab sliders (labfield/FieldLab.tsx) plus HackathonOS's own switches.
// Press D or the TUNE key. Values apply live and persist.
import { RotateCcw, X } from 'lucide-react'
import { useState } from 'react'
import { TUNE_DEFAULTS, tune } from '@/theme/field'
import { DEFAULTS, saveSettings, settings, type Settings } from '@/theme/settings'
import { copyText } from './copy'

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
    ['intensity', 'Colour intensity', 0.1, 2, 0.05],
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
  const [undo, setUndo] = useState<Settings | null>(null)
  const [copied, setCopied] = useState(false)
  const apply = (next: Settings) => {
    saveSettings(next)
    applySettings(next)
    setVals(next)
    onChange()
  }
  const change = (next: Settings) => {
    setUndo(null)
    apply(next)
  }
  const resetAll = () => {
    setUndo({ ...vals, colours: { ...vals.colours } })
    apply({ ...DEFAULTS, colours: {} })
  }
  const undoReset = () => {
    if (!undo) return
    const prev = undo
    setUndo(null)
    apply(prev)
  }
  const json = JSON.stringify(vals)
  return (
    <aside data-no-pan aria-label="Tune" className="material absolute top-[132px] bottom-24 left-4 flex w-72 max-w-[calc(100vw-2rem)] flex-col rounded-[14px] text-xs">
      <header className="flex items-center justify-between px-3 py-2">
        <h2 className="font-dot text-base font-black tracking-[0.14em] uppercase">Tune</h2>
        <button aria-label="Close Tune" onClick={onClose} className="press grid size-11 place-items-center rounded-[6px]">
          <X className="size-4" />
        </button>
      </header>
      <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
        {GROUPS.map(([name, rows]) => (
          <section key={name} className="mt-2 border-t border-border pt-2">
            <h3 className="mb-1 font-bold tracking-[0.14em] text-muted-foreground uppercase">{name}</h3>
            {rows.map(([k, label, min, max, step]) => {
              const id = `tune-${k}`
              return (
                <div key={k} className="mt-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={id} className="cursor-pointer">{label}</label>
                    <span className="flex items-center gap-1.5">
                      <output className="font-bold tabular-nums">{vals[k].toFixed(step >= 1 ? 0 : 2)}</output>
                      <button
                        type="button"
                        title={`Reset ${label}`}
                        aria-label={`Reset ${label}`}
                        onClick={() => change({ ...vals, [k]: DEFAULTS[k] })}
                        className="press grid size-8 place-items-center rounded-[5px] text-muted-foreground hover:bg-secondary hover:text-foreground"
                      >
                        <RotateCcw className="size-3" />
                      </button>
                    </span>
                  </div>
                  <input id={id} type="range" className="w-full accent-foreground" min={min} max={max} step={step} value={vals[k]}
                    onChange={(e) => change({ ...vals, [k]: +e.target.value })} />
                </div>
              )
            })}
          </section>
        ))}
        <section className="mt-2 border-t border-border pt-2">
          <h3 className="mb-1 font-bold tracking-[0.14em] text-muted-foreground uppercase">Folder colours</h3>
          {sections.map((s) => (
            <label key={s.id} htmlFor={`tune-colour-${s.id}`} className="mt-1 flex items-center justify-between">
              {s.title}
              <input id={`tune-colour-${s.id}`} type="color" value={vals.colours[s.id] ?? s.colour} onChange={(e) => change({ ...vals, colours: { ...vals.colours, [s.id]: e.target.value } })} />
            </label>
          ))}
        </section>
        <section className="mt-2 flex flex-wrap gap-2 border-t border-border pt-2">
          {tests.map(([label, run]) => (
            <button key={label} type="button" className="press min-h-11 rounded-[6px] border border-border bg-card px-3 py-2 shadow-[0_2px_0_var(--plastic-edge)]" onClick={run}>{label}</button>
          ))}
        </section>
        <section className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="press key" onClick={() => void copyText(json, { title: 'Settings JSON' }).then((ok) => ok && setCopied(true))}>
            {copied ? 'Copied' : 'Copy'}<span className="cap">▸</span>
          </button>
          <button type="button" className="press key" style={{ ['--kc' as string]: 'var(--spec-8)' }} onClick={resetAll}>
            Reset<span className="cap">▸</span>
          </button>
          {undo && (
            <button type="button" className="press key" style={{ ['--kc' as string]: 'var(--spec-1)' }} onClick={undoReset}>
              Undo<span className="cap">▸</span>
            </button>
          )}
        </section>
        <p className="mt-2 break-all text-[10px] text-muted-foreground select-text">{json}</p>
      </div>
    </aside>
  )
}
