import { useState } from 'react'
import { Check, Plus, X } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Rubric and bounty stores',
  blurb: 'Set judging weights that must add up to 100, then tag sponsor bounties as ready or near for map boxes.',
}

type RubricCategory = { name: string; weight: number }
type BountyTag = { box: string; fit: 'ready' | 'near'; work: string }
type Bounty = { id: string; sponsor: string; prize: string; requirement: string; boxes: BountyTag[] }

const BOX_TITLES: Record<string, string> = {
  b7f2: 'Voice',
  c19a: 'Waveform',
  e044: 'Quiz',
  a310: 'Screen',
}

const INITIAL_RUBRIC: RubricCategory[] = [
  { name: 'Works in a live demo', weight: 40 },
  { name: 'Useful after the hackathon', weight: 30 },
  { name: 'Clean code', weight: 30 },
]

const INITIAL_BOUNTIES: Bounty[] = [
  {
    id: 'b1',
    sponsor: 'Acme Cloud',
    prize: '$500 credit',
    requirement: 'Use the Acme speech API in the main flow',
    boxes: [
      { box: 'b7f2', fit: 'ready', work: '' },
      { box: 'c19a', fit: 'near', work: 'stream partial text into the waveform' },
    ],
  },
  {
    id: 'b2',
    sponsor: 'Beta Hardware',
    prize: 'One smart speaker',
    requirement: 'Run the demo on a speaker',
    boxes: [],
  },
]

export default function Playground() {
  const [rubric, setRubric] = useState<RubricCategory[]>(INITIAL_RUBRIC)
  const [rubricDraft, setRubricDraft] = useState<RubricCategory[]>(INITIAL_RUBRIC)
  const [rubricError, setRubricError] = useState('')
  const [bounties, setBounties] = useState<Bounty[]>(INITIAL_BOUNTIES)
  const [activeBounty, setActiveBounty] = useState('b1')
  const [fitPick, setFitPick] = useState<'ready' | 'near'>('near')
  const [boxPick, setBoxPick] = useState('e044')
  const [work, setWork] = useState('add a hint line')

  const draftSum = Math.round(rubricDraft.reduce((total, c) => total + c.weight, 0) * 100) / 100

  const saveRubric = () => {
    if (rubricDraft.some((c) => !c.name.trim())) {
      setRubricError('Every category needs a name.')
      return
    }
    if (rubricDraft.some((c) => !Number.isFinite(c.weight) || c.weight < 0)) {
      setRubricError('Weights must be zero or more.')
      return
    }
    if (rubricDraft.length > 0 && Math.abs(draftSum - 100) > 0.001) {
      setRubricError(`Weights must add up to 100. They add up to ${draftSum}.`)
      return
    }
    setRubric(rubricDraft.map((c) => ({ ...c, name: c.name.trim() })))
    setRubricError('')
  }

  const setWeight = (index: number, raw: string) => {
    const weight = raw === '' ? 0 : Number(raw)
    setRubricDraft((list) => list.map((c, i) => (i === index ? { ...c, weight: Number.isFinite(weight) ? weight : 0 } : c)))
  }

  const addCategory = () => {
    setRubricDraft((list) => [...list, { name: '', weight: 0 }])
  }

  const removeCategory = (index: number) => {
    setRubricDraft((list) => list.filter((_, i) => i !== index))
  }

  const addTag = () => {
    setBounties((list) =>
      list.map((b) => {
        if (b.id !== activeBounty) return b
        const rest = b.boxes.filter((t) => t.box !== boxPick)
        return { ...b, boxes: [...rest, { box: boxPick, fit: fitPick, work: work.trim() }] }
      }),
    )
    setWork('')
  }

  const removeTag = (bountyId: string, box: string) => {
    setBounties((list) => list.map((b) => (b.id === bountyId ? { ...b, boxes: b.boxes.filter((t) => t.box !== box) } : b)))
  }

  const addBounty = () => {
    setBounties((list) => [
      ...list,
      { id: `b${list.length + 1}`, sponsor: 'New sponsor', prize: 'A prize', requirement: 'What a team must do to win', boxes: [] },
    ])
  }

  return (
    <div className="min-h-full bg-[var(--paper)] p-4 sm:p-8">
      <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-2">
        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Saved rubric</p>
          <h2 className="mt-1 font-dot text-2xl font-black tracking-[0.02em] uppercase">How judges score</h2>
          <ul className="mt-3 space-y-1.5">
            {rubric.map((c) => (
              <li key={c.name} className="flex items-baseline gap-2 text-sm">
                <span className="flex-1">{c.name}</span>
                <span className="font-num font-bold">{c.weight}</span>
              </li>
            ))}
            {rubric.length === 0 ? <li className="text-sm text-muted-foreground">The rubric is empty.</li> : null}
          </ul>

          <h3 className="mt-5 text-xs font-bold tracking-[0.08em] text-muted-foreground uppercase">Edit the draft</h3>
          <div className="mt-2 space-y-2">
            {rubricDraft.map((c, index) => (
              <div key={index} className="flex items-center gap-2">
                <input
                  aria-label={`Category ${index + 1} name`}
                  value={c.name}
                  onChange={(e) => setRubricDraft((list) => list.map((x, i) => (i === index ? { ...x, name: e.target.value } : x)))}
                  placeholder="Category name"
                  className="min-w-0 flex-1 rounded-[6px] border border-border bg-card px-2 py-1.5 text-sm"
                />
                <input
                  aria-label={`Category ${index + 1} weight`}
                  type="number"
                  value={c.weight}
                  onChange={(e) => setWeight(index, e.target.value)}
                  className="w-20 rounded-[6px] border border-border bg-card px-2 py-1.5 text-sm font-num"
                />
                <button
                  type="button"
                  onClick={() => removeCategory(index)}
                  aria-label={`Remove ${c.name || 'category'}`}
                  className="press rounded-[6px] p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={addCategory} className="press inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 text-xs font-bold hover:bg-secondary">
              <Plus className="size-3.5" aria-hidden />
              Category
            </button>
            <button type="button" onClick={saveRubric} className="press inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-foreground px-3 text-xs font-bold text-white hover:bg-foreground/90">
              <Check className="size-3.5" aria-hidden />
              Save rubric
            </button>
            <span className={`font-num text-xs font-bold ${Math.abs(draftSum - 100) <= 0.001 || rubricDraft.length === 0 ? 'text-muted-foreground' : 'text-foreground'}`}>
              Total {draftSum}
            </span>
          </div>
          {rubricError ? (
            <p className="mt-2 rounded-[6px] border border-border px-2.5 py-2 text-xs text-muted-foreground" role="alert">
              {rubricError}
            </p>
          ) : null}
        </section>

        <section className="material rounded-[14px] p-5">
          <p className="text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Saved bounties</p>
          <h2 className="mt-1 font-dot text-2xl font-black tracking-[0.02em] uppercase">Sponsor prizes</h2>
          <ul className="mt-3 space-y-3">
            {bounties.map((b) => (
              <li key={b.id} className={`rounded-[10px] border p-3 ${b.id === activeBounty ? 'border-foreground' : 'border-border'}`}>
                <button type="button" onClick={() => setActiveBounty(b.id)} className="w-full text-left">
                  <span className="font-num text-[11px] font-bold text-muted-foreground">{b.id}</span>
                  <p className="text-sm font-bold">
                    {b.sponsor} — {b.prize}
                  </p>
                  <p className="text-xs text-muted-foreground">{b.requirement}</p>
                </button>
                {b.boxes.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {b.boxes.map((tag) => (
                      <li key={tag.box} className="flex items-baseline gap-2 text-xs">
                        <span className={`rounded-[4px] px-1.5 py-0.5 text-[10px] font-bold uppercase ${tag.fit === 'ready' ? 'bg-foreground text-white' : 'border border-border text-muted-foreground'}`}>
                          {tag.fit}
                        </span>
                        <span className="font-semibold">{BOX_TITLES[tag.box] ?? tag.box}</span>
                        {tag.work ? <span className="text-muted-foreground">{tag.work}</span> : null}
                        <button
                          type="button"
                          onClick={() => removeTag(b.id, tag.box)}
                          aria-label={`Remove ${BOX_TITLES[tag.box] ?? tag.box} tag`}
                          className="press ml-auto rounded-[4px] p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                        >
                          <X className="size-3.5" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">No boxes tagged yet.</p>
                )}
              </li>
            ))}
          </ul>

          <div className="mt-4 rounded-[10px] border border-border p-3">
            <p className="text-xs font-bold">Tag a box on {activeBounty}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <select value={boxPick} onChange={(e) => setBoxPick(e.target.value)} aria-label="Box" className="rounded-[6px] border border-border bg-card px-2 py-1.5 text-sm">
                {Object.entries(BOX_TITLES).map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
              <select value={fitPick} onChange={(e) => setFitPick(e.target.value as 'ready' | 'near')} aria-label="Fit" className="rounded-[6px] border border-border bg-card px-2 py-1.5 text-sm">
                <option value="ready">Ready</option>
                <option value="near">Near</option>
              </select>
            </div>
            <input
              value={work}
              onChange={(e) => setWork(e.target.value)}
              placeholder="Smallest extra work (optional)"
              aria-label="Smallest extra work"
              className="mt-2 w-full rounded-[6px] border border-border bg-card px-2 py-1.5 text-sm"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={addTag} className="press inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-foreground px-3 text-xs font-bold text-white hover:bg-foreground/90">
                <Plus className="size-3.5" aria-hidden />
                Tag box
              </button>
              <button type="button" onClick={addBounty} className="press inline-flex min-h-10 items-center gap-1.5 rounded-[6px] border border-border bg-card px-3 text-xs font-bold hover:bg-secondary">
                <Plus className="size-3.5" aria-hidden />
                Bounty
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
