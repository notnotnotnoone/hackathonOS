import { productivityApp } from '@/map/data'
import { TreeMap } from '@/map/Map'

export default function App() {
  return (
    <main id="app" className="h-screen w-screen">
      <TreeMap root={productivityApp} />
      <canvas id="fx" aria-hidden className="pointer-events-none fixed inset-0 z-50 h-full w-full" />
    </main>
  )
}
