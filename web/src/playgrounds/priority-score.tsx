import type { CSSProperties } from 'react'
import { rankPicks, type RollBox, type RollContext } from '@/map/roll/score'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Priority score',
  blurb: 'Every eligible leaf box gets one deterministic score: importance times rubric weight times hunger, plus bounty. The reason and every term are shown.',
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

type Tag = { bountyId: string; prize: string; fit: 'near' | 'ready' }

const RUBRIC = [
  { name: 'Works in a live demo', weight: 40 },
  { name: 'Useful after the hackathon', weight: 30 },
  { name: 'Design', weight: 30 },
]

const BOXES: RollBox[] = [
  { id: 'app', title: 'Study app' },
  { id: 'voice', parent: 'app', title: 'Voice' },
  { id: 'mic', parent: 'voice', title: 'Microphone', importance: 'hero', category: 'Works in a live demo' },
  { id: 'ticker', parent: 'voice', title: 'Word ticker', importance: 'core', category: 'Useful after the hackathon' },
  { id: 'quiz', parent: 'app', title: 'Quiz' },
  { id: 'marking', parent: 'quiz', title: 'Marking', importance: 'sidequest', kind: 'backend', category: 'Design' },
  { id: 'home', parent: 'app', title: 'Home screen', importance: 'hero', category: 'Design', tasteLocked: true },
]

const LEVELS: Record<string, number> = { mic: 0, ticker: 2, marking: 1, home: 0 }

const BOUNTY_TAGS: Record<string, Tag[]> = {
  mic: [{ bountyId: 'b1', prize: 'Best voice demo', fit: 'near' }],
  ticker: [{ bountyId: 'b2', prize: 'Most judge-friendly onboarding', fit: 'ready' }],
  marking: [{ bountyId: 'b3', prize: 'Cleanest backend', fit: 'near' }],
}

const CTX: RollContext = { rubric: RUBRIC, levels: LEVELS, bountyTags: BOUNTY_TAGS }

const num = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100))

function Term({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-baseline gap-1 rounded-[4px] border border-border bg-card px-1.5 py-0.5">
      <span className="text-[10px] tracking-[0.06em] text-muted-foreground uppercase">{label}</span>
      <span className="font-bold text-foreground">{value}</span>
    </span>
  )
}

export default function Playground() {
  const picks = rankPicks(BOXES, CTX)
  return (
    <div className="min-h-full p-4 sm:p-8" style={PAPER}>
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Spin · priority score</p>
          <h2 className="mt-1 font-dot text-2xl font-black tracking-[0.02em] uppercase">Best next box</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Importance times rubric weight times hunger, plus bounty. Ties break by title, then id. No randomness.
          </p>
        </section>

        <ol className="flex flex-col gap-3">
          {picks.map((pick, index) => {
            const s = pick.score
            return (
              <li key={pick.id} className="material rounded-[14px] p-4">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-[4px] border border-[var(--plastic-edge)] bg-secondary px-1.5 font-dot text-xs font-black">
                    {index + 1}
                  </span>
                  <span className="font-dot text-base font-black tracking-[0.02em] uppercase">{pick.title}</span>
                  <code className="font-mono text-[11px] text-muted-foreground">{pick.path}</code>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed">{pick.why}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 font-mono text-[12px]">
                  <Term label="importance" value={num(s.importance)} />
                  <span className="text-muted-foreground" aria-hidden>
                    ×
                  </span>
                  <Term label="rubric" value={num(s.rubric)} />
                  <span className="text-muted-foreground" aria-hidden>
                    ×
                  </span>
                  <Term label="hunger" value={num(s.hunger)} />
                  <span className="text-muted-foreground" aria-hidden>
                    +
                  </span>
                  <Term label="bounty" value={num(s.bounty)} />
                  <span className="text-muted-foreground" aria-hidden>
                    =
                  </span>
                  <span className="inline-flex items-baseline rounded-[4px] border border-[var(--plastic-edge)] bg-foreground px-2 py-0.5 font-bold text-white">
                    {num(s.total)}
                  </span>
                </div>
              </li>
            )
          })}
        </ol>

        <section className="rounded-[12px] border border-border bg-card p-4 text-[12px] leading-relaxed text-muted-foreground">
          <p>
            <strong className="text-foreground">Importance</strong> is Hero 3, Core 2 or Sidequest 1 (unset means Core).{' '}
            <strong className="text-foreground">Rubric</strong> is the box category&rsquo;s weight out of 100; with no matching
            category every category counts equally; with no rubric it is 1. <strong className="text-foreground">Hunger</strong> is
            1 / (level + 1), so a higher level cools a box down. <strong className="text-foreground">Bounty</strong> adds 0.3 per
            distinct near prize and 0.1 per ready prize, up to 0.6.
          </p>
          <p className="mt-2">
            The taste-locked Home screen above is left off the list: taste-locked frontend boxes are visual work and never rolled.
          </p>
        </section>
      </div>
    </div>
  )
}
