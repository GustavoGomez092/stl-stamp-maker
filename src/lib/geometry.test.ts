import { describe, it, expect } from 'vitest'
import { buildBase, buildHandle, applyScale, computeBaseFootprint, assembleStamp } from './geometry'
import { parseSvg, normalizeShapes } from './svg'
import { DEFAULT_PARAMS } from './params'
import complexSvg from './__fixtures__/complex.svg?raw'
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

describe('assembleStamp with complex self-intersecting SVG', () => {
  // Regression: a real line-drawing logo (overlapping, self-intersecting paths)
  // previously froze the app because raised relief unioned the design via CSG.
  // The 15s timeouts below fail (rather than hang forever) if CSG is reintroduced.
  const loadComplex = () =>
    normalizeShapes(parseSvg(complexSvg), DEFAULT_PARAMS.mirror, DEFAULT_PARAMS.curveSegments)

  it('assembles raised relief without hanging (merge, not CSG union)', () => {
    const norm = loadComplex()
    const g = assembleStamp({ ...DEFAULT_PARAMS, reliefMode: 'raised' }, norm)
    expect(g.getAttribute('position').count / 3).toBeGreaterThan(0)
  }, 15000)

  it('refuses recessed mode for an over-detailed design instead of hanging', () => {
    const norm = loadComplex()
    expect(() =>
      assembleStamp({ ...DEFAULT_PARAMS, reliefMode: 'recessed' }, norm),
    ).toThrow(/too detailed for recessed/i)
  }, 15000)
})

describe('handle scaling and minimum stamp height', () => {
  const SQUARE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="80" height="80"/></svg>'
  const norm = () => normalizeShapes(parseSvg(SQUARE), true, 8)
  const zSpan = (g: ReturnType<typeof assembleStamp>) => {
    g.computeBoundingBox()
    return g.boundingBox!.max.z - g.boundingBox!.min.z
  }

  it('total stamp height meets the minimum height floor', () => {
    const g = assembleStamp({ ...DEFAULT_PARAMS, scale: 1 }, norm())
    expect(zSpan(g)).toBeGreaterThanOrEqual(DEFAULT_PARAMS.minStampHeight - 0.5)
  })

  it('handle grows with the footprint instead of staying fixed', () => {
    const small = zSpan(assembleStamp({ ...DEFAULT_PARAMS, scale: 0.5 }, norm()))
    const large = zSpan(assembleStamp({ ...DEFAULT_PARAMS, scale: 4 }, norm()))
    expect(large).toBeGreaterThan(small * 2)
  })

  it('scale resizes the footprint but not the relief depth (true mm Z)', () => {
    const g = assembleStamp({ ...DEFAULT_PARAMS, scale: 0.5, reliefDepth: 2 }, norm())
    g.computeBoundingBox()
    // raised relief top sits at reliefDepth above z=0 regardless of XY scale
    expect(g.boundingBox!.max.z).toBeCloseTo(2, 1)
  })
})
