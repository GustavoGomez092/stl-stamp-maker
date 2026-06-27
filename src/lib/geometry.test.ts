import { describe, it, expect } from 'vitest'
import { buildBase, buildHandle, applyScale, computeBaseFootprint } from './geometry'
import type { Bbox } from './svg'

const bbox: Bbox = { minX: -20, minY: -10, maxX: 20, maxY: 10, width: 40, height: 20 }

function size(geom: any) {
  geom.computeBoundingBox()
  const b = geom.boundingBox
  return { x: b.max.x - b.min.x, y: b.max.y - b.min.y, z: b.max.z - b.min.z }
}

describe('buildBase', () => {
  it('square base footprint covers design + 2*margin in the larger dimension', () => {
    const g = buildBase(bbox, 'square', 5, 4, 8)
    const s = size(g)
    // square side = max(width,height) + 2*margin = 40 + 10 = 50
    expect(s.x).toBeCloseTo(50, 0)
    expect(s.y).toBeCloseTo(50, 0)
    expect(s.z).toBeCloseTo(4, 1)
  })

  it('aspect base footprint matches bbox + 2*margin per axis', () => {
    const g = buildBase(bbox, 'aspect', 5, 4, 8)
    const s = size(g)
    expect(s.x).toBeCloseTo(50, 0) // 40 + 10
    expect(s.y).toBeCloseTo(30, 0) // 20 + 10
  })

  it('round base diameter covers the design diagonal extent + margin', () => {
    const g = buildBase(bbox, 'round', 5, 4, 8)
    const s = size(g)
    expect(s.x).toBeCloseTo(s.y, 0) // circular → square bbox
    expect(s.x).toBeGreaterThanOrEqual(50)
  })
})

describe('buildHandle', () => {
  it('produces a knob of the requested height and diameter', () => {
    const g = buildHandle(20, 25)
    const s = size(g)
    expect(s.z).toBeGreaterThan(0)
    expect(s.z).toBeLessThanOrEqual(20 + 0.01)
    expect(s.x).toBeCloseTo(25, 0)
    g.computeBoundingBox()
    expect(g.boundingBox!.max.z).toBeLessThanOrEqual(0.01)
    expect(g.boundingBox!.min.z).toBeGreaterThanOrEqual(-20 - 0.01)
  })

  it('handle never protrudes past z=0 even when diameter > 2*height', () => {
    const g = buildHandle(5, 25)
    g.computeBoundingBox()
    expect(g.boundingBox!.max.z).toBeLessThanOrEqual(0.01)
    expect(g.boundingBox!.min.z).toBeGreaterThanOrEqual(-5 - 0.01)
  })
})

describe('computeBaseFootprint', () => {
  it('computeBaseFootprint includes margin and matches shape', () => {
    const bb = { minX: -20, minY: -10, maxX: 20, maxY: 10, width: 40, height: 20 }
    expect(computeBaseFootprint(bb, 'aspect', 5)).toEqual({ width: 50, height: 30 })
    expect(computeBaseFootprint(bb, 'square', 5)).toEqual({ width: 50, height: 50 })
    const round = computeBaseFootprint(bb, 'round', 5)
    expect(round.width).toBeCloseTo(Math.hypot(40, 20) + 10, 5)
    expect(round.width).toBe(round.height)
  })
})

describe('applyScale', () => {
  it('scales geometry uniformly', () => {
    const g = buildBase(bbox, 'square', 5, 4, 8)
    const before = size(g)
    applyScale(g, 2)
    const after = size(g)
    expect(after.x).toBeCloseTo(before.x * 2, 1)
    expect(after.z).toBeCloseTo(before.z * 2, 1)
  })
})
