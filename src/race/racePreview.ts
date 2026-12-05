// Standalone check page for the race module: race-preview.html?t=<track index>&seed=<n>&kart=1&logo=<emoji>
// ?sheet=1 shows every circuit outline on one page.
import { simulateRace } from './race'
import { buildTrackGeom, drawTrackMap, openRaceScreen } from './raceScreen'
import { TRACKS } from './tracks'
import type { Entrant } from './types'

const params = new URLSearchParams(location.search)
const app = document.getElementById('app') as HTMLElement

const TEAMS: [string, string, [string, string]][] = [
  ['Apex Works', '#ff5a36', ['M. Calder', 'I. Oyelaran']],
  ['Vantor GP', '#2ec4ff', ['L. Brandt', 'S. Ishikawa']],
  ['Scuderia Corvina', '#e8243c', ['G. Bellandi', 'T. Varga']],
  ['Halcyon Racing', '#3ddc97', ['E. Lindqvist', 'R. Maddox']],
  ['Norrland Motorsport', '#ffd23f', ['A. Sorensen', 'K. Adeyemi']],
  ['Kite & Harrow', '#b07cff', ['J. Whitlock', 'D. Okafor']],
  ['Tessel Dynamics', '#ff8ad1', ['P. Marchetti', 'H. Nakagawa']],
  ['Ironbark Racing', '#c7773a', ['C. Dunmore', 'N. Petrov']],
  ['Solano Corse', '#f2f2f2', ['F. Arriaga', 'B. Lemaire']],
  ['Blue Meridian', '#3b6bff', ['V. Stenmark', 'O. Farrow']],
]

function entrants(seed: number): Entrant[] {
  // team pace: the player's team sits in the midfield
  const pace = [0.1, -1.1, -0.8, -0.45, -0.2, 0.3, 0.55, 0.8, 1.05, 1.3]
  let s = seed >>> 0
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
  const out: Entrant[] = []
  TEAMS.forEach(([teamName, color, drivers], t) => {
    drivers.forEach((driver, d) => {
      out.push({
        id: `car${t}_${d}`,
        teamId: `team${t}`,
        teamName,
        driver,
        color,
        isPlayer: t === 0,
        lapDelta: pace[t] + d * 0.15 + (rnd() - 0.5) * 0.2,
        qualiDelta: (rnd() - 0.5) * 0.4,
        reliability: 0.82 + rnd() * 0.15,
        crashRisk: 0.03 + rnd() * 0.08,
        pitTime: 2.3 + rnd() * 1.8,
        stops: rnd() < 0.3 ? 2 : 1,
        push: rnd() < 0.25,
      })
    })
  })
  return out
}

function sheet() {
  const wrap = document.createElement('div')
  wrap.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:12px;'
  for (const t of TRACKS) {
    const cell = document.createElement('div')
    cell.style.cssText = 'background:#141a22;border:1px solid #2a3644;border-radius:8px;padding:6px;'
    const w = 330, hgt = 170, dpr = 2
    const c = document.createElement('canvas')
    c.width = w * dpr
    c.height = hgt * dpr
    c.style.cssText = `width:100%;aspect-ratio:${w}/${hgt};display:block;`
    const ctx = c.getContext('2d')!
    ctx.scale(dpr, dpr)
    drawTrackMap(ctx, buildTrackGeom(t.path), w, hgt, { pad: 16 })
    const cap = document.createElement('div')
    cap.style.cssText = 'font:600 11px system-ui;letter-spacing:.06em;text-transform:uppercase;color:#8b98a8;'
    cap.textContent = `${t.name} · ${t.kind} · ${t.path.length} pts`
    cell.append(c, cap)
    wrap.append(cell)
  }
  app.append(wrap)
}

if (params.get('sheet')) {
  sheet()
} else {
  const idx = Math.max(0, Math.min(TRACKS.length - 1, Number(params.get('t') ?? 0) || 0))
  const seed = Number(params.get('seed') ?? 20260) || 1
  const track = TRACKS[idx]
  const field = entrants(seed)
  const result = simulateRace(track, field, seed)
  ;(window as unknown as { __race: unknown }).__race = result
  openRaceScreen(document.body, {
    track,
    entrants: field,
    result,
    round: idx + 1,
    rounds: TRACKS.length,
    seriesName: params.get('kart') ? 'Junior Kart Cup' : 'Formula Apex World Series',
    kart: !!params.get('kart'),
    logo: params.get('logo') ?? undefined,
    onDone: () => {
      app.textContent = 'onDone called - reload to run again.'
      app.style.padding = '24px'
    },
  })
}
