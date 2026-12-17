import { productivityApp } from '@/map/data'
import { TreeMap } from '@/map/Map'

export default function App() {
  return (
    <main className="h-screen w-screen">
      <TreeMap root={productivityApp} />
    </main>
  )
}
