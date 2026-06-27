# SVG → STL Stamp Generator — Design

**Date:** 2026-06-26
**Status:** Approved design, pre-implementation

## 1. Purpose

A web interface where a user uploads an SVG and receives a printable STL of a
**stamp**: the SVG artwork extruded as relief, mounted on a base, with a handle
always attached. The app provides an orbitable 3D preview and a 2D footprint
view with a real-world ruler so the user can see and set the final stamp size
before exporting.

The entire pipeline runs **client-side** — SVG parsing, 3D mesh assembly, and
STL export all happen in the browser. No backend; the app deploys as a static
site and user designs never leave the device.

## 2. Success Criteria

- User can upload/drop an SVG and immediately see a 3D stamp preview.
- The stamp always includes: extruded design relief + base + handle.
- Relief can be **raised** (protruding) or **recessed** (debossed/cut-in).
- Design is **mirrored by default** (so the inked impression reads correctly),
  with a toggle to disable.
- Base auto-fits the SVG with adjustable margin; user picks **match-aspect
  (rounded rectangle)**, **round (circle)**, or **square**.
- Handle is a parametric knob with adjustable height and diameter.
- 3D view is orbitable (rotate/zoom/pan).
- 2D footprint view shows the stamp face flat, top-down, with a **mm ruler/grid**
  and a live `W × H mm` readout.
- User can set the final footprint size in mm (scale control) and the geometry
  rescales uniformly.
- A **curve quality** control lets the user trade curve smoothness vs. STL size.
- "Export STL" downloads a printer-ready binary STL at true mm scale.

## 3. Tech Stack

- **Build:** Vite + React + TypeScript
- **Styling/UI:** Tailwind CSS + shadcn/ui
- **3D:** three.js, `@react-three/fiber`, `@react-three/drei`
- **SVG → shapes:** three.js `SVGLoader`
- **Extrusion:** three.js `ExtrudeGeometry`
- **Booleans (recessed cut + welding handle/base):** `three-bvh-csg`
- **STL export:** binary STL exporter (three.js `STLExporter` or a small custom
  binary writer)
- **Testing:** Vitest

Units convention: **1 three.js world unit = 1 millimeter** throughout.

## 4. Data Model

A single `StampParams` object drives all geometry generation:

```ts
type ReliefMode = 'raised' | 'recessed';
type BaseShape = 'aspect' | 'round' | 'square';

interface StampParams {
  // Design / relief
  reliefMode: ReliefMode;
  reliefDepth: number;      // mm — height of raised relief / depth of recess
  mirror: boolean;          // default true

  // Base
  baseShape: BaseShape;
  baseMargin: number;       // mm — padding around design bbox
  baseThickness: number;    // mm

  // Handle (parametric knob)
  handleHeight: number;     // mm
  handleDiameter: number;   // mm

  // Sizing
  footprintWidth: number;   // mm — target final footprint width (drives scale)
  scale: number;            // uniform multiplier applied to design+base

  // Quality
  curveSegments: number;    // SVGLoader/Extrude curve tessellation detail
}
```

Parsed SVG state (separate from params): the loaded shapes plus their measured
bounding box, kept in app state and re-used when params change.

## 5. Geometry Pipeline (pure functions)

Each builder is a pure function for independent unit testing:

```
SVG file
  → loadSvg(file, curveSegments)      → { shapes, bbox }
  → normalizeShapes(shapes, bbox, mirror)
        center at origin; flip X if mirror; return centered shapes + size
  → buildDesign(shapes, reliefDepth, curveSegments)
        ExtrudeGeometry → design relief solid
  → buildBase(bbox, baseShape, baseMargin, baseThickness)
        rounded-rect | circle | square plate sized to fit design + margin
  → assembleFace(base, design, reliefMode)
        raised:   union(base, design placed on top face)
        recessed: subtract(design cut into top face, base)
  → buildHandle(handleHeight, handleDiameter)
        parametric knob (cylinder + rounded cap via lathe/sphere blend)
  → assembleStamp(face, handle)
        union handle onto the back face of the base, centered
  → applyScale(stamp, scale)          → final mesh (mm)
  → exportStl(mesh)                    → binary STL Blob
```

Booleans (`union`/`subtract`) use `three-bvh-csg`. Where a simple stack
(raised relief sitting on a base) can be represented as merged geometry without
a true CSG boolean, prefer geometry merge for performance; reserve CSG for the
recessed cut and the handle/base weld.

## 6. UI Layout

**Left control panel** (shadcn/ui components):
- SVG upload / drag-and-drop zone
- Relief mode toggle (raised / recessed) + relief depth (mm)
- Base shape select (match-aspect / round / square) + margin (mm) + thickness (mm)
- Handle height (mm) + handle diameter (mm)
- Mirror toggle (default on)
- Footprint size (mm) input + scale slider
- Curve quality (segments) slider
- **Export STL** button

**Main area — two React Three Fiber canvases:**
- **3D Orbit view:** full stamp with `OrbitControls`, ground grid, and lighting.
  Rotate / zoom / pan.
- **2D footprint view:** orthographic top-down camera looking at the stamp
  **face (bottom)**, rendered flat, with a **mm ruler/grid overlay** and a live
  `W × H mm` dimension readout. This is the view used to judge and set real size.

## 7. Sizing & Scale

- All geometry authored in mm (world unit = 1mm).
- The footprint-size input and scale slider set a uniform multiplier on the
  design + base so the user dials in the real-world footprint.
- The 2D view's ruler/grid reflects true mm; readout updates live.
- STL exports at true mm scale — directly printable.

## 8. Error Handling

- Reject non-SVG files with a clear message.
- SVG with no fillable/closed shapes → warn (nothing to extrude).
- Very complex paths / high triangle counts → warn about performance & STL size.
- Guard against zero/negative dimensions (depth, thickness, size, scale).
- Recover gracefully from CSG failures (surface an error, keep last good preview).

## 9. Testing

Vitest unit tests for pure functions:
- `normalizeShapes`: centering + mirror correctness (X flipped, Y unchanged).
- bounding-box measurement.
- `buildBase`: correct footprint per shape (aspect/round/square) including margin.
- mm scaling math (footprint input → scale multiplier → geometry size).
- `exportStl`: valid binary STL header + triangle count matches geometry.

3D rendering and interaction verified manually in the live preview.

## 10. Project Structure (proposed)

```
src/
  components/
    ui/                    # shadcn components
    ControlPanel.tsx
    OrbitPreview.tsx       # 3D R3F canvas
    FootprintView.tsx      # 2D R3F canvas + ruler
    UploadZone.tsx
  lib/
    svg.ts                 # loadSvg, normalizeShapes, bbox
    geometry.ts            # buildDesign, buildBase, buildHandle, assembleStamp
    stl.ts                 # exportStl
    params.ts              # StampParams types + defaults
  state/                   # app state (params + parsed svg)
  App.tsx
  main.tsx
docs/superpowers/specs/    # this spec
```

## 11. Out of Scope (YAGNI)

- Backend / accounts / saving projects.
- Multi-color or multi-material output.
- Importing non-SVG vector formats.
- Advanced CAD operations beyond what's needed for the stamp.
