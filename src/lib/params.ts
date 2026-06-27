export type ReliefMode = 'raised' | 'recessed'
export type BaseShape = 'aspect' | 'round' | 'square'

export interface StampParams {
  reliefMode: ReliefMode
  reliefDepth: number      // mm
  mirror: boolean

  baseShape: BaseShape
  baseMargin: number       // mm
  baseThickness: number    // mm

  handleHeight: number     // mm
  handleDiameter: number   // mm

  footprintWidth: number   // mm — target final footprint width
  scale: number            // uniform multiplier

  curveSegments: number    // curve tessellation detail
}

export const DEFAULT_PARAMS: StampParams = {
  reliefMode: 'raised',
  reliefDepth: 2,
  mirror: true,

  baseShape: 'aspect',
  baseMargin: 3,
  baseThickness: 4,

  handleHeight: 20,
  handleDiameter: 25,

  footprintWidth: 40,
  scale: 1,

  curveSegments: 12,
}
