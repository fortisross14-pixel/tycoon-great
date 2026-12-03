import { ITEM, ROOM, WALL, DOOR_COST, WINDOW_COST, type ItemDef, type Layout, type RoomTypeId, TIERS } from '../data'
import { idx, inB, pay, type Item, type Room, type State } from './state'

/* ============================================================
   The floor plan: tiles, rooms, walls, doors, windows, items,
   and walking. N = -z, S = +z, W = -x, E = +x.
   A wall stands on every tile edge whose two sides belong to
   different rooms (outdoors counts as room 0).
   ============================================================ */

export type Side = 'N' | 'E' | 'S' | 'W'
export const FRONT: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]]
const DIRS: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]]

/** 'h x,z' is the edge on the north side of tile (x,z); 'v x,z' the edge on its west side */
export function edgeKey(x: number, z: number, side: Side): string {
  if (side === 'N') return `h${x},${z}`
  if (side === 'S') return `h${x},${z + 1}`
  if (side === 'W') return `v${x},${z}`
  return `v${x + 1},${z}`
}
export function edgeBetween(x: number, z: number, nx: number, nz: number): string {
  if (nz < z) return `h${x},${z}`
  if (nz > z) return `h${x},${nz}`
  if (nx < x) return `v${x},${z}`
  return `v${nx},${z}`
}
export function parseEdge(k: string): { h: boolean; x: number; z: number } {
  const c = k.indexOf(',')
  return { h: k[0] === 'h', x: +k.slice(1, c), z: +k.slice(c + 1) }
}
/** the two tiles either side of an edge: [ax,az,bx,bz] (a = north/west side) */
export function edgeSides(k: string): [number, number, number, number] {
  const e = parseEdge(k)
  return e.h ? [e.x, e.z - 1, e.x, e.z] : [e.x - 1, e.z, e.x, e.z]
}
export const roomAt = (s: State, x: number, z: number): number => inB(s, x, z) ? s.tile[idx(s, x, z)] : 0
export function isWallEdge(s: State, k: string): boolean {
  const [ax, az, bx, bz] = edgeSides(k)
  const a = roomAt(s, ax, az), b = roomAt(s, bx, bz)
  return a !== b
}
export const buildable = (s: State, x: number, z: number) => inB(s, x, z) && z < s.d - 2 && x >= 1 && x < s.w - 1 && z >= 1 && !s.rock[idx(s, x, z)]
  && (!s.landRect || (x >= s.landRect[0] && x <= s.landRect[2] && z >= s.landRect[1] && z <= s.landRect[3]))

export function footprint(def: ItemDef, rot: number): [number, number] {
  return rot % 2 ? [def.d, def.w] : [def.w, def.d]
}
export function itemTiles(s: State, it: { def: string; x: number; z: number; rot: number }): number[] {
  const [fw, fd] = footprint(ITEM[it.def], it.rot)
  const out: number[] = []
  for (let dz = 0; dz < fd; dz++) for (let dx = 0; dx < fw; dx++) out.push(idx(s, it.x + dx, it.z + dz))
  return out
}
export function itemCentre(it: { def: string; x: number; z: number; rot: number }): [number, number] {
  const [fw, fd] = footprint(ITEM[it.def], it.rot)
  return [it.x + fw / 2, it.z + fd / 2]
}

function tileHasDoor(s: State, x: number, z: number): boolean {
  return s.edges[`h${x},${z}`] === 1 || s.edges[`h${x},${z + 1}`] === 1 || s.edges[`v${x},${z}`] === 1 || s.edges[`v${x + 1},${z}`] === 1
}

/** null when the item fits, otherwise a short reason */
export function canPlace(s: State, defId: string, x: number, z: number, rot: number, ignore = 0): string | null {
  const def = ITEM[defId]
  const [fw, fd] = footprint(def, rot)
  let room = -1
  for (let dz = 0; dz < fd; dz++) for (let dx = 0; dx < fw; dx++) {
    const tx = x + dx, tz = z + dz
    if (!inB(s, tx, tz)) return 'Off the plot'
    const i = idx(s, tx, tz)
    if (s.rock[i]) return 'Rock'
    if (s.block[i] && s.block[i] !== ignore) return 'Something is in the way'
    const r = s.tile[i]
    if (room === -1) room = r
    else if (r !== room) return 'Must sit in one room'
    if (tileHasDoor(s, tx, tz)) return 'Blocks a door'
    if (r === 0 && tz >= s.d - 2 && Math.abs(tx - s.gateX) <= 1) return 'Keep the gate clear'
  }
  if (def.rooms === 'outdoor') { if (room !== 0) return 'Goes outdoors' }
  else if (room === 0) return def.rooms === 'any' ? 'Goes inside a room' : `Goes in: ${def.rooms.map(r => ROOM[r].name).join(', ')}`
  else if (def.rooms !== 'any' && !def.rooms.includes(s.rooms[room].type)) return `Goes in: ${def.rooms.map(r => ROOM[r].name).join(', ')}`
  return null
}

export function placeItem(s: State, defId: string, x: number, z: number, rot: number, free = false): Item | string {
  const err = canPlace(s, defId, x, z, rot)
  if (err) return err
  const def = ITEM[defId]
  if (!free) {
    if (s.money < def.cost) return 'Not enough money'
    pay(s, def.cost, 'build')
  }
  const it: Item = { id: s.nextId++, def: defId, x, z, rot, room: s.tile[idx(s, x, z)], holder: [], resv: 0, user: 0, seats: 0, run: 0, car: -1, day: Math.floor(s.t / 1440) }
  s.items[it.id] = it
  for (const i of itemTiles(s, it)) s.block[i] = it.id
  if (def.station === 'bay') assignBays(s)
  s.planV++
  return it
}

export function assignBays(s: State) {
  const kart = !!TIERS[s.tier - 1].kart
  const all = Object.values(s.items).filter(i => ITEM[i.def].station === 'bay').sort((a, b) => a.id - b.id)
  for (const b of all) if (!kart && b.def === 'kartstand') b.car = -1
  const bays = all.filter(b => kart || b.def !== 'kartstand')
  const taken = new Set<number>()
  for (const b of bays) { if (b.car >= 0 && !taken.has(b.car) && b.car < s.cars.length) taken.add(b.car); else b.car = -1 }
  for (const b of bays) if (b.car < 0) for (let c = 0; c < s.cars.length; c++) if (!taken.has(c)) { b.car = c; taken.add(c); break }
}

export function sellValue(s: State, it: Item): number {
  const def = ITEM[it.def]
  return Math.round(def.cost * (it.day === Math.floor(s.t / 1440) ? 1 : 0.6))
}

/** remove an item; work items sitting on it are scrapped back to the queue */
export function removeItem(s: State, id: number, refund = true): void {
  const it = s.items[id]
  if (!it) return
  if (refund) pay(s, -sellValue(s, it), 'build')
  for (const i of itemTiles(s, it)) if (s.block[i] === id) s.block[i] = 0
  for (const w of it.holder) { const wi = s.wis[w]; if (wi) { wi.at = 0; if (wi.state !== 'done') { wi.state = 'queued'; wi.tLeft = 0 } } }
  delete s.items[id]
  if (ITEM[it.def].station === 'bay') assignBays(s)
  s.planV++
}

export function moveItem(s: State, id: number, x: number, z: number, rot: number): string | null {
  const it = s.items[id]
  const err = canPlace(s, it.def, x, z, rot, id)
  if (err) return err
  for (const i of itemTiles(s, it)) if (s.block[i] === id) s.block[i] = 0
  it.x = x; it.z = z; it.rot = rot; it.room = s.tile[idx(s, x, z)]
  for (const i of itemTiles(s, it)) s.block[i] = id
  s.planV++
  return null
}

/* --- rooms ---------------------------------------------------- */
const tileCost = (type: RoomTypeId, wall: string) => ROOM[type].cost + WALL[wall].cost

export interface RoomPreview { tiles: number[]; cost: number; err: string | null; extend: number }
/** what dragging a rectangle with the room tool would do. A drag that STARTS on a room of the same type extends it. */
export function previewRoom(s: State, type: RoomTypeId, x0: number, z0: number, x1: number, z1: number): RoomPreview {
  const ax = Math.min(x0, x1), bx = Math.max(x0, x1), az = Math.min(z0, z1), bz = Math.max(z0, z1)
  const startRoom = roomAt(s, x0, z0)
  const extend = startRoom && s.rooms[startRoom].type === type ? startRoom : 0
  const wall = extend ? s.rooms[extend].wall : 'stud'
  const tiles: number[] = []
  let blocked = 0
  for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) {
    if (!buildable(s, x, z)) { blocked++; continue }
    const i = idx(s, x, z)
    if (s.tile[i] !== 0) { if (s.tile[i] !== extend) blocked++; continue }
    if (s.block[i]) { blocked++; continue }
    tiles.push(i)
  }
  const cost = tiles.length * tileCost(type, wall)
  let err: string | null = null
  if (!tiles.length) err = blocked ? 'No free ground here' : 'Nothing to build'
  else if (cost > s.money) err = 'Not enough money'
  return { tiles, cost, err, extend }
}

export function buildRoom(s: State, type: RoomTypeId, x0: number, z0: number, x1: number, z1: number, free = false): number {
  const p = previewRoom(s, type, x0, z0, x1, z1)
  if (!p.tiles.length || (!free && p.err)) return 0
  let id = p.extend
  if (!id) {
    id = s.nextId++
    s.rooms[id] = { id, type, wall: 'stud', tiles: 0, cx: 0, cz: 0, noise: 35, dust: 20, comfort: 50, dirt: 0, srcNoise: 0, peak: 0, daylight: 0, sights: 0 }
  }
  for (const i of p.tiles) s.tile[i] = id
  if (!free) pay(s, p.cost, 'build')
  refreshRooms(s)
  return id
}

/** tear out floor in a rectangle. Items on it are sold. */
export function eraseTiles(s: State, x0: number, z0: number, x1: number, z1: number): number {
  const ax = Math.min(x0, x1), bx = Math.max(x0, x1), az = Math.min(z0, z1), bz = Math.max(z0, z1)
  let n = 0, refund = 0
  for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) {
    if (!inB(s, x, z)) continue
    const i = idx(s, x, z)
    const r = s.tile[i]
    if (!r) continue
    if (s.block[i]) removeItem(s, s.block[i])
    refund += tileCost(s.rooms[r].type, s.rooms[r].wall) * 0.6
    s.tile[i] = 0
    n++
  }
  if (n) { pay(s, -Math.round(refund), 'build'); refreshRooms(s) }
  return n
}

export function setWall(s: State, roomId: number, wall: string): string | null {
  const r = s.rooms[roomId]
  if (!r || r.wall === wall) return null
  const cost = Math.max(0, (WALL[wall].cost - WALL[r.wall].cost) * r.tiles)
  if (cost > s.money) return 'Not enough money'
  pay(s, cost, 'build')
  r.wall = wall
  s.planV++
  return null
}

/** door (1) or window (2) on a wall edge; the same again removes it */
export function toggleEdge(s: State, k: string, kind: 1 | 2, free = false): string | null {
  if (!isWallEdge(s, k)) return 'No wall here'
  const [ax, az, bx, bz] = edgeSides(k)
  if (s.edges[k] === kind) { delete s.edges[k]; s.planV++; return null }
  if (kind === 1) {
    for (const [x, z] of [[ax, az], [bx, bz]]) {
      if (!inB(s, x, z)) return 'Off the plot'
      const i = idx(s, x, z)
      if (s.block[i] || s.rock[i]) return 'Something blocks the doorway'
    }
  }
  const cost = kind === 1 ? DOOR_COST : WINDOW_COST
  if (!free) { if (s.money < cost) return 'Not enough money'; pay(s, cost, 'build') }
  s.edges[k] = kind
  s.planV++
  return null
}

/** re-derive everything that depends on the tile map */
export function refreshRooms(s: State) {
  // split rooms that fell into separate pieces
  const seen = new Uint8Array(s.w * s.d)
  const firstOf = new Map<number, boolean>()
  for (let i = 0; i < s.tile.length; i++) {
    const r = s.tile[i]
    if (!r || seen[i]) continue
    const comp: number[] = []
    const q = [i]; seen[i] = 1
    while (q.length) {
      const c = q.pop()!; comp.push(c)
      const x = c % s.w, z = (c / s.w) | 0
      for (const [dx, dz] of DIRS) {
        const nx = x + dx, nz = z + dz
        if (!inB(s, nx, nz)) continue
        const n = idx(s, nx, nz)
        if (!seen[n] && s.tile[n] === r) { seen[n] = 1; q.push(n) }
      }
    }
    if (firstOf.has(r)) {
      const old = s.rooms[r]
      const id = s.nextId++
      s.rooms[id] = { ...old, id }
      for (const c of comp) s.tile[c] = id
    } else firstOf.set(r, true)
  }
  const count: Record<number, [number, number, number]> = {}
  for (let i = 0; i < s.tile.length; i++) {
    const r = s.tile[i]; if (!r) continue
    const c = count[r] ?? (count[r] = [0, 0, 0])
    c[0]++; c[1] += (i % s.w) + 0.5; c[2] += ((i / s.w) | 0) + 0.5
  }
  for (const id of Object.keys(s.rooms)) {
    const c = count[+id]
    if (!c) { delete s.rooms[+id]; continue }
    const r = s.rooms[+id]
    r.tiles = c[0]; r.cx = c[1] / c[0]; r.cz = c[2] / c[0]
  }
  for (const k of Object.keys(s.edges)) if (!isWallEdge(s, k)) delete s.edges[k]
  for (const it of Object.values(s.items)) it.room = s.tile[idx(s, it.x, it.z)]
  s.planV++
}

/* --- walking -------------------------------------------------- */
export function canStep(s: State, x: number, z: number, nx: number, nz: number, pub: boolean): boolean {
  if (!inB(s, nx, nz)) return false
  const n = idx(s, nx, nz)
  if (s.block[n] || s.rock[n]) return false
  const a = s.tile[idx(s, x, z)], b = s.tile[n]
  if (a !== b && s.edges[edgeBetween(x, z, nx, nz)] !== 1) return false
  if (pub && b && !ROOM[s.rooms[b].type].pub) return false
  return true
}

const _prev = new Int32Array(64 * 64), _q = new Int32Array(64 * 64)
let _stamp = 1
const _mark = new Int32Array(64 * 64)
/** breadth-first route from a tile to the nearest of `goals`; returns tile indexes after the start, or null */
export function findPath(s: State, from: number, goals: number[], pub = false): number[] | null {
  if (!goals.length) return null
  _stamp++
  const goalStamp = -_stamp
  for (const g of goals) _mark[g] = goalStamp
  if (_mark[from] === goalStamp) return []
  let head = 0, tail = 0
  _q[tail++] = from; _prev[from] = -1
  const visited = _stamp
  const vis = _visit
  vis[from] = visited
  while (head < tail) {
    const c = _q[head++]
    const x = c % s.w, z = (c / s.w) | 0
    for (let k = 0; k < 4; k++) {
      const nx = x + DIRS[k][0], nz = z + DIRS[k][1]
      if (!inB(s, nx, nz)) continue
      const n = nz * s.w + nx
      if (vis[n] === visited) continue
      // an agent may always step OUT of a blocked tile, never into one
      if (!canStep(s, x, z, nx, nz, pub)) continue
      vis[n] = visited; _prev[n] = c
      if (_mark[n] === goalStamp) {
        const out: number[] = []
        for (let p = n; p !== from; p = _prev[p]) out.push(p)
        return out.reverse()
      }
      _q[tail++] = n
    }
  }
  return null
}
const _visit = new Int32Array(64 * 64)

/** tiles a person can stand on to use an item: next to it, in its room, free. Front side first. */
export function useTiles(s: State, it: Item): number[] {
  const def = ITEM[it.def]
  const [fw, fd] = footprint(def, it.rot)
  const [fx, fz] = FRONT[it.rot % 4]
  const front: number[] = [], rest: number[] = []
  const tryT = (x: number, z: number, isFront: boolean) => {
    if (!inB(s, x, z)) return
    const i = idx(s, x, z)
    if (s.block[i] || s.rock[i] || s.tile[i] !== it.room) return
    ;(isFront ? front : rest).push(i)
  }
  for (let dx = 0; dx < fw; dx++) { tryT(it.x + dx, it.z - 1, fz < 0); tryT(it.x + dx, it.z + fd, fz > 0) }
  for (let dz = 0; dz < fd; dz++) { tryT(it.x - 1, it.z + dz, fx < 0); tryT(it.x + fw, it.z + dz, fx > 0) }
  return front.length ? front.concat(rest) : rest
}

export const gateTile = (s: State) => idx(s, s.gateX, s.d - 1)

/** stamp a ready-made building onto the plot (scenario starts, tests) */
export function applyLayout(s: State, L: Layout, ox = 0, oz = 0): string[] {
  const errs: string[] = []
  for (const [type, x, z, w, d, wall] of L.rooms) {
    const id = buildRoom(s, type, x + ox, z + oz, x + ox + w - 1, z + oz + d - 1, true)
    if (!id) errs.push(`room ${type} at ${x},${z}`)
    else if (wall) s.rooms[id].wall = wall
  }
  for (const [x, z, side] of L.doors) { const e = toggleEdge(s, edgeKey(x + ox, z + oz, side), 1, true); if (e) errs.push(`door ${x},${z},${side}: ${e}`) }
  for (const [x, z, side] of L.windows ?? []) { const e = toggleEdge(s, edgeKey(x + ox, z + oz, side), 2, true); if (e) errs.push(`window ${x},${z},${side}: ${e}`) }
  for (const [id, x, z, rot] of L.items) { const r = placeItem(s, id, x + ox, z + oz, rot ?? 0, true); if (typeof r === 'string') errs.push(`item ${id} at ${x},${z}: ${r}`) }
  return errs
}

export function roomItems(s: State, roomId: number): Item[] {
  return Object.values(s.items).filter(i => i.room === roomId)
}
export function roomOfType(s: State, type: RoomTypeId): Room[] {
  return Object.values(s.rooms).filter(r => r.type === type)
}
