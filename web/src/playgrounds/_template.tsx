/**
 * COPY ME — playground template (ignored by discovery because the file starts with "_").
 *
 * How to add a playground:
 * 1. Copy this file to web/src/playgrounds/<task-id>.tsx using the roadmap task id
 *    (for example: wire-react-map-to-server.tsx). Do not edit any central list.
 * 2. Keep `export const meta = { title, blurb }`: the title and blurb show on the
 *    index at #/playgrounds, and the task id becomes the link #/playgrounds/<task-id>.
 * 3. Export a default React component named Playground. It previews ONE finished feature.
 *
 * Rules:
 * - Fake data only. No network (fetch to /api is blocked in the frame), no disk, no server.
 * - Never write to the real map, localStorage keys, or team state. Use useState only.
 * - The frame supplies the top bar, badge, error boundary and Reset (which remounts you).
 *
 * Look: reuse the project's STUDIO/0 tokens and classes (font-dot, .material, .press,
 * bg-card, border-border, text-muted-foreground, var(--spec-*) accents). Graph paper
 * background: copy the PAPER style from web/src/playgrounds/index.tsx or use bg-[var(--paper)].
 */
import { useState } from 'react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Template playground',
  blurb: 'Copy this file to <task-id>.tsx and replace the body with a fake-data preview of one feature.',
}

export default function Playground() {
  const [count, setCount] = useState(0)
  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <section className="material mx-auto max-w-lg rounded-[14px] p-5">
        <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Example feature</p>
        <h2 className="mt-1 font-dot text-2xl font-black tracking-[0.02em] uppercase">Counter</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Click a few times, then press Reset in the top bar to prove the playground remounts.
        </p>
        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCount((n) => n + 1)}
            className="press min-h-11 rounded-[6px] bg-foreground px-3.5 text-sm font-bold text-white"
          >
            Count is {count}
          </button>
          <span className="font-num text-3xl font-extrabold">{count}</span>
        </div>
      </section>
    </div>
  )
}
