import { Canvas } from '@react-three/fiber'
import { OrbitControls, Grid } from '@react-three/drei'
import { useStampStore } from '@/state/useStampStore'

function StampMesh() {
  const geometry = useStampStore((s) => s.geometry)
  if (!geometry) return null
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial color="#b08d57" metalness={0.1} roughness={0.6} />
    </mesh>
  )
}

export function OrbitPreview() {
  return (
    <Canvas shadows camera={{ position: [60, 60, 60], fov: 45, up: [0, 0, 1] }} className="bg-neutral-900">
      <ambientLight intensity={0.5} />
      <directionalLight position={[50, 50, 80]} intensity={1.2} castShadow />
      <directionalLight position={[-50, -30, 40]} intensity={0.4} />
      <Grid args={[200, 200]} cellSize={10} sectionSize={50} rotation={[Math.PI / 2, 0, 0]} infiniteGrid fadeDistance={300} />
      <StampMesh />
      <OrbitControls makeDefault />
    </Canvas>
  )
}
