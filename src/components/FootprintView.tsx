import { Canvas } from '@react-three/fiber'
import { OrthographicCamera, Grid } from '@react-three/drei'
import { useStampStore } from '@/state/useStampStore'

function FaceMesh() {
  const geometry = useStampStore((s) => s.geometry)
  if (!geometry) return null
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color="#d8c4a0" />
    </mesh>
  )
}

export function FootprintView() {
  const footprint = useStampStore((s) => s.footprint)
  return (
    <div className="relative h-full">
      <Canvas className="bg-neutral-800">
        {/* look straight down the -Z axis at the stamp face */}
        <OrthographicCamera makeDefault position={[0, 0, 120]} zoom={6} up={[0, 1, 0]} />
        <ambientLight intensity={0.8} />
        <directionalLight position={[0, 0, 100]} intensity={0.8} />
        <Grid args={[200, 200]} cellSize={1} sectionSize={10} rotation={[Math.PI / 2, 0, 0]} infiniteGrid cellColor="#444" sectionColor="#666" fadeDistance={400} />
        <FaceMesh />
      </Canvas>
      {footprint && (
        <div className="absolute top-2 left-2 rounded bg-black/60 px-2 py-1 text-xs text-white">
          {footprint.width.toFixed(1)} × {footprint.height.toFixed(1)} mm
        </div>
      )}
      <div className="absolute bottom-2 left-2 text-[10px] text-white/60">grid = 1 mm</div>
    </div>
  )
}
