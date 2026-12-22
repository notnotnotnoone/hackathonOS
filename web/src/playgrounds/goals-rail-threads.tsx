import { useMemo } from 'react'
import { TreeMap } from '@/map/Map'
import type { GoalOp, MapApi, ServerBox, ServerMap, ServerStatus } from '@/map/api'
import type { Goal, GoalsData } from '@/map/goalTypes'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Goals rail and blast threads',
  blurb: 'Hover a goal to see what it would touch, click it for the touch list. Fake map and goals; nothing is saved.',
}

const box = (id: string, parent: string | null, title: string, status: ServerStatus = 'ghost', owner = ''): ServerBox => ({
  id,
  parent,
  title,
  note: '',
  x: 0,
  y: 0,
  status,
  owner,
})

const MAP: ServerMap = {
  idea: 'A study app that quizzes you out loud.',
  open: true,
  boxes: [
    box('voice', null, 'Voice', 'building', 'Jeremy'),
    box('mic', 'voice', 'Microphone', 'solid', 'Jeremy'),
    box('ticker', 'voice', 'Word ticker', 'building', 'Gretzky'),
    box('quiz', null, 'Quiz', 'building'),
    box('questions', 'quiz', 'Question picker', 'building'),
    box('marking', 'quiz', 'Marking'),
    box('screen', null, 'Screens', 'solid', 'Gretzky'),
    box('home', 'screen', 'Home screen', 'solid'),
    box('results', 'screen', 'Results screen'),
  ],
  links: [['mic', 'questions']],
  slice: [],
  needs: [],
}

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

const start = (): GoalsData => ({
  goals: [
    {
      id: 'g1',
      title: 'No dead air while the model thinks',
      children: [{ id: 'g3', title: 'Show a word ticker while waiting', children: [], touch: null }],
      touch: {
        direct: ['questions', 'ticker'],
        ripple: ['screen', 'mic'],
        why: {
          questions: 'Pick the next question before the answer is marked.',
          ticker: 'Keeps words moving during the wait.',
          screen: 'Every loading state changes.',
          mic: 'Polling instead of streaming would make the ticker stutter.',
        },
        at: ago(40),
      },
    },
    {
      id: 'g2',
      title: 'A judge can use it with no explanation',
      children: [],
      touch: { direct: ['home', 'results', 'mic', 'questions', 'marking', 'ticker'], ripple: ['voice'], why: {}, at: ago(190) },
    },
    { id: 'g4', title: 'Win the accessibility prize', children: [], touch: { direct: [], ripple: [], why: {}, at: ago(5) } },
  ],
  rubric: [],
  bounties: [{ id: 'b1', sponsor: 'Acme', prize: 'Best voice app', requirement: 'Uses voice input.', boxes: [] }],
  problems: [],
})

function fakeApi(): MapApi {
  let data = start()
  let next = 5
  const all = () => data.goals.flatMap((g) => [g, ...g.children])
  const apply = (op: GoalOp) => {
    if (op.op === 'goal-add') {
      const goal: Goal = { id: `g${next++}`, title: op.title, children: [], touch: null }
      const parent = data.goals.find((g) => g.id === op.parent)
      if (parent) parent.children.push(goal)
      else data.goals.push(goal)
    } else if (op.op === 'goal-edit') {
      const goal = all().find((g) => g.id === op.id)
      if (goal) goal.title = op.title
    } else if (op.op === 'goal-delete') {
      data.goals = data.goals.filter((g) => g.id !== op.id)
      for (const g of data.goals) g.children = g.children.filter((c) => c.id !== op.id)
    }
  }
  return {
    load: async () => structuredClone(MAP),
    send: async () => structuredClone(MAP),
    goals: async () => structuredClone(data),
    sendGoal: async (op) => {
      data = structuredClone(data)
      apply(op)
      return structuredClone(data)
    },
  }
}

export default function Playground() {
  const api = useMemo(fakeApi, [])
  return (
    <div className="h-[calc(100dvh-60px)] min-h-[560px] w-full">
      <TreeMap api={api} />
    </div>
  )
}
