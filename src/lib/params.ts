export type ReliefMode = 'raised' | 'recessed'
export type BaseShape = 'aspect' | 'round' | 'square'

export interface StampParams {
  reliefMode: ReliefMode
  reliefDepth: number      // mm
  mirror: boolean

  baseShape: BaseShape
  baseMargin: number       // mm
  baseThickness: number    // mm (true mm — NOT affected by scale)

  // Handle auto-scales with the stamp: its diameter is a fraction of the
  // (final) footprint's smaller side, so it always looks proportional.
  handleDiameterFrac: number // 0..1 of min(footprint width, height)
  minStampHeight: number     // mm — total stamp height floor (base + handle)

  footprintWidth: number   // mm — target final footprint width
  scale: number            // multiplier applied to the XY footprint only

  curveSegments: number    // curve tessellation detail
}

export const DEFAULT_PARAMS: StampParams = {
  reliefMode: 'raised',
  reliefDepth: 2,
  mirror: true,

  baseShape: 'aspect',
  baseMargin: 3,
  baseThickness: 6,

  handleDiameterFrac: 0.5,
  minStampHeight: 40,

  footprintWidth: 40,
  scale: 1,

  curveSegments: 12,
}
