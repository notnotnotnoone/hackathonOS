import { Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CopyDialog } from '@/map/CopyDialog'
import { copyText, registerCopyFallback } from '@/map/copy'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Copy dialog',
  blurb: 'A fake page whose Copy button always forces the plain-HTTP fallback dialog so you can try selecting, copying, Close and Esc.',
}

const SAMPLE_PROMPT = `[hos:map]
Read AGENTS.md. Report with hos. Stay inside your box.

Draw the map of this app. Write no app code.

IDEA:
Talk to it and it quizzes you back.

TASK:
Add 3 to 7 top-level boxes that fit this idea. Each box is one system a user would recognise, never a technical layer.
Lay them out left to right in the order a user meets them: x starts at 40 and increases by 210 per column; y starts at 40 and increases by 130 per row.

Write map-draft.json in exactly this shape:
{
  "boxes": [
    { "title": "Voice", "note": "Student talks out loud and the app hears the question.", "parent": null, "x": 40, "y": 40, "status": "ghost", "owner": "" }
  ],
  "links": [["Voice", "Quiz brain"]]
}

FENCE:
Write no app code. Do not create or edit anything except map-draft.json.

FINISH:
Write map-draft.json, then run:
  hos map-import map-draft.json
Report the one-line result from that command.`

export default function Playground() {
  const [fallback, setFallback] = useState<{ text: string; title: string } | null>(null)

  useEffect(() => registerCopyFallback((text, title) => setFallback({ text, title })), [])

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <section className="material mx-auto max-w-2xl rounded-[14px] p-5">
        <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake page · copy action</p>
        <h2 className="mt-1 font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">Try the copy dialog</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          This button always takes the plain-HTTP fallback path, even on localhost. The dialog shows the full text selected. Try Copy,
          Esc and Close — focus goes back to the button.
        </p>
        <pre className="mt-4 max-h-52 overflow-auto rounded-[6px] border border-border bg-[var(--paper)] p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap select-text">
          {SAMPLE_PROMPT}
        </pre>
        <button
          type="button"
          onClick={() => void copyText(SAMPLE_PROMPT, { forceDialog: true, title: 'Copy sample prompt' })}
          className="press mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-[6px] bg-foreground px-3.5 py-2 text-xs font-medium text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Copy className="size-3.5" aria-hidden />
          Copy sample prompt
        </button>
      </section>
      {fallback && <CopyDialog text={fallback.text} title={fallback.title} onClose={() => setFallback(null)} />}
    </div>
  )
}
