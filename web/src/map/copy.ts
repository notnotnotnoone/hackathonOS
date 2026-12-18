// One shared copy path for the map page. On a plain-HTTP LAN address
// (http://192.168.x.x:4000) browsers block navigator.clipboard, so try it
// first, then the selection + execCommand('copy') trick, and when both fail
// hand the FULL text to the CopyDialog host.

export interface CopyOptions {
  /** Skip the clipboard attempts and open the dialog (playgrounds and tests). */
  forceDialog?: boolean
  /** Dialog heading when the fallback opens. */
  title?: string
}

type FallbackHandler = (text: string, title: string) => void

let fallback: FallbackHandler | null = null

/** Register the single CopyDialog host (TreeMap on the map page). Returns cleanup. */
export function registerCopyFallback(handler: FallbackHandler | null): () => void {
  fallback = handler
  return () => {
    if (fallback === handler) fallback = null
  }
}

/** Try navigator.clipboard, then the legacy execCommand copy. True on success. */
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Blocked on plain HTTP or permission denied: fall through to the old trick.
  }
  return legacyCopy(text)
}

function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined') return false
  let area: HTMLTextAreaElement | null = null
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
  try {
    area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.setAttribute('aria-hidden', 'true')
    area.style.position = 'fixed'
    area.style.top = '0'
    area.style.left = '-9999px'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.focus({ preventScroll: true })
    area.select()
    area.setSelectionRange(0, text.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    area?.remove()
    if (previous?.isConnected) previous.focus({ preventScroll: true })
  }
}

/**
 * Copy text and return true on success. On failure the registered CopyDialog
 * opens (or stays open) with the full text selected, and this returns false.
 */
export async function copyText(text: string, options: CopyOptions = {}): Promise<boolean> {
  if (!options.forceDialog && (await writeClipboard(text))) return true
  if (fallback) {
    fallback(text, options.title ?? 'Copy prompt')
    return false
  }
  return false
}
