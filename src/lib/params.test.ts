import { describe, it, expect } from 'vitest'
import { DEFAULT_PARAMS } from './params'

describe('DEFAULT_PARAMS', () => {
  it('mirrors by default and has sane positive dimensions', () => {
    expect(DEFAULT_PARAMS.mirror).toBe(true)
    expect(DEFAULT_PARAMS.reliefMode).toBe('raised')
    expect(DEFAULT_PARAMS.baseShape).toBe('aspect')
    expect(DEFAULT_PARAMS.reliefDepth).toBeGreaterThan(0)
    expect(DEFAULT_PARAMS.baseThickness).toBeGreaterThan(0)
    expect(DEFAULT_PARAMS.handleHeight).toBeGreaterThan(0)
    expect(DEFAULT_PARAMS.handleDiameter).toBeGreaterThan(0)
    expect(DEFAULT_PARAMS.curveSegments).toBeGreaterThanOrEqual(1)
  })
})
