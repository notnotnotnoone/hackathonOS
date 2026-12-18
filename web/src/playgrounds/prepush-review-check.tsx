import { useState, type CSSProperties } from 'react'
import { Check, GitBranch, GitCommitHorizontal, Pause, RotateCcw, ShieldCheck, Terminal, Wifi, WifiOff, X } from 'lucide-react'

// oxlint-disable-next-line react/only-export-components -- the playground contract exports meta beside the component
export const meta = {
  title: 'Pre-push review gate',
  blurb: 'Run fake pushes with and without verdicts, edit or reword a commit, and see exactly what the git pre-push gate prints.',
}

const PAPER: CSSProperties = {
  backgroundColor: 'var(--paper)',
  backgroundImage:
    'linear-gradient(var(--grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line) 1px, transparent 1px), linear-gradient(var(--grid-line-major) 1px, transparent 1px), linear-gradient(90deg, var(--grid-line-major) 1px, transparent 1px)',
  backgroundSize: '16px 16px, 16px 16px, 80px 80px, 80px 80px',
  backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
}

const CAPS = 'text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase'
const BTN =
  'press inline-flex min-h-8 items-center gap-1.5 rounded-[6px] border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const BTN_DARK =
  'press inline-flex min-h-8 items-center gap-1.5 rounded-[6px] bg-foreground px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-foreground/90 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

type Verdict = 'pass' | 'skip' | 'fail' | 'hold'

type FakeBranch = {
  id: string
  box: string
  path: string
  branch: string
  change: string
  tree: string
  verdict: Verdict | null
  reason: string
  edits: number
}

type TerminalLine = { kind: 'cmd' | 'out' | 'err' | 'muted'; text: string }

const INITIAL_BRANCHES: FakeBranch[] = [
  {
    id: 'waveform',
    box: 'Waveform',
    path: 'voice/waveform',
    branch: 'agent/waveform',
    change: 'web/src/waveform.ts',
    tree: '4f2a9c1',
    verdict: null,
    reason: '',
    edits: 0,
  },
  {
    id: 'quiz-brain',
    box: 'Quiz brain',
    path: 'quiz-brain',
    branch: 'agent/quiz-brain',
    change: 'web/src/quiz.ts',
    tree: 'b81d0e7',
    verdict: 'pass',
    reason: 'Reviewer found no blocking issues.',
    edits: 0,
  },
]

const INITIAL_NOTES: Record<string, string> = {
  waveform: 'Small docs-only change',
  'quiz-brain': 'Reviewer found no blocking issues.',
}

const VERDICT_STYLE: Record<Verdict, { label: string; chip: string; dot: string }> = {
  pass: {
    label: 'Pass',
    chip: 'border-[color-mix(in_srgb,var(--success)_40%,white)] bg-[color-mix(in_srgb,var(--success)_8%,var(--card))] text-[var(--success)]',
    dot: 'bg-success',
  },
  skip: {
    label: 'Skip',
    chip: 'border-[var(--spec-8)] bg-[color-mix(in_srgb,var(--spec-8)_12%,var(--card))] text-foreground',
    dot: 'bg-[var(--spec-8)]',
  },
  fail: {
    label: 'Fail',
    chip: 'border-destructive/50 bg-destructive/10 text-destructive',
    dot: 'bg-destructive',
  },
  hold: {
    label: 'Hold',
    chip: 'border-[color-mix(in_srgb,var(--spec-7)_70%,var(--ink))] bg-[color-mix(in_srgb,var(--spec-7)_20%,var(--card))] text-foreground',
    dot: 'bg-[var(--spec-7)]',
  },
}

const INITIAL_TERMINAL: TerminalLine[] = [
  { kind: 'cmd', text: '$ git push origin agent/waveform' },
  {
    kind: 'err',
    text: 'No review recorded for this change. Run the red-team review, or record `hos review <box> skip "why"`.',
  },
  { kind: 'err', text: "error: failed to push some refs to 'origin'" },
]

function nextTree(tree: string): string {
  const hex = '0123456789abcdef'
  let carry = 1
  let out = ''
  for (let i = tree.length - 1; i >= 0; i--) {
    const v = hex.indexOf(tree[i])
    const sum = (v < 0 ? 0 : v) + carry
    carry = sum > 15 ? 1 : 0
    out = hex[sum % 16] + out
  }
  return carry ? 'e' + out.slice(1) : out
}

export default function Playground() {
  const [branches, setBranches] = useState<FakeBranch[]>(INITIAL_BRANCHES)
  const [notes, setNotes] = useState<Record<string, string>>(INITIAL_NOTES)
  const [online, setOnline] = useState(true)
  const [terminal, setTerminal] = useState<TerminalLine[]>(INITIAL_TERMINAL)
  const [activeId, setActiveId] = useState('waveform')

  const cleared = branches.filter((b) => b.verdict === 'pass' || b.verdict === 'skip').length

  function updateBranch(id: string, patch: Partial<FakeBranch>) {
    setBranches((list) => list.map((b) => (b.id === id ? { ...b, ...patch } : b)))
  }

  function reset() {
    setBranches(INITIAL_BRANCHES)
    setNotes(INITIAL_NOTES)
    setOnline(true)
    setTerminal(INITIAL_TERMINAL)
    setActiveId('waveform')
  }

  function recordVerdict(branch: FakeBranch, verdict: Verdict) {
    const draft = (notes[branch.id] || '').trim()
    const reason =
      verdict === 'pass'
        ? draft || 'Reviewer looked at the diff.'
        : draft
    if (verdict !== 'pass' && !reason) return
    updateBranch(branch.id, { verdict, reason })
    setActiveId(branch.id)
  }

  function editAndCommit(branch: FakeBranch) {
    const fresh = nextTree(branch.tree)
    updateBranch(branch.id, { tree: fresh, verdict: null, reason: '', edits: branch.edits + 1 })
    setActiveId(branch.id)
    setTerminal([
      { kind: 'cmd', text: `$ git add ${branch.change} && git commit -m "more work"` },
      { kind: 'out', text: `new tree ${fresh} — the old verdict does not apply any more.` },
      { kind: 'muted', text: 'Any real edit changes the git tree hash, so a fresh pass or skip is required.' },
    ])
  }

  function rewordAndRebase(branch: FakeBranch) {
    setActiveId(branch.id)
    setTerminal([
      { kind: 'cmd', text: '$ git commit --amend -m "clearer wording"' },
      { kind: 'out', text: `new commit hash, same tree ${branch.tree} — ${branch.verdict ?? 'no'} verdict kept.` },
      { kind: 'muted', text: 'The verdict is keyed on `git rev-parse HEAD^{tree}`, not the commit hash.' },
    ])
  }

  function push(branch: FakeBranch, remove = false) {
    setActiveId(branch.id)
    const lines: TerminalLine[] = [
      { kind: 'cmd', text: remove ? `$ git push origin :${branch.branch}` : `$ git push origin ${branch.branch}` },
    ]
    if (remove) {
      lines.push({ kind: 'out', text: ` - [deleted]         ${branch.branch}` })
      lines.push({ kind: 'muted', text: 'Deleting a remote branch (zero tree) is always allowed, even when the server is down.' })
    } else if (!online) {
      lines.push({
        kind: 'err',
        text: 'HackathonOS review gate: the team server cannot be reached at http://192.168.1.5:4000 (ECONNREFUSED). Push blocked.',
      })
      lines.push({ kind: 'err', text: "The team's emergency escape is: git push --no-verify" })
      lines.push({ kind: 'err', text: "error: failed to push some refs to 'origin'" })
    } else if (branch.verdict !== 'pass' && branch.verdict !== 'skip') {
      lines.push({
        kind: 'err',
        text: 'No review recorded for this change. Run the red-team review, or record `hos review <box> skip "why"`.',
      })
      lines.push({ kind: 'err', text: "error: failed to push some refs to 'origin'" })
    } else {
      lines.push({ kind: 'out', text: 'To github.com:team/app.git' })
      lines.push({ kind: 'out', text: `   ${branch.tree}..${branch.tree}  ${branch.branch} -> ${branch.branch}` })
      lines.push({
        kind: 'muted',
        text: `Allowed by the ${branch.verdict} verdict on tree ${branch.tree}. On success the gate prints nothing.`,
      })
    }
    setTerminal(lines)
  }

  return (
    <div className="min-h-full" style={PAPER}>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={CAPS}>Fake data · git hook replay</p>
            <h1 className="mt-1.5 font-dot text-3xl leading-none font-black tracking-[0.02em] uppercase sm:text-4xl">
              Gate the push, not the person
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Before a push, a box needs a recorded <span className="font-semibold text-foreground">pass</span> or a{' '}
              <span className="font-semibold text-foreground">skip</span> with a reason for the exact content being pushed. The gate
              refuses silence, not skips. Try pushing each fake branch, then record a verdict or edit the code.
            </p>
          </div>
          <span className="material shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold tracking-[0.06em] uppercase">
            {cleared} of {branches.length} trees cleared
          </span>
        </div>

        <div className="material mt-6 flex flex-wrap items-center gap-2 rounded-[14px] p-3">
          <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${online ? 'text-[var(--success)]' : 'text-destructive'}`}>
            {online ? <Wifi className="size-3.5" aria-hidden /> : <WifiOff className="size-3.5" aria-hidden />}
            Team server
          </span>
          <div className="inline-flex overflow-hidden rounded-[7px] border border-border bg-[var(--paper)] p-0.5" role="group" aria-label="Fake team server state">
            <button
              type="button"
              onClick={() => setOnline(true)}
              aria-pressed={online}
              className={`press min-h-8 rounded-[5px] px-2.5 text-[11px] font-bold ${online ? 'bg-foreground text-white' : 'text-muted-foreground hover:text-foreground'}`}
            >
              Online
            </button>
            <button
              type="button"
              onClick={() => setOnline(false)}
              aria-pressed={!online}
              className={`press min-h-8 rounded-[5px] px-2.5 text-[11px] font-bold ${!online ? 'bg-foreground text-white' : 'text-muted-foreground hover:text-foreground'}`}
            >
              Unreachable
            </button>
          </div>
          {!online && (
            <span className="text-[11px] text-destructive">
              Server down: every push blocks, and the message names <code className="font-mono">git push --no-verify</code>.
            </span>
          )}
          <button type="button" onClick={reset} className={`${BTN} ml-auto`}>
            <RotateCcw className="size-3.5" aria-hidden /> Reset fake data
          </button>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
          <div className="grid content-start gap-4">
            {branches.map((branch) => {
              const style = branch.verdict ? VERDICT_STYLE[branch.verdict] : null
              const note = notes[branch.id] || ''
              const active = activeId === branch.id
              return (
                <section
                  key={branch.id}
                  className={`material rounded-[14px] p-3.5 ${active ? 'ring-2 ring-foreground/25' : ''}`}
                  aria-label={`Fake branch ${branch.branch}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <GitBranch className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <div className="min-w-0">
                      <p className="truncate font-dot text-lg leading-none font-black tracking-[0.02em] uppercase">{branch.box}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                        {branch.path} · <span className="font-bold text-foreground">{branch.branch}</span>
                      </p>
                    </div>
                    <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-[var(--paper)] px-2 py-0.5 font-mono text-[10px] font-bold">
                      tree {branch.tree}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {branch.verdict && style ? (
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${style.chip}`}>
                        <span className={`size-1.5 rounded-full ${style.dot}`} aria-hidden />
                        {style.label} on this tree
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-border bg-[var(--paper)] px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                        <X className="size-3" aria-hidden /> No verdict yet
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {branch.change}
                      {branch.edits > 0 ? ` · edit ${branch.edits}` : ''}
                    </span>
                  </div>

                  <p className="mt-2 min-h-[1.1rem] text-[11px] leading-relaxed text-muted-foreground">
                    {branch.verdict && branch.reason
                      ? `Reason: “${branch.reason}”`
                      : branch.verdict === 'pass'
                        ? 'Reviewed with no notes.'
                        : 'Silence is refused. Record pass or skip with a reason before pushing.'}
                  </p>

                  <div className="mt-2.5">
                    <label htmlFor={`note-${branch.id}`} className={CAPS}>
                      Verdict reason
                    </label>
                    <input
                      id={`note-${branch.id}`}
                      type="text"
                      value={note}
                      maxLength={120}
                      onChange={(e) => setNotes((n) => ({ ...n, [branch.id]: e.target.value }))}
                      placeholder="Why? Needed for skip, fail or hold"
                      className="mt-1 h-8 w-full rounded-[6px] border border-border bg-[var(--paper)] px-2.5 text-[11px] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className={`${CAPS} mr-1`}>Record</span>
                    <button
                      type="button"
                      onClick={() => recordVerdict(branch, 'pass')}
                      className={BTN_DARK}
                      title="A reviewer looked at this exact tree"
                    >
                      <Check className="size-3.5" aria-hidden /> pass
                    </button>
                    <button
                      type="button"
                      onClick={() => recordVerdict(branch, 'skip')}
                      disabled={!note.trim()}
                      className={BTN}
                      title="Skip review and say why"
                    >
                      skip
                    </button>
                    <button
                      type="button"
                      onClick={() => recordVerdict(branch, 'fail')}
                      disabled={!note.trim()}
                      className={BTN}
                      title="Reviewer found a problem"
                    >
                      fail
                    </button>
                    <button
                      type="button"
                      onClick={() => recordVerdict(branch, 'hold')}
                      disabled={!note.trim()}
                      className={BTN}
                      title="Touches a protected file; any teammate can approve"
                    >
                      <Pause className="size-3.5" aria-hidden /> hold
                    </button>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-border pt-2.5">
                    <button type="button" onClick={() => push(branch)} className={BTN_DARK}>
                      <ShieldCheck className="size-3.5" aria-hidden /> git push
                    </button>
                    <button type="button" onClick={() => editAndCommit(branch)} className={BTN} title="Changes the git tree hash, so the verdict is lost">
                      <GitCommitHorizontal className="size-3.5" aria-hidden /> Edit file &amp; commit
                    </button>
                    <button type="button" onClick={() => rewordAndRebase(branch)} className={BTN} title="Same tree hash, so the verdict stays">
                      Reword / rebase
                    </button>
                    <button
                      type="button"
                      onClick={() => push(branch, true)}
                      className={BTN}
                      title="Deleting a remote branch is always allowed"
                    >
                      Delete branch
                    </button>
                  </div>
                </section>
              )
            })}
          </div>

          <div className="grid content-start gap-4">
            <section className="overflow-hidden rounded-[14px] border border-foreground/30 bg-foreground shadow-[0_2px_0_var(--plastic-edge)]" aria-label="Fake pre-push gate output">
              <div className="flex items-center gap-2 border-b border-white/15 px-3.5 py-2.5">
                <Terminal className="size-3.5 text-white/70" aria-hidden />
                <span className="text-[10px] font-bold tracking-[0.12em] text-white/70 uppercase">
                  pre-push hook output · {online ? 'server online' : 'server unreachable'}
                </span>
              </div>
              <div role="log" aria-live="polite" className="min-h-[14rem] space-y-2 p-3.5 font-mono text-[11px] leading-relaxed select-text">
                {terminal.map((line, i) => (
                  <p
                    key={`${i}-${line.text}`}
                    className={
                      line.kind === 'cmd'
                        ? 'font-bold text-white'
                        : line.kind === 'err'
                          ? 'text-[#ffb3ad]'
                          : line.kind === 'out'
                            ? 'text-[#bfe9cf]'
                            : 'text-white/55'
                    }
                  >
                    {line.text}
                  </p>
                ))}
              </div>
            </section>

            <section className="material rounded-[14px] p-3.5" aria-label="How the gate decides">
              <p className={CAPS}>How the gate decides</p>
              <ul className="mt-2 list-none space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
                <li>
                  <span className="font-bold text-foreground">Pass or skip</span> on the pushed tree allows the push.
                </li>
                <li>
                  <span className="font-bold text-foreground">No verdict, fail or hold</span> refuses with the plain message and names{' '}
                  <code className="rounded-[4px] bg-secondary px-1 py-0.5 font-mono text-[10px]">hos review &lt;box&gt; skip "why"</code>.
                </li>
                <li>
                  <span className="font-bold text-foreground">Server unreachable</span> blocks the push and says{' '}
                  <code className="rounded-[4px] bg-secondary px-1 py-0.5 font-mono text-[10px]">git push --no-verify</code> is the team&apos;s
                  emergency escape.
                </li>
                <li>
                  <span className="font-bold text-foreground">Rebase or reword</span> keeps the verdict;{' '}
                  <span className="font-bold text-foreground">a new edit</span> changes the tree and needs a new verdict.
                </li>
                <li>
                  <span className="font-bold text-foreground">Deleting a remote branch</span> (zero tree) is always allowed.
                </li>
              </ul>
              <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">
                Fake data only: no network, no git, no map writes. State resets with the button or the page Reset.
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
