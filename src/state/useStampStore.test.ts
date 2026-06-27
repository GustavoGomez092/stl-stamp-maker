import { describe, it, expect, beforeEach } from 'vitest'
import { useStampStore } from './useStampStore'

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="80" height="40"/></svg>`

describe('useStampStore', () => {
  beforeEach(() => useStampStore.getState().reset())

  it('starts with default params and no geometry', () => {
    const s = useStampStore.getState()
    expect(s.params.mirror).toBe(true)
    expect(s.geometry).toBeNull()
  })

  it('builds geometry and footprint after loading svg', () => {
    useStampStore.getState().loadSvgText(SVG)
    useStampStore.getState().rebuild()
    const s = useStampStore.getState()
    expect(s.error).toBeNull()
    expect(s.geometry).not.toBeNull()
    expect(s.footprint!.width).toBeGreaterThan(0)
  })

  it('setParam updates a single field', () => {
    useStampStore.getState().setParam('reliefDepth', 5)
    expect(useStampStore.getState().params.reliefDepth).toBe(5)
  })
})
