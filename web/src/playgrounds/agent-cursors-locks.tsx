import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useReducedMotion } from 'motion/react'
import { Copy } from 'lucide-react'
import type { LaptopSnapshot, LockState, ServerBox } from '@/map/api'
import { CopyDialog } from '@/map/CopyDialog'
import { copyText, registerCopyFallback } from '@/map/copy'
import { AgentCursors, BehindMainTag, LockTape } from '@/map/WarRoomUI'
import {
  assignCursorStacks,
  behindCount,
  claimDisplay,
  copyWarningFor,
  isLaptopQuiet,
  viewerLaptop,
  type AgentCursorModel,
  type CopyWarning,
} from '@/map/warRoom'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Agent cursors and lock tape',
  blurb:
    'Fake agents glide between boxes with their status pills; red and amber hazard tape, a behind-main tag, stacked cursors, dimmed children of a claimed parent and the copy warning.',
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const CAPS = 'text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase'
const VIEWER = 'You'

interface FakeBox {
  id: string
  parent: string | null
  title: string
  note: string
  hue: string
  kind: 'folder' | 'leaf'
  x: number
  y: number
  w: number
  h: number
  /** Amber "waiting for review or merge" tape whenever no agent is on this box. */
  waiting?: boolean
  branch?: string
}

const BOXES: FakeBox[] = [
  {
    id: 'waveform',
    parent: null,
    title: 'Waveform',
    note: 'Live bars that follow the student’s voice while they answer out loud.',
    hue: '#3ba8ff',
    kind: 'folder',
    x: 460,
    y: 30,
    w: 430,
    h: 148,
    branch: 'maya/waveform-bars',
  },
  {
    id: 'quiz',
    parent: null,
    title: 'Quiz brain',
    note: 'Turns a spoken answer into the next question and a score.',
    hue: '#18c9a8',
    kind: 'folder',
    x: 460,
    y: 224,
    w: 210,
    h: 148,
    waiting: true,
    branch: 'sam/quiz-next',
  },
  {
    id: 'quickadd',
    parent: null,
    title: 'Quick add',
    note: 'Type “essay fri 5pm” and it lands on the right day.',
    hue: '#ffd23f',
    kind: 'folder',
    x: 704,
    y: 224,
    w: 186,
    h: 148,
    branch: 'feature/quick-add',
  },
  {
    id: 'settings',
    parent: null,
    title: 'Settings',
    note: 'One shared store for name, voice and quiz pace.',
    hue: '#9be23c',
    kind: 'folder',
    x: 30,
    y: 118,
    w: 356,
    h: 162,
    branch: 'priya/shared-settings',
  },
  { id: 'profile', parent: 'settings', title: 'Profile', note: 'Name and avatar', hue: '#9be23c', kind: 'leaf', x: 48, y: 334, w: 156, h: 46 },
  { id: 'reminders', parent: 'settings', title: 'Reminders', note: 'Quiz nudges', hue: '#9be23c', kind: 'leaf', x: 216, y: 334, w: 156, h: 46 },
  { id: 'theme', parent: 'settings', title: 'Theme', note: 'Calm / bright', hue: '#9be23c', kind: 'leaf', x: 48, y: 392, w: 156, h: 46 },
  { id: 'pace', parent: 'settings', title: 'Voice pace', note: 'Slow / normal', hue: '#9be23c', kind: 'leaf', x: 216, y: 392, w: 156, h: 46 },
  {
    id: 'history',
    parent: null,
    title: 'History',
    note: 'Past quizzes and streaks, newest first.',
    hue: '#2e7bff',
    kind: 'folder',
    x: 460,
    y: 420,
    w: 430,
    h: 104,
  },
]

const BOX_BY_ID = new Map(BOXES.map((b) => [b.id, b]))

interface FakeAgent {
  key: string
  label: string
  boxId: string
  status: string
  quiet?: boolean
}

const INITIAL_AGENTS: FakeAgent[] = [
  { key: 'maya-claude', label: 'Maya-Claude', boxId: 'waveform', status: 'Drawing bars' },
  { key: 'gretzky-opencode', label: 'Gretzky-OpenCode', boxId: 'quickadd', status: 'Parsing “fri 5pm”' },
  { key: 'jeremy-codex', label: 'Jeremy-Codex', boxId: 'quickadd', status: 'Testing input bar', quiet: true },
  { key: 'priya-antigravity', label: 'Priya-Antigravity', boxId: 'settings', status: 'Refactoring shared settings' },
]

type LaptopMode = 'behind' | 'fresh' | 'quiet'

function fakeLaptop(mode: LaptopMode, now: number): LaptopSnapshot {
  const at = mode === 'quiet' ? new Date(now - 40 * 60_000).toISOString() : new Date(now).toISOString()
  return {
    branch: 'feature/voice-ui',
    behind: mode === 'fresh' ? 0 : 3,
    worktrees: 1,
    merged: [],
    stray: 0,
    zombieWorktrees: 0,
    staleBranches: 0,
    trash: 0,
    at,
  }
}

function fakePrompt(box: FakeBox, owner?: string) {
  const locked = owner ? `LOCKED: ${owner} is working here right now. Read the latest status before you touch files.\n\n` : ''
  return `[hos:${box.id}]\nRead AGENTS.md. Report with hos. Stay inside your box.\n\nYOUR PART: ${box.title}\n${box.note}\n\n${locked}Run \`hos claim ${box.title.toLowerCase()}\` before editing.`
}

function metaFor(box: FakeBox, onCount: number, lock: LockState | undefined): string {
  if (lock === 'amber') return 'Waiting on merge'
  if (onCount > 0) return box.branch ?? `${onCount} agent${onCount === 1 ? '' : 's'} here`
  return 'Unclaimed · open'
}

function Swatch({ children }: { children: React.CSSProperties }) {
  return <span aria-hidden className="inline-block size-3 shrink-0 rounded-[3px]" style={children} />
}

function FakeCard({
  box,
  lock,
  dimmed,
  behind,
  laptopQuiet,
  onCount,
  canCopy,
  onCopy,
}: {
  box: FakeBox
  lock?: LockState
  dimmed: boolean
  behind: number
  laptopQuiet: boolean
  onCount: number
  canCopy: boolean
  onCopy?: () => void
}) {
  const style = { left: box.x, top: box.y, width: box.w, height: box.h, ['--hue' as string]: box.hue } as CSSProperties
  const tag = behind > 0 && lock ? (
    <span className="pointer-events-none absolute bottom-0 left-3 z-30 translate-y-1/2">
      <BehindMainTag behind={behind} quiet={laptopQuiet} />
    </span>
  ) : null

  if (box.kind === 'leaf') {
    return (
      <div className="absolute" style={style} data-box={box.id}>
        <div className="relative h-full w-full">
          <div
            className={`relative flex h-full w-full items-center gap-2 rounded-[6px] border border-border bg-card px-2.5 shadow-[0_2px_0_var(--plastic-edge)] ${
              dimmed ? 'box-dimmed' : ''
            }`}
          >
            <span aria-hidden className="size-2 shrink-0 rounded-full border-[1.5px] border-primary" />
            <div className="min-w-0">
              <p className="truncate font-mono text-[11px] leading-tight font-bold">{box.title}</p>
              <p className="truncate text-[10px] leading-tight text-muted-foreground">{box.note}</p>
            </div>
          </div>
          {lock && <LockTape lock={lock} radius="6px" base={3.5} />}
          {tag}
        </div>
      </div>
    )
  }

  const meta = metaFor(box, onCount, lock)
  return (
    <div className="absolute" style={style} data-box={box.id}>
      <div className="relative h-full w-full">
        <div className={`h-full w-full ${dimmed ? 'box-dimmed' : ''}`}>
          <div className="folder relative block h-full w-full rounded-[14px]">
            <div className="folder-front flex flex-col px-3.5 pt-3 pb-2.5">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="grid size-6 shrink-0 place-items-center rounded-[5px] font-dot text-[11px] leading-none font-black text-white shadow-[inset_0_-2px_0_rgb(18_38_58/0.22)]"
                  style={{ background: 'var(--hue)' }}
                >
                  {box.title.charAt(0)}
                </span>
                <span className="truncate font-dot text-[18px] leading-none font-black tracking-[0.02em] uppercase">{box.title}</span>
              </div>
              <p className="mt-2 line-clamp-2 text-[11px] leading-[1.45] text-muted-foreground">{box.note}</p>
              <div className="mt-auto flex items-center gap-2 pt-2 text-[10px] leading-none text-muted-foreground">
                <span className="truncate">{meta}</span>
                {canCopy && onCopy && (
                  <button
                    type="button"
                    onClick={onCopy}
                    title="Copy prompt"
                    aria-label={`Copy prompt for ${box.title}`}
                    className="press ml-auto grid size-7 shrink-0 place-items-center rounded-[5px] border border-border bg-card text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <Copy className="size-3.5" aria-hidden />
                  </button>
                )}
              </div>
            </div>
          </div>
          <span aria-hidden className="folder-tab" />
        </div>
        {lock && <LockTape lock={lock} radius="14px" base={5} />}
        {tag}
      </div>
    </div>
  )
}

export default function Playground() {
  const [agents, setAgents] = useState<FakeAgent[]>(INITIAL_AGENTS)
  const [agentKey, setAgentKey] = useState(INITIAL_AGENTS[0].key)
  const [targetBox, setTargetBox] = useState('quickadd')
  const [laptopMode, setLaptopMode] = useState<LaptopMode>('behind')
  const [fallback, setFallback] = useState<{ text: string; title: string; warning?: CopyWarning } | null>(null)
  const reduce = useReducedMotion() ?? false
  const mountedAt = useMemo(() => Date.now(), [])

  useEffect(
    () => registerCopyFallback((text, title, warning) => setFallback({ text, title, ...(warning ? { warning } : {}) })),
    [],
  )

  // Mirror the real map JSON shape: lock comes from the fake server state.
  const serverBoxes = useMemo<ServerBox[]>(
    () =>
      BOXES.map((b) => {
        const on = agents.filter((a) => a.boxId === b.id)
        const first = on[0]
        const lock: LockState | undefined = on.length ? 'red' : b.waiting ? 'amber' : undefined
        return {
          id: b.id,
          parent: b.parent,
          title: b.title,
          note: b.note,
          x: 0,
          y: 0,
          status: on.length ? 'building' : 'ghost',
          owner: first?.label ?? '',
          ...(first?.quiet ? { quiet: true } : {}),
          ...(lock ? { lock } : {}),
          ...(b.branch ? { branch: b.branch } : {}),
        }
      }),
    [agents],
  )
  const display = useMemo(() => claimDisplay(serverBoxes), [serverBoxes])
  const serverById = useMemo(() => new Map(serverBoxes.map((b) => [b.id, b])), [serverBoxes])

  const cursors = useMemo<AgentCursorModel[]>(
    () =>
      assignCursorStacks(
        agents.map((a) => {
          const b = BOX_BY_ID.get(a.boxId) ?? BOXES[0]
          return {
            key: a.key,
            boxId: a.boxId,
            label: a.label,
            status: a.status,
            quiet: a.quiet === true,
            x: b.x,
            y: b.y,
            anchor: 'corner' as const,
          }
        }),
      ),
    [agents],
  )

  const laptops = useMemo(() => ({ [VIEWER]: fakeLaptop(laptopMode, mountedAt) }), [laptopMode, mountedAt])
  const laptop = viewerLaptop(laptops, VIEWER)
  const behind = behindCount(laptop)
  const laptopQuiet = isLaptopQuiet(laptop, mountedAt)

  const selectedAgent = agents.find((a) => a.key === agentKey) ?? agents[0]
  const selectedBox = BOX_BY_ID.get(selectedAgent.boxId)

  const moveAgent = () => {
    setAgents((list) => list.map((a) => (a.key === agentKey ? { ...a, boxId: targetBox } : a)))
  }

  const copyPrompt = (box: FakeBox) => {
    const sb = serverById.get(box.id)
    const lock = display.get(box.id)?.tape
    const warning = copyWarningFor(lock, box.title, sb?.owner, sb?.branch)
    void copyText(fakePrompt(box, sb?.owner || undefined), {
      title: 'Copy box prompt',
      ...(warning ? { warning } : {}),
    })
  }

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <p className={CAPS}>Fake data · map UI preview</p>
        <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">Agents on the map</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Cursors sit on the box an agent claimed and glide only when the agent moves. Red tape means someone is editing; amber
          means the work waits for review or merge. A claimed parent dims its children instead of taping each one.
        </p>

        <section className="material mt-6 rounded-[14px] p-4 sm:p-5" aria-label="Playground controls">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[150px] flex-1">
              <span className={CAPS}>Agent</span>
              <select
                value={agentKey}
                onChange={(e) => setAgentKey(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-[6px] border border-border bg-card px-2.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {agents.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-[150px] flex-1">
              <span className={CAPS}>Move to box</span>
              <select
                value={targetBox}
                onChange={(e) => setTargetBox(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-[6px] border border-border bg-card px-2.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {BOXES.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                    {b.parent ? ` (inside ${BOX_BY_ID.get(b.parent)?.title ?? 'Settings'})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={moveAgent}
              className="press inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-foreground px-3.5 text-xs font-bold text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Move agent
            </button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className={CAPS}>Viewer laptop</span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Viewer laptop snapshot">
              {(['behind', 'fresh', 'quiet'] as LaptopMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={laptopMode === mode}
                  onClick={() => setLaptopMode(mode)}
                  className={`press min-h-9 rounded-[6px] border px-2.5 text-[11px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    laptopMode === mode
                      ? 'border-foreground bg-foreground text-white'
                      : 'border-border bg-card text-foreground hover:bg-secondary'
                  }`}
                >
                  {mode === 'behind' ? '3 behind main' : mode === 'fresh' ? 'Up to date' : 'Behind · quiet snapshot'}
                </button>
              ))}
            </div>
            <p aria-live="polite" className="text-[11px] text-muted-foreground">
              {selectedAgent.label} is on {selectedBox?.title ?? 'a box'}.
            </p>
          </div>
        </section>

        <section className="material mt-4 overflow-hidden rounded-[14px]" aria-label="Fake map">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border px-3.5 py-2.5 text-[10.5px] text-muted-foreground">
            <span className={CAPS}>Fake map · viewer “{VIEWER}”</span>
            <span className="inline-flex items-center gap-1.5">
              <Swatch>{{ background: 'repeating-linear-gradient(135deg, var(--destructive) 0 4px, #e3564d 4px 8px)' }}</Swatch>
              Editing
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Swatch>{{ background: 'repeating-linear-gradient(135deg, var(--warning) 0 4px, #ffc66e 4px 8px)' }}</Swatch>
              Waiting on review or merge
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Swatch>{{ background: 'var(--card)', border: '1px solid var(--border)', opacity: 0.42 }}</Swatch>
              Inside a claimed parent
            </span>
          </div>
          <div className="overflow-x-auto">
            <div className="relative w-full" style={{ ...PAPER, minWidth: 960, height: 560 }}>
              {BOXES.map((box) => {
                const d = display.get(box.id)
                const onCount = agents.filter((a) => a.boxId === box.id).length
                return (
                  <FakeCard
                    key={box.id}
                    box={box}
                    lock={d?.tape}
                    dimmed={d?.dimmed === true}
                    behind={behind}
                    laptopQuiet={laptopQuiet}
                    onCount={onCount}
                    canCopy={!!d?.tape}
                    onCopy={() => copyPrompt(box)}
                  />
                )
              })}
              <AgentCursors cursors={cursors} reduce={reduce} />
            </div>
          </div>
        </section>

        <p className="mt-4 max-w-3xl text-[11px] leading-relaxed text-muted-foreground">
          Try the copy button on a taped box: the copy dialog opens with a short warning and a “Copy anyway” button, never a hard block.
          Move Maya-Claude onto Quiz brain and back to see the cursor glide while the amber tape returns. A quiet map stays still:
          cursors move only when an agent changes box, and the behind-main tag fades when the laptop snapshot is over 15 minutes old.
        </p>
      </div>
      {fallback && (
        <CopyDialog
          text={fallback.text}
          title={fallback.title}
          warning={fallback.warning}
          onClose={() => setFallback(null)}
        />
      )}
    </div>
  )
}
