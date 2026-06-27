import * as THREE from 'three'

export function triangleCount(geom: THREE.BufferGeometry): number {
  const pos = geom.getAttribute('position')
  if (geom.index) return geom.index.count / 3
  return pos.count / 3
}

export function exportStl(geom: THREE.BufferGeometry): ArrayBuffer {
  const g = geom.index ? geom.toNonIndexed() : geom
  const pos = g.getAttribute('position') as THREE.BufferAttribute
  const tris = pos.count / 3
  const buffer = new ArrayBuffer(80 + 4 + tris * 50)
  const view = new DataView(buffer)
  view.setUint32(80, tris, true)

  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), n = new THREE.Vector3()
  let offset = 84
  for (let i = 0; i < tris; i++) {
    a.fromBufferAttribute(pos, i * 3)
    b.fromBufferAttribute(pos, i * 3 + 1)
    c.fromBufferAttribute(pos, i * 3 + 2)
    ab.subVectors(b, a); ac.subVectors(c, a)
    n.crossVectors(ab, ac).normalize()
    view.setFloat32(offset, n.x, true); view.setFloat32(offset + 4, n.y, true); view.setFloat32(offset + 8, n.z, true)
    offset += 12
    for (const v of [a, b, c]) {
      view.setFloat32(offset, v.x, true); view.setFloat32(offset + 4, v.y, true); view.setFloat32(offset + 8, v.z, true)
      offset += 12
    }
    view.setUint16(offset, 0, true); offset += 2
  }
  return buffer
}

export function downloadStl(geom: THREE.BufferGeometry, filename: string): void {
  const buf = exportStl(geom)
  const blob = new Blob([buf], { type: 'application/octet-stream' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  URL.revokeObjectURL(url)
}
