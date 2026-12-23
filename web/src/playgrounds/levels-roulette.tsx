import { useEffect, useState } from 'react'
import { CopyDialog } from '@/map/CopyDialog'
import { registerCopyFallback } from '@/map/copy'
import Roulette from '@/map/roll/Roulette'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Roll button and task card',
  blurb: 'Press Roll on a fake study app: one card with the box, why it won, every score term and a prompt to copy.',
}

const FAKE_MAP = {
  boxes: [
    { id: 'voice', title: 'Voice' },
    { id: 'mic', parent: 'voice', title: 'Microphone button', importance: 'hero', category: 'Live demo' },
    { id: 'ticker', parent: 'voice', title: 'Word ticker', category: 'Design' },
    { id: 'quiz', title: 'Quiz' },
    { id: 'marking', parent: 'quiz', title: 'Marking', kind: 'backend', sealed: true, importance: 'hero' },
    { id: 'bank', parent: 'quiz', title: 'Question bank', kind: 'backend', importance: 'sidequest', category: 'Usefulness' },
    { id: 'home', title: 'Home screen', importance: 'hero', tasteLocked: true },
  ],
  levels: { ticker: 2 },
}

const RUBRIC = [
  { name: 'Live demo', weight: 40 },
  { name: 'Usefulness', weight: 30 },
  { name: 'Design', weight: 30 },
]

const BOUNTIES = new Map([['mic', [{ bountyId: 'b1', sponsor: 'Acme', prize: 'Best voice demo', fit: 'near' as const, work: '' }]]])

export default function Playground() {
  const [dialog, setDialog] = useState<{ text: string; title: string } | null>(null)
  const [shown, setShown] = useState('')
  useEffect(() => registerCopyFallback((text, title) => setDialog({ text, title })), [])

  return (
    <div className="min-h-full p-4 sm:p-8">
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Marking is sealed and Home screen is taste-locked, so neither is ever rolled. Roll again walks down the other three.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Roulette
            load={async () => FAKE_MAP}
            rubric={RUBRIC}
            bountyTags={BOUNTIES}
            onShow={setShown}
            catchUp={async () => ({ minutes: 30, events: [], commits: [] })}
          />
        </div>
        <p role="status" className="mt-12 text-sm">
          {shown && `On the map page this flies to the box “${shown}”.`}
        </p>
      </div>
      {dialog && <CopyDialog text={dialog.text} title={dialog.title} onClose={() => setDialog(null)} />}
    </div>
  )
}
