import * as THREE from 'three'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'

export interface Bbox {
  minX: number; minY: number; maxX: number; maxY: number
  width: number; height: number
}

export function parseSvg(svgText: string): THREE.Shape[] {
  const data = new SVGLoader().parse(svgText)
  const shapes: THREE.Shape[] = []
  for (const path of data.paths) {
    // detect holes so inner contours are subtracted
    for (const s of SVGLoader.createShapes(path)) shapes.push(s)
  }
  return shapes
}

export function computeBbox(shapes: THREE.Shape[]): Bbox {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const shape of shapes) {
    for (const p of shape.getPoints(32)) {
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y)
    }
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY }
}

function transformShape(
  shape: THREE.Shape, dx: number, dy: number, flipX: boolean,
): THREE.Shape {
  const sx = flipX ? -1 : 1
  const apply = (pt: THREE.Vector2) => {
    pt.set(sx * pt.x + sx * dx, pt.y + dy)
  }
  const cloned = shape.clone()
  // Re-extract points and rebuild as a polygon-accurate shape
  const pts = cloned.getPoints(64).map((p) => {
    const v = p.clone(); apply(v); return v
  })
  const out = new THREE.Shape(pts)
  // carry holes
  out.holes = cloned.holes.map((h) => {
    const hpts = h.getPoints(64).map((p) => { const v = p.clone(); apply(v); return v })
    return new THREE.Path(hpts)
  })
  return out
}

export function normalizeShapes(
  shapes: THREE.Shape[], mirror: boolean,
): { shapes: THREE.Shape[]; bbox: Bbox } {
  const bb = computeBbox(shapes)
  const cx = (bb.minX + bb.maxX) / 2
  const cy = (bb.minY + bb.maxY) / 2
  const moved = shapes.map((s) => transformShape(s, -cx, -cy, mirror))
  return { shapes: moved, bbox: computeBbox(moved) }
}
