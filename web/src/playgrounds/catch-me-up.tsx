import { useEffect, useState } from 'react'
import { CopyDialog } from '@/map/CopyDialog'
import { registerCopyFallback } from '@/map/copy'
import { catchUpPrompt, type CatchUpData } from '@/map/roll/catchUp'
import { CatchUpButton } from '@/map/roll/CatchUpButton'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Catch me up',
  blurb: 'A fake 30-minute stretch of activity and commits; press Catch me up to build the four-bullet copy-prompt.',
}

const FAKE_DATA: CatchUpData = {
  minutes: 30,
  events: [
    { at: '2026-12-22T11:30:00.000Z', who: 'Ada', kind: 'claim', boxTitle: 'Voice', boxPath: 'voice', text: 'branch feat/voice' },
    { at: '2026-12-22T11:33:00.000Z', who: 'Ada', kind: 'report', boxTitle: 'Voice', boxPath: 'voice', text: '40% — record button works; next wire release to send' },
    { at: '2026-12-22T11:36:00.000Z', who: 'Sam', kind: 'review-pass', boxTitle: 'Quiz card', boxPath: 'screen/quiz-card', text: 'Large text is readable at 390 wide' },
    { at: '2026-12-22T11:39:00.000Z', who: 'Priya', kind: 'need', text: 'Should the quiz use British or American spelling?' },
  ],
  commits: [
    { hash: '4f2c9ab', at: '2026-12-22T11:32:00.000Z', author: 'Ada', subject: 'Add the record button' },
    { hash: 'a81be07', at: '2026-12-22T11:35:00.000Z', author: 'Sam', subject: 'Quiz card: bigger prompt text on narrow screens' },
  ],
}

const FAKE_PROMPT = catchUpPrompt(FAKE_DATA)

export default function Playground() {
  const [fallback, setFallback] = useState<{ text: string; title: string } | null>(null)

  useEffect(() => registerCopyFallback((text, title) => setFallback({ text, title })), [])

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-3xl gap-4">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake 30-minute stretch</p>
          <h2 className="mt-1 font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">Catch me up</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            The button gathers fake activity and git commits, wraps them in a prompt fenced as data, and copies it. The
            full prompt is shown below.
          </p>
          <div className="mt-4">
            <CatchUpButton fetcher={async () => FAKE_DATA} />
          </div>
          <pre className="mt-4 max-h-[28rem] overflow-auto rounded-[6px] border border-border bg-[var(--paper)] p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap select-text">
            {FAKE_PROMPT}
          </pre>
        </section>
      </div>
      {fallback && <CopyDialog text={fallback.text} title={fallback.title} onClose={() => setFallback(null)} />}
    </div>
  )
}
