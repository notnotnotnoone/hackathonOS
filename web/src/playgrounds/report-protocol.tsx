import type { MapNode } from '@/map/data'
import { hosBoxPath, reportProtocolFooter } from '@/map/prompts'
import { boxPrompt } from '@/map/team'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Report protocol footer',
  blurb: 'A fake Copy prompt for one box, with the appended report protocol footer highlighted in full.',
}

const FAKE_ROOT: MapNode = {
  id: 'root',
  title: 'Our app',
  note: 'Talk to it and it quizzes you back.',
  state: 'planned',
  children: [
    {
      id: 'voice',
      title: 'Voice',
      note: 'Student talks out loud and the app hears the question.',
      state: 'planned',
      children: [
        {
          id: 'waveform',
          title: 'Waveform',
          note: 'Shows the microphone level while the student talks.',
          state: 'planned',
        },
      ],
    },
    {
      id: 'quiz-brain',
      title: 'Quiz brain',
      note: 'Turns your notes into questions and asks follow-ups.',
      state: 'planned',
    },
  ],
}

const FAKE_LINKS: [string, string][] = [
  ['voice', 'quiz-brain'],
  ['waveform', 'quiz-brain'],
]

const BOX_ID = 'waveform'
const BOX_PATH = hosBoxPath(['Voice', 'Waveform'])

export default function Playground() {
  const footer = reportProtocolFooter(BOX_PATH)
  const prompt = boxPrompt(FAKE_ROOT, FAKE_LINKS, BOX_ID)
  const body = prompt.endsWith(footer) ? prompt.slice(0, prompt.length - footer.length).trimEnd() : prompt

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-[0.8fr_1.2fr]">
        <section className="material self-start rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Fake Copy prompt</p>
          <h2 className="mt-1 font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">Report protocol</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Every copied prompt ends with the same short footer, with the box's path filled in. It mirrors{' '}
            <code className="rounded-[5px] bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-bold">tools/protocol.md</code>{' '}
            and works in any agent harness.
          </p>
          <dl className="mt-4 grid gap-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-border bg-[var(--paper)] px-2.5 py-1.5">
              <dt className="text-muted-foreground">Box</dt>
              <dd className="font-bold">Our app &gt; Voice &gt; Waveform</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-border bg-[var(--paper)] px-2.5 py-1.5">
              <dt className="text-muted-foreground">hos path</dt>
              <dd className="font-mono text-[11px] font-bold">{BOX_PATH}</dd>
            </div>
          </dl>
          <ul className="mt-4 list-none space-y-1.5 text-xs leading-relaxed text-muted-foreground">
            <li>Claim first with the box path before editing.</li>
            <li>Update after every major step, not on a timer.</li>
            <li>Only <span className="font-mono text-[11px]">hos done</span> finishes a box.</li>
          </ul>
        </section>

        <section className="material flex min-w-0 flex-col rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
            Sample Copy prompt · fake data
          </p>
          <pre className="mt-2 max-h-[32rem] overflow-auto rounded-[6px] border border-border bg-[var(--paper)] p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap select-text">
            <span className="text-muted-foreground">{body}</span>
            {'\n\n'}
            <mark className="block rounded-[6px] border border-[var(--spec-8)] bg-[color-mix(in_srgb,var(--spec-7)_24%,var(--paper))] p-2.5 whitespace-pre-wrap text-foreground">
              {footer}
            </mark>
          </pre>
        </section>
      </div>
    </div>
  )
}
