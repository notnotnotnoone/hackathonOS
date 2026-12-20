// Plain-text behavior editor (0.4.0 box-behaviors): textarea, short @Box.member
// hint, and a live pill preview using the existing parser. Save hands the raw
// markdown (with `home` front matter) to the caller.

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { renderBehavior } from './parse.ts'
import { behaviorTitleFromText, slugFromFirstLine, suggestBehaviorName, withHomeFrontMatter } from './ownership.ts'
import { BehaviorView } from './BehaviorView.tsx'
import type { BehaviorRecord, BoxRef, GhostTarget, RemovedBoxRef } from './types.ts'

export interface BehaviorEditorProps {
  mode: 'new' | 'edit'
  /** Box that owns the behavior; written as the stable front-matter `home`. */
  boxId: string
  boxTitle: string
  initialText?: string
  initialName?: string
  existingNames?: readonly string[]
  boxes: readonly BoxRef[]
  removedBoxes?: readonly RemovedBoxRef[]
  /** Receives the slug and the raw markdown (front matter + body). */
  onSave: (name: string, raw: string) => Promise<void>
  onCancel: () => void
  onOpenBox: (boxId: string) => void
  onCreateGhost: (ghost: GhostTarget) => void | Promise<void>
  className?: string
}

const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const MAX_NAME = 60

function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false
  const platform = `${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`
  return /Mac|iPhone|iPad|iPod/i.test(platform)
}

/**
 * Editor for one behavior: name slug (new only, suggested from the first line),
 * monospace textarea, live pill preview, Save / Cancel. Esc cancels;
 * Ctrl/Cmd+Enter saves; Enter in the name field submits.
 */
export function BehaviorEditor({
  mode,
  boxId,
  boxTitle,
  initialText,
  initialName,
  existingNames = [],
  boxes,
  removedBoxes,
  onSave,
  onCancel,
  onOpenBox,
  onCreateGhost,
  className,
}: BehaviorEditorProps): ReactNode {
  const nameId = useId()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const mounted = useRef(true)
  const [text, setText] = useState(() => initialText ?? (mode === 'new' ? `# ${boxTitle} rules\n\n` : ''))
  const [nameTouched, setNameTouched] = useState(false)
  const [nameInput, setNameInput] = useState(() => initialName ?? '')
  const [saving, setSaving] = useState(false)
  const [ghostBusy, setGhostBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.focus({ preventScroll: true })
    const end = el.value.length
    try {
      el.setSelectionRange(end, end)
    } catch {
      // Some inputs refuse selection range; focus is enough.
    }
  }, [])

  const autoName = useMemo(
    () => suggestBehaviorName(text, existingNames, slugFromFirstLine(boxTitle, 'behavior')),
    [text, existingNames, boxTitle],
  )
  const name = mode === 'edit' ? (initialName ?? '') : nameTouched ? nameInput : autoName
  const previewName = name.trim() || 'draft'
  const previewTitle = useMemo(() => behaviorTitleFromText(text, previewName), [text, previewName])

  const preview = useMemo(() => {
    const record: BehaviorRecord = { name: previewName, title: previewTitle, text, home: boxId }
    try {
      return renderBehavior(record, boxes, removedBoxes && removedBoxes.length ? { removedBoxes } : undefined)
    } catch {
      return null
    }
  }, [previewName, previewTitle, text, boxId, boxes, removedBoxes])

  const save = async () => {
    if (saving) return
    const finalName = name.trim()
    if (!finalName) {
      setError('Name is required.')
      return
    }
    if (finalName.length > MAX_NAME) {
      setError(`Name is too long (max ${MAX_NAME} characters).`)
      return
    }
    if (!NAME_RE.test(finalName)) {
      setError('Name must be lowercase letters, digits and dashes, like one-tap-add.')
      return
    }
    if (
      mode === 'new' &&
      existingNames.some((n) => String(n ?? '').trim().toLowerCase() === finalName.toLowerCase())
    ) {
      setError('That name is already used. Pick another.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const raw = withHomeFrontMatter(text, boxId)
      await onSave(finalName, raw)
      if (mounted.current) setSaving(false)
    } catch (e) {
      if (!mounted.current) return
      setError(e instanceof Error && e.message ? e.message : 'Could not save this behavior.')
      setSaving(false)
    }
  }

  const handleGhost = async (ghost: GhostTarget) => {
    if (ghostBusy) return
    setGhostBusy(true)
    setError(null)
    try {
      await onCreateGhost(ghost)
    } catch (e) {
      if (mounted.current) setError(e instanceof Error && e.message ? e.message : 'Could not create the ghost box.')
    } finally {
      if (mounted.current) setGhostBusy(false)
    }
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (!saving) onCancel()
      return
    }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      e.stopPropagation()
      void save()
    }
  }

  const saveKey = isMacPlatform() ? '⌘+Enter' : 'Ctrl+Enter'

  return (
    <form
      noValidate
      data-behavior-editor
      data-editor-mode={mode}
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      onKeyDown={onKeyDown}
      className={`mt-3 rounded-[10px] border border-[color-mix(in_srgb,var(--spec-1)_32%,var(--border))] bg-[var(--paper)] p-3 ${className ?? ''}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <h4 className="font-dot text-[15px] leading-tight font-black tracking-[0.02em] text-foreground uppercase">
          {mode === 'new' ? 'New behavior' : 'Edit behavior'}
        </h4>
        {mode === 'edit' && (
          <span className="font-mono text-[10.5px] break-all text-muted-foreground" data-editor-name>
            {name}
          </span>
        )}
      </div>

      {mode === 'new' && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
          <label htmlFor={nameId} className="text-[11px] font-medium text-muted-foreground">
            Name
          </label>
          <input
            id={nameId}
            data-editor-name-input
            value={nameTouched ? nameInput : autoName}
            onChange={(e) => {
              setNameTouched(true)
              setNameInput(e.target.value)
            }}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            maxLength={MAX_NAME}
            className="min-h-8 min-w-0 flex-1 basis-36 rounded-[6px] border border-border bg-card px-2 py-1 font-mono text-[11px] text-foreground select-text focus:outline-2 focus:outline-offset-1 focus:outline-ring"
          />
          {!nameTouched && <span className="text-[10.5px] whitespace-nowrap text-muted-foreground">from first line</span>}
        </div>
      )}

      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        Write <code className="rounded-[3px] bg-secondary px-1 py-0.5 font-mono text-[10.5px] text-foreground">@Box.member</code> to
        point at a box. Start with <code className="rounded-[3px] bg-secondary px-1 py-0.5 font-mono text-[10.5px] text-foreground"># Title</code>.
        Esc closes, {saveKey} saves.
      </p>

      <label htmlFor={`${nameId}-text`} className="sr-only">
        Behavior text
      </label>
      <textarea
        id={`${nameId}-text`}
        ref={textareaRef}
        data-editor-textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        placeholder={'# Title\nON @Box.member:'}
        className="mt-2 min-h-[176px] w-full min-w-0 resize-y rounded-[8px] border border-border bg-card px-3 py-2.5 font-mono text-[12px] leading-[1.65] text-foreground placeholder:text-muted-foreground select-text focus:outline-2 focus:outline-offset-2 focus:outline-ring"
      />

      <div className="mt-3">
        <p className="text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">Preview</p>
        <div
          data-testid="behavior-editor-preview"
          className="mt-1.5 min-w-0 rounded-[8px] border border-border bg-card px-3 py-2.5"
        >
          {preview ? (
            <BehaviorView
              parsed={preview}
              label={`Preview of ${previewTitle}`}
              busy={ghostBusy}
              onOpenBox={(id) => onOpenBox(id)}
              onCreateGhost={(ghost) => {
                void handleGhost(ghost)
              }}
            />
          ) : (
            <p className="text-xs text-muted-foreground">Nothing to preview yet.</p>
          )}
        </div>
      </div>

      {error && (
        <p
          role="alert"
          data-editor-error
          className="mt-3 flex items-start gap-1.5 rounded-[7px] border border-[color-mix(in_srgb,var(--warning)_45%,var(--border))] bg-[color-mix(in_srgb,var(--warning)_9%,var(--card))] px-2.5 py-1.5 text-[11px] leading-relaxed text-foreground"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-[var(--warning)]" aria-hidden />
          <span className="min-w-0 break-words">{error}</span>
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={saving}
          className="press inline-flex min-h-11 items-center gap-1.5 rounded-[6px] bg-foreground px-3.5 text-xs font-medium text-white hover:bg-foreground/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving && <RefreshCw className="size-3.5 shrink-0 motion-safe:animate-spin" aria-hidden />}
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="press inline-flex min-h-11 items-center rounded-[6px] border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
        >
          Cancel
        </button>
        <span className="ml-auto text-[10.5px] text-muted-foreground" aria-hidden>
          {saveKey} to save
        </span>
      </div>
    </form>
  )
}

export default BehaviorEditor
