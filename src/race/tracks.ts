import type { TrackDef } from './types'

/**
 * Circuits are authored as a closed polygon of corner vertices [x, y, radius] on a
 * 100 x 100 sheet (y down). Each vertex is rounded off by its radius, which gives
 * real straights, hairpins (two tight vertices) and chicanes (a quick zig-zag).
 * The outline is then resampled to a fixed number of points, denser in the corners,
 * and normalised into 0..1 space. Start/finish is the middle of the first edge.
 */
type V = [number, number, number?]

const PATH_POINTS = 88

function buildPath(verts: V[], n = PATH_POINTS): [number, number][] {
  const m = verts.length
  const dense: [number, number][] = []
  const push = (x: number, y: number) => {
    const l = dense[dense.length - 1]
    if (!l || Math.hypot(l[0] - x, l[1] - y) > 1e-6) dense.push([x, y])
  }
  const lineTo = (x: number, y: number) => {
    const l = dense[dense.length - 1]
    const d = Math.hypot(x - l[0], y - l[1])
    const steps = Math.max(1, Math.ceil(d / 0.5))
    for (let s = 1; s <= steps; s++) push(l[0] + ((x - l[0]) * s) / steps, l[1] + ((y - l[1]) * s) / steps)
  }
  const sx = (verts[0][0] + verts[1][0]) / 2
  const sy = (verts[0][1] + verts[1][1]) / 2
  dense.push([sx, sy])
  for (let k = 1; k <= m; k++) {
    const b = verts[k % m]
    const a = verts[(k - 1 + m) % m]
    const c = verts[(k + 1) % m]
    const la = Math.hypot(a[0] - b[0], a[1] - b[1])
    const lc = Math.hypot(c[0] - b[0], c[1] - b[1])
    const d = Math.min(b[2] ?? 5, la * 0.48, lc * 0.48)
    const p1: [number, number] = [b[0] + ((a[0] - b[0]) / la) * d, b[1] + ((a[1] - b[1]) / la) * d]
    const p2: [number, number] = [b[0] + ((c[0] - b[0]) / lc) * d, b[1] + ((c[1] - b[1]) / lc) * d]
    lineTo(p1[0], p1[1])
    const steps = 20
    for (let s = 1; s <= steps; s++) {
      const t = s / steps
      const u = 1 - t
      push(u * u * p1[0] + 2 * u * t * b[0] + t * t * p2[0], u * u * p1[1] + 2 * u * t * b[1] + t * t * p2[1])
    }
  }
  lineTo(sx, sy)
  dense.pop() // closed: last point equals the first

  // weight = length + turning, so corners keep their shape after resampling
  const N = dense.length
  const w: number[] = [0]
  for (let i = 0; i < N; i++) {
    const p = dense[i]
    const q = dense[(i + 1) % N]
    const r = dense[(i + 2) % N]
    const a1 = Math.atan2(q[1] - p[1], q[0] - p[0])
    const a2 = Math.atan2(r[1] - q[1], r[0] - q[0])
    let da = Math.abs(a2 - a1)
    if (da > Math.PI) da = 2 * Math.PI - da
    w.push(w[i] + Math.hypot(q[0] - p[0], q[1] - p[1]) + da * 16)
  }
  const total = w[N]
  const out: [number, number][] = []
  let j = 0
  for (let i = 0; i < n; i++) {
    const target = (total * i) / n
    while (j < N - 1 && w[j + 1] < target) j++
    const span = w[j + 1] - w[j] || 1
    const t = (target - w[j]) / span
    const p = dense[j]
    const q = dense[(j + 1) % N]
    out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
  }

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const [x, y] of out) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x)
    minY = Math.min(minY, y); maxY = Math.max(maxY, y)
  }
  const sc = 0.88 / Math.max(maxX - minX, maxY - minY)
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  return out.map(([x, y]) => [
    Math.round((0.5 + (x - cx) * sc) * 10000) / 10000,
    Math.round((0.5 + (y - cy) * sc) * 10000) / 10000,
  ])
}

type Meta = Omit<TrackDef, 'path'>

function track(meta: Meta, verts: V[]): TrackDef {
  return { ...meta, path: buildPath(verts) }
}

export const TRACKS: TrackDef[] = [
  // 1 — temple of speed: long straights broken by two chicanes, big final curve
  track(
    { id: 'valdoro', name: 'Autodromo Valdoro', place: 'Valdoro', kind: 'power', laps: 22, lapTime: 82,
      weights: { aero: 0.2, chassis: 0.25, power: 0.55 }, overtaking: 0.8, pitLoss: 21 },
    [[30, 80], [64, 80, 3], [68, 73, 3], [88, 73, 9], [95, 52, 10], [84, 36, 8], [58, 28, 3], [56, 21, 3],
      [30, 14, 8], [10, 22, 10], [6, 50, 12], [8, 80, 18]],
  ),
  // 2 — harbour streets: right angles, a tight hairpin and a sweeping tunnel curve
  track(
    { id: 'portsabre', name: 'Port Sabre Street Circuit', place: 'Port Sabre', kind: 'street', laps: 30, lapTime: 74,
      weights: { aero: 0.45, chassis: 0.42, power: 0.13 }, overtaking: 0.1, pitLoss: 18 },
    [[14, 72], [38, 72, 3], [38, 60, 3], [54, 60, 3], [54, 78, 3], [80, 78, 5], [90, 68, 5], [90, 40, 4],
      [74, 40, 3], [74, 53, 2.6], [67, 53, 2.6], [67, 26, 3], [44, 24, 5], [30, 30, 6], [25, 45, 4],
      [10, 45, 3], [10, 72, 4]],
  ),
  // 3 — old airfield: wide, fast, flowing
  track(
    { id: 'kestrel', name: 'Kestrel Heath Circuit', place: 'Kestrel Heath', kind: 'balanced', laps: 24, lapTime: 88,
      weights: { aero: 0.38, chassis: 0.3, power: 0.32 }, overtaking: 0.55, pitLoss: 20 },
    [[26, 84], [72, 84, 7], [92, 70, 7], [86, 52, 5], [66, 50, 5], [62, 34, 5], [84, 26, 6], [80, 10, 5],
      [40, 10, 7], [30, 24, 4], [40, 36, 4], [30, 48, 5], [10, 40, 6], [6, 60, 6], [20, 66, 5], [14, 84, 6]],
  ),
  // 4 — twisty coastal circuit with a stadium section
  track(
    { id: 'marazul', name: 'Circuito de Marazul', place: 'Marazul', kind: 'downforce', laps: 26, lapTime: 79,
      weights: { aero: 0.52, chassis: 0.3, power: 0.18 }, overtaking: 0.3, pitLoss: 21 },
    [[18, 84], [70, 84, 5], [80, 76, 4], [76, 64, 4], [56, 62, 4], [52, 50, 4], [64, 44, 4], [88, 48, 5],
      [94, 36, 5], [86, 24, 4], [60, 26, 4], [56, 12, 4], [38, 10, 4], [35, 44, 3], [28, 46, 3], [25, 22, 3],
      [17, 20, 3], [13, 56, 5], [6, 66, 5], [8, 84, 5]],
  ),
  // 5 — forest blast out to a far hairpin, then a tight stadium complex
  track(
    { id: 'tannwald', name: 'Tannwald Ring', place: 'Tannwald', kind: 'balanced', laps: 23, lapTime: 91,
      weights: { aero: 0.3, chassis: 0.32, power: 0.38 }, overtaking: 0.65, pitLoss: 19 },
    [[34, 58, 5], [62, 44, 10], [92, 40, 4], [95, 50, 3.5], [70, 58, 6], [62, 74, 6], [46, 84, 5], [32, 80, 4],
      [27, 91, 3.5], [13, 91, 4], [10, 70, 5], [28, 70, 4]],
  ),
  // 6 — the snake: a long run of esses
  track(
    { id: 'sunaga', name: 'Sunaga International Circuit', place: 'Sunaga', kind: 'downforce', laps: 24, lapTime: 93,
      weights: { aero: 0.5, chassis: 0.28, power: 0.22 }, overtaking: 0.35, pitLoss: 22 },
    [[20, 86], [74, 86, 6], [90, 76, 6], [90, 58, 5], [76, 52, 4], [80, 40, 4], [92, 32, 5], [86, 14, 6],
      [66, 12, 5], [58, 22, 4], [48, 12, 4], [38, 22, 4], [28, 12, 4], [14, 16, 6], [8, 36, 6], [18, 48, 5],
      [56, 52, 5], [62, 62, 4], [54, 70, 4], [14, 66, 5], [8, 76, 5], [10, 86, 5]],
  ),
  // 7 — desert plateau: one enormous back straight
  track(
    { id: 'redmesa', name: 'Red Mesa Raceway', place: 'Red Mesa', kind: 'power', laps: 21, lapTime: 96,
      weights: { aero: 0.25, chassis: 0.25, power: 0.5 }, overtaking: 0.75, pitLoss: 20 },
    [[20, 76], [80, 76, 6], [92, 64, 7], [86, 50, 5], [70, 50, 4], [62, 40, 4], [72, 30, 4], [90, 28, 5],
      [92, 14, 5], [76, 10, 5], [14, 22, 7], [6, 36, 6], [14, 48, 5], [30, 46, 5], [38, 58, 5], [24, 64, 4],
      [10, 62, 4], [8, 76, 5]],
  ),
  // 8 — rolling hills: flowing bean with an inner loop
  track(
    { id: 'vallumiere', name: 'Circuit de Val-Lumiere', place: 'Val-Lumiere', kind: 'balanced', laps: 25, lapTime: 85,
      weights: { aero: 0.36, chassis: 0.34, power: 0.3 }, overtaking: 0.5, pitLoss: 21 },
    [[30, 80], [74, 80, 7], [90, 66, 8], [84, 48, 6], [66, 44, 5], [60, 56, 4], [48, 56, 4], [44, 40, 5],
      [58, 26, 6], [80, 24, 5], [84, 12, 4], [70, 8, 4], [30, 12, 8], [12, 26, 8], [18, 42, 5], [10, 56, 5],
      [14, 80, 7]],
  ),
  // 9 — royal park triangle: three straights and a bus-stop chicane
  track(
    { id: 'drakenhof', name: 'Drakenhof Park', place: 'Drakenhof', kind: 'power', laps: 20, lapTime: 104,
      weights: { aero: 0.22, chassis: 0.28, power: 0.5 }, overtaking: 0.7, pitLoss: 19 },
    [[14, 80], [56, 80, 3], [59, 73, 3], [66, 73, 3], [69, 80, 3], [88, 80, 6], [94, 70, 6], [62, 16, 5],
      [52, 10, 5], [44, 18, 5], [36, 40, 5], [24, 44, 4], [20, 56, 4], [6, 70, 6], [8, 80, 5]],
  ),
  // 10 — night race round the marina: block after block of ninety-degree corners
  track(
    { id: 'azzurra', name: 'Marina Azzurra Street Circuit', place: 'Azzurra Bay', kind: 'street', laps: 28, lapTime: 99,
      weights: { aero: 0.4, chassis: 0.42, power: 0.18 }, overtaking: 0.2, pitLoss: 23 },
    [[10, 84, 3], [50, 84, 3], [50, 72, 3], [64, 72, 3], [64, 84, 3], [90, 84, 4], [90, 60, 3], [78, 60, 3],
      [78, 44, 3], [92, 44, 3], [94, 28, 6], [84, 14, 6], [70, 16, 3], [70, 30, 3], [56, 30, 3], [56, 12, 3],
      [30, 12, 4], [30, 28, 3], [42, 28, 3], [42, 46, 3], [24, 46, 3], [24, 60, 3], [10, 60, 3]],
  ),
  // 11 — parkland roads looping a lake: quick, bumpy, walls close
  track(
    { id: 'kirrawong', name: 'Lake Kirrawong Park Circuit', place: 'Kirrawong', kind: 'street', laps: 27, lapTime: 80,
      weights: { aero: 0.34, chassis: 0.4, power: 0.26 }, overtaking: 0.3, pitLoss: 19 },
    [[26, 84], [70, 84, 6], [90, 74, 7], [94, 50, 6], [84, 36, 4], [88, 24, 4], [78, 12, 5], [52, 12, 4],
      [48, 20, 3], [40, 20, 3], [36, 12, 4], [18, 14, 6], [8, 30, 6], [12, 52, 5], [6, 66, 5], [12, 84, 6]],
  ),
  // 12 — technical infield folded inside a fast outer loop
  track(
    { id: 'mizutori', name: 'Mizutori Speedway', place: 'Mizutori', kind: 'downforce', laps: 25, lapTime: 87,
      weights: { aero: 0.48, chassis: 0.32, power: 0.2 }, overtaking: 0.4, pitLoss: 20 },
    [[24, 84], [76, 84, 6], [90, 74, 6], [88, 58, 5], [72, 56, 4], [66, 68, 4], [50, 68, 4], [46, 54, 4],
      [60, 44, 5], [86, 42, 5], [92, 28, 6], [82, 14, 6], [62, 12, 5], [54, 26, 4], [40, 30, 4], [34, 16, 5],
      [18, 14, 6], [8, 28, 6], [14, 42, 5], [30, 44, 4], [32, 58, 4], [14, 62, 5], [8, 74, 5], [10, 84, 6]],
  ),
  // 13 — seaside dunes: short, busy, never straight for long
  track(
    { id: 'sandhaven', name: 'Sandhaven Dunes Circuit', place: 'Sandhaven', kind: 'downforce', laps: 32, lapTime: 71,
      weights: { aero: 0.5, chassis: 0.32, power: 0.18 }, overtaking: 0.25, pitLoss: 17 },
    [[24, 80], [62, 80, 5], [70, 70, 4], [62, 60, 4], [40, 58, 4], [34, 48, 4], [44, 40, 4], [70, 44, 5],
      [82, 56, 4], [80, 76, 5], [92, 80, 4], [95, 60, 5], [92, 26, 7], [76, 10, 8], [54, 14, 6], [50, 28, 4],
      [36, 30, 4], [30, 16, 4], [14, 14, 6], [8, 30, 6], [20, 46, 5], [10, 60, 5], [10, 80, 6]],
  ),
  // 14 — desert showpiece: two huge straights joined by a hairpin
  track(
    { id: 'alzafira', name: 'Al Zafira Desert Circuit', place: 'Al Zafira', kind: 'power', laps: 22, lapTime: 100,
      weights: { aero: 0.26, chassis: 0.26, power: 0.48 }, overtaking: 0.85, pitLoss: 22 },
    [[14, 82], [84, 82, 4], [94, 76, 4], [90, 66, 4], [40, 60, 5], [30, 52, 5], [40, 42, 5], [78, 46, 6],
      [92, 36, 6], [88, 18, 6], [70, 10, 6], [50, 18, 5], [40, 10, 5], [22, 12, 6], [10, 26, 7], [14, 44, 5],
      [6, 60, 6], [6, 82, 6]],
  ),
]

export function trackById(id: string): TrackDef {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0]
}
