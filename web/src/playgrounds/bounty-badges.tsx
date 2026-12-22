import { useMemo } from 'react'
import { TreeMap } from '@/map/Map'
import type { MapApi, ServerBox, ServerMap, ServerStatus } from '@/map/api'
import type { GoalsData } from '@/map/goalTypes'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Bounty badges',
  blurb: 'Tagged boxes carry a small quiet $ badge; hover or focus it to see the prize, sponsor and how close the box is. Fake data only.',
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
    box('pcm', 'mic', 'Capture audio', 'solid'),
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

const DATA: GoalsData = {
  goals: [
    {
      id: 'g1',
      title: 'No dead air while the model thinks',
      children: [],
      touch: { direct: ['ticker'], ripple: ['mic'], why: { ticker: 'Keeps words moving during the wait.' }, at: new Date().toISOString() },
    },
  ],
  rubric: [],
  bounties: [
    {
      id: 'b1',
      sponsor: 'Acme Cloud',
      prize: 'Best voice demo',
      requirement: 'Use our speech API for at least one spoken answer.',
      boxes: [
        { box: 'mic', fit: 'ready', work: '' },
        { box: 'pcm', fit: 'ready', work: '' },
        { box: 'ticker', fit: 'near', work: 'show a live ticker while the model thinks' },
      ],
    },
    {
      id: 'b2',
      sponsor: 'Beta Labs',
      prize: 'Best hardware hack',
      requirement: 'Run on a physical microcontroller.',
      boxes: [
        { box: 'mic', fit: 'near', work: 'stream audio through one microcontroller' },
        { box: 'home', fit: 'near', work: 'add a physical start button' },
      ],
    },
    {
      id: 'b3',
      sponsor: 'Gamma Judge',
      prize: 'Most judge-friendly onboarding',
      requirement: 'A new judge can start a quiz in under a minute.',
      boxes: [{ box: 'screen', fit: 'ready', work: '' }],
    },
  ],
  problems: [],
}

function fakeApi(): MapApi {
  return {
    load: async () => structuredClone(MAP),
    send: async () => structuredClone(MAP),
    goals: async () => structuredClone(DATA),
    sendGoal: async () => structuredClone(DATA),
  }
}

export default function Playground() {
  const api = useMemo(() => fakeApi(), [])
  return (
    <div className="h-[calc(100dvh-60px)] min-h-[560px] w-full">
      <TreeMap api={api} />
    </div>
  )
}
