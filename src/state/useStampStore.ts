import { create } from 'zustand'
import * as THREE from 'three'
import { DEFAULT_PARAMS, type StampParams } from '@/lib/params'
import { parseSvg, normalizeShapes } from '@/lib/svg'
import { assembleStamp } from '@/lib/geometry'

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

export const useStampStore = create<StampState>((set, get) => ({
  params: { ...DEFAULT_PARAMS },
  svgText: null,
  error: null,
  geometry: null,
  footprint: null,

  setParam: (key, value) => {
    set((s) => ({ params: { ...s.params, [key]: value } }))
    if (get().svgText) get().rebuild()
  },

  loadSvgText: (text) => {
    try {
      const shapes = parseSvg(text)
      if (shapes.length === 0) {
        set({ error: 'No fillable shapes found in this SVG.', svgText: text })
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
      const shapes = parseSvg(svgText)
      const normalized = normalizeShapes(shapes, params.mirror)
      const geometry = assembleStamp(params, normalized)
      const fw = normalized.bbox.width * params.scale
      const fh = normalized.bbox.height * params.scale
      set({ geometry, footprint: { width: fw, height: fh }, error: null })
    } catch (e) {
      set({ error: `Failed to build model: ${(e as Error).message}` })
    }
  },

  reset: () => set({
    params: { ...DEFAULT_PARAMS }, svgText: null, error: null,
    geometry: null, footprint: null,
  }),
}))
