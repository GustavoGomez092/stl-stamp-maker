import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Brush, Evaluator, ADDITION, SUBTRACTION } from 'three-bvh-csg'
import type { Bbox } from './svg'
import type { BaseShape, StampParams } from './params'

const evaluator = new Evaluator()

// three-bvh-csg requires manifold, non-self-intersecting operands. Arbitrary SVG
// art (line drawings, logos with overlapping/stacked paths) extrudes into
// self-intersecting meshes that make a CSG boolean run effectively forever and
// freeze the (synchronous, main-thread) app. Raised relief and the handle weld
// don't actually need a boolean — the parts just touch/overlap and a slicer
// unions overlapping volumes at print time — so we MERGE them instead. Recessed
// mode genuinely needs a subtraction, so it stays on CSG but is bounded below.
const RECESSED_MAX_DESIGN_TRIANGLES = 5000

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

// A knob with a FLAT full-diameter face at z=0 (welds broadly to the base back)
// tapering to a ROUNDED grip at z=-height. Built flat-top-up in Y, then oriented
// so the flat face is toward the base and the dome is the far (grip) end.
export function buildHandle(height: number, diameter: number): THREE.BufferGeometry {
  const r = diameter / 2
  const capH = Math.min(r, height)        // rounded grip height at the far end
  const neckH = height - capH             // straight cylinder with the flat contact face

  const parts: THREE.BufferGeometry[] = []
  if (neckH > 1e-6) {
    const neck = new THREE.CylinderGeometry(r, r, neckH, 48) // full-radius flat top
    neck.translate(0, capH + neckH / 2, 0)  // occupies y [capH, height]
    parts.push(neck)
  }
  // Lower hemisphere: equator (radius r) at y=capH meets the neck; pole at y=0.
  const cap = new THREE.SphereGeometry(r, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
  if (capH !== r) cap.scale(1, capH / r, 1) // squash dome to capH tall, keep radius r
  cap.translate(0, capH, 0)
  parts.push(cap)

  const merged = parts.length === 1 ? parts[0] : mergeGeoms(parts)
  merged.rotateX(Math.PI / 2)            // y[0,height] → z[0,height]; flat top → +Z
  merged.translate(0, 0, -height)        // flat face at z=0, rounded grip at z=-height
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

export function triangleCount(geom: THREE.BufferGeometry): number {
  const pos = geom.getAttribute('position')
  return (geom.index ? geom.index.count : pos.count) / 3
}

// Strip to a non-indexed, position-only geometry so a set of geometries with
// differing attribute sets (ExtrudeGeometry vs Box/Cylinder/Sphere) can be
// merged. Normals are recomputed once on the final result.
function toPositionGeometry(geom: THREE.BufferGeometry): THREE.BufferGeometry {
  const src = geom.index ? geom.toNonIndexed() : geom
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', (src.getAttribute('position') as THREE.BufferAttribute).clone())
  return out
}

// Combine touching/overlapping solids into one mesh WITHOUT a boolean union.
// This is what makes the generator robust to arbitrary SVGs: no CSG, no hangs.
function mergeSolids(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geoms.map(toPositionGeometry), false)
  if (!merged) throw new Error('Failed to merge stamp geometry.')
  return merged
}

export function assembleStamp(
  params: StampParams,
  normalized: { shapes: THREE.Shape[]; bbox: Bbox },
): THREE.BufferGeometry {
  const { bbox, shapes } = normalized
  const s = params.scale

  // `scale` resizes the XY footprint only; relief depth, base thickness and the
  // handle stay in true millimetres so a "2mm relief" really prints at 2mm and
  // the min-stamp-height floor is meaningful regardless of footprint size.
  const base = buildBase(bbox, params.baseShape, params.baseMargin, params.baseThickness, params.curveSegments)
  base.scale(s, s, 1)
  const design = buildDesign(shapes, params.reliefDepth, params.curveSegments)
  design.scale(s, s, 1)

  // Handle auto-scales with the final footprint, and is tall enough that the
  // whole stamp clears the minimum height (the handle makes up the difference
  // above the base).
  const fp = computeBaseFootprint(bbox, params.baseShape, params.baseMargin)
  const finalMinSide = Math.min(fp.width, fp.height) * s
  const handleDiameter = Math.max(8, params.handleDiameterFrac * finalMinSide)
  const handleHeight = Math.max(
    params.minStampHeight - params.baseThickness, // hit the total-height floor
    handleDiameter * 0.8,                         // never a squat knob
    8,
  )
  const handle = buildHandle(handleHeight, handleDiameter)
  // buildHandle spans z [-handleHeight, 0]; mount it on the BACK of the base
  // (base spans z [-baseThickness, 0]) with a small overlap so it welds solidly.
  const weldOverlap = Math.min(1, params.baseThickness * 0.5)
  handle.translate(0, 0, -(params.baseThickness - weldOverlap))

  let cutter: THREE.BufferGeometry | null = null
  let face: THREE.BufferGeometry
  if (params.reliefMode === 'raised') {
    // Raised relief: design sits on top of base (base top at z=0, design
    // extrudes +Z). Just stack them with a merge — no boolean needed.
    face = mergeSolids([base, design])
  } else {
    // Recessed: carving a pocket genuinely needs a boolean subtraction. CSG
    // hangs on highly detailed / self-intersecting art, so bound it rather than
    // freeze the app.
    if (triangleCount(design) > RECESSED_MAX_DESIGN_TRIANGLES) {
      base.dispose()
      design.dispose()
      handle.dispose()
      throw new Error(
        'This design is too detailed for recessed mode. Switch to Raised relief, ' +
        'lower the Curve quality, or simplify the SVG.',
      )
    }
    cutter = design.clone()
    cutter.translate(0, 0, -params.reliefDepth) // sink design into base top surface
    const baseBrush = new Brush(base)
    baseBrush.updateMatrixWorld(true)
    const cutterBrush = new Brush(cutter)
    cutterBrush.updateMatrixWorld(true)
    face = evaluator.evaluate(baseBrush, cutterBrush, SUBTRACTION).geometry
  }

  // Weld the handle onto the back of the base via merge (no boolean).
  const out = mergeSolids([face, handle])
  out.computeBoundingBox()
  out.computeVertexNormals()

  // Dispose all intermediate geometries. The returned `out` is NOT disposed.
  base.dispose()
  design.dispose()
  handle.dispose()
  cutter?.dispose()
  if (face !== out) face.dispose()

  return out
}
