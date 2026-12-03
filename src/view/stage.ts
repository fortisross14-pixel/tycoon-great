import * as THREE from 'three'
import { AREA, ITEM, ROLE, ROOM, TIERS, WALL, type RoleId } from '../data'
import { edgeSides, footprint, itemCentre, parseEdge, roomAt } from '../sim/plan'
import { day, hour, type Agent, type State } from '../sim/state'
import { Geo, SHARED_MAT, mesh } from './kit'
import { carGeometry, carryGeometry, getModel, kartGeometry, personParts, truckGeometry, vanGeometry } from './models'

/* ============================================================
   The 3D view. Reads the State; never changes it.
   ============================================================ */

export type Overlay = 'none' | 'noise' | 'dust'
export interface Ghost {
  tiles?: { list: number[]; ok: boolean }
  item?: { def: string; x: number; z: number; rot: number; ok: boolean }
  edge?: { key: string; ok: boolean }
}

const SKIN = ['#f1c9a5', '#e0ac7e', '#c68642', '#8d5524', '#5c3a21', '#f6d7bd']
const HAIR = ['#2b2118', '#5a3825', '#a56b46', '#d9b380', '#1b1b1b', '#7a7a7a', '#b03a2e']
const FAN = ['#3a86ff', '#ff5a36', '#ffd23f', '#3ddc97', '#9b5de5', '#f72585', '#e5e5e5', '#2ec4b6']
const ramp = (v: number, a: number, b: number): THREE.Color => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return new THREE.Color().setHSL(0.36 - 0.36 * t, 0.7, 0.55)
}

export class Stage {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  cam = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400)
  target = new THREE.Vector3(15, 0, 10)
  zoom = 24
  rot = 0
  overlay: Overlay = 'none'
  wallsUp = false
  selItem = 0; selRoom = 0; selAgent = 0
  private s!: State
  private builtV = -1; private builtKey = ''
  private structure: THREE.Mesh | null = null
  private ground = new THREE.Group()
  private itemMeshes = new Map<number, THREE.Mesh>()
  private itemKey = new Map<number, string>()
  private agentObjs = new Map<number, { g: THREE.Group; legL: THREE.Mesh; legR: THREE.Mesh; armL: THREE.Mesh; armR: THREE.Mesh; carry: THREE.Mesh | null; carryKind: string; px: number; pz: number; phase: number }>()
  private carMeshes: THREE.Mesh[] = []
  private showCars = new Map<number, THREE.Mesh>()
  private partMeshes = new Map<number, THREE.Mesh>()
  private truck: THREE.Mesh | null = null
  private sun = new THREE.DirectionalLight(0xfff4e0, 2.3)
  private hemi = new THREE.HemisphereLight(0xdfefff, 0x8a8f7a, 1.25)
  private ghostTiles: THREE.Mesh | null = null
  private ghostItem: THREE.Mesh | null = null
  private ghostEdge: THREE.Mesh
  private selBox: THREE.LineSegments
  private selTiles: THREE.Mesh | null = null; private selTilesKey = ''
  private ghostMatOk = new THREE.MeshBasicMaterial({ color: 0x3ddc97, transparent: true, opacity: 0.45, depthWrite: false })
  private ghostMatBad = new THREE.MeshBasicMaterial({ color: 0xff4d6d, transparent: true, opacity: 0.45, depthWrite: false })
  private ray = new THREE.Raycaster()
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private geoCache = new Map<string, THREE.BufferGeometry>()
  private labels: HTMLElement
  private labelEls = new Map<number, HTMLElement>()

  constructor(public canvas: HTMLCanvasElement, labels: HTMLElement) {
    this.labels = labels
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.scene.background = new THREE.Color('#bfdde8')
    this.scene.add(this.hemi, this.sun, this.sun.target, this.ground)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.0005
    this.sun.shadow.normalBias = 0.03
    this.ghostEdge = new THREE.Mesh(new THREE.BoxGeometry(1, 0.7, 0.2), this.ghostMatOk)
    this.ghostEdge.visible = false
    this.scene.add(this.ghostEdge)
    this.selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xffd23f }))
    this.selBox.visible = false
    this.scene.add(this.selBox)
    this.resize()
  }

  setState(s: State) {
    this.s = s
    this.builtV = -1
    for (const m of this.itemMeshes.values()) this.scene.remove(m)
    this.itemMeshes.clear(); this.itemKey.clear()
    for (const a of this.agentObjs.values()) this.scene.remove(a.g)
    this.agentObjs.clear()
    for (const m of this.carMeshes) this.scene.remove(m)
    this.carMeshes = []; this.carKind = ''
    for (const el of [...this.partEls.values(), ...this.dropEls.values()]) el.remove()
    this.partEls.clear(); this.dropEls.clear(); this.lastFx = s.fxId
    for (const m of this.showCars.values()) this.scene.remove(m)
    this.showCars.clear()
    for (const m of this.partMeshes.values()) this.scene.remove(m)
    this.partMeshes.clear()
    if (this.truck) { this.scene.remove(this.truck); this.truck = null }
    const rs = Object.values(s.rooms)
    if (rs.length) { const n = rs.reduce((t, r) => t + r.tiles, 0); this.target.set(rs.reduce((t, r) => t + r.cx * r.tiles, 0) / n, 0, rs.reduce((t, r) => t + r.cz * r.tiles, 0) / n + 1); this.zoom = 22 }
    else if (s.landRect) { const [x0, z0, x1, z1] = s.landRect; this.target.set((x0 + x1 + 1) / 2, 0, (z0 + z1 + 1) / 2); this.zoom = Math.max(12, (x1 - x0) * 0.85, (x1 - x0) * 1.55 / (window.innerWidth / window.innerHeight)) }
    else { this.target.set(s.w / 2, 0, s.d / 2 - 1); this.zoom = Math.max(18, s.d * 0.9) }
    this.updateCam()
    this.buildGround()
    const c = Math.max(s.w, s.d)
    const sc = this.sun.shadow.camera
    sc.left = -c; sc.right = c; sc.top = c; sc.bottom = -c; sc.near = 1; sc.far = 200
    sc.updateProjectionMatrix()
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight
    this.renderer.setSize(w, h, false)
    this.updateCam()
  }
  updateCam() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight
    const asp = w / h
    this.cam.top = this.zoom / 2; this.cam.bottom = -this.zoom / 2
    this.cam.left = -this.zoom * asp / 2; this.cam.right = this.zoom * asp / 2
    const a = Math.PI / 4 + this.rot * Math.PI / 2
    const el = 0.72
    this.cam.position.set(this.target.x + Math.sin(a) * Math.cos(el) * 120, Math.sin(el) * 120, this.target.z + Math.cos(a) * Math.cos(el) * 120)
    this.cam.lookAt(this.target)
    this.cam.updateProjectionMatrix()
  }
  /** move the view by a number of screen pixels */
  panPx(dx: number, dy: number) {
    const h = this.canvas.clientHeight || 1
    const k = this.zoom / h
    const a = Math.PI / 4 + this.rot * Math.PI / 2
    const rx = Math.cos(a), rz = -Math.sin(a)
    const fx = -Math.sin(a), fz = -Math.cos(a)
    const vy = dy * k / Math.sin(0.72)
    this.target.x += -dx * k * rx + vy * fx
    this.target.z += -dx * k * rz + vy * fz
    if (this.s) { this.target.x = Math.max(-4, Math.min(this.s.w + 4, this.target.x)); this.target.z = Math.max(-4, Math.min(this.s.d + 6, this.target.z)) }
    this.updateCam()
  }
  zoomBy(f: number) { this.zoom = Math.max(7, Math.min(70, this.zoom * f)); this.updateCam() }
  rotate(d: number) { this.rot = (this.rot + d + 4) % 4; this.updateCam() }
  focus(x: number, z: number) { this.target.set(x, 0, z); this.updateCam() }

  /** ground point under a screen position, in tile units */
  pick(clientX: number, clientY: number): { x: number; z: number } | null {
    const r = this.canvas.getBoundingClientRect()
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(ndc, this.cam)
    const p = new THREE.Vector3()
    return this.ray.ray.intersectPlane(this.plane, p) ? { x: p.x, z: p.z } : null
  }
  agentNear(x: number, z: number): Agent | null {
    let best: Agent | null = null, bd = 0.7
    for (const a of this.s.agents) { if (!a.onsite) continue; const d = Math.hypot(a.x - x, a.z - z + 0.3); if (d < bd) { bd = d; best = a } }
    return best
  }

  private cached(key: string, make: () => THREE.BufferGeometry) {
    let g = this.geoCache.get(key)
    if (!g) { g = make(); this.geoCache.set(key, g) }
    return g
  }

  /* ---- floating things: work bubbles, finished parts, drop targets ---- */
  dropCars: number[] = []          // cars a dragged part may be dropped on
  private lastFx = 0
  private partEls = new Map<number, HTMLElement>()
  private dropEls = new Map<number, HTMLElement>()
  private toScreen(x: number, y: number, z: number): [number, number] {
    const v = new THREE.Vector3(x, y, z).project(this.cam)
    return [(v.x * 0.5 + 0.5) * this.canvas.clientWidth, (-v.y * 0.5 + 0.5) * this.canvas.clientHeight]
  }
  /** the car whose bay is nearest a ground point, within reach */
  carNear(x: number, z: number, among: number[]): number {
    let best = -1, bd = 2.6
    for (const it of Object.values(this.s.items)) {
      if (ITEM[it.def].station !== 'bay' || !among.includes(it.car)) continue
      const [cx, cz] = itemCentre(it)
      const d = Math.hypot(cx - x, cz - z)
      if (d < bd) { bd = d; best = it.car }
    }
    return best
  }
  private syncBubbles() {
    const s = this.s
    // 1. work bubbles: one little pop per design or quality point
    if (s.fxId < this.lastFx) this.lastFx = 0
    for (const f of s.fx) {
      if (f.id <= this.lastFx) continue
      this.lastFx = f.id
      const a = s.agents.find(x => x.id === f.agent)
      const [sx, sy] = this.toScreen(a ? a.x : f.x, 1.3, a ? a.z : f.z)
      const el = document.createElement('div')
      el.className = 'bub ' + f.k
      el.textContent = f.k === 'd' ? '💡' : f.k === 'q' ? '🔧' : f.k === 'bug' ? '🐞' : '·'
      el.style.left = sx + 'px'; el.style.top = sy + 'px'
      el.addEventListener('animationend', () => el.remove())
      this.labels.appendChild(el)
    }
    // 2. finished parts waiting to be dragged onto a car
    const seen = new Set<number>()
    for (const wi of Object.values(s.wis)) {
      if (wi.kind !== 'part' || wi.state !== 'done' || wi.car >= 0) continue
      const it = s.items[wi.at]
      const carrier = s.agents.find(x => x.id === wi.carrier)
      if (!it && !carrier) continue
      seen.add(wi.id)
      let el = this.partEls.get(wi.id)
      if (!el) {
        el = document.createElement('div')
        el.className = 'partbub'
        el.dataset.wi = String(wi.id)
        const p = s.projects.find(x => x.id === wi.proj)
        el.innerHTML = `<span>${AREA[wi.area].icon}</span><small>💡${p ? p.d : 0} 🔧${wi.q}</small>`
        el.title = (p ? p.name : 'Part') + ': drag onto a car'
        this.labels.appendChild(el); this.partEls.set(wi.id, el)
      }
      const [cx, cz] = it ? itemCentre(it) : [carrier!.x, carrier!.z]
      const n = it ? it.holder.indexOf(wi.id) : 0
      const [sx, sy] = this.toScreen(cx + n * 0.5, 1.9, cz)
      el.style.transform = `translate(-50%,-100%) translate(${sx}px,${sy}px)`
    }
    for (const [id, el] of this.partEls) if (!seen.has(id)) { el.remove(); this.partEls.delete(id) }
    // 3. where a dragged part can go
    for (const [c, el] of this.dropEls) if (!this.dropCars.includes(c)) { el.remove(); this.dropEls.delete(c) }
    for (const c of this.dropCars) {
      const bay = Object.values(s.items).find(i => ITEM[i.def].station === 'bay' && i.car === c)
      if (!bay) continue
      let el = this.dropEls.get(c)
      if (!el) { el = document.createElement('div'); el.className = 'droptarget'; el.textContent = 'Drop here'; this.labels.appendChild(el); this.dropEls.set(c, el) }
      const [cx, cz] = itemCentre(bay)
      const [sx, sy] = this.toScreen(cx, 0.9, cz)
      el.style.transform = `translate(-50%,-50%) translate(${sx}px,${sy}px)`
    }
  }
  private carKind = ''
  private carKey(s: State) { return (TIERS[s.tier - 1].kart ? 'kart' : 'car') + s.color + s.color2 }
  private carGeo(s: State) { return this.cached(this.carKey(s), () => TIERS[s.tier - 1].kart ? kartGeometry(s.color, s.color2) : carGeometry(s.color, s.color2)) }
  private landKey = ''
  private buildGround() {
    const s = this.s
    this.ground.clear()
    const g = new Geo()
    g.slab(s.w + 60, 0.1, s.d + 60, '#8fbf7a', s.w / 2, -0.12, s.d / 2)             // fields
    this.landKey = String(s.landRect)
    if (s.landRect) {
      const [x0, z0, x1, z1] = s.landRect
      g.slab(s.w, 0.1, s.d, '#a9c796', s.w / 2, -0.08, s.d / 2)                      // land you do not have yet: rough grass
      g.slab(x1 - x0 + 3, 0.1, s.d - z0 + 1, '#c9cfc4', (x0 + x1 + 1) / 2, -0.075, (z0 - 1 + s.d) / 2)   // your yard
      g.slab(x1 - x0 + 1, 0.1, z1 - z0 + 1, '#d6dbd0', (x0 + x1 + 1) / 2, -0.07, (z0 + z1 + 1) / 2)       // buildable part
      for (let x = x0 - 1; x <= x1 + 2; x += 1) g.slab(0.05, 0.4, 0.05, '#8a6f4d', x, 0, z0 - 1)
      for (let z = z0 - 1; z <= s.d; z += 1) { g.slab(0.05, 0.4, 0.05, '#8a6f4d', x0 - 1, 0, z); g.slab(0.05, 0.4, 0.05, '#8a6f4d', x1 + 2, 0, z) }
    } else {
      g.slab(s.w, 0.1, s.d, '#c9cfc4', s.w / 2, -0.08, s.d / 2)                        // the plot: concrete
      g.slab(s.w - 2, 0.1, s.d - 3, '#d6dbd0', s.w / 2, -0.07, (s.d - 2) / 2 + 0.5)   // buildable part, slightly lighter
    }
    g.slab(s.w + 60, 0.1, 3.2, '#4a515c', s.w / 2, -0.07, s.d + 2)                   // road
    for (let x = -28; x < s.w + 28; x += 3) g.slab(1.4, 0.02, 0.12, '#e8e8e0', x, 0.03, s.d + 2)
    g.slab(3, 0.1, 0.5, '#aab0a6', s.gateX + 0.5, -0.06, s.d + 0.2)                   // drive
    // fence with a gate gap
    for (let x = 0; x <= s.w; x += 1) {
      if (Math.abs(x - s.gateX - 0.5) > 1.6) g.slab(0.06, 0.55, 0.06, '#6b7480', x, 0, s.d)
      g.slab(0.06, 0.55, 0.06, '#6b7480', x, 0, 0)
    }
    for (let z = 0; z <= s.d; z += 1) { g.slab(0.06, 0.55, 0.06, '#6b7480', 0, 0, z); g.slab(0.06, 0.55, 0.06, '#6b7480', s.w, 0, z) }
    g.slab(s.w, 0.04, 0.04, '#6b7480', s.w / 2, 0.5, 0)
    g.slab(0.04, 0.04, s.d, '#6b7480', 0, 0.5, s.d / 2); g.slab(0.04, 0.04, s.d, '#6b7480', s.w, 0.5, s.d / 2)
    g.slab(s.gateX - 1.1, 0.04, 0.04, '#6b7480', (s.gateX - 1.1) / 2, 0.5, s.d)
    g.slab(s.w - s.gateX - 2.1, 0.04, 0.04, '#6b7480', (s.w + s.gateX + 2.1) / 2, 0.5, s.d)
    for (let i = 0; i < s.rock.length; i++) if (s.rock[i]) g.merge(new Geo().add(getModel('rock').clone(), '#8d99a8'), (i % s.w) + 0.5, 0, Math.floor(i / s.w) + 0.5)
    const m = mesh(g.build()); m.castShadow = false
    this.ground.add(m)
    // trees around the plot (decorative, deterministic)
    let seed = s.seed | 0
    const r = () => { seed = (seed * 1664525 + 1013904223) | 0; return ((seed >>> 8) & 0xffff) / 65536 }
    for (let i = 0; i < 70; i++) {
      const side = Math.floor(r() * 3)
      const x = side === 0 ? -2 - r() * 14 : side === 1 ? s.w + 2 + r() * 14 : -14 + r() * (s.w + 28)
      const z = side === 2 ? -2 - r() * 12 : -10 + r() * (s.d + 8)
      const t = mesh(getModel(r() < 0.5 ? 'tree' : 'pine'))
      const k = 0.9 + r() * 0.8
      t.position.set(x, 0, z); t.scale.setScalar(k); t.rotation.y = r() * 6
      this.ground.add(t)
    }
  }

  private buildStructure() {
    const s = this.s
    if (this.structure) { this.scene.remove(this.structure); this.structure.geometry.dispose() }
    const g = new Geo()
    const H = this.wallsUp ? 1.5 : 0.42
    const c = new THREE.Color()
    for (let i = 0; i < s.tile.length; i++) {
      const r = s.tile[i]; if (!r) continue
      const room = s.rooms[r]; if (!room) continue
      const x = i % s.w, z = Math.floor(i / s.w)
      if (this.overlay === 'noise') c.copy(ramp(room.noise, 40, 85))
      else if (this.overlay === 'dust') c.copy(ramp(room.dust, 5, 45))
      else c.set(ROOM[room.type].color)
      if ((x + z) % 2) c.multiplyScalar(0.955)
      g.slab(1, 0.05, 1, c.clone(), x + 0.5, -0.02, z + 0.5)
    }
    const wallCol = (k: string) => {
      const [ax, az, bx, bz] = edgeSides(k)
      const ra = roomAt(s, ax, az), rb = roomAt(s, bx, bz)
      const wa = ra ? WALL[s.rooms[ra].wall] : null, wb = rb ? WALL[s.rooms[rb].wall] : null
      return (wa && wb ? (wa.att >= wb.att ? wa : wb) : wa ?? wb)!
    }
    const T = 0.14
    const edge = (k: string) => {
      const [ax, az, bx, bz] = edgeSides(k)
      if (roomAt(s, ax, az) === roomAt(s, bx, bz)) return
      const e = parseEdge(k)
      const cx = e.h ? e.x + 0.5 : e.x, cz = e.h ? e.z : e.z + 0.5
      const lx = e.h ? 1 + T : T, lz = e.h ? T : 1 + T
      const w = wallCol(k)
      const kind = s.edges[k] ?? 0
      const thick = w.id === 'acoustic' ? 1.5 : w.id === 'block' ? 1.2 : 1
      if (kind === 1) {
        // doorway: two posts and a threshold
        const px = e.h ? 0.44 : 0, pz = e.h ? 0 : 0.44
        g.slab(e.h ? 0.14 : T * thick, H, e.h ? T * thick : 0.14, '#39424e', cx - px, 0, cz - pz)
        g.slab(e.h ? 0.14 : T * thick, H, e.h ? T * thick : 0.14, '#39424e', cx + px, 0, cz + pz)
        g.slab(e.h ? 0.76 : T * 1.4, 0.04, e.h ? T * 1.4 : 0.76, '#ff9f43', cx, 0.02, cz)
        if (this.wallsUp) g.slab(lx, 0.25, lz, w.color, cx, H - 0.25, cz)
      } else if (kind === 2) {
        const sill = this.wallsUp ? 0.5 : 0.16, top = this.wallsUp ? 1.2 : H + 0.14
        g.slab(e.h ? lx : T * thick, sill, e.h ? T * thick : lz, w.color, cx, 0, cz)
        g.slab(e.h ? 0.86 : 0.06, top - sill, e.h ? 0.06 : 0.86, '#8fd3ea', cx, sill, cz)
        g.slab(e.h ? 0.07 : T, top - sill, e.h ? T : 0.07, '#f4f6f8', cx - (e.h ? 0.46 : 0), sill, cz - (e.h ? 0 : 0.46))
        g.slab(e.h ? 0.07 : T, top - sill, e.h ? T : 0.07, '#f4f6f8', cx + (e.h ? 0.46 : 0), sill, cz + (e.h ? 0 : 0.46))
        if (this.wallsUp) g.slab(e.h ? lx : T * thick, H - top, e.h ? T * thick : lz, w.color, cx, top, cz)
      } else g.slab(e.h ? lx : T * thick, H, e.h ? T * thick : lz, w.color, cx, 0, cz)
    }
    for (let z = 0; z <= s.d; z++) for (let x = 0; x <= s.w; x++) { edge(`h${x},${z}`); edge(`v${x},${z}`) }
    this.structure = mesh(g.build())
    this.scene.add(this.structure)
  }

  private syncItems() {
    const s = this.s
    for (const [id, m] of this.itemMeshes) if (!s.items[id]) { this.scene.remove(m); this.itemMeshes.delete(id); this.itemKey.delete(id) }
    for (const it of Object.values(s.items)) {
      const key = `${it.x},${it.z},${it.rot}`
      let m = this.itemMeshes.get(it.id)
      if (!m) { m = mesh(getModel(it.def)); this.itemMeshes.set(it.id, m); this.scene.add(m) }
      if (this.itemKey.get(it.id) !== key) {
        const [cx, cz] = itemCentre(it)
        m.position.set(cx, 0, cz); m.rotation.y = it.rot * Math.PI / 2
        this.itemKey.set(it.id, key)
      }
    }
    // the two race cars sit in their bays when they are home
    if (this.carKind !== this.carKey(s)) { this.carKind = this.carKey(s); for (const m of [...this.carMeshes, ...this.showCars.values()]) m.geometry = this.carGeo(s); if (this.truck) { this.scene.remove(this.truck); this.truck = null } }
    while (this.carMeshes.length < s.cars.length) { const m = mesh(this.carGeo(s)); this.carMeshes.push(m); this.scene.add(m) }
    for (let c = 0; c < s.cars.length; c++) {
      const bay = Object.values(s.items).find(i => ITEM[i.def].station === 'bay' && i.car === c)
      const m = this.carMeshes[c]
      m.visible = !!bay && s.cars[c].home && s.cars[c].built
      if (bay) { const [cx, cz] = itemCentre(bay); m.position.set(cx, 0.04, cz); m.rotation.y = bay.rot * Math.PI / 2; m.scale.setScalar(TIERS[s.tier - 1].kart ? 1.25 : 0.9) }
    }
    for (const [id, m] of this.showCars) if (!s.items[id]) { this.scene.remove(m); this.showCars.delete(id) }
    for (const it of Object.values(s.items)) if (it.def === 'showcar') {
      let m = this.showCars.get(it.id)
      if (!m) { m = mesh(this.carGeo(s)); this.showCars.set(it.id, m); this.scene.add(m) }
      const [cx, cz] = itemCentre(it); m.position.set(cx, 0.12, cz); m.rotation.y = it.rot * Math.PI / 2; m.scale.setScalar(0.88)
    }
    // parts resting on machines
    const seen = new Set<number>()
    for (const wi of Object.values(s.wis)) {
      const it = s.items[wi.at]
      if (!it) continue
      seen.add(wi.id)
      let m = this.partMeshes.get(wi.id)
      const kind = wi.kind === 'proto' ? 'model' : AREA[wi.area].carry
      if (!m) { m = mesh(this.cached('carry' + kind, () => carryGeometry(kind as 'crate'))); this.partMeshes.set(wi.id, m); this.scene.add(m) }
      const [cx, cz] = itemCentre(it)
      const n = it.holder.indexOf(wi.id)
      const top = (getModel(it.def).boundingBox?.max.y ?? 0.6) + 0.28
      m.position.set(cx + (n % 2 ? 0.35 : n ? -0.35 : 0), top + Math.sin(performance.now() / 500 + wi.id) * 0.05, cz)
      m.rotation.y = performance.now() / 1500 + wi.id
      m.scale.setScalar(wi.state === 'done' ? 1.15 : 0.9)
    }
    for (const [id, m] of this.partMeshes) if (!seen.has(id)) { this.scene.remove(m); this.partMeshes.delete(id) }
    if (!this.truck) { this.truck = mesh(TIERS[s.tier - 1].kart ? this.cached('van', () => vanGeometry()) : this.cached('truck' + s.color, () => truckGeometry(s.color, s.color2))); this.scene.add(this.truck) }
    this.truck.visible = !s.raceWeekend
    this.truck.position.set(s.gateX + (TIERS[s.tier - 1].kart ? 5 : 9), 0, s.d + 1.3); this.truck.rotation.y = Math.PI / 2
  }

  private agentObj(a: Agent) {
    let o = this.agentObjs.get(a.id)
    if (o) return o
    const role = a.kind === 'visitor' ? null : ROLE[a.role as RoleId]
    const shirt = a.role === 'driver' ? this.s.color : role ? role.shirt : FAN[a.seed % FAN.length]
    const pants = role ? role.pants : ['#2b3440', '#39424e', '#6d597a', '#22262b'][a.seed % 4]
    const skin = SKIN[a.seed % SKIN.length], hair = HAIR[(a.seed >> 3) % HAIR.length]
    const cap = role?.cap ?? (a.kind === 'visitor' && a.seed % 3 === 0 ? this.s.color : undefined)
    const key = `p${shirt}${pants}${skin}${hair}${cap}`
    const parts = { body: this.cached(key + 'b', () => personParts({ shirt, pants, skin, hair, cap }).body), legL: this.cached(key + 'll', () => personParts({ shirt, pants, skin, hair, cap }).legL), legR: this.cached(key + 'lr', () => personParts({ shirt, pants, skin, hair, cap }).legR), armL: this.cached(key + 'al', () => personParts({ shirt, pants, skin, hair, cap }).armL), armR: this.cached(key + 'ar', () => personParts({ shirt, pants, skin, hair, cap }).armR) }
    const g = new THREE.Group()
    const body = mesh(parts.body), legL = mesh(parts.legL), legR = mesh(parts.legR), armL = mesh(parts.armL), armR = mesh(parts.armR)
    legL.position.set(-0.09, 0.38, 0); legR.position.set(0.09, 0.38, 0)
    armL.position.set(-0.2, 0.68, 0); armR.position.set(0.2, 0.68, 0)
    g.add(body, legL, legR, armL, armR)
    g.scale.setScalar(0.82)
    this.scene.add(g)
    o = { g, legL, legR, armL, armR, carry: null, carryKind: '', px: a.x, pz: a.z, phase: 0 }
    this.agentObjs.set(a.id, o)
    return o
  }
  private syncAgents() {
    const s = this.s
    const alive = new Set<number>()
    for (const a of s.agents) {
      if (!a.onsite) continue
      alive.add(a.id)
      const o = this.agentObj(a)
      const moved = Math.hypot(a.x - o.px, a.z - o.pz)
      o.px = a.x; o.pz = a.z
      o.g.position.set(a.x, 0, a.z)
      let d = a.dir - o.g.rotation.y
      while (d > Math.PI) d -= Math.PI * 2
      while (d < -Math.PI) d += Math.PI * 2
      o.g.rotation.y += d * 0.3
      const act = a.acts[a.ai]
      if (moved > 0.0005) o.phase += Math.min(0.5, moved * 9)
      const sw = moved > 0.0005 ? Math.sin(o.phase) * 0.7 : 0
      o.legL.rotation.x = sw; o.legR.rotation.x = -sw
      const working = act?.t === 'work' && moved < 0.0005
      const wv = working ? Math.sin(performance.now() / 140 + a.id) * 0.25 - 0.9 : 0
      const carrying = !!a.carryKind
      o.armL.rotation.x = carrying ? -1.2 : working ? wv : -sw
      o.armR.rotation.x = carrying ? -1.2 : working ? -wv - 1.8 : sw
      if (o.carryKind !== a.carryKind) {
        if (o.carry) { o.g.remove(o.carry); o.carry = null }
        if (a.carryKind) { o.carry = mesh(this.cached('carry' + a.carryKind, () => carryGeometry(a.carryKind as 'crate'))); o.carry.position.set(0, 0.6, 0.33); o.g.add(o.carry) }
        o.carryKind = a.carryKind
      }
    }
    for (const [id, o] of this.agentObjs) if (!alive.has(id)) { this.scene.remove(o.g); this.agentObjs.delete(id) }
  }

  setGhost(gh: Ghost | null) {
    const s = this.s
    if (this.ghostTiles) { this.scene.remove(this.ghostTiles); this.ghostTiles.geometry.dispose(); this.ghostTiles = null }
    if (this.ghostItem) { this.scene.remove(this.ghostItem); this.ghostItem = null }
    this.ghostEdge.visible = false
    if (!gh) return
    if (gh.tiles && gh.tiles.list.length) {
      const g = new Geo()
      for (const i of gh.tiles.list) g.slab(0.96, 0.06, 0.96, '#ffffff', (i % s.w) + 0.5, 0.04, Math.floor(i / s.w) + 0.5)
      this.ghostTiles = new THREE.Mesh(g.build(), gh.tiles.ok ? this.ghostMatOk : this.ghostMatBad)
      this.scene.add(this.ghostTiles)
    }
    if (gh.item) {
      const def = ITEM[gh.item.def]
      const [fw, fd] = footprint(def, gh.item.rot)
      this.ghostItem = new THREE.Mesh(getModel(gh.item.def), gh.item.ok ? this.ghostMatOk : this.ghostMatBad)
      this.ghostItem.position.set(gh.item.x + fw / 2, 0.02, gh.item.z + fd / 2)
      this.ghostItem.rotation.y = gh.item.rot * Math.PI / 2
      this.scene.add(this.ghostItem)
      const g = new Geo().slab(fw - 0.04, 0.05, fd - 0.04, '#fff', 0, 0, 0)
      const base = new THREE.Mesh(g.build(), gh.item.ok ? this.ghostMatOk : this.ghostMatBad)
      base.rotation.y = -gh.item.rot * Math.PI / 2
      this.ghostItem.add(base)
    }
    if (gh.edge) {
      const e = parseEdge(gh.edge.key)
      this.ghostEdge.visible = true
      this.ghostEdge.material = gh.edge.ok ? this.ghostMatOk : this.ghostMatBad
      this.ghostEdge.position.set(e.h ? e.x + 0.5 : e.x, 0.36, e.h ? e.z : e.z + 0.5)
      this.ghostEdge.rotation.y = e.h ? 0 : Math.PI / 2
    }
  }

  private syncSelection() {
    const s = this.s
    const it = s.items[this.selItem]
    this.selBox.visible = !!it
    if (it) {
      const [fw, fd] = footprint(ITEM[it.def], it.rot)
      this.selBox.position.set(it.x + fw / 2, 0.75, it.z + fd / 2)
      this.selBox.scale.set(fw, 1.5, fd)
    }
    const key = this.selRoom && s.rooms[this.selRoom] ? `${this.selRoom}:${s.planV}` : ''
    if (key !== this.selTilesKey) {
      this.selTilesKey = key
      if (this.selTiles) { this.scene.remove(this.selTiles); this.selTiles.geometry.dispose(); this.selTiles = null }
      if (key) {
        const g = new Geo()
        for (let i = 0; i < s.tile.length; i++) if (s.tile[i] === this.selRoom) g.slab(1, 0.02, 1, '#fff', (i % s.w) + 0.5, 0.035, Math.floor(i / s.w) + 0.5)
        this.selTiles = new THREE.Mesh(g.build(), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.28, depthWrite: false }))
        this.scene.add(this.selTiles)
      }
    }
  }

  private syncLabels() {
    const s = this.s
    const show = this.overlay !== 'none'
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    const v = new THREE.Vector3()
    for (const [id, el] of this.labelEls) if (!s.rooms[id] || !show) { el.remove(); this.labelEls.delete(id) }
    if (!show) return
    for (const r of Object.values(s.rooms)) {
      let el = this.labelEls.get(r.id)
      if (!el) { el = document.createElement('div'); el.className = 'room-label'; this.labels.appendChild(el); this.labelEls.set(r.id, el) }
      v.set(r.cx, 0.6, r.cz).project(this.cam)
      el.style.transform = `translate(-50%,-50%) translate(${(v.x * 0.5 + 0.5) * w}px,${(-v.y * 0.5 + 0.5) * h}px)`
      const val = this.overlay === 'noise' ? `${Math.round(r.noise)} dB` : `dust ${Math.round(r.dust)}`
      const lim = this.overlay === 'dust' ? ROOM[r.type].clean : undefined
      const bad = this.overlay === 'noise' ? ROOM[r.type].quiet && r.noise > 58 : lim !== undefined && r.dust > lim
      const txt = `<b>${ROOM[r.type].name}</b><span>${val}${lim !== undefined ? ` / max ${lim}` : ''}</span>`
      if (el.dataset.t !== txt) { el.innerHTML = txt; el.dataset.t = txt }
      el.classList.toggle('bad', !!bad)
    }
  }

  render() {
    const s = this.s
    if (!s) return
    const key = `${s.planV}|${this.overlay}|${this.wallsUp}|${this.overlay !== 'none' ? Math.floor(s.t / 60) : 0}`
    if (key !== this.builtKey) { this.builtKey = key; this.buildStructure() }
    if (this.landKey !== String(s.landRect)) this.buildGround()
    this.syncBubbles()
    this.syncItems()
    this.syncAgents()
    this.syncSelection()
    this.syncLabels()
    // daylight
    const h = hour(s)
    const dl = Math.max(0, Math.min(1, h < 12 ? (h - 5) / 2.5 : (21 - h) / 2.5))
    this.sun.intensity = 0.5 + 1.9 * dl
    this.hemi.intensity = 0.55 + 0.75 * dl
    ;(this.scene.background as THREE.Color).setRGB(0.2 + 0.55 * dl, 0.26 + 0.6 * dl, 0.36 + 0.55 * dl)
    this.sun.position.set(this.target.x - 30, 55, this.target.z + 22)
    this.sun.target.position.copy(this.target)
    this.renderer.render(this.scene, this.cam)
  }
  dayNumber() { return day(this.s) }
}
export { SHARED_MAT }
