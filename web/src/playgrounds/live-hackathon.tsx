import { ArrowUpRight, Play } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Live Hackathon',
  blurb:
    'A four-minute fake hackathon night on the real map: join, trace a build slice, watch agent cursors and lock tape, hos updates by zoom, a red-team fail and pass then merge, quiet claims with Still working, pings, a handoff note, parent claim dimming, a review hold and approve, then done and Mark built to a celebration.',
}

const ACTS = ['Join', 'Trace', 'Claim', 'Review', 'Quiet', 'Handoff', 'Hold', 'Finish'] as const

export default function Playground() {
  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <section className="material mx-auto max-w-2xl rounded-[14px] p-5 sm:p-7">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] text-[var(--spec-8)] uppercase">
          <Play className="size-3.5 fill-current" aria-hidden />
          Fake data · interactive show
        </p>
        <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">Live Hackathon</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          A four-minute hackathon night plays out on the real map with fake data. Join with a name, then watch the story unfold: trace a build slice,
          agent cursors and lock tape claim boxes, hos updates grow and shrink by zoom, a red-team review fails then passes and merges, quiet claims wait
          and release unless someone presses Still working, a ping reaches you, a handoff note is picked up by another agent, a parent claim dims its
          children, a review hold waits for a teammate to approve, and a done box turns green when you press Mark built before the night celebrates.
        </p>
        <ul className="mt-4 flex list-none flex-wrap gap-1.5" aria-label="Acts in the show">
          {ACTS.map((act) => (
            <li
              key={act}
              className="rounded-full border border-border bg-secondary px-2.5 py-1 text-[11px] leading-none font-bold tracking-[0.02em] text-foreground"
            >
              {act}
            </li>
          ))}
        </ul>
        <a
          href="#/live"
          className="press mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[6px] bg-foreground px-4 text-sm font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-auto"
        >
          Open the live hackathon
          <ArrowUpRight className="size-4" aria-hidden />
        </a>
        <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
          It runs in this tab on fake data. Nothing is saved, shared, or sent anywhere.
        </p>
      </section>
    </div>
  )
}
