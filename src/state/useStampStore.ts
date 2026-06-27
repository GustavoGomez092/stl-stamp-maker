import { create } from 'zustand'
import * as THREE from 'three'
import { DEFAULT_PARAMS, type StampParams } from '@/lib/params'
import { parseSvg, normalizeShapes, type Bbox } from '@/lib/svg'
import { assembleStamp, computeBaseFootprint } from '@/lib/geometry'

interface StampState {
  params: StampParams
  svgText: string | null
  error: string | null
  geometry: THREE.BufferGeometry | null
  footprint: { width: number; height: number } | null
  setParam: <K extends keyof StampParams>(key: K, value: StampParams[K]) => void
  loadSvgText: (text: string) => void
  rebuild: () => void
  reset: () => void
}

// Module-level cache for normalized shapes, keyed by the inputs that affect them.
// Lives outside the store so reads/writes never trigger renders.
type Normalized = { shapes: THREE.Shape[]; bbox: Bbox }
const normalizedCache = new Map<string, Normalized>()

// Module-level timer so only setParam-triggered rebuilds are debounced.
let rebuildTimer: ReturnType<typeof setTimeout> | null = null
const DEBOUNCE_MS = 120

export const useStampStore = create<StampState>((set, get) => ({
  params: { ...DEFAULT_PARAMS },
  svgText: null,
  error: null,
  geometry: null,
  footprint: null,

  setParam: (key, value) => {
    set((s) => ({ params: { ...s.params, [key]: value } }))
    if (get().svgText) {
      if (rebuildTimer) clearTimeout(rebuildTimer)
      rebuildTimer = setTimeout(() => {
        rebuildTimer = null
        get().rebuild()
      }, DEBOUNCE_MS)
    }
  },

  loadSvgText: (text) => {
    try {
      const shapes = parseSvg(text)
      if (shapes.length === 0) {
        // Do NOT store svgText: a later setParam must not rebuild over an empty
        // shape set and clobber this message with a generic build error.
        set({ error: 'No fillable shapes found in this SVG.', svgText: null })
        return
      }
      set({ svgText: text, error: null })
    } catch (e) {
      set({ error: `Failed to parse SVG: ${(e as Error).message}` })
    }
  },

  rebuild: () => {
    const { svgText, params } = get()
    if (!svgText) return
    try {
      const key = `${svgText}::${params.mirror}::${params.curveSegments}`
      let normalized = normalizedCache.get(key)
      if (!normalized) {
        normalized = normalizeShapes(parseSvg(svgText), params.mirror, params.curveSegments)
        normalizedCache.set(key, normalized)
      }
      const geometry = assembleStamp(params, normalized)
      // Free the GPU resources of the geometry we are replacing.
      get().geometry?.dispose()
      const fp = computeBaseFootprint(normalized.bbox, params.baseShape, params.baseMargin)
      set({
        geometry,
        footprint: { width: fp.width * params.scale, height: fp.height * params.scale },
        error: null,
      })
    } catch (e) {
      set({ error: `Failed to build model: ${(e as Error).message}` })
    }
  },

  reset: () => {
    if (rebuildTimer) { clearTimeout(rebuildTimer); rebuildTimer = null }
    get().geometry?.dispose()
    set({
      params: { ...DEFAULT_PARAMS }, svgText: null, error: null,
      geometry: null, footprint: null,
    })
  },
}))
