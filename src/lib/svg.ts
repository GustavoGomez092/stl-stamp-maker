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
    for (const p of shape.getPoints(64)) {
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y)
    }
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY }
}

function transformShape(
  shape: THREE.Shape, cx: number, cy: number, flipX: boolean, segments: number,
): THREE.Shape {
  // Always negate Y to correct SVGLoader's Y-down coordinates into three.js Y-up.
  // X negation is gated on `mirror`. Center is subtracted so the shape sits at origin.
  const sy = -1
  const sx = flipX ? -1 : 1
  // A single-axis flip reverses polygon winding; reverse the point order to restore
  // SVGLoader's native winding (which ExtrudeGeometry expects). Two flips cancel out.
  const reverse = (sx === -1) !== (sy === -1)
  const mapPoints = (pts: THREE.Vector2[]) => {
    const mapped = pts.map((p) => new THREE.Vector2(sx * (p.x - cx), sy * (p.y - cy)))
    if (reverse) mapped.reverse()
    return mapped
  }
  const cloned = shape.clone()
  const out = new THREE.Shape(mapPoints(cloned.getPoints(segments)))
  out.holes = cloned.holes.map((h) => new THREE.Path(mapPoints(h.getPoints(segments))))
  return out
}

export function normalizeShapes(
  shapes: THREE.Shape[], mirror: boolean, segments: number,
): { shapes: THREE.Shape[]; bbox: Bbox } {
  const bb = computeBbox(shapes)
  const cx = (bb.minX + bb.maxX) / 2
  const cy = (bb.minY + bb.maxY) / 2
  const moved = shapes.map((s) => transformShape(s, cx, cy, mirror, segments))
  return { shapes: moved, bbox: computeBbox(moved) }
}
