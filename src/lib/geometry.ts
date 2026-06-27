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

export function buildBase(
  bbox: Bbox, shape: BaseShape, margin: number, thickness: number,
  curveSegments: number,
): THREE.BufferGeometry {
  let geom: THREE.BufferGeometry
  const w = bbox.width + margin * 2
  const h = bbox.height + margin * 2
  if (shape === 'round') {
    // radius covers entire bounding box diagonal half + margin
    const radius = Math.hypot(bbox.width, bbox.height) / 2 + margin
    geom = new THREE.CylinderGeometry(radius, radius, thickness, Math.max(24, curveSegments * 2))
    geom.rotateX(Math.PI / 2) // cylinder axis Y → Z
    geom.translate(0, 0, -thickness / 2) // top face at z=0
  } else if (shape === 'square') {
    const side = Math.max(w, h)
    geom = new THREE.BoxGeometry(side, side, thickness)
    geom.translate(0, 0, -thickness / 2) // top face at z=0
  } else {
    // 'aspect' — rounded-rect footprint matching bbox proportions
    const r = Math.min(w, h) * 0.12
    geom = new THREE.ExtrudeGeometry(roundedRectShape(w, h, r), {
      depth: thickness, bevelEnabled: false, curveSegments,
    })
    geom.translate(0, 0, -thickness) // ExtrudeGeometry base at z=0, top at z=thickness → shift top to z=0
  }
  geom.computeVertexNormals()
  return geom
}

export function buildHandle(height: number, diameter: number): THREE.BufferGeometry {
  const r = diameter / 2
  // knob: cylinder neck + hemisphere cap
  const neckH = Math.max(0, height - r) // remaining height after reserving r for the dome
  const capR = r                         // cap equals neck top radius → seamless full-width dome

  const neck = new THREE.CylinderGeometry(r, r * 0.9, neckH, 48)
  neck.translate(0, neckH / 2, 0) // bottom of neck at y=0, top at y=neckH

  const cap = new THREE.SphereGeometry(capR, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2)
  cap.translate(0, neckH, 0) // cap equator at y=neckH, north pole at y=neckH+capR

  const merged = mergeGeoms([neck, cap])
  merged.rotateX(Math.PI / 2)     // Y-up → +Z-up; y-extent becomes z-extent
  merged.translate(0, 0, -height) // shift so tip is at z=-(neckH+capR)≤0, base at z=-height+(height-neckH-capR)…
  // After rotation: z in [0, neckH+capR] → after translate: z in [-height, neckH+capR-height] ≤ 0 ✓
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
    const cutter = design.clone()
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
  return out
}
