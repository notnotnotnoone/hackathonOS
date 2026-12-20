import { useMemo, useState, type CSSProperties } from 'react'
import { BoxBehaviorsSection, RuleCountBadge } from '@/behaviors/BoxBehaviors'
import { countOwnedBehaviors, partitionBoxBehaviors, splitBehaviorRaw } from '@/behaviors/ownership'
import type { BehaviorRecord, BoxRef, GhostTarget } from '@/behaviors/types'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Behaviors live on boxes',
  blurb:
    'A box owns its rules: a quiet rule count sits on the map cell, the box panel shows Rules and Mentioned in with clickable @ pills, and New / Edit opens a plain-text editor with a live preview.',
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const CAPS = 'text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase'

const FAKE_BOXES: BoxRef[] = [
  {
    id: 'add-item',
    parent: null,
    title: 'Add item',
    path: 'add-item',
    status: 'solid',
    note: 'Type or scan what went in; it lands with a use-by date before the fridge door shuts.',
    owner: 'Priya',
  },
  {
    id: 'add-date',
    parent: 'add-item',
    title: 'Date guess',
    path: 'add-item/date-guess',
    status: 'building',
    note: 'Reads a date from a few words or a photo.',
  },
  {
    id: 'use-by-timers',
    parent: null,
    title: 'Use-by timers',
    path: 'use-by-timers',
    status: 'building',
    note: 'A colour bar on every item that turns amber, then red.',
  },
  { id: 'cook-now', parent: null, title: 'Cook now', path: 'cook-now', status: 'ghost', note: 'Three dinner ideas from what is about to go off.' },
  { id: 'shared-list', parent: null, title: 'Shared list', path: 'shared-list', status: 'solid', note: 'One live list everyone can tick off.' },
  { id: 'house', parent: null, title: 'House', path: 'house', status: 'ghost', note: 'No rules on this box, so its cell stays quiet.' },
]

const FAKE_BEHAVIORS: BehaviorRecord[] = [
  {
    name: 'quick-add',
    title: 'One-tap add',
    home: 'add-item',
    text: `# One-tap add

ON @Add item.submit(text):
  IF text is empty:
    @Add item.focus()
    RETURN
  date = @Date guess.read(text)
  IF date is missing:
    @Quick picks.ask("Eat tonight or this week?")
    RETURN
  @Use-by timers.start(date)`,
  },
  {
    name: 'scan-photo',
    title: 'Photo scan',
    home: 'add-item',
    text: `# Photo scan

ON @Add item.scan(photo):
  text = @Photo scan.read(photo)
  @Date guess.read(text)`,
  },
  {
    name: 'urgent-nudge',
    title: 'Nudge before it goes off',
    home: 'use-by-timers',
    text: `# Nudge before it goes off

ON @Use-by timers.open():
  urgent = @Use-by timers.urgent()
  IF urgent is not empty:
    @Expiry chips.show(urgent)
    @Cook now.prompt(urgent)
    @Add item.offer(urgent)`,
  },
  {
    name: 'dinner-leftovers',
    title: 'Dinner from what is left',
    home: 'cook-now',
    text: `# Dinner from what is left

ON @Cook now.open():
  best = @Match score.rank()
  @Cook now.show(best)
  IF best is empty:
    @Shared list.offer("Order in?")
    @Add item.hint("Check the fridge first")`,
  },
  {
    name: 'shared-list-sync',
    title: 'List stays in sync',
    home: 'shared-list',
    text: `# List stays in sync

ON @Shared list.tick(item):
  @Auto-add.recount()
  IF stock is low:
    @Shared list.add(item, 1)
    @Cook now.refresh()`,
  },
]

const STATUS_DOT: Record<string, string> = {
  solid: 'bg-success',
  building: 'border-[1.5px] border-primary',
  ghost: 'border border-dashed border-muted-foreground',
  planned: 'border border-dashed border-muted-foreground',
}

const STATUS_LABEL: Record<string, string> = {
  solid: 'Built',
  building: 'Being built',
  ghost: 'Planned',
  planned: 'Planned',
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'box'
  )
}

export default function Playground() {
  const [behaviors, setBehaviors] = useState<BehaviorRecord[]>(() => FAKE_BEHAVIORS)
  const [boxes, setBoxes] = useState<BoxRef[]>(() => FAKE_BOXES)
  const [selectedId, setSelectedId] = useState('add-item')

  const counts = useMemo(() => countOwnedBehaviors(behaviors, boxes), [behaviors, boxes])
  const allNames = useMemo(() => behaviors.map((b) => b.name), [behaviors])
  const selected = boxes.find((b) => b.id === selectedId) ?? boxes[0]
  const connected = useMemo(
    () => partitionBoxBehaviors(behaviors, boxes, selected.id),
    [behaviors, boxes, selected.id],
  )

  // Fake save: updates the local list only; nothing leaves this page.
  const handleSave = async (name: string, raw: string) => {
    const parts = splitBehaviorRaw(raw, name)
    const record: BehaviorRecord = {
      name,
      title: parts.title,
      text: parts.body,
      ...(parts.home ? { home: parts.home } : {}),
    }
    setBehaviors((prev) => {
      const next = prev.some((b) => b.name === name) ? prev.map((b) => (b.name === name ? record : b)) : [...prev, record]
      return next.slice().sort((a, b) => a.name.localeCompare(b.name))
    })
  }

  // Fake ghost creation: adds a local ghost box so dashed pills resolve.
  const handleGhost = async (ghost: GhostTarget) => {
    setBoxes((prev) => {
      const base = slugify(ghost.title)
      let id = base
      let n = 2
      while (prev.some((b) => b.id === id)) id = `${base}-${n++}`
      const parent = ghost.parent && prev.some((b) => b.id === ghost.parent) ? prev.find((b) => b.id === ghost.parent)! : undefined
      const path = parent ? `${parent.path}/${base}` : base
      return [...prev, { id, parent: parent?.id ?? null, title: ghost.title, path, status: 'ghost' as const }]
    })
  }

  return (
    <div className="min-h-full p-4 sm:p-6 lg:p-8" style={PAPER}>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
        <header className="min-w-0">
          <p className={CAPS}>Box behaviors · fake data</p>
          <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">
            A box owns its rules
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Click a count on a map cell to open that box&apos;s Behaviors. Rules are behaviors whose home is the box; Mentioned in
            are behaviors that only point at it. New behavior and Edit open a plain-text editor with live pills. Nothing here is
            saved.
          </p>
        </header>

        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="flex min-w-0 flex-col gap-4" aria-label="Fake map cells">
            <div className="material min-w-0 rounded-[14px] p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h2 className="font-dot text-lg leading-none font-black tracking-[0.02em] uppercase">Map cells</h2>
                <p className="text-[11px] text-muted-foreground">Only boxes that own rules show a count.</p>
              </div>
              <div className="mt-3 grid min-w-0 gap-2.5 sm:grid-cols-2">
                {boxes.map((box) => {
                  const count = counts[box.id] ?? 0
                  const selectedBox = box.id === selected.id
                  const isLeaf = box.parent !== null
                  return (
                    <div
                      key={box.id}
                      data-fake-cell={box.id}
                      className={`relative min-w-0 rounded-[10px] border bg-card px-3 py-2.5 ${
                        selectedBox
                          ? 'border-[var(--spec-1)] shadow-[0_0_0_2px_color-mix(in_srgb,var(--spec-1)_18%,transparent)]'
                          : 'border-border shadow-[0_2px_0_var(--plastic-edge)]'
                      } ${isLeaf ? 'ml-4' : ''}`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span aria-hidden className={`size-2 shrink-0 rounded-full ${STATUS_DOT[box.status ?? 'planned'] ?? STATUS_DOT.planned}`} />
                        <button
                          type="button"
                          onClick={() => setSelectedId(box.id)}
                          className="press min-h-9 min-w-0 flex-1 rounded-[5px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <span className="block font-mono text-[13px] leading-tight font-bold break-words text-foreground">
                            {box.title}
                          </span>
                          <span className="mt-0.5 block font-mono text-[10px] break-all text-muted-foreground">{box.path}</span>
                        </button>
                        {count > 0 && (
                          <RuleCountBadge
                            count={count}
                            boxTitle={box.title}
                            onOpen={() => setSelectedId(box.id)}
                            className="shrink-0"
                          />
                        )}
                      </div>
                      <p className="mt-1 text-[10.5px] text-muted-foreground">
                        {STATUS_LABEL[box.status ?? 'planned'] ?? 'Planned'}
                        {count === 0 ? ' · no rules' : ''}
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="material min-w-0 rounded-[14px] p-4 text-xs leading-relaxed text-muted-foreground sm:p-5">
              <p>
                <span className="font-medium text-foreground">Rules</span> come first because this box is their home. A behavior
                owned by another box that mentions this one shows under <span className="font-medium text-foreground">Mentioned in</span>.
                Hover a pill to peek, click a pill to switch boxes, click a dashed pill to create a ghost box.
              </p>
              <p className="mt-2">
                Try it: press <span className="font-medium text-foreground">New behavior</span> or{' '}
                <span className="font-medium text-foreground">Edit</span> in the box panel. The slug is suggested from the first
                line, the pills preview live, Esc closes, and Ctrl/Cmd+Enter saves.
              </p>
            </div>
          </section>

          <aside
            aria-label={`${selected.title} panel`}
            className="material h-fit min-w-0 rounded-[14px] p-5 text-sm"
          >
            <p className="text-xs text-muted-foreground">
              {selected.parent ? boxes.find((b) => b.id === selected.parent)?.title ?? 'Top level' : 'Top level'}
            </p>
            <div className="mt-1 flex items-start justify-between gap-3">
              <h2 className="min-w-0 font-dot text-[24px] leading-tight font-black tracking-[0.02em] break-words uppercase">
                {selected.title}
              </h2>
              {counts[selected.id] ? (
                <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-border bg-[var(--paper)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-muted-foreground">
                  {counts[selected.id]} {counts[selected.id] === 1 ? 'rule' : 'rules'}
                </span>
              ) : null}
            </div>
            {selected.note && <p className="mt-3 leading-relaxed text-muted-foreground">{selected.note}</p>}
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[12px]">
              <dt className="text-muted-foreground">State</dt>
              <dd>{STATUS_LABEL[selected.status ?? 'planned'] ?? 'Planned'}</dd>
              <dt className="text-muted-foreground">Person</dt>
              <dd>{selected.owner ?? 'Unclaimed'}</dd>
            </dl>

            <BoxBehaviorsSection
              key={selected.id}
              boxId={selected.id}
              boxTitle={selected.title}
              rules={connected.rules}
              mentioned={connected.mentioned}
              boxes={boxes}
              allNames={allNames}
              canEdit
              onSave={handleSave}
              onOpenBox={(id) => {
                if (boxes.some((b) => b.id === id)) setSelectedId(id)
              }}
              onCreateGhost={handleGhost}
              defaultEditorOpen
              newBehaviorTemplate={`# ${selected.title} rule\n\nON @${selected.title}.open():\n  @Cook now.open()\n  RETURN`}
              className="mt-4 border-t border-border pt-3"
            />
          </aside>
        </div>
      </div>
    </div>
  )
}
