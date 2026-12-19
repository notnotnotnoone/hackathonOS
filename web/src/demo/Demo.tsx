import { useCallback, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Check, Play, RotateCcw } from 'lucide-react'
import { DEMO_GUIDES, type DemoFeature, type DemoRelease } from './guides'

const PAPER: React.CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const STORE_KEY = 'hos-demo-checks'

/** Ticked steps are a per-person convenience, so a blocked or broken store must never break the page. */
function loadChecks(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(STORE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function saveChecks(checks: Record<string, boolean>) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(checks))
  } catch {
    // Storage blocked: ticks just last until the page closes.
  }
}

const stepKey = (version: string, feature: string, i: number) => `${version}/${feature}/${i}`

function releaseSteps(r: DemoRelease) {
  const keys: string[] = r.setup.map((_, i) => stepKey(r.version, 'setup', i))
  r.features.forEach((f) => f.steps.forEach((_, i) => keys.push(stepKey(r.version, f.id, i))))
  return keys
}

const KEY_BTN =
  'press inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 text-xs font-bold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

function StepRow({ n, checked, onToggle, doText, seeText }: { n: number; checked: boolean; onToggle: () => void; doText: string; seeText: string }) {
  return (
    <li className="flex gap-3 py-2.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={`Step ${n} done`}
        onClick={onToggle}
        className={`press mt-0.5 grid size-6 shrink-0 place-items-center rounded-[5px] border font-dot text-[11px] font-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
          checked ? 'border-foreground bg-foreground text-white' : 'border-border bg-card text-muted-foreground hover:bg-secondary'
        }`}
      >
        {checked ? <Check className="size-3.5" aria-hidden /> : n}
      </button>
      <div className="min-w-0 text-[13px] leading-relaxed">
        <p className="font-medium text-foreground">{doText}</p>
        <p className="mt-1 text-muted-foreground">
          <span className="mr-1.5 text-[10px] font-bold tracking-[0.1em] uppercase">You should see</span>
          {seeText}
        </p>
      </div>
    </li>
  )
}

function FeatureCard({
  version,
  feature,
  index,
  checks,
  toggle,
}: {
  version: string
  feature: DemoFeature
  index: number
  checks: Record<string, boolean>
  toggle: (key: string) => void
}) {
  const done = feature.steps.filter((_, i) => checks[stepKey(version, feature.id, i)]).length
  return (
    <li className="material rounded-[14px] p-4 sm:p-5" data-testid={`demo-feature-${feature.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
            Feature {String(index + 1).padStart(2, '0')} · {done} of {feature.steps.length} steps
          </p>
          <h3 className="mt-1 font-dot text-xl leading-tight font-black tracking-[0.02em] uppercase">{feature.title}</h3>
        </div>
        {feature.playground && (
          <a href={`#/playgrounds/${feature.playground}`} className={KEY_BTN}>
            Try it on fake data
            <ArrowUpRight className="size-3.5" aria-hidden />
          </a>
        )}
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
        <span className="font-bold text-foreground">Why it matters: </span>
        {feature.why}
      </p>
      {feature.needsGear && (
        <p className="mt-2 rounded-[6px] border border-border bg-secondary px-2.5 py-1.5 text-xs text-muted-foreground">
          <span className="font-bold text-foreground">You will need: </span>
          {feature.needsGear}
        </p>
      )}
      <ol className="mt-2 list-none divide-y divide-border">
        {feature.steps.map((s, i) => (
          <StepRow
            key={i}
            n={i + 1}
            checked={!!checks[stepKey(version, feature.id, i)]}
            onToggle={() => toggle(stepKey(version, feature.id, i))}
            doText={s.do}
            seeText={s.see}
          />
        ))}
      </ol>
    </li>
  )
}

function ReleaseSection({
  release,
  open,
  checks,
  toggle,
}: {
  release: DemoRelease
  open: boolean
  checks: Record<string, boolean>
  toggle: (key: string) => void
}) {
  const keys = releaseSteps(release)
  const done = keys.filter((k) => checks[k]).length
  return (
    <details open={open} className="group material rounded-[14px]" data-testid={`demo-release-${release.version}`}>
      <summary className="press flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 rounded-[14px] p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
            {open ? 'Current release' : 'Earlier release · collapsed'}
          </p>
          <h2 className="mt-1 font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase">
            {release.version} · {release.title}
          </h2>
          <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-muted-foreground">{release.goal}</p>
        </div>
        <span className="rounded-full border border-border bg-card px-3 py-1 font-mono text-[11px] font-bold tabular-nums">
          {done} / {keys.length} steps
        </span>
      </summary>
      <div className="border-t border-border p-4 sm:p-5">
        <h3 className="font-dot text-base font-black tracking-[0.04em] uppercase">Set up once</h3>
        <ol className="mt-1 list-none divide-y divide-border">
          {release.setup.map((s, i) => (
            <StepRow
              key={i}
              n={i + 1}
              checked={!!checks[stepKey(release.version, 'setup', i)]}
              onToggle={() => toggle(stepKey(release.version, 'setup', i))}
              doText={s.do}
              seeText={s.see}
            />
          ))}
        </ol>
        <ul className="mt-6 grid list-none gap-4">
          {release.features.map((f, i) => (
            <FeatureCard key={f.id} version={release.version} feature={f} index={i} checks={checks} toggle={toggle} />
          ))}
        </ul>
      </div>
    </details>
  )
}

export function Demo() {
  const [checks, setChecks] = useState<Record<string, boolean>>(loadChecks)
  const toggle = useCallback((key: string) => {
    setChecks((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      saveChecks(next)
      return next
    })
  }, [])
  const clear = () => {
    setChecks({})
    saveChecks({})
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--paper)] text-foreground">
      <header className="relative z-10 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--plastic-edge)] bg-[var(--plastic)] px-3 py-2 shadow-[0_2px_0_var(--plastic-edge)] sm:min-h-13 sm:flex-nowrap sm:py-1.5 sm:pr-3 sm:pl-4">
        <a href="#/" className={KEY_BTN}>
          <ArrowLeft className="size-3.5" aria-hidden />
          Map
        </a>
        <span className="font-dot text-base leading-none font-black tracking-[0.04em] uppercase">Demo guide</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <a
            href="#/live"
            className="press inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[6px] bg-foreground px-3 text-xs font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Play className="size-3.5 fill-current" aria-hidden />
            Play the live hackathon
          </a>
          <a href="#/playgrounds" className={KEY_BTN}>
            Playgrounds
            <ArrowUpRight className="size-3.5" aria-hidden />
          </a>
          <button type="button" onClick={clear} className={KEY_BTN}>
            <RotateCcw className="size-3.5" aria-hidden />
            Clear ticks
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto" style={PAPER}>
        <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">HackathonOS · Try everything</p>
          <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">Demo guide</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Follow each feature top to bottom. Tick a step when you saw what it says you should see. If you did not, that is a bug: tell Claude which
            step and what you saw instead. Your ticks stay in this browser only.
          </p>
          <section
            className="material mt-8 overflow-hidden rounded-[14px] p-5 sm:p-6"
            aria-label="Live Hackathon"
            data-testid="live-hackathon-callout"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] text-[var(--spec-8)] uppercase">
                  <Play className="size-3.5 fill-current" aria-hidden />
                  New in 0.4.0 · Live Hackathon
                </p>
                <h2 className="mt-1.5 font-dot text-2xl leading-tight font-black tracking-[0.02em] uppercase sm:text-3xl">
                  Watch the whole night play out
                </h2>
                <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-muted-foreground">
                  A four-minute fake hackathon night on the real map, with every feature from 0.1 to 0.3 playing out in order. Press anything as it
                  runs: nothing is saved or sent.
                </p>
              </div>
              <a
                href="#/live"
                className="press inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 self-start rounded-[6px] bg-foreground px-4 text-xs font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:self-auto"
              >
                <Play className="size-3.5 fill-current" aria-hidden />
                Play the live hackathon
              </a>
            </div>
          </section>
          <div className="mt-4 grid gap-4">
            {DEMO_GUIDES.map((r, i) => (
              <ReleaseSection key={r.version} release={r} open={i === 0} checks={checks} toggle={toggle} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
