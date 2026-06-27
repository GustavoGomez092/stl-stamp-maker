import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { exportStl, triangleCount } from './stl'

describe('exportStl', () => {
  it('writes a binary STL whose triangle count matches the geometry', () => {
    const geom = new THREE.BoxGeometry(1, 1, 1) // 12 triangles
    const tris = triangleCount(geom)
    expect(tris).toBe(12)

    const buf = exportStl(geom)
    const view = new DataView(buf)
    // bytes: 80 header + 4 (uint32 count) + tris*50
    expect(buf.byteLength).toBe(80 + 4 + tris * 50)
    expect(view.getUint32(80, true)).toBe(tris)
  })
})
