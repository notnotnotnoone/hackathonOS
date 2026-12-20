// The toy hackathon project every live show builds on: "Fridge Raid", a shared
// fridge for a student house. Boxes start grey (ghost); the script turns them
// on over one evening. No code here touches the real map or the server.

import type { BehaviorRecord } from '../behaviors/types.ts'
import type { LiveBox, LiveMap } from './types'

export const IDEA =
  'A shared fridge for our student house: log food in one tap, get nudged before it goes off, and turn leftovers into dinner tonight plus a shopping list that updates itself.'

interface Seed {
  id: string
  title: string
  icon: string
  note?: string
  children?: Seed[]
}

/** Four sections, eight parts, twenty-seven leaves. Ids in here are the vocabulary the script speaks. */
export const WORLD_TREE: Seed[] = [
  {
    id: 'fridge',
    title: 'Fridge',
    icon: 'Refrigerator',
    note: 'Everything in the fridge, who put it there and when it goes off. One tap to add, one swipe to use.',
    children: [
      {
        id: 'add-item',
        title: 'Add item',
        icon: 'Zap',
        note: 'Type or scan what went in; it lands with a use-by date before the fridge door shuts.',
        children: [
          { id: 'add-input', title: 'Input bar', icon: '' },
          { id: 'add-photo', title: 'Photo scan', icon: '' },
          { id: 'add-date', title: 'Date guess', icon: '' },
          { id: 'add-picks', title: 'Quick picks', icon: '' },
        ],
      },
      {
        id: 'use-by-timers',
        title: 'Use-by timers',
        icon: 'Timer',
        note: 'A colour bar on every item that turns amber, then red, as dinner time gets closer.',
        children: [
          { id: 'timers-chips', title: 'Expiry chips', icon: '' },
          { id: 'timers-amber', title: 'Amber warning', icon: '' },
          { id: 'timers-red', title: 'Red alert', icon: '' },
          { id: 'timers-snooze', title: 'Snooze', icon: '' },
        ],
      },
    ],
  },
  {
    id: 'recipes',
    title: 'Recipes',
    icon: 'ChefHat',
    note: 'Dinner ideas ranked by what is about to go off. No more scrolling past the same sad pasta.',
    children: [
      {
        id: 'cook-now',
        title: 'Cook now',
        icon: 'ChefHat',
        note: 'Three dinner ideas that use what is about to go off, each with a rough time.',
        children: [
          { id: 'cook-cards', title: 'Match cards', icon: '' },
          { id: 'cook-time', title: 'Time badge', icon: '' },
          { id: 'cook-swap', title: 'Swap meal', icon: '' },
        ],
      },
      {
        id: 'match-score',
        title: 'Match score',
        icon: 'Gauge',
        note: 'A simple percentage for what you already have versus what you would need to buy.',
        children: [
          { id: 'score-check', title: 'Ingredient check', icon: '' },
          { id: 'score-missing', title: 'Missing list', icon: '' },
          { id: 'score-ring', title: 'Score ring', icon: '' },
        ],
      },
    ],
  },
  {
    id: 'shopping',
    title: 'Shopping',
    icon: 'ShoppingCart',
    note: 'One shared list that fills itself when a staple runs low, so nobody buys a fourth jar of pesto.',
    children: [
      {
        id: 'shared-list',
        title: 'Shared list',
        icon: 'ShoppingCart',
        note: 'A live list everyone can tick off in the aisle, updating on every phone at once.',
        children: [
          { id: 'list-rows', title: 'List rows', icon: '' },
          { id: 'list-tick', title: 'Tick off', icon: '' },
          { id: 'list-who', title: 'Who added', icon: '' },
          { id: 'list-undo', title: 'Undo tick', icon: '' },
        ],
      },
      {
        id: 'auto-add',
        title: 'Auto-add',
        icon: 'RefreshCw',
        note: 'When a staple drops below one, it adds itself to the list with the right amount.',
        children: [
          { id: 'auto-rule', title: 'Low-stock rule', icon: '' },
          { id: 'auto-amount', title: 'Amount guess', icon: '' },
          { id: 'auto-cap', title: 'Weekly cap', icon: '' },
        ],
      },
    ],
  },
  {
    id: 'house',
    title: 'House',
    icon: 'Users',
    note: 'Who is cooking tonight and the tiny friendly score for eating leftovers instead of ordering out.',
    children: [
      {
        id: 'whos-cooking',
        title: 'Who’s cooking',
        icon: 'Flame',
        note: 'One tap to claim dinner duty; everyone else sees who is cooking and when it is ready.',
        children: [
          { id: 'cook-tonight', title: 'Tonight card', icon: '' },
          { id: 'cook-claim', title: 'Claim button', icon: '' },
          { id: 'cook-nudge', title: 'Nudge', icon: '' },
        ],
      },
      {
        id: 'fridge-points',
        title: 'Fridge points',
        icon: 'Trophy',
        note: 'A tiny friendly score for eating leftovers instead of ordering out again.',
        children: [
          { id: 'points-streak', title: 'Streak count', icon: '' },
          { id: 'points-board', title: 'Weekly board', icon: '' },
          { id: 'points-badges', title: 'Badges', icon: '' },
        ],
      },
    ],
  },
]

/** Boxes that talk to each other (connections drawn dotted under the tree). */
export const LINKS: [string, string][] = [
  ['add-item', 'use-by-timers'],
  ['use-by-timers', 'cook-now'],
  ['cook-now', 'match-score'],
  ['match-score', 'auto-add'],
  ['auto-add', 'shared-list'],
  ['cook-now', 'whos-cooking'],
]

/**
 * The thin path traced at kickoff: Fridge → Add item and its four leaves →
 * Use-by timers → Recipes → Cook now. The Add item leaves are demo leaves, so
 * the map celebrates when all four of them are built.
 */
export const SLICE_IDS: string[] = [
  'fridge',
  'add-item',
  'add-input',
  'add-photo',
  'add-date',
  'add-picks',
  'use-by-timers',
  'recipes',
  'cook-now',
]

/**
 * Fake behaviors for the Live Hackathon map. Each one has a home box, so box
 * cells show their rule counts and the box panel lists Rules and Mentioned in.
 * Homes use box ids (as the real box panel writes them); older title/path homes
 * still resolve too.
 */
export const LIVE_BEHAVIORS: BehaviorRecord[] = [
  {
    name: 'one-tap-add',
    title: 'One-tap add',
    home: 'add-item',
    text: `# One-tap add

ON @Add item.submit(text):
  IF text is empty:
    @Input bar.focus()
    RETURN
  date = @Date guess.read(text)
  IF date is missing:
    @Quick picks.ask("Eat tonight or this week?")
    RETURN
  @Use-by timers.start(date)`,
  },
  {
    name: 'nudge-before-urgent',
    title: 'Nudge before it goes off',
    home: 'use-by-timers',
    text: `# Nudge before it goes off

ON @Use-by timers.open():
  urgent = @Use-by timers.urgent()
  IF urgent is not empty:
    @Expiry chips.show(urgent)
    @Cook now.prompt(urgent)`,
  },
  {
    name: 'dinner-from-leftovers',
    title: 'Dinner from what is left',
    home: 'cook-now',
    text: `# Dinner from what is left

ON @Cook now.open():
  best = @Match score.rank()
  @Cook now.show(best)
  IF best is empty:
    @Shared list.offer("Order in?")`,
  },
  {
    name: 'shared-list-sync',
    title: 'List stays in sync',
    home: 'shopping/shared-list',
    text: `# List stays in sync

ON @Shared list.tick(item):
  @Auto-add.recount()
  IF stock is low:
    @Shared list.add(item, 1)`,
  },
]

/** Every box in the toy project with its id, parent and title (handy for tests). */
export const WORLD_BOXES: { id: string; parent: string | null; title: string }[] = (() => {
  const out: { id: string; parent: string | null; title: string }[] = []
  const walk = (nodes: Seed[], parent: string | null) => {
    for (const n of nodes) {
      out.push({ id: n.id, parent, title: n.title })
      if (n.children) walk(n.children, n.id)
    }
  }
  walk(WORLD_TREE, null)
  return out
})()

/** A fresh map: the idea is written, every box is grey and nobody has claimed anything. */
export function initialMap(): LiveMap {
  const boxes: LiveBox[] = []
  const walk = (nodes: Seed[], parent: string | null) => {
    for (const n of nodes) {
      boxes.push({ id: n.id, parent, title: n.title, note: n.note ?? '', x: 0, y: 0, status: 'ghost', owner: '' })
      if (n.children) walk(n.children, n.id)
    }
  }
  walk(WORLD_TREE, null)
  return {
    revision: 0,
    idea: IDEA,
    open: false,
    boxes,
    links: LINKS.map(([a, b]) => [a, b] as [string, string]),
    slice: [],
    needs: [],
    pings: [],
    laptops: {},
    reviews: [],
  }
}
