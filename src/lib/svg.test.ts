import { describe, it, expect } from 'vitest'
import { parseSvg, computeBbox, normalizeShapes } from './svg'

const SQUARE_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect x="10" y="20" width="40" height="60" fill="#000"/>
</svg>`

describe('svg parsing', () => {
  it('parses an svg into at least one shape', () => {
    const shapes = parseSvg(SQUARE_SVG)
    expect(shapes.length).toBeGreaterThan(0)
  })

  it('computes the bounding box of the rect', () => {
    const shapes = parseSvg(SQUARE_SVG)
    const bb = computeBbox(shapes)
    expect(bb.width).toBeCloseTo(40, 1)
    expect(bb.height).toBeCloseTo(60, 1)
  })

  it('centers shapes at the origin', () => {
    const shapes = parseSvg(SQUARE_SVG)
    const { bbox } = normalizeShapes(shapes, false)
    expect((bbox.minX + bbox.maxX) / 2).toBeCloseTo(0, 4)
    expect((bbox.minY + bbox.maxY) / 2).toBeCloseTo(0, 4)
  })

  it('mirror flips X but preserves width/height', () => {
    const shapes = parseSvg(SQUARE_SVG)
    const plain = normalizeShapes(parseSvg(SQUARE_SVG), false)
    const flipped = normalizeShapes(shapes, true)
    expect(flipped.bbox.width).toBeCloseTo(plain.bbox.width, 4)
    expect(flipped.bbox.height).toBeCloseTo(plain.bbox.height, 4)
  })
})
