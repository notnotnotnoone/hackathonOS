/** Hash routing for the playgrounds shelf. Only `#/playgrounds...` routes are claimed here. */
export type PlaygroundRoute = { kind: 'index' } | { kind: 'playground'; id: string }

export function parsePlaygroundRoute(hash: string): PlaygroundRoute | null {
  if (hash === '#/playgrounds' || hash === '#/playgrounds/') return { kind: 'index' }
  if (!hash.startsWith('#/playgrounds/')) return null
  let id = hash.slice('#/playgrounds/'.length).split(/[?#]/)[0] ?? ''
  try {
    id = decodeURIComponent(id)
  } catch {
    // Keep the raw id if it is not valid percent-encoding.
  }
  id = id.replace(/\/+$/, '')
  return id ? { kind: 'playground', id } : { kind: 'index' }
}
