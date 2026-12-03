import * as THREE from 'three'
import { Geo } from './kit'

/** Procedural low-poly models. Every builder returns ONE merged, vertex-coloured geometry.
 *  1 unit = 1 tile, y up, floor at y=0, "front" (where the worker stands) is +z. */

// ---------- palette ----------
const L1 = '#d9dee3', L2 = '#aeb6bf', DK = '#39424e', STEEL = '#8b95a1'
const OR = '#ff5a36', YE = '#ffd23f', TE = '#2ec4b6', BL = '#3a86ff', GR = '#3ddc97', PU = '#9b5de5'
const WOOD = '#c89b6a', WOOD2 = '#8a5a36', CF = '#22262b', GLASS = '#bfe3ee', SCR = '#1b2530'
const WHITE = '#f4f6f8', RED = '#e63946', BLACK = '#17191c', GOLD = '#f2c230', CARD = '#c9a26b'
const LEAF = '#3fa34d', LEAF2 = '#2f8f46', LEAF3 = '#63c05a', TRUNK = '#7a5234'
const PI = Math.PI, H = PI / 2

type V3 = [number, number, number]
type Rect = [number, number, number, number, string]

// ---------- helpers ----------
const _up = new THREE.Vector3(0, 1, 0)
/** poly-line of cylinders through pts */
function tube(g: Geo, pts: V3[], r: number, color: string, seg = 6): void {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new THREE.Vector3(...pts[i]), b = new THREE.Vector3(...pts[i + 1])
    const d = b.clone().sub(a), len = d.length()
    const q = new THREE.Quaternion().setFromUnitVectors(_up, d.normalize())
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ')
    g.cyl(r, r, len, color, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, seg, { rx: e.x, ry: e.y, rz: e.z })
    if (i > 0) g.ball(r * 1.08, color, a.x, a.y, a.z, 0)
  }
}
/** flat screen facing +z (before ry), centred at x,y,z. rects are fractions of w/h */
function screen(g: Geo, w: number, h: number, x: number, y: number, z: number, ry = 0, rects: Rect[] = [[-0.12, 0.1, 0.5, 0.35, BL]], frame = DK): void {
  const s = new Geo()
  s.box(w, h, 0.04, frame)
  s.box(w - 0.04, h - 0.04, 0.01, SCR, 0, 0, 0.021)
  for (const [rx, ry2, rw, rh, c] of rects) s.box(rw * w, rh * h, 0.01, c, rx * w, ry2 * h, 0.027)
  g.merge(s, x, y, z, { ry })
}
function monitor(g: Geo, w: number, h: number, x: number, deskY: number, z: number, ry = 0, rects?: Rect[]): void {
  g.slab(0.14, 0.015, 0.1, DK, x, deskY, z)
  g.slab(0.03, 0.1, 0.03, DK, x, deskY, z)
  screen(g, w, h, x, deskY + 0.07 + h / 2, z, ry, rects)
}
function desk(g: Geo, w: number, d: number, x: number, z: number, top = WOOD, h = 0.42, leg = DK): void {
  g.slab(w, 0.05, d, top, x, h - 0.05, z)
  g.slab(0.05, h - 0.05, d - 0.06, leg, x - w / 2 + 0.05, 0, z)
  g.slab(0.05, h - 0.05, d - 0.06, leg, x + w / 2 - 0.05, 0, z)
}
/** small office chair, sitter faces -z (before ry). fits 0.3 x 0.3 */
function chair(g: Geo, x: number, z: number, color = BL, ry = 0): void {
  const c = new Geo()
  c.slab(0.22, 0.03, 0.22, DK, 0, 0, 0)
  c.slab(0.05, 0.2, 0.05, DK, 0, 0.03, 0)
  c.slab(0.28, 0.06, 0.26, color, 0, 0.22, 0)
  c.slab(0.28, 0.24, 0.05, color, 0, 0.28, 0.115)
  g.merge(c, x, 0, z, { ry })
}
function stool(g: Geo, x: number, z: number, color = OR, h = 0.3, r = 0.11): void {
  g.cyl(0.025, 0.025, h, DK, x, h / 2, z, 6)
  g.cyl(r * 0.8, r * 0.8, 0.02, DK, x, 0.01, z, 8)
  g.cyl(r, r, 0.05, color, x, h, z, 8)
}
function wheel(g: Geo, r: number, w: number, x: number, z: number, hub = L2, y = r): void {
  g.cyl(r, r, w, BLACK, x, y, z, 10, { rz: H })
  g.cyl(r * 0.5, r * 0.5, w + 0.02, hub, x, y, z, 8, { rz: H })
}
/** workbench with back/legs. top surface at h */
function bench(g: Geo, w: number, d: number, x: number, z: number, top = WOOD, h = 0.5, body = L2): void {
  g.slab(w, 0.06, d, top, x, h - 0.06, z)
  g.slab(w - 0.1, 0.05, d - 0.1, body, x, 0.12, z)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.slab(0.06, h - 0.06, 0.06, DK, x + sx * (w / 2 - 0.05), 0, z + sz * (d / 2 - 0.05))
}
function tyre(g: Geo, x: number, y: number, z: number, r = 0.27, w = 0.2): void {
  g.cyl(r, r, w, BLACK, x, y, z, 10)
  g.cyl(r * 0.5, r * 0.5, w + 0.01, L2, x, y, z, 8)
}
/** cheap toy-sized race car: full size 1.6 x 0.55 x 3.6, scale when merging */
function simpleCar(primary: string, secondary: string): Geo {
  const g = new Geo()
  g.slab(0.52, 0.24, 2.1, primary, 0, 0.08, 0.2)
  g.slab(0.26, 0.14, 1.1, primary, 0, 0.1, -1.2)
  g.slab(0.3, 0.2, 1.0, primary, -0.4, 0.08, 0.35)
  g.slab(0.3, 0.2, 1.0, primary, 0.4, 0.08, 0.35)
  g.slab(0.3, 0.1, 0.5, BLACK, 0, 0.3, -0.05)
  g.slab(0.26, 0.2, 0.8, primary, 0, 0.3, 0.6)
  g.slab(1.5, 0.06, 0.32, secondary, 0, 0.05, -1.62)
  g.slab(1.0, 0.06, 0.3, secondary, 0, 0.48, 1.62)
  g.slab(0.06, 0.4, 0.3, secondary, 0, 0.1, 1.62)
  for (const sx of [-1, 1]) {
    g.cyl(0.27, 0.27, 0.32, BLACK, sx * 0.63, 0.27, -1.12, 6, { rz: H })
    g.cyl(0.28, 0.28, 0.36, BLACK, sx * 0.61, 0.28, 1.15, 6, { rz: H })
  }
  return g
}
function miniCar(g: Geo, x: number, y: number, z: number, s: number, primary: string = OR, secondary: string = CF, ry = 0): void {
  g.merge(simpleCar(primary, secondary), x, y, z, { sx: s, sy: s, sz: s, ry })
}
function wingPart(g: Geo, x: number, y: number, z: number, w = 0.6, ry = 0, color = CF): void {
  const s = new Geo()
  s.box(w, 0.035, 0.16, color, 0, 0.03, 0, { rx: 0.15 })
  s.box(w * 0.9, 0.03, 0.09, color, 0, 0.09, 0.06, { rx: 0.35 })
  s.slab(0.03, 0.14, 0.2, color, -w / 2, 0, 0)
  s.slab(0.03, 0.14, 0.2, color, w / 2, 0, 0)
  g.merge(s, x, y, z, { ry })
}
function dome(g: Geo, r: number, color: string, x: number, y: number, z: number, sy = 1, seg = 8): void {
  g.add(new THREE.SphereGeometry(r, seg, 3, 0, PI * 2, 0, H), color, x, y, z, { sy })
}
function cup(g: Geo, x: number, y: number, z: number, s = 1, color = GOLD): void {
  g.cyl(0.05 * s, 0.05 * s, 0.03 * s, DK, x, y + 0.015 * s, z, 6)
  g.cyl(0.015 * s, 0.015 * s, 0.07 * s, color, x, y + 0.065 * s, z, 6)
  g.cyl(0.07 * s, 0.035 * s, 0.11 * s, color, x, y + 0.155 * s, z, 8)
  g.box(0.2 * s, 0.02 * s, 0.02 * s, color, x, y + 0.17 * s, z)
}
function armchair(g: Geo, x: number, z: number, ry: number, color: string): void {
  const s = new Geo()
  s.slab(0.5, 0.08, 0.5, DK, 0, 0.02, 0)
  s.slab(0.4, 0.14, 0.42, color, 0, 0.1, 0.03)
  s.slab(0.52, 0.42, 0.12, color, 0, 0.1, -0.2)
  s.slab(0.09, 0.26, 0.5, color, -0.215, 0.1, 0)
  s.slab(0.09, 0.26, 0.5, color, 0.215, 0.1, 0)
  g.merge(s, x, 0, z, { ry })
}

// ---------- vehicles ----------
function carGeo(primary: string, secondary: string): Geo {
  const g = new Geo()
  // floor + plank
  g.slab(1.0, 0.03, 2.3, CF, 0, 0.04, 0.25)
  // survival cell / tub
  g.slab(0.54, 0.24, 1.5, primary, 0, 0.07, 0.0)
  // nose, stepping down toward -z
  g.slab(0.36, 0.2, 0.5, primary, 0, 0.09, -0.95)
  g.slab(0.26, 0.15, 0.5, primary, 0, 0.09, -1.35)
  g.slab(0.16, 0.1, 0.24, secondary, 0, 0.09, -1.66)
  // sidepods
  for (const sx of [-1, 1]) {
    g.slab(0.3, 0.22, 1.05, primary, sx * 0.4, 0.07, 0.3)
    g.slab(0.24, 0.14, 0.4, primary, sx * 0.33, 0.07, 0.98)
    g.slab(0.26, 0.12, 0.03, BLACK, sx * 0.4, 0.14, -0.235)
    g.slab(0.1, 0.02, 1.0, secondary, sx * 0.46, 0.29, 0.3)
  }
  // cockpit opening + headrest
  g.slab(0.3, 0.03, 0.5, BLACK, 0, 0.31, -0.15)
  g.slab(0.26, 0.1, 0.12, BLACK, 0, 0.31, 0.16)
  // engine cover + airbox, tapering back
  g.slab(0.3, 0.24, 0.6, primary, 0, 0.3, 0.52)
  g.slab(0.2, 0.05, 0.03, BLACK, 0, 0.47, 0.215)
  g.slab(0.2, 0.16, 0.6, primary, 0, 0.28, 1.05)
  g.slab(0.4, 0.2, 0.6, primary, 0, 0.07, 1.05)
  g.slab(0.04, 0.2, 0.5, secondary, 0, 0.42, 1.0)
  // halo
  g.slab(0.04, 0.14, 0.04, BLACK, 0, 0.31, -0.42)
  g.box(0.04, 0.035, 0.42, BLACK, -0.14, 0.46, -0.21, { ry: -0.2 })
  g.box(0.04, 0.035, 0.42, BLACK, 0.14, 0.46, -0.21, { ry: 0.2 })
  // front wing
  g.slab(1.52, 0.04, 0.3, secondary, 0, 0.05, -1.63)
  g.box(1.4, 0.03, 0.14, primary, 0, 0.14, -1.56, { rx: 0.3 })
  for (const sx of [-1, 1]) g.slab(0.04, 0.17, 0.34, secondary, sx * 0.76, 0.03, -1.62)
  // rear wing
  g.slab(1.0, 0.05, 0.3, secondary, 0, 0.5, 1.63)
  g.slab(1.0, 0.04, 0.2, primary, 0, 0.36, 1.66)
  for (const sx of [-1, 1]) g.slab(0.04, 0.36, 0.34, secondary, sx * 0.5, 0.19, 1.62)
  g.slab(0.08, 0.3, 0.14, CF, 0, 0.1, 1.6)
  // suspension
  for (const sx of [-1, 1]) {
    g.box(0.5, 0.025, 0.05, CF, sx * 0.36, 0.3, -1.12)
    g.box(0.5, 0.025, 0.05, CF, sx * 0.36, 0.2, -1.02)
    g.box(0.4, 0.025, 0.05, CF, sx * 0.36, 0.28, 1.15)
    wheel(g, 0.27, 0.32, sx * 0.64, -1.12, L2)
    wheel(g, 0.28, 0.38, sx * 0.61, 1.15, L2)
  }
  return g
}
export function carGeometry(primary: string, secondary: string): THREE.BufferGeometry {
  return carGeo(primary, secondary).build()
}

export function kartGeometry(primary: string, secondary: string): THREE.BufferGeometry {
  const g = new Geo()
  // frame and floor tray
  g.slab(0.5, 0.03, 1.2, CF, 0, 0.06, 0)
  for (const sx of [-1, 1]) g.slab(0.04, 0.04, 1.25, STEEL, sx * 0.27, 0.07, 0)
  // nose cone, front bumper, side pods
  g.slab(0.5, 0.12, 0.3, primary, 0, 0.08, -0.72)
  g.slab(0.34, 0.16, 0.2, secondary, 0, 0.16, -0.62)
  g.slab(0.86, 0.06, 0.08, primary, 0, 0.06, -0.86)
  for (const sx of [-1, 1]) g.slab(0.16, 0.12, 0.62, primary, sx * 0.4, 0.07, -0.02)
  // seat, steering, engine
  g.slab(0.3, 0.04, 0.3, BLACK, 0, 0.1, 0.18)
  g.box(0.3, 0.3, 0.05, BLACK, 0, 0.26, 0.36, { rx: 0.25 })
  g.cyl(0.015, 0.015, 0.3, STEEL, 0, 0.22, -0.24, 6, { rx: -0.9 })
  g.cyl(0.1, 0.1, 0.02, BLACK, 0, 0.32, -0.14, 8, { rx: 0.7 })
  g.slab(0.2, 0.2, 0.24, STEEL, 0.3, 0.1, 0.42)
  g.slab(0.1, 0.1, 0.14, RED, 0.3, 0.3, 0.42)
  g.slab(0.8, 0.05, 0.06, primary, 0, 0.1, 0.68)
  for (const sx of [-1, 1]) { wheel(g, 0.11, 0.12, sx * 0.4, -0.5, L2); wheel(g, 0.13, 0.18, sx * 0.44, 0.5, L2) }
  return g.build()
}

export function truckGeometry(primary: string, secondary: string): THREE.BufferGeometry {
  const g = new Geo()
  // trailer z -1.95 .. 4.25
  g.slab(2.0, 1.68, 6.2, primary, 0, 0.48, 1.15)
  g.slab(2.02, 0.3, 6.16, secondary, 0, 0.8, 1.15)
  g.slab(2.02, 0.07, 6.16, secondary, 0, 1.2, 1.15)
  g.slab(2.02, 0.06, 6.22, WHITE, 0, 2.14, 1.15)
  g.slab(1.7, 0.3, 5.0, DK, 0, 0.2, 1.3)
  g.slab(1.9, 0.12, 0.2, DK, 0, 0.36, 4.1)
  // rear doors
  g.slab(0.9, 1.5, 0.03, L1, -0.47, 0.58, 4.25)
  g.slab(0.9, 1.5, 0.03, L1, 0.47, 0.58, 4.25)
  for (const sx of [-1, 1]) g.slab(0.2, 0.08, 0.03, RED, sx * 0.8, 0.38, 4.2)
  // landing legs + side lockers
  for (const sx of [-1, 1]) { g.slab(0.08, 0.4, 0.08, STEEL, sx * 0.7, 0.08, -0.9); g.slab(0.04, 0.34, 1.8, L2, sx * 0.97, 0.16, 0.6) }
  // cab z -4.25 .. -2.35
  g.slab(1.9, 0.5, 1.9, primary, 0, 0.4, -3.3)
  g.slab(1.9, 0.95, 1.5, primary, 0, 0.9, -3.1)
  g.box(1.9, 0.95, 0.5, primary, 0, 1.36, -3.93, { rx: -0.14 })
  g.box(1.7, 0.56, 0.06, GLASS, 0, 1.5, -4.17, { rx: -0.14 })
  for (const sx of [-1, 1]) { g.slab(0.02, 0.4, 0.6, GLASS, sx * 0.955, 1.25, -3.6); g.slab(0.12, 0.24, 0.06, DK, sx * 1.02, 1.3, -4.0) }
  g.slab(1.94, 0.22, 0.12, DK, 0, 0.3, -4.19)
  g.slab(1.2, 0.3, 0.04, DK, 0, 0.56, -4.24)
  for (const sx of [-1, 1]) g.slab(0.26, 0.12, 0.04, YE, sx * 0.75, 0.62, -4.24)
  // roof deflector
  g.box(1.8, 0.5, 1.2, secondary, 0, 1.98, -3.0, { rx: 0.32 })
  // chassis + fifth wheel
  g.slab(1.2, 0.2, 2.6, DK, 0, 0.3, -2.6)
  // wheels
  for (const sx of [-1, 1]) {
    wheel(g, 0.42, 0.34, sx * 0.82, -3.5, L2)
    wheel(g, 0.42, 0.36, sx * 0.8, -1.9, L2)
    wheel(g, 0.42, 0.36, sx * 0.8, 2.3, L2)
    wheel(g, 0.42, 0.36, sx * 0.8, 3.25, L2)
  }
  return g.build()
}

export function vanGeometry(): THREE.BufferGeometry {
  const g = new Geo()
  g.slab(1.46, 1.12, 2.1, WHITE, 0, 0.3, 0.52)
  g.slab(1.46, 0.5, 1.0, WHITE, 0, 0.3, -1.05)
  g.box(1.44, 0.6, 0.7, WHITE, 0, 1.08, -0.75, { rx: -0.5 })
  g.box(1.3, 0.5, 0.06, GLASS, 0, 1.06, -1.02, { rx: -0.62 })
  for (const sx of [-1, 1]) {
    g.slab(0.02, 0.32, 0.42, GLASS, sx * 0.735, 0.86, -0.72)
    g.slab(0.02, 0.1, 2.0, OR, sx * 0.735, 0.62, 0.52)
    g.slab(0.1, 0.14, 0.05, DK, sx * 0.79, 0.84, -1.0)
    wheel(g, 0.3, 0.24, sx * 0.63, -0.95, L2)
    wheel(g, 0.3, 0.24, sx * 0.63, 0.95, L2)
  }
  g.slab(1.5, 0.16, 0.1, DK, 0, 0.22, -1.54)
  g.slab(1.5, 0.16, 0.1, DK, 0, 0.22, 1.55)
  g.slab(0.8, 0.14, 0.03, DK, 0, 0.45, -1.56)
  for (const sx of [-1, 1]) { g.slab(0.22, 0.1, 0.03, YE, sx * 0.56, 0.5, -1.56); g.slab(0.1, 0.24, 0.03, RED, sx * 0.64, 0.6, 1.58) }
  g.slab(0.02, 0.9, 0.02, L2, 0, 0.42, 1.58)
  return g.build()
}

// ---------- people ----------
export function personParts(o: { shirt: string; pants: string; skin: string; hair: string; cap?: string }): {
  body: THREE.BufferGeometry; legL: THREE.BufferGeometry; legR: THREE.BufferGeometry; armL: THREE.BufferGeometry; armR: THREE.BufferGeometry
} {
  const body = new Geo()
  body.slab(0.3, 0.08, 0.19, o.pants, 0, 0.34, 0)
  body.slab(0.31, 0.3, 0.2, o.shirt, 0, 0.41, 0)
  body.slab(0.1, 0.03, 0.1, o.skin, 0, 0.7, 0)
  body.slab(0.32, 0.26, 0.29, o.skin, 0, 0.71, 0.005)
  body.slab(0.34, 0.2, 0.06, o.hair, 0, 0.8, -0.14)
  body.box(0.04, 0.045, 0.02, BLACK, -0.075, 0.85, 0.152)
  body.box(0.04, 0.045, 0.02, BLACK, 0.075, 0.85, 0.152)
  if (o.cap) {
    body.slab(0.34, 0.075, 0.33, o.cap, 0, 0.925, -0.005)
    body.slab(0.3, 0.02, 0.13, o.cap, 0, 0.925, 0.22)
  } else {
    body.slab(0.34, 0.07, 0.33, o.hair, 0, 0.93, -0.005)
    body.slab(0.34, 0.05, 0.04, o.hair, 0, 0.9, 0.14)
  }
  const leg = (): THREE.BufferGeometry => {
    const g = new Geo()
    g.box(0.13, 0.32, 0.15, o.pants, 0, -0.16, 0)
    g.box(0.135, 0.06, 0.2, BLACK, 0, -0.35, 0.025)
    return g.build()
  }
  const arm = (): THREE.BufferGeometry => {
    const g = new Geo()
    g.box(0.09, 0.2, 0.11, o.shirt, 0, -0.07, 0)
    g.box(0.08, 0.1, 0.09, o.skin, 0, -0.22, 0)
    return g.build()
  }
  return { body: body.build(), legL: leg(), legR: leg(), armL: arm(), armR: arm() }
}

export function carryGeometry(kind: 'crate' | 'wing' | 'metal' | 'model' | 'roll' | 'engine'): THREE.BufferGeometry {
  const g = new Geo()
  switch (kind) {
    case 'crate':
      g.box(0.42, 0.3, 0.34, CARD)
      g.box(0.43, 0.02, 0.08, '#e8d3a8', 0, 0.145, 0)
      g.box(0.12, 0.1, 0.01, WHITE, 0.08, 0, 0.171)
      break
    case 'wing': wingPart(g, 0, -0.07, 0, 0.5); break
    case 'metal':
      g.box(0.36, 0.2, 0.28, L1)
      g.box(0.3, 0.06, 0.22, L2, 0, 0.11, 0)
      for (const x of [-0.09, 0.09]) g.cyl(0.04, 0.04, 0.01, DK, x, 0.145, 0, 6)
      g.box(0.1, 0.08, 0.01, DK, 0, 0, 0.141)
      break
    case 'model': miniCar(g, 0, -0.04, 0, 0.14, OR, CF, H); break
    case 'roll':
      g.cyl(0.11, 0.11, 0.46, CF, 0, 0, 0, 8, { rz: H })
      g.cyl(0.04, 0.04, 0.5, CARD, 0, 0, 0, 6, { rz: H })
      break
    case 'engine':
      g.box(0.3, 0.2, 0.36, L2, 0, -0.03, 0)
      g.box(0.14, 0.1, 0.34, OR, -0.1, 0.1, 0, { rz: 0.5 })
      g.box(0.14, 0.1, 0.34, OR, 0.1, 0.1, 0, { rz: -0.5 })
      g.cyl(0.07, 0.07, 0.04, DK, 0, -0.03, 0.2, 8, { rx: H })
      g.box(0.2, 0.05, 0.2, DK, 0, -0.15, 0)
      break
  }
  return g.build()
}

// ---------- placeables ----------
const TRACE: Rect[] = [[-0.2, 0.15, 0.4, 0.12, GR], [0.1, -0.15, 0.5, 0.12, YE]]

function buildTunnel(big: boolean): THREE.BufferGeometry {
  const g = new Geo()
  const acc = big ? OR : BL
  const Z = big ? 3.93 : 2.93
  const ax = big ? -0.72 : 0
  const R = big ? 0.86 : 0.74
  const cy = big ? 0.98 : 0.9
  const ts = big ? 1.1 : 0.9
  const Lf = big ? 1.5 : 1.1, Lc = big ? 1.5 : 1.1, Lt = big ? 2.2 : 1.6
  const sq = ts / Math.SQRT2
  let z = -Z
  // fan housing
  g.cyl(R, R, Lf - 0.06, L1, ax, cy, z + 0.06 + (Lf - 0.06) / 2, 10, { rx: H })
  g.cyl(R + 0.04, R + 0.04, 0.16, acc, ax, cy, z + 0.14, 10, { rx: H })
  g.cyl(R + 0.04, R + 0.04, 0.12, acc, ax, cy, z + Lf - 0.1, 10, { rx: H })
  g.cyl(R - 0.09, R - 0.09, 0.03, SCR, ax, cy, z + 0.045, 10, { rx: H })
  g.cyl(0.16, 0.16, 0.06, acc, ax, cy, z + 0.03, 8, { rx: H })
  for (let i = 0; i < 3; i++) g.box(0.14, (R - 0.12) * 2, 0.015, L2, ax, cy, z + 0.022, { rz: i * PI / 3 })
  g.slab(0.5, 0.14, 0.5, DK, ax, cy + R - 0.06, z + Lf / 2 + 0.1)
  z += Lf
  // contraction (square, narrowing toward +z)
  g.cyl(sq, R, Lc, L2, ax, cy, z + Lc / 2, 4, { rx: H, ry: PI / 4 })
  z += Lc
  // test section: open-sided frame so the model car is visible
  const y0 = cy - ts / 2, zc = z + Lt / 2
  g.slab(ts + 0.06, 0.08, Lt, DK, ax, y0 - 0.04, zc)
  g.slab(ts + 0.06, 0.08, Lt, acc, ax, y0 + ts - 0.04, zc)
  for (const sx of [-1, 1]) {
    for (const zz of [z + 0.04, z + Lt - 0.04]) g.slab(0.08, ts, 0.08, DK, ax + sx * ts / 2, y0, zz)
    g.slab(0.03, 0.16, Lt - 0.1, GLASS, ax + sx * ts / 2, y0 + ts - 0.2, zc)
    g.slab(0.03, 0.1, Lt - 0.1, GLASS, ax + sx * ts / 2, y0 + 0.04, zc)
  }
  g.slab(ts * 0.55, 0.03, Lt * 0.7, L1, ax, y0 + 0.04, zc)
  miniCar(g, ax, y0 + 0.07, zc, big ? 0.36 : 0.3, big ? BL : OR, CF)
  z += Lt
  // diffuser (widening toward +z)
  const Ld = Z - z
  g.cyl(R * 0.98, sq, Ld, L1, ax, cy, z + Ld / 2, 4, { rx: H, ry: PI / 4 })
  const de = R * 0.98 * Math.SQRT2
  g.box(de - 0.16, de - 0.16, 0.02, SCR, ax, cy, Z - 0.008)
  g.box(de + 0.02, de + 0.02, 0.1, acc, ax, cy, Z - 0.07)
  // steel legs
  const stations = big ? [-3.3, -1.9, -0.9, 1.2, 2.6, 3.6] : [-2.4, -1.3, -0.7, 0.9, 2.5]
  for (const sz of stations) {
    for (const sx of [-1, 1]) g.slab(0.07, cy - 0.3, 0.07, STEEL, ax + sx * 0.4, 0, sz)
    g.slab(1.0, 0.05, 0.1, STEEL, ax, 0, sz)
  }
  if (big) {
    // control cabin beside the test section
    const cx = ax + ts / 2 + 0.2 + 0.6
    g.slab(1.2, 1.15, 1.9, L1, cx, 0, zc)
    g.slab(1.26, 0.08, 1.96, acc, cx, 1.15, zc)
    g.slab(0.03, 0.4, 1.5, GLASS, cx - 0.6, 0.6, zc)
    g.slab(0.03, 0.4, 1.5, GLASS, cx + 0.6, 0.6, zc)
    g.slab(0.8, 0.4, 0.03, GLASS, cx - 0.1, 0.6, zc + 0.95)
    g.slab(0.3, 0.9, 0.03, DK, cx + 0.38, 0, zc + 0.95)
    g.slab(0.5, 0.12, 0.4, DK, cx, 1.23, zc - 0.5)
    // steps up to the test section
    g.slab(0.5, 0.14, 0.3, STEEL, ax + ts / 2 + 0.36, 0, zc + Lt / 2 + 0.3)
    g.slab(0.5, 0.28, 0.3, STEEL, ax + ts / 2 + 0.36, 0, zc + Lt / 2)
  } else {
    // small control pedestal
    g.slab(0.3, 0.6, 0.3, DK, ax + ts / 2 + 0.45, 0, zc + 0.2)
    screen(g, 0.32, 0.24, ax + ts / 2 + 0.45, 0.74, zc + 0.24, 0.5, TRACE)
  }
  return g.build()
}

function buildAutoclave(long: boolean): THREE.BufferGeometry {
  const g = new Geo()
  const R = long ? 0.54 : 0.62, ax = long ? -0.25 : 0, Z = long ? 1.44 : 0.94
  const cy = R + 0.2
  const z0 = -Z + 0.1, z1 = Z - 0.16
  g.cyl(R, R, z1 - z0, L1, ax, cy, (z0 + z1) / 2, 10, { rx: H })
  g.cyl(R * 0.75, R * 0.75, 0.1, L2, ax, cy, z0 - 0.04, 10, { rx: H })
  for (const zz of long ? [-0.8, 0, 0.8] : [-0.35, 0.35]) g.cyl(R + 0.025, R + 0.025, 0.07, L2, ax, cy, zz, 10, { rx: H })
  // door
  g.cyl(R + 0.06, R + 0.06, 0.12, YE, ax, cy, z1 + 0.04, 10, { rx: H })
  g.cyl(R * 0.8, R * 0.8, 0.05, L1, ax, cy, z1 + 0.115, 10, { rx: H })
  g.box(R * 1.1, 0.06, 0.03, DK, ax, cy, z1 + 0.145)
  g.box(0.06, R * 1.1, 0.03, DK, ax, cy, z1 + 0.145)
  g.slab(0.1, R * 1.2, 0.14, DK, ax - R - 0.06, cy - R * 0.6, z1 + 0.02)
  // cradle
  for (const zz of long ? [-0.9, 0.7] : [-0.5, 0.45]) {
    g.slab(R * 2 + 0.06, 0.12, 0.22, DK, ax, 0, zz)
    for (const sx of [-1, 1]) g.slab(0.14, 0.42, 0.22, DK, ax + sx * (R - 0.02), 0.1, zz)
  }
  // pipework on top
  tube(g, [[ax, cy + R - 0.02, -0.2], [ax, cy + R + 0.1, -0.2], [ax, cy + R + 0.1, long ? -1.0 : -0.6]], 0.04, STEEL)
  g.cyl(0.07, 0.07, 0.04, YE, ax, cy + R + 0.12, 0.25, 8)
  if (long) {
    g.slab(0.52, 1.25, 0.6, L2, 0.62, 0, 0.9)
    g.slab(0.54, 0.08, 0.62, YE, 0.62, 1.25, 0.9)
    screen(g, 0.38, 0.28, 0.62, 0.95, 1.2, 0, [[-0.1, 0.1, 0.5, 0.3, YE], [0.2, -0.25, 0.3, 0.15, GR]])
    for (const x of [0.5, 0.62, 0.74]) g.box(0.06, 0.06, 0.02, x === 0.5 ? RED : x === 0.62 ? GR : YE, x, 0.66, 1.205)
    tube(g, [[0.62, 1.3, 0.75], [0.62, 1.42, 0.75], [ax + 0.3, 1.42, 0.75], [ax + 0.3, cy + R * 0.7, 0.75]], 0.035, STEEL)
  } else {
    g.slab(0.2, 0.7, 0.2, L2, 0.82, 0, 0.74)
    g.box(0.16, 0.14, 0.02, SCR, 0.82, 0.55, 0.845)
    g.box(0.08, 0.04, 0.02, YE, 0.82, 0.57, 0.85)
  }
  return g.build()
}

function buildCnc(big: boolean): THREE.BufferGeometry {
  const g = new Geo()
  const acc = big ? BL : OR
  if (!big) {
    g.slab(1.5, 0.18, 1.3, DK, -0.12, 0, -0.2)
    g.slab(1.54, 1.1, 1.34, L1, -0.12, 0.18, -0.2)
    g.slab(1.56, 0.14, 1.36, acc, -0.12, 1.28, -0.2)
    g.slab(1.0, 0.56, 0.03, GLASS, -0.22, 0.56, 0.475)
    g.slab(0.03, 0.56, 0.03, DK, -0.22, 0.56, 0.485)
    g.slab(1.1, 0.06, 0.04, DK, -0.22, 0.5, 0.48)
    g.slab(0.5, 0.2, 0.03, acc, -0.5, 0.24, 0.475)
    g.slab(0.5, 0.26, 0.5, L2, -0.12, 1.42, -0.5)
    g.cyl(0.05, 0.05, 0.12, YE, 0.5, 1.48, -0.7, 6)
    // control panel on an arm
    tube(g, [[0.6, 1.2, 0.3], [0.78, 1.2, 0.62]], 0.03, DK)
    g.slab(0.06, 0.3, 0.06, DK, 0.78, 0.9, 0.62)
    screen(g, 0.3, 0.42, 0.78, 0.92, 0.7, -0.35, [[0, 0.2, 0.7, 0.35, GR], [-0.2, -0.25, 0.2, 0.12, acc], [0.2, -0.25, 0.2, 0.12, YE]])
  } else {
    g.slab(1.4, 0.2, 2.5, DK, -0.17, 0, -0.1)
    g.slab(1.46, 1.15, 2.56, L1, -0.17, 0.2, -0.1)
    g.box(1.46, 0.4, 0.6, L1, -0.17, 1.3, 0.95, { rx: 0.5 })
    g.slab(1.46, 0.2, 2.1, L1, -0.17, 1.35, -0.33)
    g.slab(1.48, 0.12, 2.58, acc, -0.17, 0.2, -0.1)
    g.slab(1.5, 0.1, 2.12, acc, -0.17, 1.5, -0.33)
    g.slab(0.95, 0.6, 0.03, GLASS, -0.27, 0.55, 1.185)
    g.slab(0.03, 0.6, 0.04, DK, -0.27, 0.55, 1.19)
    g.box(1.0, 0.3, 0.03, GLASS, -0.27, 1.31, 1.02, { rx: -1.07 })
    g.slab(0.03, 0.5, 1.0, GLASS, -0.905, 0.6, 0.3)
    g.slab(0.6, 0.25, 0.7, L2, -0.17, 1.6, -0.8)
    g.cyl(0.05, 0.05, 0.12, YE, 0.3, 1.66, 0.3, 6)
    // chip conveyor on the +x side, rising to a bin
    g.slab(0.3, 0.16, 1.2, DK, 0.72, 0, -0.5)
    g.box(0.26, 0.12, 1.0, STEEL, 0.72, 0.42, 0.42, { rx: -0.62 })
    g.slab(0.36, 0.34, 0.4, acc, 0.72, 0, 1.2)
    g.slab(0.3, 0.03, 0.34, L2, 0.72, 0.34, 1.2)
    // control panel
    g.slab(0.06, 0.9, 0.06, DK, 0.38, 0.2, 1.24)
    screen(g, 0.34, 0.44, 0.38, 1.0, 1.3, -0.2, [[0, 0.2, 0.7, 0.35, GR], [-0.2, -0.25, 0.2, 0.12, acc], [0.2, -0.25, 0.2, 0.12, YE]])
  }
  return g.build()
}

function wallBoard(g: Geo, w: number, h: number, y0: number, color: string, frame = L2): void {
  // free-standing board at the -z edge, face toward +z at z=-0.36
  g.slab(w, h, 0.05, frame, 0, y0, -0.39)
  g.slab(w - 0.08, h - 0.08, 0.02, color, 0, y0 + 0.04, -0.36)
  for (const sx of [-1, 1]) {
    g.slab(0.06, y0 + 0.2, 0.06, DK, sx * (w / 2 - 0.12), 0, -0.4)
    g.slab(0.08, 0.04, 0.3, DK, sx * (w / 2 - 0.12), 0, -0.29)
  }
}

export const MODEL_BUILDERS: Record<string, () => THREE.BufferGeometry> = {
  // ----- design / office -----
  cad: () => {
    const g = new Geo()
    desk(g, 1.7, 0.52, 0, -0.18, WOOD)
    g.slab(0.36, 0.3, 0.44, L1, 0.6, 0.06, -0.18)
    g.slab(0.3, 0.02, 0.02, DK, 0.6, 0.26, 0.045)
    monitor(g, 0.74, 0.42, -0.1, 0.42, -0.32, 0, [[-0.1, 0.05, 0.55, 0.5, BL], [0.33, 0.25, 0.18, 0.12, OR]])
    g.slab(0.36, 0.02, 0.12, DK, -0.1, 0.42, -0.08)
    g.slab(0.06, 0.02, 0.08, L1, 0.2, 0.42, -0.08)
    g.cyl(0.035, 0.03, 0.07, OR, 0.6, 0.455, -0.2, 6)
    g.slab(0.22, 0.02, 0.3, WHITE, -0.62, 0.42, -0.18, { ry: 0.2 })
    chair(g, -0.1, 0.28, BL)
    return g.build()
  },
  cad2: () => {
    const g = new Geo()
    desk(g, 1.8, 0.52, 0, -0.18, L1, 0.42, DK)
    g.slab(1.7, 0.03, 0.03, BL, 0, 0.36, 0.07)
    const r: Rect[] = [[-0.1, 0.05, 0.6, 0.5, BL], [0.3, -0.25, 0.2, 0.15, TE]]
    monitor(g, 0.5, 0.36, -0.22, 0.42, -0.34, 0, r)
    monitor(g, 0.46, 0.36, -0.7, 0.42, -0.24, 0.5, [[0, 0, 0.6, 0.4, PU]])
    monitor(g, 0.46, 0.36, 0.26, 0.42, -0.24, -0.5, [[0, 0.1, 0.6, 0.3, GR], [0, -0.25, 0.6, 0.1, YE]])
    g.slab(0.2, 0.42, 0.42, CF, 0.74, 0.42, -0.2)
    g.slab(0.03, 0.36, 0.02, BL, 0.74, 0.45, 0.012)
    g.slab(0.03, 0.02, 0.36, BL, 0.74, 0.84, -0.2)
    g.slab(0.4, 0.02, 0.12, DK, -0.22, 0.42, -0.06)
    g.slab(0.06, 0.02, 0.08, DK, 0.1, 0.42, -0.06)
    chair(g, -0.22, 0.28, CF)
    return g.build()
  },
  whiteboard: () => {
    const g = new Geo()
    wallBoard(g, 1.7, 0.95, 0.45, WHITE)
    const z = -0.345
    g.box(0.5, 0.03, 0.01, BL, -0.45, 1.2, z, { rz: 0.1 })
    g.box(0.36, 0.03, 0.01, BL, -0.5, 1.08, z)
    g.box(0.4, 0.03, 0.01, RED, 0.35, 1.15, z, { rz: -0.5 })
    g.box(0.4, 0.03, 0.01, RED, 0.35, 1.15, z, { rz: 0.5 })
    g.box(0.6, 0.03, 0.01, GR, -0.3, 0.8, z, { rz: 0.3 })
    g.box(0.3, 0.03, 0.01, GR, 0.1, 0.92, z, { rz: -0.2 })
    g.box(0.3, 0.2, 0.01, YE, 0.5, 0.72, z)
    g.box(0.24, 0.03, 0.01, DK, -0.55, 0.62, z)
    g.slab(1.0, 0.03, 0.08, L2, 0, 0.45, -0.33)
    for (const [x, c] of [[-0.2, RED], [0, BL], [0.2, GR]] as [number, string][]) g.slab(0.12, 0.03, 0.03, c, x, 0.48, -0.32)
    return g.build()
  },
  datadesk: () => {
    const g = new Geo()
    desk(g, 1.8, 0.52, 0, -0.18, L1)
    g.slab(1.7, 0.1, 0.1, DK, 0, 0.42, -0.38)
    for (let i = 0; i < 4; i++) {
      const x = -0.63 + i * 0.42
      screen(g, 0.38, 0.3, x, 0.69, -0.36, 0, i % 2 ? [[0, 0.15, 0.7, 0.1, YE], [-0.1, -0.15, 0.5, 0.1, GR]] : [[0, 0.2, 0.7, 0.1, GR], [0.1, -0.05, 0.5, 0.1, YE], [-0.15, -0.28, 0.4, 0.1, GR]])
    }
    g.slab(0.5, 0.02, 0.14, DK, -0.2, 0.42, -0.08)
    // headset
    g.box(0.16, 0.02, 0.04, DK, 0.5, 0.52, -0.1)
    g.cyl(0.045, 0.045, 0.04, GR, 0.42, 0.47, -0.1, 6, { rz: H })
    g.cyl(0.045, 0.045, 0.04, GR, 0.58, 0.47, -0.1, 6, { rz: H })
    chair(g, -0.2, 0.28, GR)
    return g.build()
  },
  opswall: () => {
    const g = new Geo()
    g.slab(2.84, 1.45, 0.1, DK, 0, 0.2, -0.38)
    for (const x of [-1.2, 0, 1.2]) g.slab(0.1, 0.2, 0.3, DK, x, 0, -0.29)
    const cs = [BL, GR, YE, TE, OR, PU, GR, BL]
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
      const k = r * 4 + i
      screen(g, 0.66, 0.62, -1.02 + i * 0.68, 0.6 + r * 0.68, -0.32, 0,
        k % 3 === 0 ? [[0, 0, 0.7, 0.5, cs[k]]] : k % 3 === 1 ? [[0, 0.2, 0.7, 0.1, cs[k]], [-0.1, -0.05, 0.5, 0.1, YE], [0.1, -0.28, 0.5, 0.1, cs[k]]] : [[-0.2, 0, 0.3, 0.6, cs[k]], [0.2, 0.1, 0.3, 0.4, WHITE]], BLACK)
    }
    // console
    g.slab(2.5, 0.36, 0.26, L2, 0, 0, 0.2)
    g.box(2.6, 0.05, 0.36, DK, 0, 0.4, 0.2, { rx: 0.25 })
    for (let i = 0; i < 5; i++) g.box(0.3, 0.02, 0.16, [BL, GR, YE, OR, TE][i], -1.0 + i * 0.5, 0.435, 0.2, { rx: 0.25 })
    return g.build()
  },
  cfd: () => {
    const g = new Geo()
    g.slab(0.74, 0.06, 0.8, DK, 0, 0, 0)
    g.slab(0.72, 1.4, 0.78, CF, 0, 0.06, 0)
    g.slab(0.76, 0.05, 0.82, L2, 0, 1.46, 0)
    g.slab(0.4, 0.04, 0.4, DK, 0, 1.51, 0)
    for (let r = 0; r < 7; r++) {
      const y = 0.2 + r * 0.17
      g.slab(0.6, 0.11, 0.02, DK, 0, y, 0.39)
      g.slab(0.1, 0.035, 0.01, r % 2 ? BL : GR, -0.2, y + 0.04, 0.4)
      g.slab(0.05, 0.035, 0.01, GR, -0.07, y + 0.04, 0.4)
      g.slab(0.05, 0.035, 0.01, r % 3 ? GR : BL, 0.03, y + 0.04, 0.4)
      g.slab(0.12, 0.035, 0.01, r % 2 ? GR : BL, 0.18, y + 0.04, 0.4)
    }
    g.slab(0.02, 1.3, 0.6, BL, 0.365, 0.1, 0)
    g.slab(0.02, 1.3, 0.6, BL, -0.365, 0.1, 0)
    return g.build()
  },
  aircon: () => {
    const g = new Geo()
    g.slab(0.76, 0.08, 0.56, DK, 0, 0, 0)
    g.slab(0.78, 1.0, 0.58, WHITE, 0, 0.08, 0)
    g.slab(0.8, 0.08, 0.6, BL, 0, 0.78, 0)
    g.slab(0.62, 0.48, 0.02, L2, 0, 0.2, 0.29)
    for (let i = 0; i < 5; i++) g.slab(0.58, 0.035, 0.02, DK, 0, 0.24 + i * 0.09, 0.295)
    g.box(0.66, 0.04, 0.3, L2, 0, 1.12, 0.06, { rx: 0.5 })
    g.slab(0.6, 0.02, 0.36, DK, 0, 1.08, 0)
    g.slab(0.14, 0.08, 0.02, SCR, 0.22, 0.92, 0.29)
    g.slab(0.04, 0.03, 0.01, GR, 0.2, 0.945, 0.3)
    return g.build()
  },
  // ----- model shop / tunnel -----
  printer: () => {
    const g = new Geo()
    g.slab(0.8, 0.3, 0.8, L2, 0, 0, 0)
    g.slab(0.5, 0.2, 0.02, DK, 0, 0.05, 0.4)
    g.slab(0.8, 0.06, 0.8, DK, 0, 0.3, 0)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.slab(0.06, 0.8, 0.06, DK, sx * 0.37, 0.36, sz * 0.37)
    g.slab(0.8, 0.08, 0.8, DK, 0, 1.12, 0)
    g.slab(0.68, 0.76, 0.02, GLASS, 0, 0.36, -0.37)
    g.slab(0.5, 0.03, 0.5, L1, 0, 0.42, 0)
    // part being printed
    g.slab(0.26, 0.14, 0.2, OR, 0, 0.45, 0)
    g.slab(0.14, 0.14, 0.14, OR, 0.03, 0.59, 0)
    g.slab(0.7, 0.04, 0.05, STEEL, 0, 0.9, 0)
    g.slab(0.1, 0.14, 0.1, L1, 0.03, 0.78, 0)
    g.cyl(0.14, 0.14, 0.06, OR, 0, 1.3, -0.15, 8, { rz: H })
    g.slab(0.04, 0.16, 0.04, DK, 0, 1.2, -0.15)
    return g.build()
  },
  modelbench: () => {
    const g = new Geo()
    bench(g, 1.8, 0.8, 0, 0, WOOD, 0.5)
    g.slab(1.8, 0.4, 0.04, L2, 0, 0.5, -0.4)
    g.slab(0.6, 0.03, 0.14, DK, 0.5, 0.74, -0.33)
    g.slab(0.9, 0.04, 0.36, L1, -0.3, 0.5, 0.0)
    miniCar(g, -0.3, 0.54, 0.0, 0.22, OR, CF, H)
    for (const [x, c] of [[0.36, RED], [0.5, BL], [0.64, YE]] as [number, string][]) g.cyl(0.045, 0.045, 0.09, c, x, 0.545, -0.2, 6)
    g.box(0.24, 0.02, 0.04, STEEL, 0.5, 0.51, 0.12, { ry: 0.4 })
    g.box(0.1, 0.03, 0.05, OR, 0.42, 0.515, 0.16, { ry: 0.4 })
    g.box(0.2, 0.02, 0.03, DK, 0.7, 0.51, 0.2, { ry: -0.6 })
    for (const x of [0.35, 0.5, 0.65]) g.slab(0.03, 0.14, 0.02, STEEL, x, 0.77, -0.33)
    return g.build()
  },
  tunnel: () => buildTunnel(false),
  tunnel2: () => buildTunnel(true),
  // ----- composites -----
  layup: () => {
    const g = new Geo()
    bench(g, 1.84, 0.84, 0, 0, L1, 0.5, TE)
    g.slab(1.84, 0.03, 0.84, TE, 0, 0.4, 0)
    g.slab(0.8, 0.015, 0.6, CF, -0.45, 0.5, 0)
    g.slab(0.3, 0.015, 0.2, CF, -0.3, 0.515, 0.1, { ry: 0.5 })
    // wing mould
    g.slab(0.7, 0.1, 0.5, GR, 0.45, 0.5, -0.05)
    g.slab(0.56, 0.05, 0.16, CF, 0.45, 0.6, -0.14)
    g.box(0.56, 0.04, 0.2, CF, 0.45, 0.635, 0.04, { rx: 0.25 })
    g.cyl(0.04, 0.04, 0.24, YE, 0.1, 0.54, 0.3, 6, { rz: H })
    g.cyl(0.06, 0.05, 0.1, WHITE, -0.82, 0.55, 0.3, 6)
    return g.build()
  },
  cutter: () => {
    const g = new Geo()
    g.slab(1.5, 0.44, 0.78, L2, 0.12, 0, 0)
    g.slab(1.56, 0.08, 0.84, L1, 0.12, 0.44, 0)
    g.slab(1.36, 0.015, 0.68, '#4a7a6a', 0.16, 0.52, 0)
    g.slab(0.85, 0.012, 0.56, CF, -0.2, 0.535, 0)
    // roll at the -x end
    for (const sz of [-1, 1]) g.slab(0.06, 0.74, 0.08, DK, -0.82, 0, sz * 0.38)
    g.cyl(0.14, 0.14, 0.66, CF, -0.8, 0.74, 0, 8, { rx: H })
    g.cyl(0.04, 0.04, 0.8, STEEL, -0.8, 0.74, 0, 6, { rx: H })
    g.box(0.3, 0.012, 0.56, CF, -0.68, 0.62, 0, { rz: -0.75 })
    // gantry
    for (const sz of [-1, 1]) g.slab(0.1, 0.22, 0.06, DK, 0.35, 0.52, sz * 0.39)
    g.slab(0.12, 0.08, 0.84, DK, 0.35, 0.72, 0)
    g.slab(0.16, 0.2, 0.14, PU, 0.35, 0.58, 0.1)
    g.slab(0.02, 0.06, 0.02, STEEL, 0.35, 0.54, 0.1)
    // cut pieces + control
    g.slab(0.24, 0.012, 0.18, CF, 0.62, 0.535, -0.15, { ry: 0.3 })
    g.slab(0.2, 0.012, 0.14, CF, 0.66, 0.535, 0.16, { ry: -0.2 })
    g.slab(0.2, 0.16, 0.03, SCR, 0.78, 0.2, 0.4)
    g.slab(0.1, 0.05, 0.01, PU, 0.78, 0.27, 0.416)
    return g.build()
  },
  hepa: () => {
    const g = new Geo()
    g.slab(0.7, 0.08, 0.7, DK, 0, 0, 0)
    g.slab(0.66, 1.3, 0.66, WHITE, 0, 0.08, 0)
    g.slab(0.68, 0.1, 0.68, TE, 0, 0.3, 0)
    g.slab(0.68, 0.1, 0.68, TE, 0, 1.1, 0)
    g.slab(0.5, 0.56, 0.02, L2, 0, 0.47, 0.33)
    for (let i = 0; i < 5; i++) g.slab(0.46, 0.04, 0.02, DK, 0, 0.51 + i * 0.1, 0.335)
    g.cyl(0.26, 0.3, 0.1, L2, 0, 1.43, 0, 8)
    g.cyl(0.2, 0.2, 0.03, DK, 0, 1.49, 0, 8)
    g.slab(0.06, 0.04, 0.01, GR, 0.2, 1.24, 0.335)
    return g.build()
  },
  autoclave: () => buildAutoclave(false),
  autoclave_l: () => buildAutoclave(true),
  // ----- machine shop -----
  cnc: () => buildCnc(false),
  cnc5: () => buildCnc(true),
  trim: () => {
    const g = new Geo()
    bench(g, 1.84, 0.8, 0, 0, WOOD, 0.5)
    g.slab(1.84, 0.1, 0.04, L2, 0, 0.5, -0.4)
    // vise
    g.slab(0.24, 0.06, 0.2, DK, -0.6, 0.5, 0.12)
    g.slab(0.2, 0.14, 0.06, BL, -0.6, 0.56, 0.06)
    g.slab(0.2, 0.14, 0.06, BL, -0.6, 0.56, 0.2)
    g.cyl(0.015, 0.015, 0.24, STEEL, -0.6, 0.6, 0.33, 6, { rz: H })
    g.slab(0.03, 0.03, 0.12, STEEL, -0.6, 0.585, 0.26)
    // extraction arm
    g.slab(0.2, 0.2, 0.2, DK, 0.72, 0.5, -0.28)
    tube(g, [[0.72, 0.7, -0.28], [0.72, 1.3, -0.28], [0.3, 1.38, -0.1], [0.2, 1.05, 0.0]], 0.055, L2, 6)
    g.cyl(0.06, 0.17, 0.16, YE, 0.17, 0.96, 0.02, 8, { rz: -0.28 })
    // wing part being trimmed
    wingPart(g, 0.15, 0.5, 0.05, 0.7, 0.12)
    g.slab(0.14, 0.06, 0.08, OR, 0.6, 0.5, 0.26, { ry: 0.5 })
    return g.build()
  },
  extractor: () => {
    const g = new Geo()
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.slab(0.05, 1.0, 0.05, DK, sx * 0.3 - 0.06, 0, sz * 0.3)
    g.cyl(0.24, 0.24, 0.44, GR, -0.06, 0.24, 0, 8)
    g.cyl(0.25, 0.25, 0.04, DK, -0.06, 0.4, 0, 8)
    g.cyl(0.02, 0.02, 0.02, DK, -0.06, 0.01, 0, 4)
    g.cyl(0.3, 0.09, 0.42, L1, -0.06, 0.7, 0, 8)
    g.cyl(0.3, 0.3, 0.3, L1, -0.06, 1.06, 0, 8)
    g.cyl(0.31, 0.31, 0.05, GR, -0.06, 0.93, 0, 8)
    g.cyl(0.14, 0.14, 0.2, DK, -0.06, 1.31, 0, 8)
    tube(g, [[0.2, 1.08, 0], [0.36, 1.08, 0], [0.36, 0.3, 0.2], [0.36, 0.14, 0.36]], 0.07, L2, 6)
    return g.build()
  },
  // ----- powertrain / test -----
  enginebench: () => {
    const g = new Geo()
    // engine stand
    g.slab(0.7, 0.05, 0.08, DK, -0.5, 0, 0.28)
    g.slab(0.7, 0.05, 0.08, DK, -0.5, 0, -0.28)
    g.slab(0.08, 0.05, 0.6, DK, -0.5, 0, 0)
    for (const sz of [-1, 1]) g.slab(0.07, 0.5, 0.07, YE, -0.5, 0.05, sz * 0.28)
    g.slab(0.5, 0.26, 0.42, L2, -0.5, 0.36, 0)
    g.box(0.2, 0.12, 0.4, OR, -0.64, 0.68, 0, { rz: 0.5 })
    g.box(0.2, 0.12, 0.4, OR, -0.36, 0.68, 0, { rz: -0.5 })
    g.slab(0.16, 0.08, 0.3, DK, -0.5, 0.7, 0)
    g.cyl(0.11, 0.11, 0.05, DK, -0.5, 0.48, 0.23, 8, { rx: H })
    for (const sx of [-1, 1]) tube(g, [[-0.5 + sx * 0.25, 0.5, -0.1], [-0.5 + sx * 0.36, 0.42, -0.1], [-0.5 + sx * 0.36, 0.38, -0.36]], 0.035, STEEL, 5)
    // workbench
    bench(g, 0.9, 0.8, 0.46, 0, WOOD, 0.5)
    g.slab(0.34, 0.16, 0.2, RED, 0.62, 0.5, -0.2)
    g.slab(0.2, 0.03, 0.03, DK, 0.62, 0.66, -0.2)
    g.box(0.3, 0.02, 0.04, STEEL, 0.3, 0.51, 0.1, { ry: 0.5 })
    g.cyl(0.05, 0.05, 0.1, BL, 0.2, 0.55, -0.24, 6)
    g.cyl(0.08, 0.08, 0.05, L2, 0.6, 0.525, 0.2, 8)
    return g.build()
  },
  elecbench: () => {
    const g = new Geo()
    bench(g, 1.84, 0.8, 0, 0, L1, 0.5)
    g.slab(1.84, 0.5, 0.04, L2, 0, 0.5, -0.4)
    g.slab(1.84, 0.04, 0.2, PU, 0, 0.96, -0.32)
    for (const [x, c] of [[-0.7, BL], [-0.5, YE], [0.4, GR], [0.65, OR]] as [number, string][]) g.slab(0.14, 0.12, 0.12, c, x, 1.0, -0.32)
    // oscilloscope
    g.slab(0.4, 0.3, 0.24, L2, -0.58, 0.5, -0.22)
    screen(g, 0.24, 0.22, -0.64, 0.65, -0.09, 0, [[0, 0.1, 0.8, 0.1, GR], [0, -0.2, 0.5, 0.1, GR]])
    for (const y of [0.58, 0.68, 0.74]) g.box(0.04, 0.04, 0.02, YE, -0.44, y, -0.095)
    // loom
    const cs = [RED, YE, BL, GR, OR]
    for (let i = 0; i < 5; i++) g.slab(0.7, 0.02, 0.025, cs[i], 0.05 + i * 0.02, 0.5, 0.0 + i * 0.045, { ry: (i - 2) * 0.12 })
    g.slab(0.1, 0.05, 0.3, DK, -0.3, 0.5, 0.09)
    g.slab(0.12, 0.05, 0.12, DK, 0.42, 0.5, 0.1)
    // soldering station
    g.slab(0.2, 0.14, 0.18, PU, 0.68, 0.5, -0.2)
    g.slab(0.1, 0.05, 0.01, SCR, 0.68, 0.56, -0.105)
    g.cyl(0.04, 0.05, 0.03, DK, 0.7, 0.515, 0.16, 6)
    g.box(0.02, 0.2, 0.02, OR, 0.7, 0.6, 0.16, { rz: 0.5 })
    return g.build()
  },
  dyno: () => {
    const g = new Geo()
    g.slab(1.3, 0.18, 2.7, STEEL, -0.2, 0, 0)
    g.slab(1.34, 0.06, 2.74, RED, -0.2, 0.06, 0)
    // engine at -z half
    for (const sx of [-1, 1]) g.slab(0.1, 0.24, 0.6, DK, -0.2 + sx * 0.3, 0.18, -0.55)
    g.slab(0.56, 0.36, 0.8, L2, -0.2, 0.36, -0.55)
    g.box(0.24, 0.14, 0.76, DK, -0.37, 0.78, -0.55, { rz: 0.5 })
    g.box(0.24, 0.14, 0.76, DK, -0.03, 0.78, -0.55, { rz: -0.5 })
    g.slab(0.2, 0.12, 0.6, RED, -0.2, 0.8, -0.55)
    // exhausts rising and bending away
    for (const sx of [-1, 1]) {
      const x = -0.2 + sx * 0.36
      for (const dz of [-0.2, 0.1]) tube(g, [[x - sx * 0.08, 0.6, -0.55 + dz], [x + sx * 0.1, 0.62, -0.55 + dz], [x + sx * 0.12, 1.0, -0.9]], 0.04, '#c9a15a', 5)
      tube(g, [[x + sx * 0.12, 1.0, -0.9], [x + sx * 0.12, 1.45, -1.05], [x + sx * 0.12, 1.5, -1.36]], 0.07, STEEL, 6)
    }
    // shaft + dynamometer drum
    g.cyl(0.05, 0.05, 0.6, DK, -0.2, 0.52, 0.1, 6, { rx: H })
    g.slab(0.4, 0.3, 0.2, YE, -0.2, 0.18, 0.1)
    g.slab(0.9, 0.16, 0.8, DK, -0.2, 0.18, 0.8)
    g.cyl(0.38, 0.38, 0.6, RED, -0.2, 0.62, 0.8, 10, { rx: H })
    g.cyl(0.42, 0.42, 0.06, DK, -0.2, 0.62, 0.52, 10, { rx: H })
    g.cyl(0.42, 0.42, 0.06, DK, -0.2, 0.62, 1.08, 10, { rx: H })
    // control pedestal
    g.slab(0.36, 0.8, 0.3, L2, 0.72, 0, 1.2)
    screen(g, 0.36, 0.3, 0.72, 0.96, 1.22, 0, TRACE)
    // coolant tank
    g.cyl(0.14, 0.14, 0.7, BL, 0.74, 0.35, -1.1, 8)
    tube(g, [[0.74, 0.72, -1.1], [0.74, 0.85, -1.1], [0.1, 0.6, -0.8]], 0.03, BL, 5)
    return g.build()
  },
  rig: () => {
    const g = new Geo()
    g.slab(2.3, 0.03, 2.82, DK, 0, 0, 0)
    for (const sx of [-1, 1]) for (const z of [-1.12, 1.15]) {
      g.slab(0.46, 0.06, 0.46, STEEL, sx * 0.63, 0.03, z)
      g.slab(0.4, 0.035, 0.4, L1, sx * 0.63, 0.085, z)
      g.slab(0.5, 0.03, 0.06, YE, sx * 0.63, 0.03, z + 0.26)
    }
    for (const [x, z] of [[0, -0.6], [-0.2, 0.5], [0.2, 0.5]]) {
      g.cyl(0.07, 0.09, 0.08, STEEL, x, 0.07, z, 8)
      g.cyl(0.03, 0.03, 0.04, RED, x, 0.12, z, 6)
    }
    // yellow safety frame, open at the front
    for (const sx of [-1, 1]) {
      for (const z of [-1.38, 0, 1.38]) g.slab(0.07, 0.75, 0.07, YE, sx * 1.38, 0, z)
      g.slab(0.05, 0.05, 2.76, YE, sx * 1.38, 0.7, 0)
      g.slab(0.04, 0.04, 2.76, YE, sx * 1.38, 0.36, 0)
    }
    g.slab(2.76, 0.05, 0.05, YE, 0, 0.7, -1.38)
    g.slab(2.76, 0.04, 0.04, YE, 0, 0.36, -1.38)
    // hydraulic pack
    g.slab(0.3, 0.5, 0.5, L2, -1.16, 0, -1.06)
    g.slab(0.2, 0.12, 0.02, SCR, -1.16, 0.3, -0.8)
    g.slab(0.1, 0.04, 0.01, YE, -1.16, 0.34, -0.79)
    return g.build()
  },
  // ----- quality -----
  cmm: () => {
    const g = new Geo()
    g.slab(1.5, 0.5, 1.3, L2, 0, 0, -0.1)
    g.slab(1.3, 0.04, 1.1, DK, 0, 0.06, -0.1)
    g.slab(1.6, 0.14, 1.4, '#59636f', 0, 0.5, -0.1)
    // gantry
    for (const sx of [-1, 1]) g.slab(0.14, 0.75, 0.24, L1, sx * 0.68, 0.64, -0.2)
    g.slab(1.56, 0.18, 0.26, L1, 0, 1.3, -0.2)
    g.slab(1.56, 0.04, 0.28, GR, 0, 1.48, -0.2)
    g.slab(0.26, 0.34, 0.32, GR, 0.15, 1.22, -0.2)
    g.slab(0.08, 0.6, 0.08, L1, 0.15, 0.9, -0.2)
    g.slab(0.02, 0.1, 0.02, STEEL, 0.15, 0.8, -0.2)
    g.ball(0.035, RED, 0.15, 0.79, -0.2)
    // part on the table
    g.slab(0.4, 0.12, 0.3, L1, 0.1, 0.64, -0.15)
    g.cyl(0.07, 0.07, 0.1, L1, 0.1, 0.81, -0.15, 8)
    // operator pendant
    g.slab(0.05, 0.8, 0.05, DK, 0.86, 0, 0.8)
    screen(g, 0.3, 0.24, 0.78, 0.9, 0.8, -0.3, [[0, 0.1, 0.6, 0.3, GR]])
    return g.build()
  },
  scanner: () => {
    const g = new Geo()
    const LEAD = '#7d8791'
    g.slab(1.7, 0.1, 1.5, DK, 0, 0, -0.14)
    g.slab(1.66, 1.3, 1.46, LEAD, 0, 0.1, -0.14)
    g.slab(1.7, 0.1, 1.5, PU, 0, 1.4, -0.14)
    // door with small window
    g.slab(0.8, 1.0, 0.04, L2, -0.3, 0.25, 0.6)
    g.slab(0.36, 0.3, 0.02, GLASS, -0.3, 0.75, 0.625)
    g.slab(0.04, 0.3, 0.05, DK, 0.04, 0.6, 0.63)
    // warning stripe
    for (let i = 0; i < 10; i++) g.slab(0.166, 0.1, 0.02, i % 2 ? BLACK : YE, -0.747 + i * 0.166, 0.12, 0.6)
    // control side
    g.slab(0.5, 0.5, 0.03, PU, 0.5, 0.75, 0.6)
    screen(g, 0.4, 0.3, 0.5, 1.0, 0.63, 0, [[-0.1, 0, 0.5, 0.6, WHITE], [0.3, 0.2, 0.2, 0.2, PU]])
    for (const x of [0.38, 0.5, 0.62]) g.box(0.07, 0.05, 0.02, x === 0.38 ? RED : L1, x, 0.8, 0.62)
    g.cyl(0.06, 0.06, 0.1, RED, 0.6, 1.55, 0.3, 6)
    g.slab(0.5, 0.14, 0.6, L2, -0.4, 1.5, -0.4)
    return g.build()
  },
  // ----- race bay -----
  carbay: () => {
    const g = new Geo()
    const X = 0.9, Z = 1.9
    for (const sx of [-1, 1]) g.slab(0.07, 0.02, Z * 2, YE, sx * X, 0, 0)
    for (const sz of [-1, 1]) g.slab(X * 2 + 0.07, 0.02, 0.07, YE, 0, 0, sz * Z)
    for (let i = 0; i < 6; i++) g.box(0.07, 0.016, 0.34, YE, -0.7 + i * 0.28, 0.008, -1.68, { ry: 0.7 })
    g.slab(1.3, 0.012, 2.9, '#5a6470', 0, 0, 0.1)
    // axle stands
    for (const sx of [-1, 1]) for (const z of [-0.45, 0.55]) {
      g.cyl(0.03, 0.1, 0.09, RED, sx * 0.76, 0.045, z, 4)
      g.slab(0.1, 0.02, 0.06, STEEL, sx * 0.76, 0.09, z)
    }
    // trolley jack
    g.slab(0.26, 0.07, 0.5, BL, 0, 0.02, 1.58)
    g.cyl(0.06, 0.06, 0.03, STEEL, 0, 0.1, 1.42, 8)
    g.box(0.03, 0.03, 0.3, DK, 0, 0.09, 1.72, { rx: -0.1 })
    for (const sx of [-1, 1]) g.cyl(0.04, 0.04, 0.03, BLACK, sx * 0.14, 0.04, 1.4, 6, { rz: H })
    return g.build()
  },
  toolchest: () => {
    const g = new Geo()
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(0.05, 0.05, 0.04, BLACK, sx * 0.3, 0.05, sz * 0.2, 6, { rz: H })
    g.slab(0.8, 0.62, 0.56, RED, 0, 0.1, 0)
    g.slab(0.84, 0.04, 0.6, DK, 0, 0.72, 0)
    g.slab(0.72, 0.42, 0.48, RED, 0, 0.76, -0.02)
    g.slab(0.74, 0.04, 0.5, DK, 0, 1.18, -0.02)
    for (let i = 0; i < 4; i++) {
      g.slab(0.72, 0.12, 0.02, '#c22f3b', 0, 0.14 + i * 0.145, 0.28)
      g.slab(0.5, 0.025, 0.02, L1, 0, 0.215 + i * 0.145, 0.295)
    }
    for (let i = 0; i < 3; i++) {
      g.slab(0.64, 0.1, 0.02, '#c22f3b', 0, 0.8 + i * 0.125, 0.22)
      g.slab(0.42, 0.022, 0.02, L1, 0, 0.865 + i * 0.125, 0.235)
    }
    g.slab(0.04, 0.3, 0.04, STEEL, 0.42, 0.45, 0)
    return g.build()
  },
  pitrig: () => {
    const g = new Geo()
    const X = 1.4, Z = 1.9
    for (const sx of [-1, 1]) g.slab(0.07, 0.02, Z * 2, WHITE, sx * X, 0, 0)
    for (const sz of [-1, 1]) g.slab(X * 2 + 0.07, 0.02, 0.07, WHITE, 0, 0, sz * Z)
    // wheel position marks + stop line
    for (const sx of [-1, 1]) for (const z of [-1.12, 1.15]) g.slab(0.4, 0.015, 0.5, YE, sx * 0.63, 0, z)
    g.slab(1.7, 0.015, 0.08, RED, 0, 0, -1.7)
    // gantry
    for (const sx of [-1, 1]) {
      g.slab(0.12, 1.6, 0.12, DK, sx * 1.36, 0, 0)
      g.slab(0.16, 0.05, 0.5, DK, sx * 1.36, 0, 0)
      for (const z of [-0.12, 0.12]) {
        tube(g, [[sx * 1.0, 1.58, z], [sx * 1.02, 1.1, z * 2], [sx * 1.05, 0.8, z * 3]], 0.025, z < 0 ? BL : RED, 5)
        g.slab(0.07, 0.14, 0.2, OR, sx * 1.05, 0.66, z * 3)
      }
    }
    g.slab(2.84, 0.14, 0.2, DK, 0, 1.58, 0)
    g.slab(2.84, 0.04, 0.22, OR, 0, 1.72, 0)
    g.slab(0.2, 0.3, 0.12, BLACK, 0, 1.28, 0)
    g.box(0.1, 0.1, 0.02, GR, 0, 1.5, 0.065)
    g.box(0.1, 0.1, 0.02, RED, 0, 1.36, 0.065)
    // tyre stacks
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) tyre(g, sx * 1.14, 0.106 + i * 0.2, -1.6)
    for (let i = 0; i < 2; i++) tyre(g, -1.14, 0.106 + i * 0.2, 1.6)
    return g.build()
  },
  // ----- stores -----
  matrack: () => {
    const g = new Geo()
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.slab(0.07, 1.5, 0.07, BL, sx * 0.88, 0, sz * 0.38)
    for (const y of [0.1, 0.62, 1.14]) {
      for (const sz of [-1, 1]) g.slab(1.76, 0.07, 0.05, OR, 0, y, sz * 0.38)
      g.slab(1.7, 0.03, 0.76, WOOD, 0, y + 0.07, 0)
    }
    g.slab(0.5, 0.34, 0.5, CARD, -0.55, 0.2, 0)
    g.slab(0.4, 0.26, 0.5, CARD, 0.0, 0.2, 0.05)
    for (const z of [-0.18, 0.12]) g.cyl(0.13, 0.13, 0.56, CF, 0.55, 0.33, z, 8, { rz: H })
    for (const x of [-0.6, -0.3, 0]) g.cyl(0.12, 0.12, 0.66, CF, x, 0.84, 0, 8, { rx: H })
    g.slab(0.5, 0.3, 0.5, CARD, 0.5, 0.72, 0)
    g.slab(0.6, 0.24, 0.5, CARD, -0.4, 1.24, 0)
    g.slab(0.36, 0.3, 0.44, '#e8d3a8', 0.2, 1.24, 0)
    g.cyl(0.12, 0.12, 0.6, CF, 0.62, 1.36, 0, 8, { rx: H })
    return g.build()
  },
  partsrack: () => {
    const g = new Geo()
    for (const sx of [-1, 1]) g.slab(0.05, 1.5, 0.7, L2, sx * 0.9, 0, 0)
    g.slab(1.8, 1.5, 0.03, L2, 0, 0, -0.36)
    for (const y of [0.08, 0.56, 1.04, 1.47]) g.slab(1.8, 0.04, 0.7, L1, 0, y, 0)
    for (const x of [-0.6, -0.1]) { tyre(g, x, 0.22, 0, 0.2, 0.2); tyre(g, x, 0.4, 0, 0.2, 0.16) }
    g.slab(0.5, 0.3, 0.5, BL, 0.5, 0.12, 0)
    wingPart(g, -0.4, 0.6, 0, 0.8)
    wingPart(g, -0.4, 0.76, 0.02, 0.7)
    g.slab(0.4, 0.24, 0.4, OR, 0.5, 0.6, 0)
    g.slab(0.5, 0.06, 0.3, CF, 0.45, 1.08, 0)
    g.slab(0.04, 0.28, 0.3, CF, 0.25, 1.08, 0)
    g.slab(0.04, 0.28, 0.3, CF, 0.65, 1.08, 0)
    g.slab(0.34, 0.2, 0.4, YE, -0.6, 1.08, 0)
    g.cyl(0.05, 0.05, 0.6, STEEL, -0.1, 1.13, 0.1, 6, { rz: H })
    return g.build()
  },
  goodsin: () => {
    const g = new Geo()
    bench(g, 1.3, 0.8, -0.28, 0, WOOD, 0.5)
    g.slab(0.5, 0.3, 0.4, CARD, -0.6, 0.5, -0.1)
    g.slab(0.3, 0.2, 0.3, CARD, -0.55, 0.8, -0.1, { ry: 0.3 })
    g.slab(0.36, 0.2, 0.36, '#e8d3a8', -0.05, 0.5, 0.05)
    g.slab(0.1, 0.03, 0.37, BL, -0.05, 0.68, 0.05)
    g.slab(0.2, 0.14, 0.02, SCR, 0.22, 0.5, -0.28)
    g.slab(0.4, 0.26, 0.4, CARD, -0.4, 0.17, 0)
    // hand truck
    const x = 0.68
    g.slab(0.4, 0.03, 0.26, RED, x, 0.03, 0.14)
    for (const sx of [-1, 1]) {
      g.box(0.04, 1.0, 0.04, RED, x + sx * 0.17, 0.52, -0.08, { rx: -0.2 })
      g.cyl(0.1, 0.1, 0.05, BLACK, x + sx * 0.22, 0.1, -0.02, 8, { rz: H })
    }
    g.box(0.38, 0.04, 0.04, RED, x, 0.6, -0.1)
    g.box(0.38, 0.04, 0.04, RED, x, 1.0, -0.18)
    g.slab(0.3, 0.3, 0.24, CARD, x, 0.06, 0.12)
    return g.build()
  },
  // ----- simulator / gym -----
  sim: () => {
    const g = new Geo()
    g.slab(1.6, 0.08, 2.7, DK, 0, 0, 0)
    g.slab(1.64, 0.03, 2.74, TE, 0, 0.03, 0)
    // tub
    g.slab(0.6, 0.3, 1.5, CF, 0, 0.08, 0.45)
    g.slab(0.4, 0.24, 0.6, CF, 0, 0.08, -0.55)
    g.slab(0.46, 0.04, 0.9, TE, 0, 0.38, -0.3)
    g.slab(0.42, 0.06, 0.7, SCR, 0, 0.36, 0.55)
    g.slab(0.4, 0.3, 0.1, RED, 0, 0.3, 0.95)
    g.slab(0.3, 0.12, 0.08, RED, 0, 0.6, 0.97)
    for (const sx of [-1, 1]) g.slab(0.1, 0.14, 0.9, CF, sx * 0.25, 0.38, 0.6)
    // wheel
    g.box(0.04, 0.04, 0.2, DK, 0, 0.5, 0.2, { rx: 0.3 })
    g.box(0.26, 0.14, 0.04, DK, 0, 0.54, 0.3, { rx: -0.3 })
    g.box(0.1, 0.06, 0.02, GR, 0, 0.55, 0.325, { rx: -0.3 })
    // three wrap-around screens
    const y = 0.86
    g.slab(0.1, 0.5, 0.1, DK, 0, 0.08, -1.2)
    g.slab(1.2, 0.06, 0.2, DK, 0, 0.08, -1.2)
    screen(g, 1.0, 0.66, 0, y, -1.22, 0, [[0, 0.22, 0.9, 0.3, '#6fc3ff'], [0, -0.2, 0.9, 0.3, '#4c5663'], [0, -0.2, 0.08, 0.3, WHITE]], BLACK)
    screen(g, 0.6, 0.66, -0.68, y, -0.98, 0.9, [[0, 0.22, 0.9, 0.3, '#6fc3ff'], [0, -0.2, 0.9, 0.3, GR]], BLACK)
    screen(g, 0.6, 0.66, 0.68, y, -0.98, -0.9, [[0, 0.22, 0.9, 0.3, '#6fc3ff'], [0, -0.2, 0.9, 0.3, GR]], BLACK)
    for (const sx of [-1, 1]) g.slab(0.06, 0.5, 0.06, DK, sx * 0.68, 0.08, -0.98)
    return g.build()
  },
  sim2: () => {
    const g = new Geo()
    g.cyl(1.3, 1.36, 0.08, DK, 0, 0.04, 0, 10)
    g.cyl(1.36, 1.36, 0.03, OR, 0, 0.02, 0, 10)
    // hexapod legs
    const py = 0.66
    for (let i = 0; i < 3; i++) {
      const a = i * PI * 2 / 3 + PI / 6
      const bx = Math.cos(a) * 1.1, bz = Math.sin(a) * 1.1
      for (const s of [-1, 1]) {
        const ta = a + s * PI / 3
        tube(g, [[bx, 0.08, bz], [Math.cos(ta) * 0.6, py, Math.sin(ta) * 0.6]], 0.05, L2, 6)
        tube(g, [[bx, 0.08, bz], [bx + (Math.cos(ta) * 0.6 - bx) * 0.45, 0.08 + (py - 0.08) * 0.45, bz + (Math.sin(ta) * 0.6 - bz) * 0.45]], 0.075, DK, 6)
      }
      g.cyl(0.12, 0.14, 0.1, DK, bx, 0.13, bz, 6)
    }
    g.cyl(0.8, 0.7, 0.1, DK, 0, py + 0.03, 0, 10)
    // pod
    g.cyl(0.95, 0.8, 0.5, WHITE, 0, py + 0.33, 0, 10)
    g.cyl(0.97, 0.97, 0.1, OR, 0, py + 0.52, 0, 10)
    dome(g, 0.95, WHITE, 0, py + 0.57, 0, 0.62, 10)
    // dark entry opening + seat at +z
    g.slab(0.7, 0.62, 0.3, SCR, 0, py + 0.3, 0.72)
    g.slab(0.3, 0.3, 0.1, OR, 0, py + 0.32, 0.86)
    g.slab(0.76, 0.06, 0.34, OR, 0, py + 0.92, 0.72)
    // steps
    g.slab(0.5, 0.2, 0.2, STEEL, 0, 0.08, 1.3)
    g.slab(0.5, 0.42, 0.2, STEEL, 0, 0.08, 1.12)
    return g.build()
  },
  treadmill: () => {
    const g = new Geo()
    g.slab(0.74, 0.14, 1.6, DK, 0, 0, 0.12)
    g.slab(0.54, 0.02, 1.4, BLACK, 0, 0.14, 0.16)
    for (const sx of [-1, 1]) {
      g.slab(0.08, 0.04, 1.6, L2, sx * 0.33, 0.14, 0.12)
      g.box(0.07, 1.05, 0.07, L2, sx * 0.33, 0.62, -0.72, { rx: 0.12 })
      g.box(0.05, 0.05, 0.5, DK, sx * 0.33, 0.95, -0.42)
    }
    g.slab(0.78, 0.12, 0.3, DK, 0, 0.1, -0.76)
    g.box(0.74, 0.3, 0.08, DK, 0, 1.12, -0.7, { rx: -0.5 })
    g.box(0.5, 0.2, 0.02, SCR, 0, 1.13, -0.655, { rx: -0.5 })
    g.box(0.3, 0.06, 0.02, GR, 0, 1.15, -0.645, { rx: -0.5 })
    g.box(0.12, 0.05, 0.02, OR, 0.26, 1.06, -0.6, { rx: -0.5 })
    return g.build()
  },
  weights: () => {
    const g = new Geo()
    // dumbbell rack
    for (const sx of [-1, 1]) g.box(0.06, 0.86, 0.26, DK, -0.5 + sx * 0.38, 0.46, -0.16, { rx: -0.2 })
    for (const [y, z] of [[0.3, -0.1], [0.62, -0.17]]) {
      g.box(0.8, 0.04, 0.2, L2, -0.5, y, z, { rx: 0.3 })
      for (let i = 0; i < 3; i++) {
        const x = -0.76 + i * 0.26, c = [OR, BL, YE][i]
        g.cyl(0.025, 0.025, 0.22, STEEL, x, y + 0.08, z + 0.02, 5, { rx: H })
        g.cyl(0.07, 0.07, 0.06, c, x, y + 0.08, z - 0.08, 6, { rx: H })
        g.cyl(0.07, 0.07, 0.06, c, x, y + 0.08, z + 0.12, 6, { rx: H })
      }
    }
    // barbell on uprights + bench
    for (const sz of [-1, 1]) g.slab(0.05, 0.8, 0.05, DK, 0.2, 0, sz * 0.32)
    g.cyl(0.02, 0.02, 0.86, STEEL, 0.2, 0.8, 0, 6, { rx: H })
    for (const sz of [-1, 1]) { g.cyl(0.14, 0.14, 0.05, BLACK, 0.2, 0.8, sz * 0.4, 8, { rx: H }); g.cyl(0.1, 0.1, 0.03, RED, 0.2, 0.8, sz * 0.35, 8, { rx: H }) }
    g.slab(0.7, 0.07, 0.26, RED, 0.56, 0.3, 0)
    g.slab(0.06, 0.3, 0.2, DK, 0.3, 0, 0)
    g.slab(0.06, 0.3, 0.2, DK, 0.84, 0, 0)
    g.cyl(0.14, 0.14, 0.08, BL, 0.7, 0.04, 0.29, 8)
    return g.build()
  },
  reaction: () => {
    const g = new Geo()
    wallBoard(g, 1.7, 1.15, 0.35, CF, DK)
    const cs = [RED, GR, BL, YE, OR, PU, TE]
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
      const lit = (r * 5 + c * 3) % 4 !== 0
      g.cyl(0.07, 0.07, 0.03, lit ? cs[(r * 2 + c) % 7] : DK, -0.65 + c * 0.26, 0.55 + r * 0.25, -0.345, 6, { rx: H })
    }
    g.slab(0.3, 0.06, 0.02, GR, 0, 1.4, -0.345)
    // foot mat
    g.slab(0.9, 0.02, 0.4, BL, 0, 0, 0.2)
    return g.build()
  },
  // ----- staff -----
  canteen: () => {
    const g = new Geo()
    g.slab(1.2, 0.05, 0.8, WOOD, 0, 0.4, 0)
    g.slab(0.1, 0.4, 0.5, L2, -0.4, 0, 0)
    g.slab(0.1, 0.4, 0.5, L2, 0.4, 0, 0)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      stool(g, sx * 0.32, sz * 0.7, sx * sz > 0 ? OR : TE, 0.28, 0.13)
      g.slab(0.3, 0.02, 0.2, L1, sx * 0.32, 0.45, sz * 0.24)
      g.cyl(0.06, 0.06, 0.02, WHITE, sx * 0.3, 0.47, sz * 0.24, 8)
      g.slab(0.06, 0.03, 0.06, sz > 0 ? GR : RED, sx * 0.3, 0.48, sz * 0.24)
      g.cyl(0.025, 0.025, 0.07, BL, sx * 0.32 + 0.11, 0.505, sz * 0.2, 6)
    }
    g.cyl(0.04, 0.04, 0.12, RED, 0, 0.51, 0, 6)
    return g.build()
  },
  coffee: () => {
    const g = new Geo()
    g.slab(0.8, 0.55, 0.6, WOOD2, 0, 0, -0.08)
    g.slab(0.84, 0.04, 0.64, L1, 0, 0.55, -0.08)
    g.slab(0.34, 0.4, 0.02, WOOD, -0.19, 0.08, 0.225)
    g.slab(0.34, 0.4, 0.02, WOOD, 0.19, 0.08, 0.225)
    // machine
    g.slab(0.46, 0.14, 0.4, DK, -0.12, 0.59, -0.12)
    g.slab(0.46, 0.3, 0.22, DK, -0.12, 0.73, -0.21)
    g.slab(0.48, 0.1, 0.42, RED, -0.12, 1.0, -0.12)
    g.slab(0.3, 0.02, 0.2, STEEL, -0.12, 0.73, 0.0)
    for (const x of [-0.2, -0.04]) g.slab(0.04, 0.1, 0.04, STEEL, x, 0.9, 0.0)
    g.cyl(0.04, 0.035, 0.07, WHITE, -0.2, 0.785, 0.0, 6)
    g.slab(0.1, 0.04, 0.02, GR, 0.0, 1.03, 0.095)
    // cups + jar
    for (const [x, z] of [[0.24, -0.2], [0.3, -0.05], [0.2, 0.05]]) g.cyl(0.045, 0.035, 0.08, WHITE, x, 0.63, z, 6)
    g.cyl(0.06, 0.06, 0.16, WOOD, 0.3, 0.67, -0.28, 6)
    return g.build()
  },
  lockers: () => {
    const g = new Geo()
    g.slab(1.84, 0.06, 0.48, DK, 0, 0, -0.2)
    g.slab(1.84, 1.4, 0.48, L2, 0, 0.06, -0.2)
    for (let i = 0; i < 4; i++) {
      const x = -0.69 + i * 0.46
      g.slab(0.42, 1.3, 0.02, i % 2 ? BL : '#2f6fdb', x, 0.1, 0.04)
      for (const y of [1.2, 1.26, 1.14]) g.slab(0.24, 0.025, 0.01, DK, x, y, 0.055)
      g.slab(0.04, 0.1, 0.02, L1, x + 0.14, 0.72, 0.06)
      g.slab(0.14, 0.08, 0.01, WHITE, x, 0.98, 0.055)
    }
    // changing bench
    g.slab(1.5, 0.05, 0.2, WOOD, 0, 0.27, 0.32)
    for (const sx of [-1, 1]) g.slab(0.06, 0.27, 0.16, DK, sx * 0.6, 0, 0.32)
    return g.build()
  },
  vending: () => {
    const g = new Geo()
    g.slab(0.8, 0.06, 0.66, DK, 0, 0, 0)
    g.slab(0.8, 1.44, 0.66, PU, 0, 0.06, 0)
    g.slab(0.82, 0.14, 0.68, DK, 0, 1.36, 0)
    g.slab(0.5, 0.06, 0.01, WHITE, -0.1, 1.4, 0.345)
    g.slab(0.5, 0.86, 0.02, SCR, -0.11, 0.44, 0.33)
    const cs = [RED, YE, GR, BL, OR, TE]
    for (let r = 0; r < 4; r++) {
      g.slab(0.48, 0.02, 0.02, L2, -0.11, 0.48 + r * 0.2, 0.335)
      for (let c = 0; c < 4; c++) g.slab(0.08, 0.13, 0.02, cs[(r * 3 + c) % 6], -0.28 + c * 0.115, 0.5 + r * 0.2, 0.34)
    }
    g.slab(0.5, 0.16, 0.02, BLACK, -0.11, 0.18, 0.33)
    g.slab(0.16, 0.2, 0.02, L1, 0.27, 0.8, 0.33)
    g.slab(0.1, 0.06, 0.01, GR, 0.27, 0.92, 0.345)
    g.slab(0.1, 0.03, 0.01, BLACK, 0.27, 0.68, 0.345)
    return g.build()
  },
  toilet: () => {
    const g = new Geo()
    g.slab(0.86, 0.02, 0.86, '#cfe0e6', 0, 0, 0)
    g.slab(0.88, 0.9, 0.05, L1, 0, 0.04, -0.415)
    for (const sx of [-1, 1]) {
      g.slab(0.05, 0.62, 0.86, L1, sx * 0.415, 0.04, -0.01)
      g.slab(0.06, 0.72, 0.06, TE, sx * 0.41, 0, 0.4)
    }
    g.slab(0.88, 0.05, 0.05, TE, 0, 0.94, -0.415)
    // toilet
    g.slab(0.32, 0.36, 0.14, WHITE, 0, 0.3, -0.3)
    g.slab(0.34, 0.03, 0.16, L2, 0, 0.66, -0.3)
    g.cyl(0.15, 0.1, 0.28, WHITE, 0, 0.14, -0.06, 8)
    g.cyl(0.17, 0.17, 0.04, WHITE, 0, 0.3, -0.06, 8)
    g.cyl(0.1, 0.1, 0.01, '#8fd3e8', 0, 0.325, -0.06, 8)
    g.slab(0.06, 0.03, 0.03, STEEL, 0.1, 0.56, -0.22)
    // paper roll
    g.cyl(0.05, 0.05, 0.08, WHITE, 0.36, 0.5, 0.05, 6, { rx: H })
    return g.build()
  },
  sink: () => {
    const g = new Geo()
    g.slab(0.86, 1.5, 0.06, L1, 0, 0, -0.41)
    g.slab(0.5, 0.56, 0.02, GLASS, 0, 0.85, -0.37)
    g.slab(0.56, 0.03, 0.04, TE, 0, 1.41, -0.365)
    g.slab(0.56, 0.03, 0.04, TE, 0, 0.82, -0.365)
    g.slab(0.14, 0.2, 0.01, WHITE, -0.1, 1.05, -0.355, { rz: 0.5 })
    // basin on cabinet
    g.slab(0.6, 0.5, 0.4, TE, 0, 0, -0.18)
    g.slab(0.7, 0.12, 0.5, WHITE, 0, 0.5, -0.14)
    g.slab(0.46, 0.02, 0.3, '#8fd3e8', 0, 0.61, -0.1)
    g.slab(0.04, 0.14, 0.04, STEEL, 0, 0.62, -0.32)
    g.slab(0.04, 0.03, 0.14, STEEL, 0, 0.74, -0.27)
    g.cyl(0.035, 0.035, 0.1, OR, 0.26, 0.67, -0.3, 6)
    return g.build()
  },
  // ----- public -----
  recdesk: () => {
    const g = new Geo()
    // high public counter at -z, wings wrapping toward +z
    g.slab(1.2, 0.62, 0.14, WHITE, 0, 0, -0.34)
    g.slab(1.26, 0.04, 0.2, WOOD, 0, 0.62, -0.33)
    g.slab(1.2, 0.04, 0.34, WOOD, 0, 0.42, -0.1)
    for (const sx of [-1, 1]) {
      g.box(0.46, 0.62, 0.14, WHITE, sx * 0.68, 0.31, -0.19, { ry: -sx * 0.75 })
      g.box(0.5, 0.04, 0.2, WOOD, sx * 0.68, 0.64, -0.19, { ry: -sx * 0.75 })
      g.box(0.4, 0.04, 0.26, WOOD, sx * 0.62, 0.44, -0.04, { ry: -sx * 0.75 })
    }
    g.slab(1.2, 0.08, 0.02, TE, 0, 0.08, -0.415)
    // logo block on the public face
    g.slab(0.5, 0.3, 0.02, OR, 0, 0.24, -0.42)
    g.box(0.2, 0.05, 0.01, WHITE, -0.05, 0.42, -0.432, { rz: 0.6 })
    g.box(0.2, 0.05, 0.01, WHITE, 0.07, 0.42, -0.432, { rz: -0.6 })
    monitor(g, 0.34, 0.24, -0.25, 0.46, -0.16, 0)
    g.slab(0.24, 0.02, 0.1, DK, -0.25, 0.46, 0.0)
    g.cyl(0.05, 0.04, 0.1, TE, 0.35, 0.51, -0.1, 6)
    g.ball(0.07, LEAF, 0.35, 0.6, -0.1)
    chair(g, 0.0, 0.29, TE)
    return g.build()
  },
  sofa: () => {
    const g = new Geo()
    const c = TE, c2 = '#27a99d'
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.slab(0.06, 0.06, 0.06, DK, sx * 0.8, 0, sz * 0.32)
    g.slab(1.84, 0.2, 0.8, c2, 0, 0.06, 0)
    g.slab(1.84, 0.5, 0.2, c2, 0, 0.26, -0.3)
    for (const sx of [-1, 1]) {
      g.slab(0.2, 0.26, 0.8, c2, sx * 0.82, 0.26, 0)
      g.slab(0.7, 0.1, 0.56, c, sx * 0.36, 0.26, 0.1)
      g.slab(0.7, 0.3, 0.1, c, sx * 0.36, 0.36, -0.17)
    }
    g.box(0.24, 0.24, 0.08, YE, -0.55, 0.5, -0.06, { rx: -0.3, ry: 0.3 })
    return g.build()
  },
  showcar: () => {
    const g = new Geo()
    g.slab(1.64, 0.06, 3.62, DK, 0, 0, 0)
    g.slab(1.6, 0.04, 3.58, L1, 0, 0.06, 0)
    g.slab(1.66, 0.02, 3.64, OR, 0, 0.03, 0)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.cyl(0.06, 0.07, 0.03, GOLD, sx * 0.86, 0.015, sz * 1.86, 8)
        g.cyl(0.02, 0.02, 0.42, GOLD, sx * 0.86, 0.22, sz * 1.86, 6)
        g.ball(0.04, GOLD, sx * 0.86, 0.45, sz * 1.86)
      }
      tube(g, [[sx * 0.86, 0.4, -1.86], [sx * 0.86, 0.3, -0.9], [sx * 0.86, 0.3, 0.9], [sx * 0.86, 0.4, 1.86]], 0.016, RED, 4)
    }
    return g.build()
  },
  trophycab: () => {
    const g = new Geo()
    g.slab(1.8, 0.3, 0.6, WOOD2, 0, 0, -0.1)
    g.slab(1.8, 1.2, 0.04, '#2a3340', 0, 0.3, -0.38)
    g.slab(1.8, 0.06, 0.6, WOOD2, 0, 1.48, -0.1)
    for (const sx of [-1, 1]) g.slab(0.03, 1.18, 0.56, GLASS, sx * 0.88, 0.3, -0.1)
    for (const x of [-0.885, 0, 0.885]) g.slab(0.04, 1.18, 0.04, WOOD2, x, 0.3, 0.18)
    g.slab(1.74, 0.025, 0.5, GLASS, 0, 0.88, -0.1)
    g.slab(1.7, 0.04, 0.02, GOLD, 0, 0.12, 0.2)
    cup(g, -0.5, 0.3, -0.1, 1.9)
    cup(g, 0.2, 0.3, -0.1, 1.3)
    cup(g, 0.6, 0.3, -0.12, 1.5, L1)
    cup(g, -0.6, 0.905, -0.1, 1.3)
    cup(g, 0.45, 0.905, -0.1, 2.0)
    g.slab(0.3, 0.04, 0.2, DK, -0.1, 0.905, -0.1)
    g.cyl(0.12, 0.12, 0.03, GOLD, -0.1, 1.08, -0.1, 8, { rx: H })
    return g.build()
  },
  fame: () => {
    const g = new Geo()
    wallBoard(g, 1.76, 1.15, 0.35, '#243a5e', GOLD)
    const z = -0.345
    const frames: [number, number, number, number, string][] = [[-0.6, 1.15, 0.3, 0.36, OR], [-0.6, 0.68, 0.3, 0.3, BL], [0.6, 1.15, 0.3, 0.36, TE], [0.6, 0.68, 0.3, 0.3, RED], [0, 0.62, 0.4, 0.22, YE]]
    for (const [x, y, w, h, c] of frames) {
      g.box(w, h, 0.02, GOLD, x, y, z)
      g.box(w - 0.07, h - 0.07, 0.02, '#f3ead8', x, y, z + 0.006)
      g.box(w * 0.34, h * 0.36, 0.02, c, x, y - h * 0.08, z + 0.012)
    }
    // laurel wreath around a star
    for (let i = 0; i < 9; i++) {
      const a = -0.35 + i * (PI + 0.7) / 8 + PI
      g.box(0.14, 0.06, 0.02, LEAF3, Math.cos(a) * 0.22, 1.14 + Math.sin(a) * 0.22, z, { rz: a + H + 0.5 })
    }
    g.cyl(0.09, 0.09, 0.03, GOLD, 0, 1.14, z, 5, { rx: H })
    return g.build()
  },
  till: () => {
    const g = new Geo()
    g.slab(1.84, 0.56, 0.5, WHITE, 0, 0, -0.16)
    g.slab(1.88, 0.05, 0.56, WOOD, 0, 0.56, -0.16)
    g.slab(1.84, 0.12, 0.02, OR, 0, 0.3, -0.42)
    g.slab(1.84, 0.1, 0.02, DK, 0, 0, 0.09)
    // till
    g.slab(0.4, 0.1, 0.34, DK, -0.4, 0.61, -0.16)
    g.box(0.36, 0.1, 0.24, L2, -0.4, 0.75, -0.13, { rx: 0.4 })
    screen(g, 0.3, 0.22, -0.4, 0.9, -0.26, 0, [[0, 0.1, 0.6, 0.3, GR]])
    g.slab(0.1, 0.03, 0.16, BLACK, -0.02, 0.61, -0.1, { ry: 0.2 })
    // bag + stack of shirts
    g.slab(0.26, 0.3, 0.14, OR, 0.6, 0.61, -0.2)
    g.slab(0.14, 0.06, 0.02, WHITE, 0.6, 0.91, -0.2)
    for (let i = 0; i < 3; i++) g.slab(0.26, 0.04, 0.22, [BL, WHITE, RED][i], 0.24, 0.61 + i * 0.04, -0.16)
    stool(g, -0.4, 0.3, DK, 0.34, 0.12)
    return g.build()
  },
  merchrack: () => {
    const g = new Geo()
    g.cyl(0.24, 0.28, 0.04, DK, 0, 0.02, 0, 8)
    g.cyl(0.03, 0.03, 1.3, STEEL, 0, 0.67, 0, 6)
    g.cyl(0.3, 0.3, 0.03, STEEL, 0, 1.08, 0, 10)
    const cs = [OR, BL, WHITE, RED, TE, YE, CF, PU]
    for (let i = 0; i < 8; i++) {
      const a = i * PI / 4
      const s = new Geo()
      s.box(0.05, 0.42, 0.2, cs[i], 0, 0, 0)
      s.box(0.05, 0.12, 0.3, cs[i], 0, 0.14, 0)
      g.merge(s, Math.cos(a) * 0.27, 0.82, -Math.sin(a) * 0.27, { ry: a + H })
    }
    g.cyl(0.2, 0.2, 0.03, L1, 0, 1.3, 0, 8)
    dome(g, 0.1, OR, -0.06, 1.315, 0, 0.8, 6)
    g.slab(0.12, 0.015, 0.1, OR, -0.06, 1.315, 0.12)
    dome(g, 0.1, BL, 0.08, 1.315, -0.08, 0.8, 6)
    return g.build()
  },
  merchshelf: () => {
    const g = new Geo()
    for (const sx of [-1, 1]) g.slab(0.05, 1.5, 0.5, WHITE, sx * 0.9, 0, -0.16)
    g.slab(1.8, 1.5, 0.03, L1, 0, 0, -0.4)
    g.slab(1.84, 0.1, 0.52, OR, 0, 1.44, -0.16)
    for (const y of [0.1, 0.52, 0.94]) g.slab(1.8, 0.04, 0.5, WHITE, 0, y, -0.16)
    const cs: [string, string][] = [[OR, CF], [BL, WHITE], [RED, YE], [TE, CF]]
    for (let i = 0; i < 4; i++) miniCar(g, -0.63 + i * 0.42, 0.98, -0.14, 0.1, cs[i][0], cs[i][1], H)
    const mc = [WHITE, OR, BL, YE, TE, RED]
    for (let i = 0; i < 6; i++) {
      g.cyl(0.055, 0.05, 0.12, mc[i], -0.7 + i * 0.28, 0.62, -0.14, 6)
      g.slab(0.03, 0.07, 0.03, mc[i], -0.63 + i * 0.28, 0.585, -0.14)
    }
    for (let i = 0; i < 3; i++) {
      g.slab(0.36, 0.2, 0.3, [BL, OR, CF][i], -0.6 + i * 0.6, 0.14, -0.14)
      g.slab(0.2, 0.1, 0.01, WHITE, -0.6 + i * 0.6, 0.19, 0.015)
    }
    return g.build()
  },
  bar: () => {
    const g = new Geo()
    g.slab(2.8, 0.62, 0.36, WOOD2, 0, 0, -0.22)
    g.slab(2.84, 0.05, 0.46, WOOD, 0, 0.62, -0.2)
    g.slab(2.8, 0.1, 0.02, TE, 0, 0.4, -0.03)
    g.slab(2.8, 0.06, 0.04, DK, 0, 0, -0.03)
    // espresso machine
    g.slab(0.6, 0.12, 0.3, L1, -0.95, 0.67, -0.24)
    g.slab(0.6, 0.2, 0.14, L1, -0.95, 0.79, -0.32)
    g.slab(0.62, 0.1, 0.32, TE, -0.95, 0.99, -0.24)
    for (const x of [-1.1, -0.8]) { g.slab(0.05, 0.1, 0.05, DK, x, 0.89, -0.16); g.cyl(0.04, 0.03, 0.06, WHITE, x, 0.82, -0.16, 6) }
    for (const x of [-1.1, -0.95, -0.8]) g.cyl(0.04, 0.03, 0.06, WHITE, x, 1.12, -0.26, 6)
    // cake dome + cups + menu
    g.cyl(0.14, 0.14, 0.03, WHITE, 0.1, 0.685, -0.22, 8)
    g.cyl(0.1, 0.1, 0.07, '#f2a7b8', 0.1, 0.73, -0.22, 8)
    dome(g, 0.13, GLASS, 0.1, 0.7, -0.22, 1, 8)
    for (const x of [0.5, 0.64]) g.cyl(0.04, 0.03, 0.07, WHITE, x, 0.705, -0.14, 6)
    g.box(0.2, 0.26, 0.02, SCR, 1.1, 0.8, -0.28, { rx: -0.2 })
    g.box(0.12, 0.03, 0.01, YE, 1.1, 0.86, -0.262, { rx: -0.2 })
    g.box(0.12, 0.03, 0.01, WHITE, 1.1, 0.79, -0.248, { rx: -0.2 })
    for (const x of [-1.05, -0.35, 0.35, 1.05]) stool(g, x, 0.27, TE, 0.4, 0.13)
    return g.build()
  },
  loungeset: () => {
    const g = new Geo()
    g.cyl(0.9, 0.9, 0.015, '#e9dcc6', 0, 0.008, 0, 10)
    armchair(g, -0.6, 0.05, H, BL)
    armchair(g, 0.6, 0.05, -H, BL)
    g.cyl(0.26, 0.26, 0.04, WOOD, 0, 0.3, 0.05, 10)
    g.cyl(0.04, 0.04, 0.28, DK, 0, 0.14, 0.05, 6)
    g.cyl(0.16, 0.16, 0.02, DK, 0, 0.025, 0.05, 8)
    g.slab(0.16, 0.015, 0.2, WHITE, -0.06, 0.32, 0.08, { ry: 0.4 })
    g.cyl(0.035, 0.03, 0.06, OR, 0.1, 0.35, 0.0, 6)
    // floor lamp at the back
    g.cyl(0.1, 0.12, 0.03, DK, 0, 0.03, -0.75, 8)
    g.cyl(0.015, 0.015, 1.1, DK, 0, 0.58, -0.75, 5)
    g.cyl(0.1, 0.16, 0.2, YE, 0, 1.2, -0.75, 8)
    return g.build()
  },
  bistro: () => {
    const g = new Geo()
    g.cyl(0.18, 0.2, 0.03, DK, 0, 0.015, 0, 8)
    g.cyl(0.03, 0.03, 0.44, DK, 0, 0.24, 0, 6)
    g.cyl(0.24, 0.24, 0.04, WHITE, 0, 0.47, 0, 10)
    stool(g, -0.33, 0.12, OR, 0.3, 0.1)
    stool(g, 0.33, -0.12, OR, 0.3, 0.1)
    g.cyl(0.035, 0.03, 0.06, WHITE, -0.08, 0.52, 0.06, 6)
    g.cyl(0.035, 0.03, 0.06, WHITE, 0.1, 0.52, -0.04, 6)
    return g.build()
  },
  commdesk: () => {
    const g = new Geo()
    g.slab(1.8, 0.06, 0.56, WOOD2, 0, 0.38, -0.16)
    g.slab(0.4, 0.38, 0.5, '#6e4528', -0.66, 0, -0.16)
    g.slab(0.4, 0.38, 0.5, '#6e4528', 0.66, 0, -0.16)
    g.slab(1.0, 0.3, 0.03, '#6e4528', 0, 0.08, -0.4)
    for (const y of [0.1, 0.24]) g.slab(0.2, 0.03, 0.02, GOLD, 0.66, y, 0.095)
    // laptop
    g.slab(0.34, 0.02, 0.22, L2, 0, 0.44, -0.1)
    g.box(0.34, 0.22, 0.02, L2, 0, 0.56, -0.24, { rx: -0.25 })
    g.box(0.3, 0.18, 0.01, SCR, 0, 0.56, -0.228, { rx: -0.25 })
    g.box(0.16, 0.06, 0.01, BL, -0.03, 0.58, -0.225, { rx: -0.25 })
    // phone
    g.slab(0.16, 0.04, 0.14, DK, 0.5, 0.44, -0.12)
    g.slab(0.05, 0.03, 0.16, BLACK, 0.45, 0.48, -0.12)
    // lamp + papers
    g.cyl(0.06, 0.07, 0.02, GOLD, -0.62, 0.45, -0.3, 6)
    tube(g, [[-0.62, 0.45, -0.3], [-0.62, 0.72, -0.3], [-0.5, 0.74, -0.24]], 0.014, GOLD, 4)
    g.cyl(0.04, 0.08, 0.08, GR, -0.47, 0.72, -0.22, 6)
    g.slab(0.2, 0.02, 0.26, WHITE, -0.38, 0.44, -0.06, { ry: -0.2 })
    // leather chair
    chair(g, 0, 0.29, CF)
    return g.build()
  },
  meeting: () => {
    const g = new Geo()
    const cx = 0.2
    g.slab(1.9, 0.05, 0.72, WOOD2, cx, 0.39, 0)
    g.slab(1.7, 0.02, 0.1, WOOD, cx, 0.44, 0)
    for (const sx of [-1, 1]) g.slab(0.2, 0.39, 0.4, DK, cx + sx * 0.6, 0, 0)
    for (let i = 0; i < 3; i++) {
      const x = cx - 0.62 + i * 0.62
      chair(g, x, 0.64, i === 1 ? OR : CF)
      chair(g, x, -0.64, CF, PI)
      g.slab(0.16, 0.012, 0.22, WHITE, x, 0.44, 0.2)
      g.slab(0.16, 0.012, 0.22, WHITE, x, 0.44, -0.2)
    }
    g.cyl(0.07, 0.09, 0.03, DK, cx, 0.475, 0, 6)
    // screen on a stand at the -x end, facing +x
    g.slab(0.3, 0.04, 0.6, DK, -1.26, 0, 0)
    g.slab(0.06, 0.7, 0.08, DK, -1.3, 0.04, 0)
    screen(g, 1.1, 0.66, -1.26, 1.0, 0, H, [[-0.15, 0.1, 0.5, 0.5, BL], [0.28, 0.2, 0.2, 0.3, OR], [0.28, -0.2, 0.2, 0.2, GR]], BLACK)
    return g.build()
  },
  // ----- anywhere / outdoor -----
  plant: () => {
    const g = new Geo()
    g.cyl(0.2, 0.14, 0.3, WHITE, 0, 0.15, 0, 8)
    g.cyl(0.21, 0.21, 0.04, L1, 0, 0.3, 0, 8)
    g.cyl(0.17, 0.17, 0.02, '#5a4130', 0, 0.325, 0, 8)
    g.cyl(0.02, 0.03, 0.3, TRUNK, 0, 0.45, 0, 5)
    for (let i = 0; i < 5; i++) {
      const a = i * PI * 2 / 5
      g.cone(0.11, 0.42, i % 2 ? LEAF : LEAF2, Math.cos(a) * 0.17, 0.62, Math.sin(a) * 0.17, 4, { rz: -Math.cos(a) * 0.75, rx: Math.sin(a) * 0.75 })
    }
    g.cone(0.12, 0.5, LEAF3, 0, 0.78, 0, 4)
    return g.build()
  },
  cooler: () => {
    const g = new Geo()
    g.slab(0.4, 0.8, 0.4, WHITE, 0, 0, 0)
    g.slab(0.42, 0.06, 0.42, L2, 0, 0, 0)
    g.slab(0.3, 0.2, 0.06, L1, 0, 0.5, 0.2)
    g.slab(0.3, 0.02, 0.1, L2, 0, 0.48, 0.22)
    g.slab(0.05, 0.04, 0.03, BL, -0.07, 0.64, 0.235)
    g.slab(0.05, 0.04, 0.03, RED, 0.07, 0.64, 0.235)
    g.cyl(0.08, 0.14, 0.08, '#6db6f2', 0, 0.84, 0, 8)
    g.cyl(0.16, 0.16, 0.34, '#8fd3ff', 0, 1.05, 0, 8)
    g.cyl(0.13, 0.16, 0.04, '#6db6f2', 0, 1.24, 0, 8)
    g.cyl(0.035, 0.035, 0.16, WHITE, 0.24, 0.52, 0.0, 6)
    return g.build()
  },
  sign: () => {
    const g = new Geo()
    g.slab(1.7, 0.12, 0.5, L2, 0, 0, 0)
    g.slab(1.56, 1.3, 0.3, DK, 0, 0.12, 0)
    g.slab(1.6, 0.06, 0.34, OR, 0, 1.42, 0)
    for (const z of [0.155, -0.155]) {
      const s = z > 0 ? 1 : -1
      // chevron
      g.box(0.5, 0.13, 0.02, OR, -0.52 * s, 1.0, z, { rz: 0.9 * s })
      g.box(0.5, 0.13, 0.02, OR, -0.27 * s, 1.0, z, { rz: -0.9 * s })
      g.box(0.56, 0.12, 0.02, WHITE, 0.36 * s, 1.06, z)
      g.box(0.4, 0.07, 0.02, L2, 0.28 * s, 0.86, z)
      g.box(1.3, 0.04, 0.02, OR, 0, 0.42, z)
    }
    return g.build()
  },
  flag: () => {
    const g = new Geo()
    g.cyl(0.16, 0.2, 0.08, L2, 0, 0.04, 0, 8)
    g.cyl(0.025, 0.035, 2.4, L1, 0, 1.28, 0, 6)
    g.ball(0.05, GOLD, 0, 2.5, 0)
    g.box(0.2, 0.34, 0.02, OR, 0.12, 2.24, 0.0, { ry: 0.25 })
    g.box(0.2, 0.34, 0.02, OR, 0.3, 2.22, -0.02, { ry: -0.25 })
    g.box(0.2, 0.1, 0.025, WHITE, 0.12, 2.24, 0.0, { ry: 0.25 })
    g.box(0.2, 0.1, 0.025, WHITE, 0.3, 2.22, -0.02, { ry: -0.25 })
    return g.build()
  },
  tree: () => {
    const g = new Geo()
    g.cyl(0.09, 0.14, 0.9, TRUNK, 0, 0.45, 0, 6)
    g.ball(0.62, LEAF, 0, 1.45, 0, 1)
    g.ball(0.42, LEAF3, 0.3, 1.75, 0.2, 0)
    g.ball(0.4, LEAF2, -0.34, 1.3, -0.2, 0)
    g.ball(0.34, LEAF3, -0.1, 1.2, 0.42, 0)
    return g.build()
  },
  pine: () => {
    const g = new Geo()
    g.cyl(0.07, 0.11, 0.5, TRUNK, 0, 0.25, 0, 6)
    g.cone(0.6, 0.9, LEAF2, 0, 0.8, 0, 7)
    g.cone(0.47, 0.8, '#2a8a52', 0, 1.35, 0, 7)
    g.cone(0.32, 0.75, LEAF2, 0, 1.95, 0, 7)
    return g.build()
  },
  bush: () => {
    const g = new Geo()
    g.ball(0.3, LEAF, -0.08, 0.24, 0.02, 0, { sy: 0.85 })
    g.ball(0.24, LEAF3, 0.18, 0.2, 0.12, 0, { sy: 0.85 })
    g.ball(0.22, LEAF2, 0.1, 0.2, -0.18, 0, { sy: 0.85 })
    g.ball(0.035, RED, -0.02, 0.44, 0.2, 0)
    g.ball(0.035, RED, 0.24, 0.34, 0.24, 0)
    return g.build()
  },
  flowerbed: () => {
    const g = new Geo()
    g.slab(1.84, 0.26, 0.84, WOOD, 0, 0, 0)
    g.slab(1.88, 0.05, 0.88, WOOD2, 0, 0.24, 0)
    g.slab(1.7, 0.03, 0.7, '#5a4130', 0, 0.27, 0)
    const cs = [RED, YE, '#ff8fb1', WHITE, OR, PU]
    for (let i = 0; i < 12; i++) {
      const x = -0.72 + (i % 6) * 0.29 + (i < 6 ? 0 : 0.1), z = i < 6 ? -0.16 : 0.18
      g.ball(0.11, i % 2 ? LEAF : LEAF3, x, 0.36, z, 0)
      g.ball(0.07, cs[(i * 5) % 6], x + 0.02, 0.5, z + 0.02, 0)
    }
    return g.build()
  },
  obench: () => {
    const g = new Geo()
    for (const sx of [-1, 1]) {
      g.slab(0.07, 0.3, 0.5, DK, sx * 0.72, 0, 0)
      g.box(0.07, 0.4, 0.07, DK, sx * 0.72, 0.48, -0.24, { rx: -0.15 })
    }
    for (const z of [-0.12, 0.04, 0.2]) g.slab(1.8, 0.04, 0.13, WOOD, 0, 0.3, z)
    for (const y of [0.44, 0.6]) g.box(1.8, 0.12, 0.04, WOOD, 0, y, -0.2 - (y - 0.3) * 0.15, { rx: -0.15 })
    return g.build()
  },
  lathe: () => {
    const g = new Geo()
    g.slab(1.7, 0.42, 0.5, '#4f6b57', 0, 0, -0.1)
    g.slab(1.7, 0.08, 0.3, STEEL, 0, 0.42, -0.1)
    g.slab(0.4, 0.4, 0.44, '#3f5a48', -0.62, 0.5, -0.1)
    g.cyl(0.13, 0.13, 0.12, L2, -0.36, 0.68, -0.1, 10, { rz: H })
    g.cyl(0.05, 0.05, 0.7, L1, 0.05, 0.68, -0.1, 8, { rz: H })
    g.slab(0.2, 0.26, 0.3, '#3f5a48', 0.55, 0.5, -0.1)
    g.slab(0.24, 0.12, 0.34, DK, 0.05, 0.5, 0.0)
    g.cyl(0.07, 0.07, 0.03, RED, 0.05, 0.62, 0.2, 8, { rx: H })
    // welder
    g.slab(0.3, 0.36, 0.26, YE, 0.68, 0, 0.3)
    g.slab(0.2, 0.04, 0.2, DK, 0.68, 0.36, 0.3)
    return g.build()
  },
  testbench: () => {
    const g = new Geo()
    bench(g, 1.84, 0.8, 0, 0, STEEL, 0.5, DK)
    for (const sx of [-1, 1]) g.cyl(0.14, 0.14, 0.5, L2, sx * 0.45, 0.62, 0.05, 10, { rz: H })
    g.slab(0.6, 0.2, 0.34, CF, 0, 0.5, 0.05)
    g.slab(0.3, 0.18, 0.2, OR, -0.05, 0.7, 0.05)
    g.slab(0.5, 0.5, 0.06, DK, 0.6, 0.5, -0.34)
    g.slab(0.42, 0.34, 0.01, SCR, 0.6, 0.62, -0.3)
    g.slab(0.3, 0.03, 0.01, GR, 0.6, 0.78, -0.29)
    g.slab(0.2, 0.03, 0.01, YE, 0.56, 0.7, -0.29)
    return g.build()
  },
  jig: () => {
    const g = new Geo()
    g.slab(1.8, 0.08, 1.8, DK, 0, 0, 0)
    for (const sx of [-1, 1]) g.slab(0.1, 0.1, 1.7, YE, sx * 0.6, 0.08, 0)
    for (const sz of [-1, 1]) g.slab(1.3, 0.1, 0.1, YE, 0, 0.08, sz * 0.6)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.slab(0.1, 0.5, 0.1, STEEL, sx * 0.6, 0.18, sz * 0.6); g.slab(0.18, 0.06, 0.18, RED, sx * 0.6, 0.68, sz * 0.6) }
    g.slab(0.5, 0.04, 0.3, L2, 0, 0.18, 0)
    return g.build()
  },
  shower: () => {
    const g = new Geo()
    g.slab(0.86, 0.06, 0.86, L1, 0, 0, 0)
    g.slab(0.86, 1.5, 0.05, WHITE, 0, 0.06, -0.4)
    g.slab(0.05, 1.5, 0.86, GLASS, -0.4, 0.06, 0)
    g.cyl(0.02, 0.02, 1.3, STEEL, 0.2, 0.7, -0.34, 6)
    g.slab(0.2, 0.04, 0.2, STEEL, 0.2, 1.36, -0.24)
    g.slab(0.06, 0.06, 0.04, BL, 0.2, 0.8, -0.36)
    return g.build()
  },
  cbench: () => {
    const g = new Geo()
    g.slab(1.7, 0.06, 0.4, WOOD, 0, 0.3, 0)
    for (const sx of [-1, 1]) g.slab(0.06, 0.3, 0.36, DK, sx * 0.7, 0, 0)
    g.slab(1.7, 0.04, 0.04, DK, 0, 1.2, -0.3)
    for (const sx of [-1, 1]) g.slab(0.04, 1.2, 0.04, DK, sx * 0.8, 0, -0.3)
    for (const [x, c] of [[-0.5, OR], [0, BL], [0.5, WHITE]] as [number, string][]) g.slab(0.26, 0.4, 0.06, c, x, 0.78, -0.3)
    return g.build()
  },
  traindesk: () => {
    const g = new Geo()
    desk(g, 1.7, 0.6, 0, -0.1, WHITE)
    monitor(g, 0.5, 0.3, -0.3, 0.42, -0.24, 0, [[-0.2, 0.1, 0.4, 0.3, GR], [0.2, -0.15, 0.3, 0.3, YE]])
    g.slab(0.3, 0.03, 0.22, BL, 0.4, 0.42, -0.08, { ry: 0.2 })
    g.slab(0.26, 0.02, 0.2, WHITE, 0.42, 0.45, -0.08, { ry: 0.2 })
    chair(g, 0, 0.3, GR)
    return g.build()
  },
  projector: () => {
    const g = new Geo()
    wallBoard(g, 1.7, 1.0, 0.5, WHITE, DK)
    const z = -0.345
    g.box(0.9, 0.5, 0.01, '#274060', -0.2, 1.05, z)
    g.box(0.5, 0.04, 0.01, YE, -0.3, 1.2, z + 0.006)
    g.box(0.7, 0.03, 0.01, WHITE, -0.25, 1.08, z + 0.006)
    g.box(0.6, 0.03, 0.01, WHITE, -0.3, 0.98, z + 0.006)
    g.box(0.3, 0.3, 0.01, OR, 0.5, 1.0, z)
    return g.build()
  },
  kartstand: () => {
    const g = new Geo()
    g.slab(1.7, 0.03, 1.7, '#3d4652', 0, 0, 0)
    for (const sx of [-1, 1]) { g.slab(0.06, 0.03, 1.5, YE, sx * 0.78, 0.03, 0); g.slab(0.5, 0.26, 0.06, STEEL, sx * 0.3, 0.03, -0.5); g.slab(0.5, 0.26, 0.06, STEEL, sx * 0.3, 0.03, 0.5) }
    g.slab(0.2, 0.22, 0.2, RED, -0.68, 0.03, 0.66)
    return g.build()
  },
  drawdesk: () => {
    const g = new Geo()
    g.slab(0.06, 0.6, 0.5, DK, -0.6, 0, -0.1); g.slab(0.06, 0.6, 0.5, DK, 0.6, 0, -0.1)
    g.box(1.5, 0.05, 0.9, WOOD, 0, 0.78, -0.12, { rx: -0.5 })
    g.box(1.2, 0.01, 0.66, WHITE, 0, 0.81, -0.1, { rx: -0.5 })
    g.box(0.9, 0.012, 0.03, BL, 0, 0.86, -0.02, { rx: -0.5 })
    g.box(0.5, 0.012, 0.03, RED, -0.2, 0.76, -0.2, { rx: -0.5 })
    g.cyl(0.05, 0.05, 0.3, STEEL, 0.6, 1.1, -0.4, 6)
    g.cone(0.14, 0.14, YE, 0.6, 1.3, -0.4, 8)
    stool(g, 0, 0.32, BL, 0.4)
    return g.build()
  },
  workbench: () => {
    const g = new Geo()
    bench(g, 1.84, 0.7, 0, -0.08, WOOD2, 0.5, DK)
    g.slab(1.84, 0.7, 0.04, '#5a4a3a', 0, 0.5, -0.42)
    for (const [x, c] of [[-0.6, RED], [-0.3, STEEL], [0, YE], [0.3, STEEL], [0.6, BL]] as [number, string][]) g.slab(0.06, 0.3, 0.02, c, x, 0.78, -0.39)
    g.slab(0.24, 0.14, 0.2, RED, -0.6, 0.5, 0.05)
    g.cyl(0.11, 0.11, 0.1, BLACK, 0.5, 0.56, 0.0, 10, { rz: H })
    g.slab(0.4, 0.04, 0.2, STEEL, 0.05, 0.5, 0.05, { ry: 0.3 })
    return g.build()
  },
  fabcell: () => {
    const g = new Geo()
    g.slab(1.8, 0.1, 1.8, DK, 0, 0, 0)
    g.slab(1.6, 1.2, 1.0, '#4f6b57', 0, 0.1, -0.35)
    g.slab(1.2, 0.7, 0.03, GLASS, 0, 0.45, 0.16)
    g.slab(0.3, 0.5, 0.3, L2, 0.6, 0.1, 0.5)
    g.slab(0.24, 0.2, 0.02, SCR, 0.6, 0.6, 0.66)
    g.cyl(0.05, 0.05, 0.3, YE, -0.6, 1.45, -0.35, 6)
    g.cyl(0.07, 0.07, 0.08, OR, -0.6, 1.62, -0.35, 8)
    return g.build()
  },
  rock: () => {
    const g = new Geo()
    g.ball(0.3, '#8d939b', -0.04, 0.2, 0, 0, { sy: 0.7, ry: 0.4 })
    g.ball(0.18, '#a3a9b0', 0.2, 0.12, 0.14, 0, { sy: 0.7, ry: 1.2 })
    g.ball(0.12, '#7c838c', -0.2, 0.085, 0.22, 0, { sy: 0.7 })
    return g.build()
  },
}

export const MODEL_SIZE: Record<string, [number, number]> = {
  cad: [2, 1], cad2: [2, 1], whiteboard: [2, 1], datadesk: [2, 1], opswall: [3, 1], cfd: [1, 1], aircon: [1, 1],
  printer: [1, 1], modelbench: [2, 1], tunnel: [3, 6], tunnel2: [4, 8],
  layup: [2, 1], cutter: [2, 1], hepa: [1, 1], autoclave: [2, 2], autoclave_l: [2, 3],
  cnc: [2, 2], cnc5: [2, 3], trim: [2, 1], extractor: [1, 1],
  enginebench: [2, 1], elecbench: [2, 1], dyno: [2, 3], rig: [3, 3],
  cmm: [2, 2], scanner: [2, 2],
  carbay: [2, 4], toolchest: [1, 1], pitrig: [3, 4],
  matrack: [2, 1], partsrack: [2, 1], goodsin: [2, 1],
  sim: [2, 3], sim2: [3, 3], treadmill: [1, 2], weights: [2, 1], reaction: [2, 1],
  canteen: [2, 2], coffee: [1, 1], lockers: [2, 1], vending: [1, 1], toilet: [1, 1], sink: [1, 1],
  recdesk: [2, 1], sofa: [2, 1], showcar: [2, 4], trophycab: [2, 1], fame: [2, 1], till: [2, 1],
  merchrack: [1, 1], merchshelf: [2, 1], bar: [3, 1], loungeset: [2, 2], bistro: [1, 1], commdesk: [2, 1], meeting: [3, 2],
  plant: [1, 1], cooler: [1, 1], sign: [2, 1], flag: [1, 1], tree: [1, 1], pine: [1, 1], bush: [1, 1],
  flowerbed: [2, 1], obench: [2, 1], rock: [1, 1],
  kartstand: [2, 2], drawdesk: [2, 1], workbench: [2, 1], fabcell: [2, 2],
  lathe: [2, 1], testbench: [2, 1], jig: [2, 2], shower: [1, 1], cbench: [2, 1], traindesk: [2, 1], projector: [2, 1],
}

const cache = new Map<string, THREE.BufferGeometry>()
export function getModel(id: string): THREE.BufferGeometry {
  let g = cache.get(id)
  if (g) return g
  try {
    const b = MODEL_BUILDERS[id]
    g = b ? b() : undefined
  } catch {
    g = undefined
  }
  if (!g) g = new Geo().slab(0.6, 0.6, 0.6, '#ff00ff').build()
  cache.set(id, g)
  return g
}
