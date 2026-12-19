import { Component, type ErrorInfo, type ReactNode, useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'
import { TreeMap } from '@/map/Map'
import { Demo } from '@/demo/Demo'
import { PlaygroundsRoutes } from '@/playgrounds/index'
import { parsePlaygroundRoute } from '@/playgrounds/route'
import { Live } from '@/live/Live'

class MapErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Map failed to render', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="grid h-full w-full place-items-center bg-background p-4 text-foreground">
          <div role="alert" className="material w-full max-w-sm rounded-[14px] p-5 text-sm">
            <h1 className="font-dot text-xl font-black tracking-[0.02em] uppercase">The map could not be drawn</h1>
            <p className="mt-2 leading-relaxed text-muted-foreground">
              Something went wrong while reading the map. Your data is safe.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className="press min-h-11 rounded-[6px] bg-foreground px-3.5 py-2 font-medium text-white"
                onClick={() => this.setState({ error: null })}
              >
                Try again
              </button>
              <button
                type="button"
                className="press min-h-11 rounded-[6px] border border-border bg-card px-3.5 py-2 font-medium hover:bg-secondary"
                onClick={() => window.location.reload()}
              >
                Reload
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false))
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])
  return online
}

/**
 * Hash routes without a router library. Only `#/playgrounds...` hashes are playground routes;
 * anything else (including the server's `#KEY` access-key hash) stays on the map page, and
 * these listeners never touch or rewrite `window.location.hash`.
 */
function useHash() {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const onChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return hash
}

export default function App() {
  const online = useOnline()
  const hash = useHash()
  const playgroundRoute = parsePlaygroundRoute(hash)
  if (hash === '#/live' || hash.startsWith('#/live/') || hash.startsWith('#/live?')) {
    return (
      <main id="app" className="relative h-screen w-screen">
        <Live />
      </main>
    )
  }
  if (hash === '#/demo' || hash.startsWith('#/demo/') || hash.startsWith('#/demo?')) {
    return (
      <main id="app" className="relative h-screen w-screen">
        <Demo />
      </main>
    )
  }
  if (playgroundRoute) {
    return (
      <main id="app" className="relative h-screen w-screen">
        <PlaygroundsRoutes route={playgroundRoute} />
      </main>
    )
  }
  return (
    <main id="app" className="relative h-screen w-screen">
      <h1 className="sr-only">HackathonOS map</h1>
      <MapErrorBoundary>
        <TreeMap />
      </MapErrorBoundary>
      {!online && (
        <div
          role="status"
          aria-live="polite"
          className="material pointer-events-none absolute top-4 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-[8px] px-3 py-2 text-xs font-medium"
        >
          <WifiOff className="size-4 shrink-0" aria-hidden />
          <span>Disconnected. Changes stay on this device until you reconnect.</span>
        </div>
      )}
      <canvas id="fx" aria-hidden className="pointer-events-none fixed inset-0 z-50 h-full w-full" />
    </main>
  )
}
