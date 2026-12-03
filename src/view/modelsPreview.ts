import * as THREE from 'three'
import { Geo, mesh } from './kit'
import { MODEL_BUILDERS, MODEL_SIZE, getModel, carGeometry, truckGeometry, vanGeometry, personParts, carryGeometry } from './models'

/** Contact sheet for checking models. URL params: ?page=N (0-based), ?rot=0..3 (camera quarter turns),
 *  ?only=id,id (just those), ?people=0 (hide the scale figures). */

const qs = new URLSearchParams(location.search)
const page = Number(qs.get('page') ?? 0)
const rot = Number(qs.get('rot') ?? 0)
const only = qs.get('only')?.split(',')
const showPeople = qs.get('people') !== '0'

interface Item { id: string; w: number; d: number; make: () => THREE.Object3D; check: boolean }

function person(o: { shirt: string; pants: string; skin: string; hair: string; cap?: string }): THREE.Object3D {
  const p = personParts(o)
  const grp = new THREE.Group()
  grp.add(mesh(p.body))
  const add = (g: THREE.BufferGeometry, x: number, y: number): void => { const m = mesh(g); m.position.set(x, y, 0); grp.add(m) }
  add(p.legL, -0.09, 0.38); add(p.legR, 0.09, 0.38)
  add(p.armL, -0.2, 0.68); add(p.armR, 0.2, 0.68)
  return grp
}
const PEOPLE = [
  { shirt: '#ff5a36', pants: '#39424e', skin: '#f1c7a3', hair: '#4a3223' },
  { shirt: '#3a86ff', pants: '#22262b', skin: '#8d5a3b', hair: '#17191c', cap: '#ffd23f' },
  { shirt: '#f4f6f8', pants: '#3a86ff', skin: '#e0ac69', hair: '#c9a26b' },
  { shirt: '#2ec4b6', pants: '#8b95a1', skin: '#5c3a26', hair: '#17191c', cap: '#ff5a36' },
]

const items: Item[] = []
for (const id of Object.keys(MODEL_SIZE)) {
  const [w, d] = MODEL_SIZE[id]
  items.push({ id, w, d, make: () => mesh(getModel(id)), check: true })
}
for (const id of Object.keys(MODEL_BUILDERS)) if (!MODEL_SIZE[id]) console.warn('builder without size', id)
items.push({ id: 'car', w: 2, d: 4, make: () => mesh(carGeometry('#ff5a36', '#22262b')), check: false })
items.push({ id: 'car (blue)', w: 2, d: 4, make: () => mesh(carGeometry('#3a86ff', '#ffd23f')), check: false })
items.push({ id: 'van', w: 2, d: 4, make: () => mesh(vanGeometry()), check: false })
items.push({ id: 'truck', w: 3, d: 9, make: () => mesh(truckGeometry('#22262b', '#ff5a36')), check: false })
items.push({ id: 'unknown-id', w: 1, d: 1, make: () => mesh(getModel('nope')), check: false })
PEOPLE.forEach((p, i) => items.push({ id: 'person ' + i, w: 1, d: 1, make: () => person(p), check: false }))
for (const k of ['crate', 'wing', 'metal', 'model', 'roll', 'engine'] as const) {
  items.push({ id: 'carry:' + k, w: 1, d: 1, make: () => { const m = mesh(carryGeometry(k)); m.position.y = 0.3; return m }, check: false })
}
// combos the game will make
items.push({ id: 'carbay+car', w: 2, d: 4, make: () => { const g = new THREE.Group(); g.add(mesh(getModel('carbay')), mesh(carGeometry('#3ddc97', '#f4f6f8'))); return g }, check: false })
items.push({ id: 'showcar+car', w: 2, d: 4, make: () => { const g = new THREE.Group(); const c = mesh(carGeometry('#ff5a36', '#f4f6f8')); c.position.y = 0.1; g.add(mesh(getModel('showcar')), c); return g }, check: false })
items.push({ id: 'pitrig+car', w: 3, d: 4, make: () => { const g = new THREE.Group(); g.add(mesh(getModel('pitrig')), mesh(carGeometry('#9b5de5', '#ffd23f'))); return g }, check: false })
items.push({ id: 'rig+car', w: 3, d: 3, make: () => { const g = new THREE.Group(); const c = mesh(carGeometry('#ffd23f', '#22262b')); c.position.y = 0.12; g.add(mesh(getModel('rig')), c); return g }, check: false })

// ---- layout: rows packed to a max width, then split into pages ----
const list = only ? items.filter(i => only.includes(i.id)) : items
const ROW_W = 17, ROWS_PER_PAGE_DEPTH = 11
interface Placed { it: Item; x: number; z: number; pg: number }
const placed: Placed[] = []
{
  let x = 0, z = 0, rowD = 0, pg = 0
  for (const it of list) {
    const cw = it.w + 1.3, cd = it.d + 1.6
    if (x + cw > ROW_W && x > 0) { x = 0; z += rowD; rowD = 0 }
    if (z + cd > ROWS_PER_PAGE_DEPTH && z > 0) { pg++; x = 0; z = 0; rowD = 0 }
    placed.push({ it, x: x + cw / 2, z: z + cd / 2 - 0.3, pg })
    x += cw
    rowD = Math.max(rowD, cd)
  }
}
const pages = (placed.length ? placed[placed.length - 1].pg : 0) + 1
const nav = document.getElementById('nav')!
nav.innerHTML = Array.from({ length: pages }, (_, i) => `<a href="?page=${i}&rot=${rot}">${i === page ? '[' + i + ']' : i}</a>`).join('') +
  ` | rot ` + [0, 1, 2, 3].map(r => `<a href="?page=${page}&rot=${r}">${r}</a>`).join('')

// ---- scene ----
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(1)
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
document.body.prepend(renderer.domElement)
const scene = new THREE.Scene()
scene.background = new THREE.Color('#8e969e')
scene.add(new THREE.HemisphereLight('#ffffff', '#7a8088', 1.5))
const sun = new THREE.DirectionalLight('#fff4e0', 2.2)
sun.castShadow = true
sun.shadow.mapSize.set(4096, 4096)
scene.add(sun, sun.target)

const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#b9bfc6', roughness: 1 }))
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)

const here = placed.filter(p => p.pg === page)
const box = new THREE.Box3()
const labels: { el: HTMLElement; p: THREE.Vector3 }[] = []
const labelRoot = document.getElementById('labels')!
const report: Record<string, unknown>[] = []
const outline = new Geo()
let pi = 0
for (const p of here) {
  const { it } = p
  const obj = it.make()
  obj.position.x += p.x
  obj.position.z += p.z
  scene.add(obj)
  // footprint outline
  const hw = it.w / 2, hd = it.d / 2, t = 0.03
  outline.slab(it.w, 0.004, t, '#ffffff', p.x, 0.002, p.z - hd).slab(it.w, 0.004, t, '#ffffff', p.x, 0.002, p.z + hd)
  outline.slab(t, 0.004, it.d, '#ffffff', p.x - hw, 0.002, p.z).slab(t, 0.004, it.d, '#ffffff', p.x + hw, 0.002, p.z)
  outline.slab(0.2, 0.004, 0.08, '#ffd23f', p.x, 0.002, p.z + hd + 0.08) // front marker (+z)
  if (showPeople && it.check) {
    const pr = person(PEOPLE[pi++ % PEOPLE.length])
    pr.position.set(p.x + hw + 0.3, 0, p.z + hd - 0.2)
    scene.add(pr)
  }
  box.expandByPoint(new THREE.Vector3(p.x - hw - 0.7, 0, p.z - hd - 0.6)).expandByPoint(new THREE.Vector3(p.x + hw + 0.7, 0, p.z + hd + 1.0))
  // checks
  let bad = ''
  let tris = 0
  obj.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) tris += m.geometry.getAttribute('position').count / 3 })
  if (it.check) {
    const bb = getModel(it.id).boundingBox!
    const e = 1e-4
    const free = it.id === 'tree' || it.id === 'pine'
    if (bb.min.y < -e) bad += ' y<0'
    if (!free && (bb.min.x < -hw + 0.06 - e || bb.max.x > hw - 0.06 + e)) bad += ` x[${bb.min.x.toFixed(2)},${bb.max.x.toFixed(2)}]`
    if (!free && (bb.min.z < -hd + 0.06 - e || bb.max.z > hd - 0.06 + e)) bad += ` z[${bb.min.z.toFixed(2)},${bb.max.z.toFixed(2)}]`
    report.push({ id: it.id, tris, h: +bb.max.y.toFixed(2), bad })
  }
  const el = document.createElement('div')
  el.className = 'lbl' + (bad ? ' bad' : '')
  el.innerHTML = `${it.id} <small>${it.w}×${it.d} · ${tris}t${bad}</small>`
  labelRoot.appendChild(el)
  labels.push({ el, p: new THREE.Vector3(p.x, 0, p.z + hd + 0.25) })
}
scene.add(new THREE.Mesh(outline.build(), new THREE.MeshBasicMaterial({ vertexColors: true })))
;(window as unknown as { __report: unknown }).__report = report

// ---- isometric ortho camera fitted to the page ----
const centre = box.getCenter(new THREE.Vector3())
const ang = Math.PI / 4 + rot * Math.PI / 2
const dir = new THREE.Vector3(Math.sin(ang), 0.82, Math.cos(ang)).normalize()
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400)
cam.position.copy(centre).addScaledVector(dir, 120)
cam.lookAt(centre)
cam.updateMatrixWorld()
sun.position.copy(centre).add(new THREE.Vector3(-18, 40, 26))
sun.target.position.copy(centre)
const sc = sun.shadow.camera
sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 120
sc.updateProjectionMatrix()
sun.shadow.bias = -0.0005
sun.shadow.normalBias = 0.02

function fit(): void {
  renderer.setSize(innerWidth, innerHeight)
  // project page bounds (with some height) into camera space
  const inv = cam.matrixWorldInverse
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, box.max.z]) for (const y of [0, 2.4]) {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(inv)
    minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y)
  }
  const aspect = innerWidth / innerHeight
  let hw = (maxX - minX) / 2, hh = (maxY - minY) / 2
  if (hw / hh > aspect) hh = hw / aspect; else hw = hh * aspect
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2
  cam.left = cx - hw; cam.right = cx + hw; cam.top = cy + hh; cam.bottom = cy - hh
  cam.updateProjectionMatrix()
  renderer.render(scene, cam)
  for (const l of labels) {
    const v = l.p.clone().project(cam)
    l.el.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'
    l.el.style.top = ((1 - v.y) / 2 * innerHeight + 4) + 'px'
  }
}
cam.updateMatrixWorld()
cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
fit()
addEventListener('resize', fit)
;(window as unknown as { __pages: number }).__pages = pages
;(window as unknown as { __ready: boolean }).__ready = true
