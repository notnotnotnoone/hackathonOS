// Sample tree kept for tests and fake-data previews. The live map is loaded
// from the server through api.ts; nothing here is product data.

export type BoxState = 'built' | 'building' | 'planned'

export interface Claim {
  who: string
  /** Unknown for claims that only record a person on the server. */
  agent?: string
  minutes?: number
  /** No report for this many minutes; set when the claim has gone stale. */
  silentFor?: number
}

export interface MapNode {
  id: string
  title: string
  note?: string
  owner?: string
  state: BoxState
  claim?: Claim
  /** On the demo path (the traced slice) the owner built first. */
  demo?: boolean
  /** Lucide icon name, see icons.ts. */
  icon?: string
  /** Section colour; children inherit it. */
  hue?: string
  /** Box position stored on the server (the React map lays boxes out itself). */
  x?: number
  y?: number
  children?: MapNode[]
}

export const PEOPLE: Record<string, { initial: string; color: string; text: string }> = {
  Owner: { initial: 'O', color: '#12263a', text: '#ffffff' },
  Jeremy: { initial: 'J', color: '#1d5fd8', text: '#ffffff' },
  Gretzky: { initial: 'G', color: '#18c9a8', text: '#12263a' },
}

let n = 0
const leaves = (parent: string, names: string[], state: BoxState = 'planned'): MapNode[] =>
  names.map((title) => ({ id: `${parent}-${++n}`, title, state }))
/** Mark the first `count` leaves as built, the next `doing` as being built. */
const progress = (list: MapNode[], count: number, doing = 0) =>
  list.map((l, i) => ({ ...l, state: (i < count ? 'built' : i < count + doing ? 'building' : 'planned') as BoxState }))

export const productivityApp: MapNode = {
  id: 'root',
  title: 'Productivity App',
  icon: 'LayoutGrid',
  note: 'A local-first planner for students: capture tasks in plain words, see them on a calendar next to your classes, keep notes that link back to the work, and protect time to actually do it.',
  owner: 'Owner',
  state: 'building',
  demo: true,
  children: [
    {
      id: 'tasks',
      title: 'Tasks',
      icon: 'ListChecks',
      hue: '#8b7bff',
      note: 'Everything you have to do, sorted by when it matters. Type a task in plain words and it lands in the right place with a date.',
      owner: 'Owner',
      state: 'building',
      demo: true,
      children: [
        {
          id: 'task-list',
          title: 'Task list',
          icon: 'ListTodo',
          note: 'Today, upcoming and done, grouped by day. Checking a task off moves it to done with a small spring.',
          owner: 'Owner',
          state: 'built',
          demo: true,
          children: leaves('task-list', ['List row', 'Checkbox', 'Due date chip', 'Empty state', 'Group headers', 'Drag to reorder'], 'built'),
        },
        {
          id: 'quick-add',
          title: 'Quick add',
          icon: 'Zap',
          note: '"Essay draft fri 5pm" becomes a task due Friday at five. Opens from anywhere with Q.',
          owner: 'Jeremy',
          state: 'building',
          demo: true,
          claim: { who: 'Jeremy', agent: 'claude-2', minutes: 38 },
          children: progress(leaves('quick-add', ['Input bar', 'Date parser', 'Project picker', 'Keyboard shortcut', 'Error hint']), 2, 2),
        },
        {
          id: 'projects',
          title: 'Projects',
          icon: 'Folder',
          note: 'Group tasks by class or club. Each project gets a colour that follows its tasks everywhere.',
          state: 'planned',
          children: leaves('projects', ['Project list', 'Colour picker', 'Archive', 'Rename']),
        },
        {
          id: 'reminders',
          title: 'Reminders',
          icon: 'Bell',
          note: 'A nudge an hour before something is due, and a morning summary of the day.',
          state: 'planned',
          children: leaves('reminders', ['Schedule store', 'Notification', 'Snooze', 'Settings row']),
        },
      ],
    },
    {
      id: 'calendar',
      title: 'Calendar',
      icon: 'CalendarDays',
      hue: '#3ba8ff',
      note: 'Tasks and events on one timeline, so you can see whether Thursday actually has room for the lab report.',
      owner: 'Gretzky',
      state: 'building',
      children: [
        {
          id: 'week-view',
          title: 'Week view',
          icon: 'CalendarRange',
          note: 'Seven columns with a time grid. Drag a task onto a slot to block time for it.',
          owner: 'Gretzky',
          state: 'building',
          claim: { who: 'Gretzky', agent: 'gemini', minutes: 6 },
          children: progress(leaves('week-view', ['Day column', 'Time grid', 'Event block', 'Now line', 'Drag handle', 'Overflow badge']), 3, 1),
        },
        {
          id: 'day-view',
          title: 'Day view',
          icon: 'Sun',
          note: 'Hour by hour for today, with an all-day strip for deadlines.',
          state: 'planned',
          children: leaves('day-view', ['Hour rows', 'All-day strip', 'Event detail']),
        },
        {
          id: 'calendar-sync',
          title: 'Calendar sync',
          icon: 'RefreshCw',
          note: 'Paste a school .ics link and classes appear as read-only events, refreshed every hour.',
          owner: 'Jeremy',
          state: 'building',
          claim: { who: 'Jeremy', agent: 'claude-3', minutes: 60, silentFor: 14 },
          children: progress(leaves('calendar-sync', ['ICS parser', 'Sync job', 'Conflict rules', 'Error banner']), 1, 1),
        },
      ],
    },
    {
      id: 'notes',
      title: 'Notes',
      icon: 'NotebookPen',
      hue: '#e27bd0',
      note: 'Quick notes that link back to tasks, so lecture notes and the assignment they belong to stay together.',
      owner: 'Jeremy',
      state: 'building',
      demo: true,
      children: [
        {
          id: 'editor',
          title: 'Editor',
          icon: 'PenLine',
          note: 'Markdown with live preview. Type @ to link a task; it shows as a chip that opens the task.',
          owner: 'Owner',
          state: 'built',
          demo: true,
          children: leaves('editor', ['Text area', 'Toolbar', 'Markdown render', 'Task mentions', 'Autosave'], 'built'),
        },
        {
          id: 'notes-list',
          title: 'Notes list',
          icon: 'Files',
          note: 'Every note, newest first, with pinned notes on top and instant search.',
          state: 'planned',
          children: leaves('notes-list', ['Note row', 'Search', 'Pinning', 'Empty state']),
        },
        {
          id: 'summaries',
          title: 'Summary',
          icon: 'FileText',
          note: 'One line that sums up a long note, shown under its title in the list.',
          state: 'planned',
          children: leaves('summaries', ['Prompt', 'Model call', 'Summary line', 'Retry']),
        },
      ],
    },
    {
      id: 'focus',
      title: 'Focus',
      icon: 'Timer',
      hue: '#1fd1e8',
      note: 'Timed focus sessions tied to a task, with a quiet record of how much real work got done each day.',
      state: 'planned',
      children: [
        {
          id: 'timer',
          title: 'Focus timer',
          icon: 'Hourglass',
          note: '25 minutes on, 5 off, pausable. Pick a task first so the time counts toward it.',
          state: 'planned',
          children: leaves('timer', ['Countdown', 'Start/pause', 'Break screen', 'Sound cue']),
        },
        {
          id: 'stats',
          title: 'Stats',
          icon: 'ChartColumn',
          note: 'Minutes focused per day for the last two weeks, plus your current streak.',
          state: 'planned',
          children: leaves('stats', ['Daily bars', 'Streak', 'Export CSV']),
        },
        {
          id: 'blocklist',
          title: 'Site blocker',
          icon: 'ShieldOff',
          note: 'Blocks the sites you list while a session runs. One emergency pass per day.',
          state: 'planned',
          children: leaves('blocklist', ['Blocked list', 'Allow once', 'Schedule']),
        },
      ],
    },
  ],
}

/** Boxes that talk to each other. The owner's to change. */
export const LINKS: [string, string][] = [
  ['quick-add', 'task-list'],
  ['week-view', 'task-list'],
  ['calendar-sync', 'week-view'],
  ['editor', 'task-list'],
  ['timer', 'task-list'],
  ['stats', 'timer'],
]

/** Give every node its section's colour. */
const paint = (node: MapNode, hue?: string) => {
  node.hue = node.hue ?? hue
  node.children?.forEach((c) => paint(c, node.hue))
}
paint(productivityApp)
