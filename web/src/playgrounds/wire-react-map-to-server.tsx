import { useMemo } from 'react'
import { TreeMap } from '@/map/Map'
import type { MapApi, MapOp, ServerMap } from '@/map/api'

export const meta = {
  title: 'React map wired to server',
  blurb: 'The live React map with boxes, links, slice, claims and needs-you items, running against an in-memory fake server.',
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T

let nextId = 1
const newId = () => `fake-${nextId++}`

/** The same ops as server.js, applied to one in-memory map. Never touches fetch or disk. */
function applyFake(map: ServerMap, op: MapOp) {
  const box = 'id' in op ? map.boxes.find((b) => b.id === op.id) : undefined
  switch (op.op) {
    case 'idea':
      map.idea = op.text.slice(0, 5000)
      break
    case 'add': {
      const parent = op.parent ?? null
      const count = map.boxes.filter((b) => b.parent === parent).length
      map.boxes.push({
        id: newId(),
        parent,
        title: (op.title ?? 'New box').slice(0, 60) || 'New box',
        note: '',
        x: op.x ?? 40 + (count % 4) * 210,
        y: op.y ?? 40 + Math.floor(count / 4) * 130,
        status: 'ghost',
        owner: '',
      })
      break
    }
    case 'edit':
      if (!box) break
      if ('title' in op && op.title !== undefined) box.title = String(op.title).slice(0, 60)
      if ('note' in op && op.note !== undefined) box.note = String(op.note).slice(0, 2000)
      if ('x' in op && op.x !== undefined) box.x = Number(op.x) || 0
      if ('y' in op && op.y !== undefined) box.y = Number(op.y) || 0
      if (op.status && ['ghost', 'building', 'solid'].includes(op.status)) box.status = op.status
      break
    case 'delete': {
      const gone = new Set([op.id])
      for (let grew = true; grew; ) {
        grew = false
        for (const b of map.boxes) {
          if (b.parent && gone.has(b.parent) && !gone.has(b.id)) {
            gone.add(b.id)
            grew = true
          }
        }
      }
      map.boxes = map.boxes.filter((b) => !gone.has(b.id))
      map.links = map.links.filter(([a, b]) => !gone.has(a) && !gone.has(b))
      map.slice = map.slice.filter((id) => !gone.has(id))
      map.needs = map.needs.filter((n) => !n.box || !gone.has(n.box))
      break
    }
    case 'link': {
      const i = map.links.findIndex(([a, b]) => (a === op.a && b === op.b) || (a === op.b && b === op.a))
      if (i >= 0) map.links.splice(i, 1)
      else if (op.a !== op.b) map.links.push([op.a, op.b])
      break
    }
    case 'trace':
      if (box) map.slice = map.slice.includes(op.id) ? map.slice.filter((id) => id !== op.id) : [...map.slice, op.id]
      break
    case 'build':
      for (const b of map.boxes) if (map.slice.includes(b.id) && b.status === 'ghost') b.status = 'building'
      break
    case 'open':
      map.open = !map.open
      break
    case 'claim':
      if (box && map.open && !box.owner) {
        box.owner = op.who.slice(0, 40)
        box.status = 'building'
      }
      break
    case 'release':
      if (box) {
        box.owner = ''
        box.status = 'ghost'
      }
      break
    case 'done':
      if (box) map.needs.push({ id: newId(), from: box.owner || op.who || '', box: box.id, text: `finished "${box.title}". Check it.` })
      break
    case 'flag':
      map.needs.push({ id: newId(), from: op.who.slice(0, 40), box: op.id ?? null, text: op.text.slice(0, 500) })
      break
    case 'resolve': {
      const i = map.needs.findIndex((n) => n.id === op.id)
      if (i < 0) break
      const need = map.needs[i]
      const target = map.boxes.find((b) => b.id === need.box)
      if (target && op.solid) target.status = 'solid'
      map.needs.splice(i, 1)
      break
    }
  }
}

function createFakeApi(initial: ServerMap): MapApi {
  const state = clone(initial)
  return {
    async load() {
      return clone(state)
    },
    async send(op) {
      applyFake(state, op)
      return clone(state)
    },
  }
}

const FAKE_MAP: ServerMap = {
  idea: 'Study app: you talk to it and it quizzes you back.',
  open: true,
  boxes: [
    { id: 'voice', parent: null, title: 'Voice', note: 'Hold to talk, release to send. Under 1s is a mis-tap.', x: 40, y: 40, status: 'building', owner: 'Gretzky' },
    { id: 'waveform', parent: 'voice', title: 'Waveform', note: 'Live level bars while the mic is open.', x: 40, y: 190, status: 'building', owner: '' },
    { id: 'recorder', parent: 'voice', title: 'Recorder', note: 'Keeps the last clip until it is sent.', x: 250, y: 190, status: 'ghost', owner: '' },
    { id: 'quiz', parent: null, title: 'Quiz brain', note: 'Turns the transcript into the next question and remembers what you missed.', x: 250, y: 40, status: 'building', owner: 'Jeremy' },
    { id: 'questions', parent: 'quiz', title: 'Question picker', note: 'Picks one question from the topic list.', x: 250, y: 190, status: 'ghost', owner: '' },
    { id: 'grading', parent: 'quiz', title: 'Grading', note: 'Checks your answer and explains the gap.', x: 460, y: 190, status: 'ghost', owner: '' },
    { id: 'screen', parent: null, title: 'Screen', note: 'Shows the current question, listens for an answer, and says when the model is thinking.', x: 460, y: 40, status: 'ghost', owner: '' },
    { id: 'question-card', parent: 'screen', title: 'Question card', note: 'One question at a time, large enough from across the table.', x: 460, y: 190, status: 'ghost', owner: '' },
    { id: 'loading', parent: 'screen', title: 'Thinking state', note: 'No dead air while the next question is made.', x: 670, y: 190, status: 'ghost', owner: '' },
    { id: 'store', parent: null, title: 'Saved progress', note: 'Keeps what you missed between sessions in local storage.', x: 670, y: 40, status: 'ghost', owner: '' },
  ],
  links: [
    ['voice', 'quiz'],
    ['quiz', 'screen'],
    ['screen', 'store'],
  ],
  slice: ['voice', 'quiz', 'screen', 'question-card'],
  needs: [
    { id: 'need-1', from: 'Jeremy', box: 'quiz', text: 'Need to settle the transcript shape going into quiz brain. OK?' },
    { id: 'need-2', from: 'Gretzky', box: 'voice', text: 'Is 1 second the right minimum for a mis-tap?' },
  ],
}

export default function Playground() {
  const api = useMemo(() => createFakeApi(FAKE_MAP), [])
  return (
    <div className="flex h-[720px] max-h-[85vh] min-h-[520px] w-full flex-col bg-background p-3 text-foreground">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="material rounded-[6px] px-2.5 py-1.5 text-xs font-medium">Fake data</span>
        <span className="text-xs text-muted-foreground">In-memory fake server. Changes here never leave this preview.</span>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-[14px] border border-border">
        <TreeMap api={api} />
      </div>
    </div>
  )
}
