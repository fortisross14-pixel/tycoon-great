import { ITEM, ROOM, WALL } from '../data'
import { edgeSides, roomAt } from './plan'
import { clamp, idx, inB, type State } from './state'

/* ============================================================
   Noise, dust and comfort. This is where the floor plan bites:
   sound leaks through walls (and pours through doors), dust
   drifts through doorways, and people work worse in a racket.
   ============================================================ */

interface Link { a: number; b: number; t: number; n: number; doors: number }
export interface Viewpoint { tile: number; value: number; room: number; target: number }
interface Topo { v: number; links: Link[]; views: Viewpoint[]; daylight: Record<number, number> }
let topo: Topo | null = null
let topoState: State | null = null

const SIGHT: Record<string, number> = { bay: 3, tunnel: 3, test: 2.5, clean: 2, sim: 2, engine: 2, machine: 1.5, model: 1.5, raceeng: 1.5, design: 1, qc: 1, server: 0.5 }

export const OUT_NOISE = 42, OUT_DUST = 45

function edgeAtt(base: number, kind: number): number {
  if (kind === 1) return base >= 46 ? 20 : base >= 33 ? 14 : 10
  if (kind === 2) return base >= 46 ? 30 : base >= 33 ? 23 : 18
  return base
}

function buildTopo(s: State): Topo {
  const map = new Map<string, Link>()
  const views: Viewpoint[] = []
  const daylight: Record<number, number> = {}
  const add = (k: string) => {
    const [ax, az, bx, bz] = edgeSides(k)
    const ra = roomAt(s, ax, az), rb = roomAt(s, bx, bz)
    if (ra === rb) return
    const kind = s.edges[k] ?? 0
    const base = Math.max(ra ? WALL[s.rooms[ra].wall].att : 0, rb ? WALL[s.rooms[rb].wall].att : 0)
    const a = Math.min(ra, rb), b = Math.max(ra, rb)
    const key = a + ':' + b
    let l = map.get(key)
    if (!l) { l = { a, b, t: 0, n: 0, doors: 0 }; map.set(key, l) }
    l.t += Math.pow(10, -edgeAtt(base, kind) / 10); l.n++
    if (kind === 1) l.doors++
    if (kind === 2) {
      if (a === 0) daylight[b] = (daylight[b] ?? 0) + 1
      else {
        const pa = ROOM[s.rooms[ra].type].pub, pb = ROOM[s.rooms[rb].type].pub
        if (pa && !pb && inB(s, ax, az)) views.push({ tile: idx(s, ax, az), value: SIGHT[s.rooms[rb].type] ?? 0.5, room: ra, target: rb })
        if (pb && !pa && inB(s, bx, bz)) views.push({ tile: idx(s, bx, bz), value: SIGHT[s.rooms[ra].type] ?? 0.5, room: rb, target: ra })
      }
    }
  }
  for (let z = 0; z <= s.d; z++) for (let x = 0; x <= s.w; x++) { add(`h${x},${z}`); add(`v${x},${z}`) }
  return { v: s.planV, links: [...map.values()], views, daylight }
}
function getTopo(s: State): Topo {
  if (!topo || topoState !== s || topo.v !== s.planV) { topo = buildTopo(s); topoState = s }
  return topo
}
export const viewpoints = (s: State): Viewpoint[] => getTopo(s).views.filter(v => !s.block[v.tile])

/** called every game hour */
export function recalcEnv(s: State, smooth = true) {
  const T = getTopo(s)
  const rooms = Object.values(s.rooms)
  const src: Record<number, number> = {}, dustSrc: Record<number, number> = {}, filt: Record<number, number> = {}
  const comfort: Record<number, number> = {}, stations: Record<number, number> = {}
  for (const r of rooms) { src[r.id] = Math.pow(10, 3.2); dustSrc[r.id] = 2 + r.dirt * 0.12; filt[r.id] = 0; comfort[r.id] = 0; stations[r.id] = 0; r.sights = 0 }
  for (const it of Object.values(s.items)) {
    if (!it.room) continue
    const d = ITEM[it.def]
    const lvl = Math.max(d.hum ?? 0, it.run > 0 ? d.noise ?? 0 : 0)
    if (lvl) src[it.room] += Math.pow(10, lvl / 10)
    if (it.run > 0 && d.dust) dustSrc[it.room] += d.dust
    if (d.filter) filt[it.room] += d.filter
    if (d.comfort) comfort[it.room] += d.comfort
    if (d.station === 'cad' || d.station === 'data' || d.station === 'comm') stations[it.room]++
  }
  // noise: four rounds of leaking between neighbours
  const E: Record<number, number> = { 0: Math.pow(10, OUT_NOISE / 10) }
  for (const r of rooms) { E[r.id] = src[r.id]; r.srcNoise = 10 * Math.log10(src[r.id]) }
  for (let pass = 0; pass < 4; pass++) {
    const next: Record<number, number> = { 0: E[0] }
    for (const r of rooms) next[r.id] = src[r.id]
    for (const l of T.links) {
      const tr = l.t / Math.max(6, l.n)
      if (l.a) next[l.a] += E[l.b] * tr
      next[l.b] += E[l.a] * tr
    }
    for (const r of rooms) E[r.id] = next[r.id]
  }
  let boundary = 0
  for (const l of T.links) if (l.a === 0) boundary = Math.max(boundary, 10 * Math.log10(E[l.b] * l.t / Math.max(6, l.n)))
  s.noiseBoundary = Math.max(OUT_NOISE - 6, boundary)
  // dust: equilibrium with neighbours through doors
  const D: Record<number, number> = { 0: OUT_DUST }
  for (const r of rooms) D[r.id] = r.dust
  for (let pass = 0; pass < 6; pass++) {
    const num: Record<number, number> = {}, den: Record<number, number> = {}
    for (const r of rooms) { num[r.id] = dustSrc[r.id]; den[r.id] = 0.6 + filt[r.id] }
    for (const l of T.links) {
      if (!l.doors) continue
      const g = 3 * l.doors
      if (l.a) { num[l.a] += g * D[l.b]; den[l.a] += g }
      num[l.b] += g * D[l.a]; den[l.b] += g
    }
    for (const r of rooms) D[r.id] = num[r.id] / den[r.id]
  }
  for (const v of T.views) if (s.rooms[v.room]) s.rooms[v.room].sights += v.value
  for (const r of rooms) {
    const n = 10 * Math.log10(E[r.id])
    r.noise = smooth ? r.noise * 0.3 + n * 0.7 : n
    r.peak = Math.max(r.peak, r.noise)
    r.dust = smooth ? r.dust * 0.5 + D[r.id] * 0.5 : D[r.id]
    r.daylight = T.daylight[r.id] ?? 0
    const crowd = stations[r.id] ? Math.max(0, 4 - r.tiles / stations[r.id]) * 6 : 0
    r.comfort = clamp(50 + Math.min(14, r.daylight * 4) + Math.min(22, comfort[r.id]) - crowd - r.dirt * 0.3 - Math.max(0, r.noise - 55) * 0.6, 0, 100)
  }
}

/** how well people concentrate in a room, 0.35 .. 1.15 */
export function focus(s: State, roomId: number): number {
  const r = s.rooms[roomId]
  if (!r) return 0.6
  const quiet = ROOM[r.type].quiet
  const nf = quiet ? clamp(1 - (r.noise - 50) / 40, 0.35, 1) : clamp(1 - (r.noise - 85) / 60, 0.8, 1)
  return nf * (0.85 + r.comfort * 0.003)
}
/** how good a room is to work in, 0..1: comfort, elbow room, quiet */
export function roomQuality(s: State, roomId: number): number {
  const r = s.rooms[roomId]
  if (!r) return 0.4
  let st = 0
  for (const it of Object.values(s.items)) if (it.room === roomId && ITEM[it.def].station) st++
  const space = clamp((r.tiles / Math.max(1, st) - 5) / 9, 0, 1)
  const cf = clamp((r.comfort - 40) / 45, 0, 1)
  const quiet = ROOM[r.type].quiet ? clamp(1 - (r.noise - 50) / 25, 0, 1) : clamp(1 - (r.noise - 82) / 25, 0, 1)
  return clamp(0.1 + 0.4 * cf + 0.25 * space + 0.25 * quiet, 0, 1)
}
/** quality points lost to dust in a room that needs clean air */
export function dustLoss(s: State, roomId: number): number {
  const r = s.rooms[roomId]
  if (!r) return 0
  const lim = ROOM[r.type].clean
  return lim === undefined ? 0 : Math.max(0, r.dust - lim) * 2.2
}
