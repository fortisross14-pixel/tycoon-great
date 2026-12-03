import * as THREE from 'three'

/** Everything in the world is flat-shaded, vertex-coloured geometry drawn with ONE shared
 *  material, so each object is a single draw call. `Geo` collects coloured primitives and
 *  merges them into one BufferGeometry. Units: 1 = one floor tile. y is up. */

export const SHARED_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0.05,
})

export interface Xf { rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3()
const _c = new THREE.Color()

export class Geo {
  private pos: number[] = []
  private col: number[] = []

  /** Add any geometry, tinted `color`, centred at (x,y,z). */
  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, xf: Xf = {}): this {
    const ng = g.index ? g.toNonIndexed() : g
    _e.set(xf.rx ?? 0, xf.ry ?? 0, xf.rz ?? 0)
    _q.setFromEuler(_e)
    _s.set(xf.sx ?? 1, xf.sy ?? 1, xf.sz ?? 1)
    _p.set(x, y, z)
    _m.compose(_p, _q, _s)
    const a = ng.getAttribute('position')
    _c.set(color)
    const v = new THREE.Vector3()
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(_m)
      this.pos.push(v.x, v.y, v.z)
      this.col.push(_c.r, _c.g, _c.b)
    }
    if (ng !== g) ng.dispose()
    g.dispose()
    return this
  }
  /** Box of size w(x) h(y) d(z) centred at (x,y,z). */
  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, xf?: Xf): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, xf)
  }
  /** Box sitting on the plane y = y0 (so y is its BOTTOM, not its centre). */
  slab(w: number, h: number, d: number, color: THREE.ColorRepresentation, x = 0, y0 = 0, z = 0, xf?: Xf): this {
    return this.box(w, h, d, color, x, y0 + h / 2, z, xf)
  }
  /** Upright cylinder (axis y) centred at (x,y,z). Rotate with xf to lay it down. */
  cyl(rTop: number, rBot: number, h: number, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, seg = 8, xf?: Xf): this {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg), color, x, y, z, xf)
  }
  cone(r: number, h: number, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, seg = 6, xf?: Xf): this {
    return this.add(new THREE.ConeGeometry(r, h, seg), color, x, y, z, xf)
  }
  ball(r: number, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, detail = 0, xf?: Xf): this {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, x, y, z, xf)
  }
  /** Merge another Geo in, optionally moved/rotated/scaled. */
  merge(o: Geo, x = 0, y = 0, z = 0, xf: Xf = {}): this {
    _e.set(xf.rx ?? 0, xf.ry ?? 0, xf.rz ?? 0)
    _q.setFromEuler(_e)
    _s.set(xf.sx ?? 1, xf.sy ?? 1, xf.sz ?? 1)
    _p.set(x, y, z)
    const m = new THREE.Matrix4().compose(_p, _q, _s)
    const v = new THREE.Vector3()
    for (let i = 0; i < o.pos.length; i += 3) {
      v.set(o.pos[i], o.pos[i + 1], o.pos[i + 2]).applyMatrix4(m)
      this.pos.push(v.x, v.y, v.z)
    }
    for (const c of o.col) this.col.push(c)
    return this
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}

export function mesh(g: THREE.BufferGeometry): THREE.Mesh {
  const m = new THREE.Mesh(g, SHARED_MAT)
  m.castShadow = true
  m.receiveShadow = true
  return m
}
