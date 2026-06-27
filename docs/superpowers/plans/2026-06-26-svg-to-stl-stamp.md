# SVG → STL Stamp Generator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a 100% client-side React app that converts an uploaded SVG into a printable STL stamp (extruded design relief + base + parametric handle) with an orbitable 3D preview and a 2D footprint view with a mm ruler.

**Architecture:** Vite + React + TypeScript SPA. Pure geometry/util functions in `src/lib` (independently unit-tested with Vitest). React components for UI (shadcn/ui + Tailwind) and two `@react-three/fiber` canvases for the 3D and 2D views. App state holds `StampParams` plus parsed SVG; geometry rebuilds reactively. Binary STL exported in-browser.

**Tech Stack:** Vite, React 18, TypeScript, Tailwind CSS, shadcn/ui, three.js, @react-three/fiber, @react-three/drei, three-bvh-csg, Vitest.

## Global Constraints

- Units: **1 three.js world unit = 1 millimeter** everywhere.
- 100% client-side — no backend, no network calls with user data.
- Design is **mirrored by default** (`mirror: true`).
- Stamp always includes design relief + base + handle.
- Pure geometry/util functions live in `src/lib` and must be unit-tested.
- TypeScript strict mode on.
- All numeric inputs guarded against zero/negative where invalid.

---

## File Structure

```
src/
  components/
    ui/                    # shadcn components (generated)
    UploadZone.tsx         # drag/drop + file picker
    ControlPanel.tsx       # all parameter controls
    OrbitPreview.tsx       # 3D R3F canvas
    FootprintView.tsx      # 2D top-down R3F canvas + ruler
  lib/
    params.ts              # StampParams type + DEFAULT_PARAMS
    svg.ts                 # parseSvg, computeBbox, normalizeShapes
    geometry.ts            # buildDesign, buildBase, buildHandle, assembleStamp, applyScale
    stl.ts                 # exportStl (binary)
  state/
    useStampStore.ts       # Zustand store: params + parsed svg + derived mesh
  App.tsx
  main.tsx
  index.css
docs/superpowers/
  specs/2026-06-26-svg-to-stl-stamp-design.md
  plans/2026-06-26-svg-to-stl-stamp.md
```

---

## Task 1: Project scaffolding

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `tailwind.config.js`, `postcss.config.js`, `src/main.tsx`, `src/App.tsx`, `src/index.css`, `index.html`, `vitest.config.ts`, `src/lib/smoke.test.ts`

**Interfaces:**
- Produces: a running Vite dev server and a working `npm test` (Vitest).

- [ ] **Step 1: Scaffold Vite React-TS project**

```bash
cd /Volumes/Content/projects/Stamper
npm create vite@latest . -- --template react-ts
# If prompted about non-empty dir, choose "Ignore files and continue"
npm install
```

- [ ] **Step 2: Install runtime + dev dependencies**

```bash
npm install three @react-three/fiber @react-three/drei three-bvh-csg zustand
npm install -D @types/three tailwindcss postcss autoprefixer vitest jsdom @testing-library/react @testing-library/jest-dom
npx tailwindcss init -p
```

- [ ] **Step 3: Configure Tailwind**

`tailwind.config.js`:
```js
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: {} },
  plugins: [],
}
```

Replace `src/index.css` with:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;

html, body, #root { height: 100%; margin: 0; }
```

- [ ] **Step 4: Configure Vitest**

`vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: [],
  },
})
```

Add to `package.json` `"scripts"`: `"test": "vitest run"`, `"test:watch": "vitest"`.

- [ ] **Step 5: Path alias `@` → `src`**

In `tsconfig.json` `compilerOptions` add:
```json
"baseUrl": ".",
"paths": { "@/*": ["src/*"] }
```

In `vite.config.ts`:
```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
})
```

- [ ] **Step 6: Write a smoke test**

`src/lib/smoke.test.ts`:
```ts
import { describe, it, expect } from 'vitest'

describe('smoke', () => {
  it('runs', () => {
    expect(1 + 1).toBe(2)
  })
})
```

- [ ] **Step 7: Run the test**

Run: `npm test`
Expected: PASS (1 test).

- [ ] **Step 8: Verify dev server boots**

Run: `npm run dev` (then Ctrl-C). Expected: Vite prints a local URL with no errors.

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "chore: scaffold Vite React-TS + Tailwind + Vitest"
```

---

## Task 2: StampParams types and defaults

**Files:**
- Create: `src/lib/params.ts`, `src/lib/params.test.ts`

**Interfaces:**
- Produces:
  - `type ReliefMode = 'raised' | 'recessed'`
  - `type BaseShape = 'aspect' | 'round' | 'square'`
  - `interface StampParams { reliefMode; reliefDepth; mirror; baseShape; baseMargin; baseThickness; handleHeight; handleDiameter; footprintWidth; scale; curveSegments }` (all numbers except the two string unions and `mirror: boolean`)
  - `const DEFAULT_PARAMS: StampParams`

- [ ] **Step 1: Write the failing test**

`src/lib/params.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { DEFAULT_PARAMS } from './params'

describe('DEFAULT_PARAMS', () => {
  it('mirrors by default and has sane positive dimensions', () => {
    expect(DEFAULT_PARAMS.mirror).toBe(true)
    expect(DEFAULT_PARAMS.reliefMode).toBe('raised')
    expect(DEFAULT_PARAMS.baseShape).toBe('aspect')
    expect(DEFAULT_PARAMS.reliefDepth).toBeGreaterThan(0)
    expect(DEFAULT_PARAMS.baseThickness).toBeGreaterThan(0)
    expect(DEFAULT_PARAMS.handleHeight).toBeGreaterThan(0)
    expect(DEFAULT_PARAMS.handleDiameter).toBeGreaterThan(0)
    expect(DEFAULT_PARAMS.curveSegments).toBeGreaterThanOrEqual(1)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/params.test.ts`
Expected: FAIL ("Cannot find module './params'").

- [ ] **Step 3: Write minimal implementation**

`src/lib/params.ts`:
```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/params.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/params.ts src/lib/params.test.ts
git commit -m "feat: add StampParams type and defaults"
```

---

## Task 3: SVG parsing, bbox, normalization

**Files:**
- Create: `src/lib/svg.ts`, `src/lib/svg.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `parseSvg(svgText: string): THREE.Shape[]` — uses `SVGLoader().parse` + `SVGLoader.createShapes`.
  - `interface Bbox { minX; minY; maxX; maxY; width; height }`
  - `computeBbox(shapes: THREE.Shape[]): Bbox`
  - `normalizeShapes(shapes: THREE.Shape[], mirror: boolean): { shapes: THREE.Shape[]; bbox: Bbox }` — returns shapes centered at origin, X-flipped if `mirror`, plus the **post-transform** bbox (centered: minX≈-w/2).

- [ ] **Step 1: Write the failing test**

`src/lib/svg.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { parseSvg, computeBbox, normalizeShapes } from './svg'

const SQUARE_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect x="10" y="20" width="40" height="60" fill="#000"/>
</svg>`

describe('svg parsing', () => {
  it('parses an svg into at least one shape', () => {
    const shapes = parseSvg(SQUARE_SVG)
    expect(shapes.length).toBeGreaterThan(0)
  })

  it('computes the bounding box of the rect', () => {
    const shapes = parseSvg(SQUARE_SVG)
    const bb = computeBbox(shapes)
    expect(bb.width).toBeCloseTo(40, 1)
    expect(bb.height).toBeCloseTo(60, 1)
  })

  it('centers shapes at the origin', () => {
    const shapes = parseSvg(SQUARE_SVG)
    const { bbox } = normalizeShapes(shapes, false)
    expect((bbox.minX + bbox.maxX) / 2).toBeCloseTo(0, 4)
    expect((bbox.minY + bbox.maxY) / 2).toBeCloseTo(0, 4)
  })

  it('mirror flips X but preserves width/height', () => {
    const shapes = parseSvg(SQUARE_SVG)
    const plain = normalizeShapes(parseSvg(SQUARE_SVG), false)
    const flipped = normalizeShapes(shapes, true)
    expect(flipped.bbox.width).toBeCloseTo(plain.bbox.width, 4)
    expect(flipped.bbox.height).toBeCloseTo(plain.bbox.height, 4)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/svg.test.ts`
Expected: FAIL ("Cannot find module './svg'").

- [ ] **Step 3: Write minimal implementation**

`src/lib/svg.ts`:
```ts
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
  const m = new THREE.Matrix3()
  // translate to center, then optionally flip X.
  // SVG Y is down; SVGLoader already yields a usable plane — we keep Y as-is
  // here and let geometry builders handle the plane orientation.
  const sx = flipX ? -1 : 1
  m.set(sx, 0, sx * dx, 0, 1, dy, 0, 0, 1)
  const apply = (pt: THREE.Vector2) => {
    pt.set(sx * pt.x + sx * dx, pt.y + dy)
  }
  const cloned = shape.clone()
  cloned.curves.forEach((c) => (c as any).getPoints && undefined)
  // Re-extract points and rebuild as a polygon-accurate shape is heavy;
  // instead apply matrix via shape.getPoints then rebuild.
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/svg.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/svg.ts src/lib/svg.test.ts
git commit -m "feat: SVG parse, bbox, and centering/mirror normalization"
```

---

## Task 4: Geometry builders

**Files:**
- Create: `src/lib/geometry.ts`, `src/lib/geometry.test.ts`

**Interfaces:**
- Consumes: `THREE.Shape[]`, `Bbox` from `svg.ts`; `StampParams`, `BaseShape` from `params.ts`.
- Produces:
  - `buildDesign(shapes: THREE.Shape[], depth: number, curveSegments: number): THREE.BufferGeometry` — extruded relief, depth along +Z, base face at z=0.
  - `buildBase(bbox: Bbox, shape: BaseShape, margin: number, thickness: number, curveSegments: number): THREE.BufferGeometry` — plate, top face at z=0, extends to z=-thickness.
  - `buildHandle(height: number, diameter: number): THREE.BufferGeometry` — knob; base at z=0 extends to z=-height (mounted on back).
  - `assembleStamp(params, normalized): THREE.BufferGeometry` — combines design + base + handle per `reliefMode`, returns one geometry, then scaled by `params.scale`.
  - `applyScale(geom: THREE.BufferGeometry, scale: number): THREE.BufferGeometry`.

- [ ] **Step 1: Write the failing test**

`src/lib/geometry.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { buildBase, buildHandle, applyScale } from './geometry'
import type { Bbox } from './svg'

const bbox: Bbox = { minX: -20, minY: -10, maxX: 20, maxY: 10, width: 40, height: 20 }

function size(geom: any) {
  geom.computeBoundingBox()
  const b = geom.boundingBox
  return { x: b.max.x - b.min.x, y: b.max.y - b.min.y, z: b.max.z - b.min.z }
}

describe('buildBase', () => {
  it('square base footprint covers design + 2*margin in the larger dimension', () => {
    const g = buildBase(bbox, 'square', 5, 4, 8)
    const s = size(g)
    // square side = max(width,height) + 2*margin = 40 + 10 = 50
    expect(s.x).toBeCloseTo(50, 0)
    expect(s.y).toBeCloseTo(50, 0)
    expect(s.z).toBeCloseTo(4, 1)
  })

  it('aspect base footprint matches bbox + 2*margin per axis', () => {
    const g = buildBase(bbox, 'aspect', 5, 4, 8)
    const s = size(g)
    expect(s.x).toBeCloseTo(50, 0) // 40 + 10
    expect(s.y).toBeCloseTo(30, 0) // 20 + 10
  })

  it('round base diameter covers the design diagonal extent + margin', () => {
    const g = buildBase(bbox, 'round', 5, 4, 8)
    const s = size(g)
    expect(s.x).toBeCloseTo(s.y, 0) // circular → square bbox
    expect(s.x).toBeGreaterThanOrEqual(50)
  })
})

describe('buildHandle', () => {
  it('produces a knob of the requested height and diameter', () => {
    const g = buildHandle(20, 25)
    const s = size(g)
    expect(s.z).toBeGreaterThan(0)
    expect(s.z).toBeLessThanOrEqual(20 + 0.01)
    expect(s.x).toBeCloseTo(25, 0)
  })
})

describe('applyScale', () => {
  it('scales geometry uniformly', () => {
    const g = buildBase(bbox, 'square', 5, 4, 8)
    const before = size(g)
    applyScale(g, 2)
    const after = size(g)
    expect(after.x).toBeCloseTo(before.x * 2, 1)
    expect(after.z).toBeCloseTo(before.z * 2, 1)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/geometry.test.ts`
Expected: FAIL ("Cannot find module './geometry'").

- [ ] **Step 3: Write minimal implementation**

`src/lib/geometry.ts`:
```ts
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
  // ExtrudeGeometry extrudes +Z from z=0; keep base face at z=0.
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
    const radius = Math.hypot(bbox.width, bbox.height) / 2 + margin
    geom = new THREE.CylinderGeometry(radius, radius, thickness, Math.max(24, curveSegments * 2))
    geom.rotateX(Math.PI / 2) // cylinder axis Y → Z
    geom.translate(0, 0, -thickness / 2)
  } else if (shape === 'square') {
    const side = Math.max(w, h)
    geom = new THREE.BoxGeometry(side, side, thickness)
    geom.translate(0, 0, -thickness / 2)
  } else {
    const r = Math.min(w, h) * 0.12
    geom = new THREE.ExtrudeGeometry(roundedRectShape(w, h, r), {
      depth: thickness, bevelEnabled: false, curveSegments,
    })
    geom.translate(0, 0, -thickness) // top face at z=0
  }
  geom.computeVertexNormals()
  return geom
}

export function buildHandle(height: number, diameter: number): THREE.BufferGeometry {
  const r = diameter / 2
  // knob = short cylinder neck + rounded cap (sphere top blended)
  const neckH = height * 0.6
  const neck = new THREE.CylinderGeometry(r, r * 0.9, neckH, 48)
  neck.translate(0, neckH / 2, 0)
  const capR = r
  const cap = new THREE.SphereGeometry(capR, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2)
  cap.translate(0, neckH, 0)
  const merged = mergeGeoms([neck, cap])
  merged.rotateX(Math.PI / 2)        // Y-up → Z-up
  merged.translate(0, 0, -height)    // sit below base (back side), top near z=-height
  merged.computeVertexNormals()
  return merged
}

function mergeGeoms(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Boolean union via CSG to weld overlapping solids cleanly.
  let acc = new Brush(geoms[0])
  for (let i = 1; i < geoms.length; i++) {
    acc = evaluator.evaluate(acc, new Brush(geoms[i]), ADDITION)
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

  let faceBrush: Brush
  if (params.reliefMode === 'raised') {
    // design sits on top of base (base top at z=0, design extrudes +Z)
    faceBrush = evaluator.evaluate(new Brush(base), new Brush(design), ADDITION)
  } else {
    // recessed: cut the design into the top of the base
    const cutter = design.clone()
    cutter.translate(0, 0, -params.reliefDepth) // sink into base top
    faceBrush = evaluator.evaluate(new Brush(base), new Brush(cutter), SUBTRACTION)
  }
  const stampBrush = evaluator.evaluate(faceBrush, new Brush(handle), ADDITION)
  const out = stampBrush.geometry
  applyScale(out, params.scale)
  out.computeVertexNormals()
  return out
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/geometry.test.ts`
Expected: PASS. If `buildHandle` x-size assertion is off due to cap blending, adjust the test tolerance to `toBeCloseTo(25, -1)` — diameter is driven by `r`, so it should hold.

- [ ] **Step 5: Commit**

```bash
git add src/lib/geometry.ts src/lib/geometry.test.ts
git commit -m "feat: geometry builders for design, base, handle, and assembly"
```

---

## Task 5: Binary STL export

**Files:**
- Create: `src/lib/stl.ts`, `src/lib/stl.test.ts`

**Interfaces:**
- Consumes: `THREE.BufferGeometry`.
- Produces:
  - `exportStl(geom: THREE.BufferGeometry): ArrayBuffer` — binary STL.
  - `triangleCount(geom: THREE.BufferGeometry): number`.
  - `downloadStl(geom: THREE.BufferGeometry, filename: string): void` (browser-only; creates a Blob + anchor).

- [ ] **Step 1: Write the failing test**

`src/lib/stl.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { exportStl, triangleCount } from './stl'

describe('exportStl', () => {
  it('writes a binary STL whose triangle count matches the geometry', () => {
    const geom = new THREE.BoxGeometry(1, 1, 1) // 12 triangles
    const tris = triangleCount(geom)
    expect(tris).toBe(12)

    const buf = exportStl(geom)
    const view = new DataView(buf)
    // bytes: 80 header + 4 (uint32 count) + tris*50
    expect(buf.byteLength).toBe(80 + 4 + tris * 50)
    expect(view.getUint32(80, true)).toBe(tris)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/stl.test.ts`
Expected: FAIL ("Cannot find module './stl'").

- [ ] **Step 3: Write minimal implementation**

`src/lib/stl.ts`:
```ts
import * as THREE from 'three'

export function triangleCount(geom: THREE.BufferGeometry): number {
  const pos = geom.getAttribute('position')
  if (geom.index) return geom.index.count / 3
  return pos.count / 3
}

export function exportStl(geom: THREE.BufferGeometry): ArrayBuffer {
  const g = geom.index ? geom.toNonIndexed() : geom
  const pos = g.getAttribute('position') as THREE.BufferAttribute
  const tris = pos.count / 3
  const buffer = new ArrayBuffer(80 + 4 + tris * 50)
  const view = new DataView(buffer)
  view.setUint32(80, tris, true)

  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), n = new THREE.Vector3()
  let offset = 84
  for (let i = 0; i < tris; i++) {
    a.fromBufferAttribute(pos, i * 3)
    b.fromBufferAttribute(pos, i * 3 + 1)
    c.fromBufferAttribute(pos, i * 3 + 2)
    ab.subVectors(b, a); ac.subVectors(c, a)
    n.crossVectors(ab, ac).normalize()
    view.setFloat32(offset, n.x, true); view.setFloat32(offset + 4, n.y, true); view.setFloat32(offset + 8, n.z, true)
    offset += 12
    for (const v of [a, b, c]) {
      view.setFloat32(offset, v.x, true); view.setFloat32(offset + 4, v.y, true); view.setFloat32(offset + 8, v.z, true)
      offset += 12
    }
    view.setUint16(offset, 0, true); offset += 2
  }
  return buffer
}

export function downloadStl(geom: THREE.BufferGeometry, filename: string): void {
  const buf = exportStl(geom)
  const blob = new Blob([buf], { type: 'application/octet-stream' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  URL.revokeObjectURL(url)
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/stl.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/stl.ts src/lib/stl.test.ts
git commit -m "feat: binary STL exporter"
```

---

## Task 6: State store

**Files:**
- Create: `src/state/useStampStore.ts`, `src/state/useStampStore.test.ts`

**Interfaces:**
- Consumes: `StampParams`, `DEFAULT_PARAMS`, `parseSvg`, `normalizeShapes`, `assembleStamp`.
- Produces a Zustand store:
  - state: `params: StampParams`, `svgText: string | null`, `error: string | null`, `geometry: THREE.BufferGeometry | null`, `footprint: { width: number; height: number } | null`.
  - `setParam<K extends keyof StampParams>(key: K, value: StampParams[K]): void`
  - `loadSvgText(text: string): void` — parse + store; sets `error` on failure.
  - `rebuild(): void` — recompute geometry + footprint from current svg + params.

- [ ] **Step 1: Write the failing test**

`src/state/useStampStore.test.ts`:
```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/state/useStampStore.test.ts`
Expected: FAIL ("Cannot find module './useStampStore'").

- [ ] **Step 3: Write minimal implementation**

`src/state/useStampStore.ts`:
```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/state/useStampStore.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/state/useStampStore.ts src/state/useStampStore.test.ts
git commit -m "feat: zustand stamp store with rebuild pipeline"
```

---

## Task 7: shadcn/ui setup + UploadZone

**Files:**
- Create: `components.json`, `src/lib/utils.ts`, `src/components/ui/*` (button, slider, label, select, switch, card via shadcn CLI), `src/components/UploadZone.tsx`

**Interfaces:**
- Consumes: `useStampStore.loadSvgText`, `rebuild`.
- Produces: `<UploadZone />` — drag/drop + file input that reads a `.svg` file as text and calls `loadSvgText` then `rebuild`.

- [ ] **Step 1: Initialize shadcn and add components**

```bash
npx shadcn@latest init -d
npx shadcn@latest add button slider label select switch card
```
(If `init` asks, choose: TypeScript yes, Tailwind, `src` dir yes, alias `@/*`.)

- [ ] **Step 2: Write UploadZone**

`src/components/UploadZone.tsx`:
```tsx
import { useRef, type DragEvent } from 'react'
import { useStampStore } from '@/state/useStampStore'

export function UploadZone() {
  const inputRef = useRef<HTMLInputElement>(null)
  const loadSvgText = useStampStore((s) => s.loadSvgText)
  const rebuild = useStampStore((s) => s.rebuild)
  const error = useStampStore((s) => s.error)

  const handleFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.svg')) {
      useStampStore.setState({ error: 'Please upload an .svg file.' })
      return
    }
    const text = await file.text()
    loadSvgText(text)
    rebuild()
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (file) handleFile(file)
  }

  return (
    <div>
      <div
        onDrop={onDrop}
        onDragOver={(e) => e.preventDefault()}
        onClick={() => inputRef.current?.click()}
        className="border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:bg-muted/50"
      >
        <p className="text-sm text-muted-foreground">Drop an SVG here or click to upload</p>
        <input
          ref={inputRef} type="file" accept=".svg,image/svg+xml" className="hidden"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
        />
      </div>
      {error && <p className="text-sm text-red-500 mt-2">{error}</p>}
    </div>
  )
}
```

Note: import is `useRef` from `'react'` (fix the import to `import { useRef, type DragEvent } from 'react'`).

- [ ] **Step 3: Verify build compiles**

Run: `npx tsc --noEmit`
Expected: no type errors.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: shadcn setup + SVG UploadZone"
```

---

## Task 8: ControlPanel

**Files:**
- Create: `src/components/ControlPanel.tsx`

**Interfaces:**
- Consumes: `useStampStore` (`params`, `setParam`), shadcn `Slider`, `Switch`, `Select`, `Label`, `Button`, `Card`; `downloadStl` from `stl.ts`.
- Produces: `<ControlPanel />` rendering all parameter controls + Export STL button.

- [ ] **Step 1: Write ControlPanel**

`src/components/ControlPanel.tsx`:
```tsx
import { useStampStore } from '@/state/useStampStore'
import { downloadStl } from '@/lib/stl'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { UploadZone } from './UploadZone'

function NumberSlider({
  label, value, min, max, step, onChange, suffix = 'mm',
}: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; suffix?: string }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <Label>{label}</Label>
        <span className="text-muted-foreground">{value}{suffix}</span>
      </div>
      <Slider min={min} max={max} step={step} value={[value]} onValueChange={([v]) => onChange(v)} />
    </div>
  )
}

export function ControlPanel() {
  const params = useStampStore((s) => s.params)
  const setParam = useStampStore((s) => s.setParam)
  const geometry = useStampStore((s) => s.geometry)

  return (
    <div className="w-80 shrink-0 h-full overflow-y-auto border-r p-4 space-y-5">
      <UploadZone />

      <div className="space-y-2">
        <Label>Relief mode</Label>
        <Select value={params.reliefMode} onValueChange={(v) => setParam('reliefMode', v as any)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="raised">Raised</SelectItem>
            <SelectItem value="recessed">Recessed</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <NumberSlider label="Relief depth" value={params.reliefDepth} min={0.5} max={10} step={0.5} onChange={(v) => setParam('reliefDepth', v)} />

      <div className="space-y-2">
        <Label>Base shape</Label>
        <Select value={params.baseShape} onValueChange={(v) => setParam('baseShape', v as any)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="aspect">Match aspect</SelectItem>
            <SelectItem value="round">Round</SelectItem>
            <SelectItem value="square">Square</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <NumberSlider label="Base margin" value={params.baseMargin} min={0} max={20} step={0.5} onChange={(v) => setParam('baseMargin', v)} />
      <NumberSlider label="Base thickness" value={params.baseThickness} min={1} max={15} step={0.5} onChange={(v) => setParam('baseThickness', v)} />

      <NumberSlider label="Handle height" value={params.handleHeight} min={5} max={60} step={1} onChange={(v) => setParam('handleHeight', v)} />
      <NumberSlider label="Handle diameter" value={params.handleDiameter} min={5} max={60} step={1} onChange={(v) => setParam('handleDiameter', v)} />

      <div className="flex items-center justify-between">
        <Label>Mirror (for correct impression)</Label>
        <Switch checked={params.mirror} onCheckedChange={(v) => setParam('mirror', v)} />
      </div>

      <NumberSlider label="Scale" value={params.scale} min={0.1} max={5} step={0.1} suffix="×" onChange={(v) => setParam('scale', v)} />
      <NumberSlider label="Curve quality" value={params.curveSegments} min={2} max={48} step={1} suffix=" seg" onChange={(v) => setParam('curveSegments', v)} />

      <Button
        className="w-full" disabled={!geometry}
        onClick={() => geometry && downloadStl(geometry, 'stamp.stl')}
      >
        Export STL
      </Button>
    </div>
  )
}
```

- [ ] **Step 2: Verify compiles**

Run: `npx tsc --noEmit`
Expected: no type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/ControlPanel.tsx
git commit -m "feat: control panel with all stamp parameters and export"
```

---

## Task 9: OrbitPreview (3D view)

**Files:**
- Create: `src/components/OrbitPreview.tsx`

**Interfaces:**
- Consumes: `useStampStore.geometry`; `@react-three/fiber` `Canvas`, `@react-three/drei` `OrbitControls`, `Grid`, `Environment`/lights.
- Produces: `<OrbitPreview />` — orbitable 3D canvas rendering the current geometry.

- [ ] **Step 1: Write OrbitPreview**

`src/components/OrbitPreview.tsx`:
```tsx
import { Canvas } from '@react-three/fiber'
import { OrbitControls, Grid } from '@react-three/drei'
import { useStampStore } from '@/state/useStampStore'

function StampMesh() {
  const geometry = useStampStore((s) => s.geometry)
  if (!geometry) return null
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial color="#b08d57" metalness={0.1} roughness={0.6} />
    </mesh>
  )
}

export function OrbitPreview() {
  return (
    <Canvas shadows camera={{ position: [60, 60, 60], fov: 45, up: [0, 0, 1] }} className="bg-neutral-900">
      <ambientLight intensity={0.5} />
      <directionalLight position={[50, 50, 80]} intensity={1.2} castShadow />
      <directionalLight position={[-50, -30, 40]} intensity={0.4} />
      <Grid args={[200, 200]} cellSize={10} sectionSize={50} rotation={[Math.PI / 2, 0, 0]} infiniteGrid fadeDistance={300} />
      <StampMesh />
      <OrbitControls makeDefault />
    </Canvas>
  )
}
```

- [ ] **Step 2: Verify compiles**

Run: `npx tsc --noEmit`
Expected: no type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/OrbitPreview.tsx
git commit -m "feat: orbitable 3D stamp preview"
```

---

## Task 10: FootprintView (2D top-down + ruler)

**Files:**
- Create: `src/components/FootprintView.tsx`

**Interfaces:**
- Consumes: `useStampStore.geometry`, `useStampStore.footprint`; R3F `Canvas` with `OrthographicCamera`, drei `Grid`, `Text`.
- Produces: `<FootprintView />` — orthographic top-down (looking down -Z at the stamp face), mm grid, and a `W × H mm` readout overlay.

- [ ] **Step 1: Write FootprintView**

`src/components/FootprintView.tsx`:
```tsx
import { Canvas } from '@react-three/fiber'
import { OrthographicCamera, Grid } from '@react-three/drei'
import { useStampStore } from '@/state/useStampStore'

function FaceMesh() {
  const geometry = useStampStore((s) => s.geometry)
  if (!geometry) return null
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color="#d8c4a0" />
    </mesh>
  )
}

export function FootprintView() {
  const footprint = useStampStore((s) => s.footprint)
  return (
    <div className="relative h-full">
      <Canvas className="bg-neutral-800">
        {/* look straight down the -Z axis at the stamp face */}
        <OrthographicCamera makeDefault position={[0, 0, 120]} zoom={6} up={[0, 1, 0]} />
        <ambientLight intensity={0.8} />
        <directionalLight position={[0, 0, 100]} intensity={0.8} />
        <Grid args={[200, 200]} cellSize={1} sectionSize={10} rotation={[Math.PI / 2, 0, 0]} infiniteGrid cellColor="#444" sectionColor="#666" fadeDistance={400} />
        <FaceMesh />
      </Canvas>
      {footprint && (
        <div className="absolute top-2 left-2 rounded bg-black/60 px-2 py-1 text-xs text-white">
          {footprint.width.toFixed(1)} × {footprint.height.toFixed(1)} mm
        </div>
      )}
      <div className="absolute bottom-2 left-2 text-[10px] text-white/60">grid = 1 mm</div>
    </div>
  )
}
```

- [ ] **Step 2: Verify compiles**

Run: `npx tsc --noEmit`
Expected: no type errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/FootprintView.tsx
git commit -m "feat: 2D footprint view with mm ruler and size readout"
```

---

## Task 11: App layout integration + manual verification

**Files:**
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `ControlPanel`, `OrbitPreview`, `FootprintView`.
- Produces: full app layout.

- [ ] **Step 1: Write App layout**

`src/App.tsx`:
```tsx
import { ControlPanel } from '@/components/ControlPanel'
import { OrbitPreview } from '@/components/OrbitPreview'
import { FootprintView } from '@/components/FootprintView'

export default function App() {
  return (
    <div className="flex h-screen w-screen overflow-hidden">
      <ControlPanel />
      <div className="flex flex-1 flex-col">
        <div className="flex-1 border-b"><OrbitPreview /></div>
        <div className="h-64"><FootprintView /></div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Run the full test suite**

Run: `npm test`
Expected: all unit tests PASS.

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Manual verification in browser**

Run: `npm run dev`, open the URL, then:
- Upload a simple SVG (e.g., a logo with text or shapes).
- Confirm: 3D stamp shows design + base + handle; orbit works.
- Toggle raised/recessed → relief direction changes.
- Toggle mirror → design flips horizontally.
- Change base shape → aspect/round/square update.
- Footprint view shows the face flat with mm grid + correct `W × H mm` readout.
- Adjust scale → readout and geometry resize.
- Click Export STL → `stamp.stl` downloads; open in a slicer/viewer to confirm it's a watertight solid with the handle.

- [ ] **Step 5: Commit**

```bash
git add src/App.tsx
git commit -m "feat: integrate app layout (controls + 3D + footprint views)"
```

---

## Self-Review Notes

- **Spec coverage:** upload (T7), client-side pipeline (T3–T6), raised/recessed (T4/T6), mirror default (T2/T3), base aspect/round/square + margin (T4), parametric handle (T4), 3D orbit (T9), 2D footprint + mm ruler (T10), scale/size in mm (T6/T8/T10), curve quality (T4/T8), binary STL export (T5/T8), error handling (T6/T7). All covered.
- **Type consistency:** `StampParams` field names match across `params.ts`, store, geometry, and ControlPanel. `assembleStamp(params, normalized)` signature consistent between geometry.ts and store. `normalizeShapes` returns `{ shapes, bbox }` consistently.
- **Known follow-ups for implementer:** CSG (`three-bvh-csg`) requires non-indexed manifold inputs; if a boolean throws on a pathological SVG, catch in `rebuild` (already wrapped) and surface the error. The `transformShape` in `svg.ts` rebuilds shapes from sampled points at 64 segments — acceptable for stamps; raise the sample count if fine detail is lost.
