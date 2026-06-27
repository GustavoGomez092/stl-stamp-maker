import * as THREE from 'three'
import { Brush, Evaluator, ADDITION, SUBTRACTION } from 'three-bvh-csg'
import type { Bbox } from './svg'
import type { BaseShape, StampParams } from './params'

const evaluator = new Evaluator()

export function buildDesign(
  shapes: THREE.Shape[], depth: number, curveSegments: number,
): THREE.BufferGeometry {
  const geom = new THREE.ExtrudeGeometry(shapes, {
    depth, bevelEnabled: false, curveSegments,
  })
  // ExtrudeGeometry extrudes +Z from z=0; base face at z=0.
  geom.computeVertexNormals()
  return geom
}

function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape()
  const x = -w / 2, y = -h / 2
  const rr = Math.min(r, w / 2, h / 2)
  s.moveTo(x + rr, y)
  s.lineTo(x + w - rr, y)
  s.quadraticCurveTo(x + w, y, x + w, y + rr)
  s.lineTo(x + w, y + h - rr)
  s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  s.lineTo(x + rr, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - rr)
  s.lineTo(x, y + rr)
  s.quadraticCurveTo(x, y, x + rr, y)
  return s
}

export function computeBaseFootprint(
  bbox: Bbox, shape: BaseShape, margin: number,
): { width: number; height: number } {
  const w = bbox.width + margin * 2
  const h = bbox.height + margin * 2
  if (shape === 'round') {
    const d = Math.hypot(bbox.width, bbox.height) + margin * 2
    return { width: d, height: d }
  }
  if (shape === 'square') {
    const side = Math.max(w, h)
    return { width: side, height: side }
  }
  return { width: w, height: h }
}

export function buildBase(
  bbox: Bbox, shape: BaseShape, margin: number, thickness: number,
  curveSegments: number,
): THREE.BufferGeometry {
  let geom: THREE.BufferGeometry
  // Derive footprint from the shared helper so the readout and mesh never drift.
  const { width, height } = computeBaseFootprint(bbox, shape, margin)
  if (shape === 'round') {
    const radius = width / 2
    geom = new THREE.CylinderGeometry(radius, radius, thickness, Math.max(24, curveSegments * 2))
    geom.rotateX(Math.PI / 2) // cylinder axis Y → Z
    geom.translate(0, 0, -thickness / 2) // top face at z=0
  } else if (shape === 'square') {
    const side = width
    geom = new THREE.BoxGeometry(side, side, thickness)
    geom.translate(0, 0, -thickness / 2) // top face at z=0
  } else {
    // 'aspect' — rounded-rect footprint matching bbox proportions
    const r = Math.min(width, height) * 0.12
    geom = new THREE.ExtrudeGeometry(roundedRectShape(width, height, r), {
      depth: thickness, bevelEnabled: false, curveSegments,
    })
    geom.translate(0, 0, -thickness) // ExtrudeGeometry base at z=0, top at z=thickness → shift top to z=0
  }
  geom.computeVertexNormals()
  return geom
}

export function buildHandle(height: number, diameter: number): THREE.BufferGeometry {
  const r = diameter / 2
  const capH = Math.min(r, height)        // dome height; <= total height
  const neckH = height - capH             // remaining height is the cylindrical neck (>= 0)

  const parts: THREE.BufferGeometry[] = []
  if (neckH > 1e-6) {
    const neck = new THREE.CylinderGeometry(r, r * 0.9, neckH, 48)
    neck.translate(0, neckH / 2, 0)       // neck base at y=0, top at y=neckH
    parts.push(neck)
  }
  const cap = new THREE.SphereGeometry(r, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2)
  if (capH !== r) cap.scale(1, capH / r, 1) // squash dome to capH tall while keeping radius r
  cap.translate(0, neckH, 0)              // cap equator (radius r) meets neck top → seamless
  parts.push(cap)

  const merged = parts.length === 1 ? parts[0] : mergeGeoms(parts)
  merged.rotateX(Math.PI / 2)            // Y-up → +Z-up; total y-extent [0,height] → z
  merged.translate(0, 0, -height)        // now z in [-height, 0]
  merged.computeVertexNormals()
  return merged
}

function mergeGeoms(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Boolean union via CSG to weld overlapping/adjacent solids.
  const b0 = new Brush(geoms[0])
  b0.updateMatrixWorld(true)
  let acc = b0
  for (let i = 1; i < geoms.length; i++) {
    const bi = new Brush(geoms[i])
    bi.updateMatrixWorld(true)
    acc.updateMatrixWorld(true)
    acc = evaluator.evaluate(acc, bi, ADDITION)
  }
  return acc.geometry
}

export function applyScale(geom: THREE.BufferGeometry, scale: number): THREE.BufferGeometry {
  geom.scale(scale, scale, scale)
  geom.computeBoundingBox()
  return geom
}

export function assembleStamp(
  params: StampParams,
  normalized: { shapes: THREE.Shape[]; bbox: Bbox },
): THREE.BufferGeometry {
  const { bbox, shapes } = normalized
  const base = buildBase(bbox, params.baseShape, params.baseMargin, params.baseThickness, params.curveSegments)
  const design = buildDesign(shapes, params.reliefDepth, params.curveSegments)
  const handle = buildHandle(params.handleHeight, params.handleDiameter)
  let cutter: THREE.BufferGeometry | null = null

  const baseBrush = new Brush(base)
  baseBrush.updateMatrixWorld(true)

  let faceBrush: Brush
  if (params.reliefMode === 'raised') {
    // Design sits on top of base (base top at z=0, design extrudes +Z)
    const designBrush = new Brush(design)
    designBrush.updateMatrixWorld(true)
    faceBrush = evaluator.evaluate(baseBrush, designBrush, ADDITION)
  } else {
    // Recessed: cut the design pocket into the top of the base
    cutter = design.clone()
    cutter.translate(0, 0, -params.reliefDepth) // sink design into base top surface
    const cutterBrush = new Brush(cutter)
    cutterBrush.updateMatrixWorld(true)
    faceBrush = evaluator.evaluate(baseBrush, cutterBrush, SUBTRACTION)
  }

  faceBrush.updateMatrixWorld(true)
  const handleBrush = new Brush(handle)
  handleBrush.updateMatrixWorld(true)
  const stampBrush = evaluator.evaluate(faceBrush, handleBrush, ADDITION)

  const out = stampBrush.geometry
  applyScale(out, params.scale)
  out.computeVertexNormals()

  // Dispose all intermediate geometries (operands + intermediate CSG result).
  // The returned `out` geometry is intentionally NOT disposed.
  base.dispose()
  design.dispose()
  handle.dispose()
  cutter?.dispose()
  if (faceBrush.geometry !== out) faceBrush.geometry.dispose()

  return out
}
