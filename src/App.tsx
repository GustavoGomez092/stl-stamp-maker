import { ControlPanel } from '@/components/ControlPanel'
import { OrbitPreview } from '@/components/OrbitPreview'
import { FootprintView } from '@/components/FootprintView'

export default function App() {
  return (
    <div className="flex h-screen w-screen overflow-hidden">
      <ControlPanel />
      <div className="flex flex-1 flex-col">
        <div className="flex-1 border-b"><OrbitPreview /></div>
        <div className="h-64"><FootprintView /></div>
      </div>
    </div>
  )
}
