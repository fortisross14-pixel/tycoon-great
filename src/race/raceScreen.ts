import './race.css'
import type { CarResult, Entrant, RaceEvent, RaceResult, TrackDef } from './types'

export interface RaceScreenOpts {
  track: TrackDef
  entrants: Entrant[]
  result: RaceResult
  round: number; rounds: number; seriesName: string
  /** karts (the two lowest series) instead of open-wheel racing cars */
  kart?: boolean
  /** emoji of the player's team, shown on the name tag of the player's cars */
  logo?: string
  /** called once, when the player presses Continue on the results page */
  onDone: () => void
}

// ---------------------------------------------------------------- track geometry

export interface TrackGeom {
  /** dense closed polyline through the circuit, unit space */
  xs: number[]
  ys: number[]
  /** cumulative length at each dense point; cum[n] is the full lap */
  cum: number[]
  total: number
  minX: number; maxX: number; minY: number; maxY: number
  /** +1 / -1: which side of the racing line the pit lane (infield) is on */
  inside: number
}

/** centripetal Catmull-Rom through a closed loop */
export function buildTrackGeom(path: [number, number][], sub = 10): TrackGeom {
  const n = path.length
  const xs: number[] = []
  const ys: number[] = []
  const knot = (a: [number, number], b: [number, number]) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) + 1e-6
  for (let i = 0; i < n; i++) {
    const p0 = path[(i - 1 + n) % n], p1 = path[i], p2 = path[(i + 1) % n], p3 = path[(i + 2) % n]
    const t0 = 0, t1 = t0 + knot(p0, p1), t2 = t1 + knot(p1, p2), t3 = t2 + knot(p2, p3)
    for (let s = 0; s < sub; s++) {
      const t = t1 + ((t2 - t1) * s) / sub
      for (let d = 0; d < 2; d++) {
        const a1 = ((t1 - t) / (t1 - t0)) * p0[d] + ((t - t0) / (t1 - t0)) * p1[d]
        const a2 = ((t2 - t) / (t2 - t1)) * p1[d] + ((t - t1) / (t2 - t1)) * p2[d]
        const a3 = ((t3 - t) / (t3 - t2)) * p2[d] + ((t - t2) / (t3 - t2)) * p3[d]
        const b1 = ((t2 - t) / (t2 - t0)) * a1 + ((t - t0) / (t2 - t0)) * a2
        const b2 = ((t3 - t) / (t3 - t1)) * a2 + ((t - t1) / (t3 - t1)) * a3
        const c = ((t2 - t) / (t2 - t1)) * b1 + ((t - t1) / (t2 - t1)) * b2
        ;(d === 0 ? xs : ys).push(c)
      }
    }
  }
  const m = xs.length
  const cum = [0]
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  let cx = 0, cy = 0
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m
    cum.push(cum[i] + Math.hypot(xs[j] - xs[i], ys[j] - ys[i]))
    minX = Math.min(minX, xs[i]); maxX = Math.max(maxX, xs[i])
    minY = Math.min(minY, ys[i]); maxY = Math.max(maxY, ys[i])
    cx += xs[i] / m; cy += ys[i] / m
  }
  const g: TrackGeom = { xs, ys, cum, total: cum[m] || 1, minX, maxX, minY, maxY, inside: 1 }
  const s = geomAt(g, 0)
  g.inside = s.nx * (cx - s.x) + s.ny * (cy - s.y) >= 0 ? 1 : -1
  return g
}

interface GeomPoint { x: number; y: number; nx: number; ny: number }

function geomAt(g: TrackGeom, frac: number): GeomPoint {
  const m = g.xs.length
  let f = frac % 1
  if (f < 0) f += 1
  const target = f * g.total
  let lo = 0, hi = m
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (g.cum[mid] <= target) lo = mid
    else hi = mid
  }
  const j = (lo + 1) % m
  const seg = g.cum[lo + 1] - g.cum[lo] || 1e-9
  const t = (target - g.cum[lo]) / seg
  const dx = g.xs[j] - g.xs[lo], dy = g.ys[j] - g.ys[lo]
  const len = Math.hypot(dx, dy) || 1e-9
  return { x: g.xs[lo] + dx * t, y: g.ys[lo] + dy * t, nx: -dy / len, ny: dx / len }
}

/** unit space -> canvas: x * s + ox, y * s + oy; w is the track width in px */
export interface View { ox: number; oy: number; s: number; w: number }

function fitView(g: TrackGeom, w: number, h: number, pad: number): View {
  const bw = g.maxX - g.minX || 1, bh = g.maxY - g.minY || 1
  const s = Math.max(1, Math.min((w - pad * 2) / bw, (h - pad * 2) / bh))
  const trackW = Math.max(5, Math.min(15, s * 0.021))
  return { s, w: trackW, ox: w / 2 - ((g.minX + g.maxX) / 2) * s, oy: h / 2 - ((g.minY + g.maxY) / 2) * s }
}

/** track width in unit space under the follow camera (a little fatter than life, so the cars read) */
const FOLLOW_TRACK = 0.032
const PIT_SPAN = 0.05 // the pit lane runs alongside the last 5% of the lap

function pitLateral(w: number): number {
  return Math.max(0, Math.min(1, w / 0.16, (1 - w) / 0.16))
}

interface Palette { asphalt: string; kerbA: string; kerbB: string; pit: string; line: string; text: string; gold: string; bg: string }

function strokeLoop(ctx: CanvasRenderingContext2D, g: TrackGeom, v: View) {
  ctx.beginPath()
  for (let i = 0; i < g.xs.length; i++) {
    const x = v.ox + g.xs[i] * v.s, y = v.oy + g.ys[i] * v.s
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.stroke()
}

/**
 * Draws the circuit (ribbon, kerbs, pit lane, start line). Without `view` it is fitted
 * into the w x h area; with `view` it is drawn with that scale and offset (follow camera).
 */
export function drawTrackMap(
  ctx: CanvasRenderingContext2D, g: TrackGeom, w: number, h: number,
  opts: { pad?: number; pal?: Partial<Palette>; pitLane?: boolean; view?: View } = {},
): View {
  const pal: Palette = {
    asphalt: '#2b3542', kerbA: '#e8edf2', kerbB: '#ff5a36', pit: '#3a4757', line: '#e8edf2',
    text: '#e8edf2', gold: '#ffd23f', bg: '#0e1217', ...opts.pal,
  }
  const v = opts.view ?? fitView(g, w, h, opts.pad ?? 28)
  const big = v.w > 20 // close-up: proportions tuned for a wide ribbon
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  if (big) {
    // verge either side of the circuit
    ctx.strokeStyle = 'rgba(61,220,151,0.055)'
    ctx.lineWidth = v.w * 2.1
    strokeLoop(ctx, g, v)
  }
  // soft glow under the circuit
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'
  ctx.lineWidth = v.w + (big ? v.w * 0.5 : 12)
  strokeLoop(ctx, g, v)

  if (opts.pitLane !== false) {
    ctx.strokeStyle = pal.pit
    ctx.lineWidth = Math.max(2.5, v.w * 0.5)
    ctx.beginPath()
    const steps = 28
    for (let i = 0; i <= steps; i++) {
      const wv = i / steps
      const p = geomAt(g, -PIT_SPAN + PIT_SPAN * wv)
      const off = pitLateral(wv) * v.w * 1.35 * g.inside
      const x = v.ox + p.x * v.s + p.nx * off, y = v.oy + p.y * v.s + p.ny * off
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }

  // kerb edge: pale band with accent dashes, then the asphalt on top
  ctx.lineCap = 'butt'
  ctx.strokeStyle = pal.kerbA
  ctx.lineWidth = v.w + (big ? v.w * 0.16 : 3.5)
  strokeLoop(ctx, g, v)
  ctx.strokeStyle = pal.kerbB
  const dash = big ? v.w * 0.3 : v.w * 0.9
  ctx.setLineDash([dash, dash])
  strokeLoop(ctx, g, v)
  ctx.setLineDash([])
  ctx.strokeStyle = pal.asphalt
  ctx.lineWidth = v.w
  strokeLoop(ctx, g, v)

  // start / finish line
  const s = geomAt(g, 0)
  const sx = v.ox + s.x * v.s, sy = v.oy + s.y * v.s
  const half = v.w / 2 + (big ? v.w * 0.08 : 3)
  ctx.strokeStyle = pal.line
  ctx.lineWidth = Math.max(2, Math.min(6, v.w * 0.28))
  ctx.beginPath()
  ctx.moveTo(sx - s.nx * half, sy - s.ny * half)
  ctx.lineTo(sx + s.nx * half, sy + s.ny * half)
  ctx.stroke()
  // direction arrow just past the line
  const k = big ? 1.8 : 1
  const a = geomAt(g, big ? 0.006 : 0.012)
  const ax = v.ox + a.x * v.s, ay = v.oy + a.y * v.s
  const tx = a.ny, ty = -a.nx // forward tangent
  const out = -g.inside * (v.w / 2 + (big ? v.w * 0.08 : 0) + 9 * k)
  const bx = ax + a.nx * out, by = ay + a.ny * out
  ctx.fillStyle = pal.line
  ctx.beginPath()
  ctx.moveTo(bx + tx * 5 * k, by + ty * 5 * k)
  ctx.lineTo(bx - tx * 4 * k + a.nx * 4 * k, by - ty * 4 * k + a.ny * 4 * k)
  ctx.lineTo(bx - tx * 4 * k - a.nx * 4 * k, by - ty * 4 * k - a.ny * 4 * k)
  ctx.closePath()
  ctx.fill()
  return v
}

// ---------------------------------------------------------------- car sprites

function spriteParts(ctx: CanvasRenderingContext2D, L: number, kart: boolean, part: 'wheels' | 'wings' | 'body') {
  const r = (x0: number, x1: number, hw: number) => ctx.rect(x0 * L, -hw * L, (x1 - x0) * L, hw * 2 * L)
  const wheel = (cx: number, cy: number, len: number, wid: number) =>
    ctx.rect((cx - len / 2) * L, (cy - wid / 2) * L, len * L, wid * L)
  if (kart) {
    if (part === 'wheels') {
      for (const sy of [-1, 1]) { wheel(-0.27, sy * 0.3, 0.24, 0.15); wheel(0.25, sy * 0.28, 0.2, 0.12) }
    } else if (part === 'wings') {
      r(-0.5, -0.4, 0.27) // rear bumper
      r(0.38, 0.5, 0.25) // front bumper
    } else {
      // floor tray with side pods
      ctx.moveTo(-0.4 * L, -0.15 * L)
      ctx.lineTo(-0.1 * L, -0.21 * L)
      ctx.lineTo(0.12 * L, -0.21 * L)
      ctx.lineTo(0.4 * L, -0.1 * L)
      ctx.lineTo(0.4 * L, 0.1 * L)
      ctx.lineTo(0.12 * L, 0.21 * L)
      ctx.lineTo(-0.1 * L, 0.21 * L)
      ctx.lineTo(-0.4 * L, 0.15 * L)
      ctx.closePath()
    }
    return
  }
  if (part === 'wheels') {
    for (const sy of [-1, 1]) { wheel(-0.27, sy * 0.18, 0.21, 0.115); wheel(0.25, sy * 0.175, 0.18, 0.1) }
  } else if (part === 'wings') {
    r(-0.5, -0.41, 0.17) // rear wing
    r(0.4, 0.5, 0.2) // front wing
  } else {
    ctx.moveTo(-0.43 * L, -0.06 * L)
    ctx.lineTo(-0.16 * L, -0.115 * L)
    ctx.lineTo(0.06 * L, -0.105 * L)
    ctx.lineTo(0.2 * L, -0.045 * L)
    ctx.lineTo(0.46 * L, -0.028 * L)
    ctx.lineTo(0.46 * L, 0.028 * L)
    ctx.lineTo(0.2 * L, 0.045 * L)
    ctx.lineTo(0.06 * L, 0.105 * L)
    ctx.lineTo(-0.16 * L, 0.115 * L)
    ctx.lineTo(-0.43 * L, 0.06 * L)
    ctx.closePath()
  }
}

/** top-down car (or kart) of length L centred on x,y and pointing along `ang` */
function drawCarSprite(
  ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, L: number,
  color: string, helmet: string, kart: boolean, edge: string, edgeW: number,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(ang)
  ctx.lineJoin = 'round'
  // silhouette outline first, everything else is filled over it
  ctx.strokeStyle = edge
  ctx.lineWidth = edgeW * 2
  ctx.beginPath()
  spriteParts(ctx, L, kart, 'wheels')
  spriteParts(ctx, L, kart, 'wings')
  spriteParts(ctx, L, kart, 'body')
  ctx.stroke()
  ctx.fillStyle = '#0b0e12'
  ctx.beginPath()
  spriteParts(ctx, L, kart, 'wheels')
  ctx.fill()
  ctx.beginPath()
  spriteParts(ctx, L, kart, 'wings')
  ctx.fillStyle = color
  ctx.fill()
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.fill()
  ctx.fillStyle = color
  ctx.beginPath()
  spriteParts(ctx, L, kart, 'body')
  ctx.fill()
  if (L >= 9) {
    // cockpit / seat, then the helmet
    ctx.fillStyle = 'rgba(0,0,0,0.5)'
    ctx.beginPath()
    if (kart) ctx.rect(-0.3 * L, -0.11 * L, 0.3 * L, 0.22 * L)
    else ctx.ellipse(-0.04 * L, 0, 0.12 * L, 0.06 * L, 0, 0, Math.PI * 2)
    ctx.fill()
    if (kart) {
      // steering column
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'
      ctx.lineWidth = Math.max(1, L * 0.05)
      ctx.beginPath()
      ctx.moveTo(0.02 * L, 0)
      ctx.lineTo(0.3 * L, 0)
      ctx.stroke()
    }
  }
  ctx.fillStyle = helmet
  ctx.beginPath()
  ctx.arc((kart ? -0.1 : -0.05) * L, 0, Math.max(1, (kart ? 0.105 : 0.055) * L), 0, Math.PI * 2)
  ctx.fill()
  if (L >= 14) {
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'
    ctx.lineWidth = 1
    ctx.stroke()
  }
  ctx.restore()
}

// ---------------------------------------------------------------- small DOM helpers

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}

function fmtTime(t: number): string {
  if (!(t > 0)) return '-'
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`
}

function initials(driver: string): string {
  const parts = driver.replace(/\./g, ' ').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function textOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return '#fff'
  const v = parseInt(m[1], 16)
  const l = 0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)
  return l > 150 ? '#10151b' : '#ffffff'
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const ease = (t: number) => t * t * (3 - 2 * t)
const KIND_LABEL: Record<TrackDef['kind'], string> = {
  power: 'Power circuit', downforce: 'Downforce circuit', balanced: 'Balanced circuit', street: 'Street circuit',
}

// ---------------------------------------------------------------- car timelines

interface CarTL {
  e: Entrant
  res: CarResult | undefined
  /** race clock (in leader laps) at which this car completed lap k */
  U: number[]
  pit: Set<number>
  retired: boolean
  /** how far into its last lap a retiring car gets, in clock laps */
  retAfter: number
  ini: string
  ink: string
}

interface CarState { p: number; lat: number; alpha: number; out: boolean; pit: boolean; done: boolean }

function hash01(s: string): number {
  let x = 2166136261
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619)
  return ((x >>> 0) % 10000) / 10000
}

function buildTimelines(o: RaceScreenOpts): CarTL[] {
  const { track, result } = o
  const lt = track.lapTime || 90
  const resById = new Map(result.results.map((r) => [r.id, r]))
  const given = (result as RaceResult & { pitLaps?: Record<string, number[]> }).pitLaps
  return o.entrants.map((e) => {
    const U: number[] = []
    for (let k = 0; k < result.frames.length; k++) {
      const g = result.frames[k].gap[e.id]
      if (g === undefined || !result.frames[k].order.includes(e.id)) break
      U.push(k + g / lt)
    }
    const res = resById.get(e.id)
    const pit = new Set<number>(given?.[e.id] ?? [])
    if (!given) {
      // no stop data supplied: a lap that suddenly costs most of a pit-lane trip is a stop
      // (the leader reference advances exactly one lap per frame)
      for (let k = 1; k < U.length; k++) {
        const extra = (U[k] - U[k - 1] - 1) * lt
        if (!result.frames[k].safetyCar && extra > track.pitLoss * 0.75 && pit.size < 3) pit.add(k)
      }
    }
    return {
      e, res, U, pit,
      retired: res ? res.status !== 'finished' : U.length < result.frames.length,
      retAfter: 0.15 + hash01(e.id + result.trackId) * 0.6,
      ini: initials(e.driver),
      ink: textOn(e.color),
    }
  })
}

function carState(c: CarTL, u: number, track: TrackDef, scLap: (k: number) => boolean): CarState {
  const U = c.U
  const K = U.length - 1
  const st: CarState = { p: 0, lat: 0, alpha: 1, out: false, pit: false, done: false }
  if (K < 0) { st.alpha = 0; st.out = true; return st }
  if (u <= U[0]) {
    st.p = u - U[0]
    return st
  }
  if (u >= U[K]) {
    const slope = K >= 1 ? clamp(1 / (U[K] - U[K - 1]), 0.75, 1.05) : 1
    if (c.retired) {
      const stopAt = U[K] + c.retAfter
      st.p = K + Math.min(u - U[K], c.retAfter) * slope
      st.out = u >= stopAt
      st.alpha = 1 - clamp((u - stopAt) / 0.6, 0, 1)
    } else {
      st.p = K + (u - U[K]) * slope * 0.8
      st.done = true
    }
    return st
  }
  let k = Math.min(K - 1, Math.max(0, Math.floor(u) - 1))
  while (k > 0 && U[k] > u) k--
  while (k < K - 1 && U[k + 1] <= u) k++
  const a = U[k], b = U[k + 1]
  const dur = b - a
  if (c.pit.has(k + 1)) {
    const lt = track.lapTime || 90
    const est = (track.pitLoss * (scLap(k + 1) ? 0.55 : 1) + 3) / lt
    const normal = Math.max(dur - est, dur * 0.6)
    const u1 = a + normal * (1 - PIT_SPAN)
    if (u < u1) {
      st.p = k + (u - a) / normal
    } else {
      const w = clamp((u - u1) / (b - u1), 0, 1)
      const s = w < 0.3 ? 0.55 * ease(w / 0.3) : w < 0.62 ? 0.55 : 0.55 + 0.45 * ease((w - 0.62) / 0.38)
      st.p = k + 1 - PIT_SPAN + PIT_SPAN * s
      st.lat = pitLateral(s)
      st.pit = true
    }
  } else {
    st.p = k + (u - a) / dur
  }
  return st
}

// ---------------------------------------------------------------- the overlay

export function openRaceScreen(parent: HTMLElement, o: RaceScreenOpts): { close(): void } {
  const { track, result } = o
  const laps = Math.max(1, result.frames.length - 1)
  const lt = track.lapTime || 90
  const entById = new Map(o.entrants.map((e) => [e.id, e]))
  const hasPlayer = o.entrants.some((e) => e.isPlayer)

  const root = h('div', 'rc-overlay')
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-label', `Race day: ${track.name}`)

  // ---- header (shared by all three phases)
  const head = h('header', 'rc-head')
  const headL = h('div', 'rc-head-l')
  headL.append(h('span', 'rc-round', `R${o.round}/${o.rounds}`), h('span', 'rc-series', o.seriesName))
  const headC = h('div', 'rc-head-c')
  headC.append(h('h1', 'rc-circuit', track.name), h('span', 'rc-place', track.place))
  const headR = h('div', 'rc-head-r')
  const scChip = h('span', 'rc-chip rc-chip-sc', 'Safety car')
  scChip.hidden = true
  const kindChip = h('span', `rc-chip rc-chip-${track.kind}`, KIND_LABEL[track.kind] ?? track.kind)
  const lapEl = h('span', 'rc-lap', 'Qualifying')
  headR.append(scChip, kindChip, lapEl)
  head.append(headL, headC, headR)
  const body = h('main', 'rc-body')
  root.append(head, body)
  parent.appendChild(root)

  let closed = false
  let doneCalled = false
  let stopRace: (() => void) | null = null

  function close() {
    if (closed) return
    closed = true
    stopRace?.()
    stopRace = null
    root.remove()
  }

  const button = (label: string, cls: string, fn: () => void) => {
    const b = h('button', `rc-btn ${cls}`, label)
    b.type = 'button'
    b.addEventListener('click', fn)
    return b
  }

  // ================================================================ (a) qualifying
  function showQuali() {
    lapEl.textContent = 'Qualifying'
    const wrap = h('section', 'rc-quali')
    const top = h('div', 'rc-quali-top')
    const titles = h('div')
    titles.append(h('h2', 'rc-h2', 'Starting grid'),
      h('p', 'rc-sub', `${laps} laps · reference lap ${fmtTime(lt)} · ${KIND_LABEL[track.kind] ?? ''}`))
    const actions = h('div', 'rc-actions')
    const go = button('Lights out', 'rc-btn-primary', showRace)
    actions.append(button('Skip to result', 'rc-btn-ghost', showResults), go)
    top.append(titles, actions)

    const grid = h('ol', 'rc-grid')
    const pole = result.qualiTimes[result.grid[0]] ?? 0
    result.grid.forEach((id, i) => {
      const e = entById.get(id)
      if (!e) return
      const li = h('li', 'rc-slot' + (e.isPlayer ? ' rc-me' : '') + (i % 2 ? ' rc-slot-r' : ''))
      const bar = h('span', 'rc-bar')
      bar.style.background = e.color
      const who = h('span', 'rc-who')
      who.append(h('span', 'rc-driver', e.driver), h('span', 'rc-team', e.teamName))
      const t = result.qualiTimes[id]
      const time = h('span', 'rc-time')
      time.append(h('span', 'rc-t1', fmtTime(t)), h('span', 'rc-t2', i === 0 ? 'POLE' : `+${(t - pole).toFixed(3)}`))
      li.append(h('span', 'rc-pos', String(i + 1)), bar, who, time)
      grid.append(li)
    })
    wrap.append(top, grid)
    body.replaceChildren(wrap)
    go.focus()
  }

  // ================================================================ (b) the race
  function showRace() {
    if (closed) return
    const cars = buildTimelines(o)
    const scLap = (k: number) => !!result.frames[k]?.safetyCar
    const geom = buildTrackGeom(track.path)
    const cs = getComputedStyle(root)
    const cv = (name: string, fb: string) => cs.getPropertyValue(name).trim() || fb
    const pal = {
      kerbB: cv('--accent', '#ff5a36'), gold: cv('--accent2', '#ffd23f'), text: cv('--text', '#e8edf2'),
      bg: cv('--bg', '#0e1217'),
    }

    const wrap = h('section', 'rc-race')
    const map = h('div', 'rc-map')
    const canvas = h('canvas', 'rc-canvas')
    const flag = h('div', 'rc-flag', 'Safety car')
    map.append(canvas, flag)

    const tower = h('aside', 'rc-tower')
    const towerHead = h('div', 'rc-tower-head')
    towerHead.append(h('span', '', 'Pos'), h('span', '', 'Driver'), h('span', 'rc-th-gap', 'Gap'))
    const list = h('div', 'rc-tower-list')
    tower.append(towerHead, list)
    const rows = new Map<string, { el: HTMLElement; pos: HTMLElement; gap: HTMLElement; idx: number; txt: string; cls: string }>()
    for (const c of cars) {
      const el = h('div', 'rc-row' + (c.e.isPlayer ? ' rc-me' : ''))
      const bar = h('span', 'rc-bar')
      bar.style.background = c.e.color
      const pos = h('span', 'rc-pos', '')
      const who = h('span', 'rc-who')
      who.append(h('span', 'rc-driver', c.e.driver), h('span', 'rc-team', c.e.teamName))
      const gap = h('span', 'rc-gap', '')
      el.append(pos, bar, who, gap)
      list.append(el)
      rows.set(c.e.id, { el, pos, gap, idx: -1, txt: '', cls: '' })
    }

    const ticker = h('div', 'rc-ticker')
    ticker.setAttribute('aria-live', 'polite')
    const controls = h('div', 'rc-controls')
    const playBtn = button('Pause', 'rc-btn-primary rc-play', () => setPlaying(!playing))
    const speeds = h('div', 'rc-speeds')
    const speedBtns = [1, 4, 16].map((s) => {
      const b = button(`${s}×`, 'rc-btn-seg', () => setSpeed(s))
      speeds.append(b)
      return { s, b }
    })
    const camBtn = button('', 'rc-cam', () => setFollow(!follow))
    const camLabel = h('span', '', 'Follow')
    camBtn.append(h('span', 'rc-cam-pre', 'View: '), camLabel)
    camBtn.title = 'Switch between the follow camera and the whole circuit (V)'
    const hint = h('span', 'rc-hint', 'Space: pause · V: view')
    const skipBtn = button('Skip', 'rc-btn-ghost rc-skip', showResults)
    skipBtn.append(h('span', 'rc-skip-long', ' to result'))
    controls.append(playBtn, speeds, camBtn, hint, skipBtn)
    wrap.append(map, tower, ticker, controls)
    body.replaceChildren(wrap)

    // ---- state
    let u = 0
    let playing = true
    let speed = 1
    let raf = 0
    let lastT = 0
    let lastTower = -1e9
    let rowH = 30
    let view: View = { ox: 0, oy: 0, s: 1, w: 8 }
    let cw = 0, ch = 0, dpr = 1
    // follow camera: zoomed in on the player's car, with the whole circuit as a minimap
    const kart = !!o.kart
    let follow = true
    try { follow = localStorage.getItem('rc-cam') !== 'overview' } catch { /* storage unavailable */ }
    let followW = 44 // track width in px at zoom 1
    let zoom = 1 // eases out at the faster replay speeds
    let camId = ''
    let camDX = 0, camDY = 0 // unit-space offset that decays after the camera changes car
    let frameDt = 0
    const mini = document.createElement('canvas')
    let miniView: View = { ox: 0, oy: 0, s: 1, w: 2 }
    let miniW = 0, miniH = 0
    let v0: View = view // last follow view
    const latOf = new Map(o.entrants.map((e) => [e.id, hash01(e.id + '|lat') - 0.5]))
    const layer = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    const maxGap = Math.max(0, ...result.results.filter((r) => r.status === 'finished').map((r) => r.gap))
    const uEnd = laps + clamp(maxGap / lt + 0.1, 0.3, 0.7)
    let shownSc = false
    let lapText = ''

    // events, each with the clock time at which it appears
    const perLap = new Map<number, number>()
    for (const ev of result.events) if (ev.kind !== 'finish' && ev.lap >= 1) perLap.set(ev.lap, (perLap.get(ev.lap) ?? 0) + 1)
    const seen = new Map<number, number>()
    const carById = new Map(cars.map((c) => [c.e.id, c]))
    let fin = 0
    const timed: { at: number; ev: RaceEvent }[] = result.events.map((ev) => {
      if (ev.kind === 'finish') return { at: laps + 0.03 * fin++, ev }
      if (ev.lap < 1) return { at: 0, ev }
      const lap = Math.min(laps, ev.lap)
      const i = (seen.get(ev.lap) ?? 0) + 1
      seen.set(ev.lap, i)
      const c = ev.carId ? carById.get(ev.carId) : undefined
      let at = lap - 0.65 + (0.6 * i) / ((perLap.get(ev.lap) ?? 1) + 1)
      // tie the call to what the map shows: the car stopping on track, or diving into the pits
      if (c && (ev.kind === 'dnf' || ev.kind === 'crash') && c.retired && c.U.length === lap) at = c.U[lap - 1] + c.retAfter
      else if (c && ev.kind === 'pit' && c.U[lap] !== undefined) at = Math.min(c.U[lap] - 0.05, lap + 0.4)
      return { at: Math.min(at, laps + 0.2), ev }
    })
    timed.sort((a, b) => a.at - b.at)
    let evIdx = 0

    function setPlaying(p: boolean) {
      playing = p
      playBtn.textContent = p ? 'Pause' : 'Play'
      playBtn.setAttribute('aria-pressed', String(!p))
      wrap.classList.toggle('rc-paused', !p)
    }
    function setSpeed(s: number) {
      speed = s
      for (const x of speedBtns) {
        x.b.classList.toggle('rc-on', x.s === s)
        x.b.setAttribute('aria-pressed', String(x.s === s))
      }
    }
    setSpeed(1)
    function setFollow(f: boolean) {
      follow = f
      camLabel.textContent = f ? 'Follow' : 'Overview'
      camBtn.setAttribute('aria-label', `View: ${f ? 'follow camera' : 'whole circuit'}. Press to switch.`)
      map.classList.toggle('rc-follow', f)
      camId = ''
      try { localStorage.setItem('rc-cam', f ? 'follow' : 'overview') } catch { /* storage unavailable */ }
      if (cw) render(true)
    }

    function layout() {
      const r = map.getBoundingClientRect()
      dpr = Math.min(3, window.devicePixelRatio || 1)
      cw = Math.max(50, Math.floor(r.width))
      ch = Math.max(50, Math.floor(r.height))
      canvas.width = layer.width = Math.round(cw * dpr)
      canvas.height = layer.height = Math.round(ch * dpr)
      const lc = layer.getContext('2d')
      if (lc) {
        lc.setTransform(dpr, 0, 0, dpr, 0, 0)
        lc.clearRect(0, 0, cw, ch)
        view = drawTrackMap(lc, geom, cw, ch, { pad: Math.max(22, Math.min(cw, ch) * 0.07), pal })
      }
      followW = clamp(Math.min(cw, ch) * 0.1, 26, 46)
      // minimap: a plain outline of the circuit, drawn once
      const bw = geom.maxX - geom.minX || 1, bh = geom.maxY - geom.minY || 1
      miniW = Math.round(clamp(cw * 0.3, 84, 290))
      miniH = Math.round(Math.min(ch * 0.42, clamp((miniW * bh) / bw, miniW * 0.5, miniW)))
      const mp = Math.max(7, miniW * 0.07)
      const ms = Math.min((miniW - mp * 2) / bw, (miniH - mp * 2) / bh)
      miniView = {
        s: ms, w: clamp(miniW / 55, 2, 3.5),
        ox: miniW / 2 - ((geom.minX + geom.maxX) / 2) * ms, oy: miniH / 2 - ((geom.minY + geom.maxY) / 2) * ms,
      }
      mini.width = Math.round(miniW * dpr)
      mini.height = Math.round(miniH * dpr)
      const mc = mini.getContext('2d')
      if (mc) {
        mc.setTransform(dpr, 0, 0, dpr, 0, 0)
        mc.fillStyle = 'rgba(8,11,15,0.72)'
        mc.beginPath()
        if (mc.roundRect) mc.roundRect(0, 0, miniW, miniH, 8)
        else mc.rect(0, 0, miniW, miniH)
        mc.fill()
        mc.strokeStyle = 'rgba(255,255,255,0.14)'
        mc.lineWidth = 1
        mc.stroke()
        mc.lineJoin = 'round'
        mc.strokeStyle = 'rgba(232,237,242,0.55)'
        mc.lineWidth = miniView.w
        strokeLoop(mc, geom, miniView)
        const s0 = geomAt(geom, 0)
        const sx = miniView.ox + s0.x * ms, sy = miniView.oy + s0.y * ms
        mc.strokeStyle = '#ffffff'
        mc.lineWidth = 2
        mc.beginPath()
        mc.moveTo(sx - s0.nx * (miniView.w + 1.5), sy - s0.ny * (miniView.w + 1.5))
        mc.lineTo(sx + s0.nx * (miniView.w + 1.5), sy + s0.ny * (miniView.w + 1.5))
        mc.stroke()
      }
      camId = ''
      const avail = tower.clientHeight - towerHead.offsetHeight - 6
      rowH = clamp(Math.floor(avail / Math.max(1, cars.length)), 25, 36)
      list.style.height = `${rowH * cars.length}px`
      list.style.setProperty('--rc-rowh', `${rowH}px`)
      for (const r2 of rows.values()) if (r2.idx >= 0) r2.el.style.transform = `translateY(${r2.idx * rowH}px)`
      lastTower = -1e9
    }

    function pushEvent(ev: RaceEvent) {
      const line = h('div', `rc-ev rc-ev-${ev.kind}` + (ev.player ? ' rc-ev-me' : ''))
      line.append(h('span', 'rc-ev-lap', ev.lap < 1 ? 'GRID' : `L${ev.lap}`), h('span', 'rc-ev-txt', ev.text))
      ticker.prepend(line)
      while (ticker.children.length > 5) ticker.lastElementChild?.remove()
    }

    const states = new Map<string, CarState>()

    function updateTower(force: boolean) {
      const now = performance.now()
      if (!force && now - lastTower < 130) return
      lastTower = now
      const running = cars.filter((c) => !states.get(c.e.id)!.out)
        .sort((a, b) => states.get(b.e.id)!.p - states.get(a.e.id)!.p)
      const outs = cars.filter((c) => states.get(c.e.id)!.out)
        .sort((a, b) => (b.U.length - a.U.length) || (b.U[b.U.length - 1] ?? 0) + b.retAfter - (a.U[a.U.length - 1] ?? 0) - a.retAfter)
      const pLead = running.length ? states.get(running[0].e.id)!.p : 0
      ;[...running, ...outs].forEach((c, i) => {
        const r = rows.get(c.e.id)!
        const st = states.get(c.e.id)!
        if (r.idx !== i) {
          r.idx = i
          r.el.style.transform = `translateY(${i * rowH}px)`
          r.pos.textContent = String(i + 1)
        }
        let txt: string
        let cls = ''
        if (st.out) { txt = 'OUT'; cls = 'rc-row-out' }
        else if (st.pit) { txt = 'PIT'; cls = 'rc-row-pit' }
        else if (st.done && c.res) txt = c.res.pos === 1 ? 'WINNER' : c.res.gap >= lt ? `+${Math.floor(c.res.gap / lt)} LAP` : `+${c.res.gap.toFixed(1)}`
        else if (i === 0) txt = 'LEADER'
        else {
          const g = (pLead - st.p) * lt
          txt = g >= lt ? `+${Math.floor(g / lt)} LAP` : `+${Math.max(0, g).toFixed(1)}`
        }
        if (r.txt !== txt) { r.txt = txt; r.gap.textContent = txt }
        if (r.cls !== cls) {
          if (r.cls) r.el.classList.remove(r.cls)
          if (cls) r.el.classList.add(cls)
          r.cls = cls
        }
      })
    }

    function draw() {
      if (!ctx) return
      const dt = frameDt
      frameDt = 0
      let leadId = ''
      let leadP = -Infinity
      for (const c of cars) {
        const st = states.get(c.e.id)!
        if (!st.out && st.p > leadP) { leadP = st.p; leadId = c.e.id }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      let v = view
      if (follow) {
        // the first of the player's cars still running, else the leader
        const mine = cars.find((c) => c.e.isPlayer && !states.get(c.e.id)!.out)
        const id = mine ? mine.e.id : leadId
        const zt = speed >= 16 ? 0.6 : speed >= 4 ? 0.8 : 1
        zoom += (zt - zoom) * (dt ? 1 - Math.exp(-dt * 4) : 1)
        const s = (followW / FOLLOW_TRACK) * zoom
        const tp = geomAt(geom, id ? states.get(id)!.p : 0)
        if (id !== camId) {
          // changing car: keep the picture where it is and glide across
          if (camId) { camDX = (cw / 2 - v0.ox) / v0.s - tp.x; camDY = (ch / 2 - v0.oy) / v0.s - tp.y }
          else camDX = camDY = 0
          camId = id
        }
        const k = Math.exp(-dt * 3.5)
        camDX *= k; camDY *= k
        v = { s, w: followW * zoom, ox: cw / 2 - (tp.x + camDX) * s, oy: ch / 2 - (tp.y + camDY) * s }
        v0 = v
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        // ground grid that moves with the camera
        const gs = 64 * zoom
        ctx.strokeStyle = 'rgba(255,255,255,0.03)'
        ctx.lineWidth = 1
        ctx.beginPath()
        for (let x = ((v.ox % gs) + gs) % gs; x < cw; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, ch) }
        for (let y = ((v.oy % gs) + gs) % gs; y < ch; y += gs) { ctx.moveTo(0, y); ctx.lineTo(cw, y) }
        ctx.stroke()
        drawTrackMap(ctx, geom, cw, ch, { pal, view: v })
      } else {
        ctx.drawImage(layer, 0, 0)
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      }

      const unitL = v.w * (kart ? 0.5 : 0.64) * (follow ? 1 : 1.5)
      const sprites = unitL >= 6
      const rad = Math.max(4, v.w * 0.46)
      const radMe = Math.max(9.5, v.w * 0.8)
      const latScale = v.w * (follow ? 0.5 : sprites ? 0.4 : 0)
      const tagFont = `700 ${follow ? 11 : 10}px system-ui, -apple-system, "Segoe UI", sans-serif`
      const drawCar = (c: CarTL) => {
        const st = states.get(c.e.id)!
        if (st.alpha <= 0.01) return
        const g = geomAt(geom, st.p)
        const off = st.lat * v.w * 1.35 * geom.inside + (1 - st.lat) * latScale * (latOf.get(c.e.id) ?? 0)
        const x = v.ox + g.x * v.s + g.nx * off
        const y = v.oy + g.y * v.s + g.ny * off
        if (x < -60 || y < -60 || x > cw + 60 || y > ch + 60) return
        const me = c.e.isPlayer
        const lead = c.e.id === leadId
        ctx.globalAlpha = st.alpha * (st.pit ? 0.8 : 1)
        let r: number
        if (sprites) {
          const L = unitL * (me && !follow ? 1.3 : 1)
          r = L * 0.42
          // heading from a chord about one car long, so it does not snap between segments
          const d = (L * 0.5) / v.s / geom.total
          const a = geomAt(geom, st.p - d), b = geomAt(geom, st.p + d)
          drawCarSprite(ctx, x, y, Math.atan2(b.y - a.y, b.x - a.x), L, c.e.color, c.ink, kart,
            me ? '#ffffff' : lead ? pal.gold : 'rgba(8,11,15,0.85)', me || lead ? Math.max(1.4, L * 0.07) : 1)
          if (me) {
            // name tag above the car
            const label = (o.logo ? o.logo + ' ' : '') + c.ini
            ctx.font = tagFont
            const tw = Math.ceil(ctx.measureText(label).width) + 10
            const th = follow ? 17 : 15
            const tx = x - tw / 2, ty = y - L * 0.5 - th - (follow ? 7 : 4)
            ctx.beginPath()
            if (ctx.roundRect) ctx.roundRect(tx, ty, tw, th, 4)
            else ctx.rect(tx, ty, tw, th)
            ctx.fillStyle = c.e.color
            ctx.fill()
            ctx.lineWidth = 1.5
            ctx.strokeStyle = '#ffffff'
            ctx.stroke()
            ctx.fillStyle = c.ink
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText(label, x, ty + th / 2 + 0.5)
          }
        } else {
          r = me ? radMe : rad
          ctx.beginPath()
          ctx.arc(x, y, r, 0, Math.PI * 2)
          ctx.fillStyle = c.e.color
          ctx.fill()
          ctx.lineWidth = me ? 2.2 : lead ? 2 : 1
          ctx.strokeStyle = me ? '#ffffff' : lead ? pal.gold : 'rgba(8,11,15,0.85)'
          ctx.stroke()
          if (me) {
            ctx.fillStyle = c.ink
            ctx.font = `700 ${Math.round(r * 0.95)}px system-ui, -apple-system, "Segoe UI", sans-serif`
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText(c.ini, x, y + 0.5)
          }
        }
        if (st.out && st.alpha > 0.05) {
          ctx.strokeStyle = '#ffffff'
          ctx.lineWidth = sprites ? 2 : 1.5
          ctx.beginPath()
          ctx.moveTo(x - r * 0.6, y - r * 0.6); ctx.lineTo(x + r * 0.6, y + r * 0.6)
          ctx.moveTo(x + r * 0.6, y - r * 0.6); ctx.lineTo(x - r * 0.6, y + r * 0.6)
          ctx.stroke()
        }
      }
      // back of the field first, so the leaders sit on top; player cars last of all
      const sorted = cars.slice().sort((a, b) => states.get(a.e.id)!.p - states.get(b.e.id)!.p)
      for (const c of sorted) if (!c.e.isPlayer) drawCar(c)
      for (const c of sorted) if (c.e.isPlayer) drawCar(c)
      ctx.globalAlpha = 1

      if (follow && miniW) {
        // whole circuit in the corner
        const mx = cw - miniW - 10, my = ch - miniH - 10
        ctx.drawImage(mini, mx, my, miniW, miniH)
        const dot = (c: CarTL) => {
          const st = states.get(c.e.id)!
          if (st.alpha <= 0.01) return
          const g = geomAt(geom, st.p)
          const x = mx + miniView.ox + g.x * miniView.s, y = my + miniView.oy + g.y * miniView.s
          ctx.globalAlpha = st.alpha
          ctx.beginPath()
          ctx.arc(x, y, c.e.isPlayer ? 4 : 2.3, 0, Math.PI * 2)
          ctx.fillStyle = c.e.color
          ctx.fill()
          if (c.e.isPlayer) {
            ctx.lineWidth = 1.6
            ctx.strokeStyle = '#ffffff'
            ctx.stroke()
          }
        }
        for (const c of sorted) if (!c.e.isPlayer) dot(c)
        for (const c of sorted) if (c.e.isPlayer) dot(c)
        ctx.globalAlpha = 1
      }
    }

    function tick(now: number) {
      raf = requestAnimationFrame(tick)
      const dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 0
      lastT = now
      frameDt = dt
      if (playing) u = Math.min(uEnd, u + (dt * speed) / 2.5)
      render(false)
      if (u >= uEnd) showResults()
    }

    function render(force: boolean) {
      for (const c of cars) states.set(c.e.id, carState(c, u, track, scLap))
      while (evIdx < timed.length && timed[evIdx].at <= u) pushEvent(timed[evIdx++].ev)
      const lapNow = Math.min(laps, Math.floor(u) + 1)
      const txt = u >= laps ? 'Chequered flag' : `Lap ${lapNow}/${laps}`
      if (txt !== lapText) { lapText = txt; lapEl.textContent = txt }
      const sc = u < laps && scLap(lapNow)
      if (sc !== shownSc) {
        shownSc = sc
        scChip.hidden = !sc
        map.classList.toggle('rc-sc-on', sc)
      }
      updateTower(force)
      draw()
    }

    const ro = new ResizeObserver(() => { layout(); render(true) })
    ro.observe(map)
    ro.observe(tower)
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'v' || e.key === 'V') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!e.repeat) setFollow(!follow)
        return
      }
      if (e.code !== 'Space' && e.key !== ' ') return
      e.preventDefault()
      if (!e.repeat) setPlaying(!playing)
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)

    stopRace = () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      scChip.hidden = true
    }

    layout()
    setFollow(follow)
    render(true)
    raf = requestAnimationFrame(tick)
  }

  // ================================================================ (c) results
  function headline(): { title: string; sub: string; tone: string } {
    const mine = result.results.filter((r) => entById.get(r.id)?.isPlayer)
    if (!mine.length) {
      const w = entById.get(result.results[0]?.id ?? '')
      return { title: w ? `${w.driver} wins` : 'Race result', sub: w ? w.teamName : '', tone: 'mid' }
    }
    const fin = mine.filter((r) => r.status === 'finished')
    const scored = fin.filter((r) => r.points > 0)
    const best = fin.length ? Math.min(...fin.map((r) => r.pos)) : 99
    const pts = mine.reduce((s, r) => s + r.points, 0)
    let title: string
    let tone = 'mid'
    if (best === 1 && fin.some((r) => r.pos === 2)) { title = 'One-two finish!'; tone = 'good' }
    else if (best === 1) { title = 'Victory!'; tone = 'good' }
    else if (fin.filter((r) => r.pos <= 3).length >= 2) { title = 'Double podium!'; tone = 'good' }
    else if (best <= 3) { title = 'On the podium!'; tone = 'good' }
    else if (mine.length >= 2 && scored.length === mine.length) { title = 'Double points finish!'; tone = 'good' }
    else if (scored.length) { title = 'Points on the board'; tone = 'good' }
    else if (!fin.length) { title = 'A day to forget'; tone = 'bad' }
    else if (fin.length < mine.length) { title = 'A bruising afternoon'; tone = 'bad' }
    else if (fin.some((r) => r.grid - r.pos >= 3)) title = 'Progress, but no points'
    else { title = 'Outside the points'; tone = 'bad' }
    const sub = mine.map((r) => {
      const e = entById.get(r.id)!
      return r.status === 'finished'
        ? `${e.driver} P${r.pos}${r.points ? ` (+${r.points} pts)` : ''}`
        : `${e.driver} DNF - ${r.status === 'crash' ? 'crash' : 'mechanical'}`
    }).join('  ·  ') + (pts ? `  ·  ${pts} points for the team` : '')
    return { title, sub, tone }
  }

  function showResults() {
    if (closed) return
    stopRace?.()
    stopRace = null
    lapEl.textContent = 'Result'
    const wrap = h('section', 'rc-results')
    const top = h('div', 'rc-res-top')
    const hl = headline()
    const titles = h('div')
    titles.append(h('h2', `rc-headline rc-tone-${hl.tone}`, hl.title), h('p', 'rc-sub', hl.sub))
    const actions = h('div', 'rc-actions')
    const cont = button('Continue', 'rc-btn-primary', () => {
      if (doneCalled) return
      doneCalled = true
      close()
      o.onDone()
    })
    actions.append(cont)
    top.append(titles, actions)

    const scroller = h('div', 'rc-table-wrap')
    const table = h('table', 'rc-table')
    const thead = h('thead')
    const hr = h('tr')
    for (const [label, cls] of [['Pos', 'rc-c-pos'], ['Driver', ''], ['Team', 'rc-c-team'], ['Gap', 'rc-c-num'],
      ['Grid', 'rc-c-num'], ['Best lap', 'rc-c-num rc-c-best'], ['Pts', 'rc-c-num']] as const) {
      hr.append(h('th', cls, label))
    }
    thead.append(hr)
    const tb = h('tbody')
    for (const r of result.results) {
      const e = entById.get(r.id)
      if (!e) continue
      const tr = h('tr', (e.isPlayer ? 'rc-me' : '') + (r.status !== 'finished' ? ' rc-dnf' : ''))
      const tdPos = h('td', 'rc-c-pos', r.status === 'finished' ? String(r.pos) : 'DNF')
      const tdD = h('td')
      const dWrap = h('div', 'rc-c-driver')
      tdD.append(dWrap)
      const bar = h('span', 'rc-bar')
      bar.style.background = e.color
      dWrap.append(bar, h('span', 'rc-driver', e.driver))
      if (r.id === result.fastestLapId) {
        const fl = h('span', 'rc-fl', 'FL')
        fl.title = 'Fastest lap'
        dWrap.append(fl)
      }
      if (r.damaged && r.status === 'finished') {
        const dm = h('span', 'rc-dmg', 'DMG')
        dm.title = 'Finished with damage'
        dWrap.append(dm)
      }
      const tdT = h('td', 'rc-c-team', e.teamName)
      let gap: string
      if (r.status === 'mechanical') gap = `Mechanical · L${r.lapsDone + 1}`
      else if (r.status === 'crash') gap = `Crash · L${r.lapsDone + 1}`
      else if (r.pos === 1) gap = 'Winner'
      else gap = r.gap >= lt ? `+${Math.floor(r.gap / lt)} lap${r.gap >= 2 * lt ? 's' : ''}` : `+${r.gap.toFixed(3)}`
      const tdG = h('td', 'rc-c-num', gap)
      const tdC = h('td', 'rc-c-num rc-c-chg')
      const d = r.grid - r.pos
      const arrow = h('span', d > 0 ? 'rc-up' : d < 0 ? 'rc-down' : 'rc-same', d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : '–')
      tdC.append(h('span', 'rc-from', `P${r.grid}`), arrow)
      const tdB = h('td', 'rc-c-num rc-c-best' + (r.id === result.fastestLapId ? ' rc-purple' : ''), fmtTime(r.bestLap))
      const tdP = h('td', 'rc-c-num rc-c-pts', r.points ? String(r.points) : '')
      tr.append(tdPos, tdD, tdT, tdG, tdC, tdB, tdP)
      tb.append(tr)
    }
    table.append(thead, tb)
    scroller.append(table)
    wrap.append(top, scroller)
    body.replaceChildren(wrap)
    cont.focus()
  }

  showQuali()
  if (!hasPlayer) root.classList.add('rc-noplayer')
  return { close }
}
