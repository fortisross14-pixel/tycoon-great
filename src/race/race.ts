import { POINTS } from './types'
import type { CarResult, Entrant, LapFrame, RaceEvent, RaceResult, TrackDef } from './types'

/** simulateRace returns a plain RaceResult plus the lap each car pitted on, which the
 *  playback uses to show stops for the whole field (events only mention a few of them). */
export interface RaceResultDetail extends RaceResult {
  /** car id -> laps at the end of which the car made a pit stop */
  pitLaps: Record<string, number[]>
}

// ---------------------------------------------------------------- random numbers

interface Rng {
  next(): number
  gauss(): number
  range(a: number, b: number): number
  int(a: number, b: number): number
  pick<T>(a: readonly T[]): T
}

function makeRng(seed: number): Rng {
  let s = (seed >>> 0) || 0x9e3779b9
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const gauss = () => {
    const u = Math.max(next(), 1e-12)
    const v = next()
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
  }
  return {
    next,
    gauss,
    range: (a, b) => a + (b - a) * next(),
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    pick: (a) => a[Math.floor(next() * a.length)],
  }
}

// ---------------------------------------------------------------- helpers

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

function surname(driver: string): string {
  const parts = driver.trim().split(/\s+/)
  return parts.length > 1 ? parts.slice(1).join(' ') : driver
}

function fmtLap(t: number): string {
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`
}

function fill(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''))
}

interface Car {
  e: Entrant
  name: string
  T: number
  running: boolean
  status: CarResult['status']
  form: number
  wear: number
  compound: number
  tyreAge: number
  stopLaps: number[]
  pitLaps: number[]
  failLap: number
  crashLap: number
  crashRetire: boolean
  crashLoss: number
  damaged: boolean
  bestLap: number
  lapsDone: number
  retiredOrder: number
  grid: number
  raw: number
  heldBy: string
  heldLaps: number
  stuckNotes: number
}

interface Cand {
  ev: RaceEvent
  prio: number
  seq: number
}

// ---------------------------------------------------------------- the race

/** how hard a circuit is on tyres: 1 is average */
/** a pushed engine: quicker, but a fragile car breaks and a wild driver crashes */
const PUSH_GAIN = 0.1, PUSH_REL = 1.5, PUSH_CRASH = 1.8
export const tyreStress = (t: TrackDef) => 0.4 + 1.4 * t.overtaking
/** the stop count that usually pays at a circuit (for a car that is normal on its tyres) */
export const bestStops = (t: TrackDef, wear = 1): 1 | 2 => tyreStress(t) * wear >= 1.3 ? 2 : 1

export function simulateRace(track: TrackDef, entrants: Entrant[], seed: number): RaceResultDetail {
  const rng = makeRng(seed ^ 0x51ed270b)
  const txt = makeRng((seed ^ 0x2545f491) + 77) // separate stream: wording never changes the race
  const laps = Math.max(1, Math.round(track.laps))
  const lt = track.lapTime
  const cands: Cand[] = []
  let seq = 0
  const say = (
    prio: number, lap: number, kind: RaceEvent['kind'], tpls: readonly string[],
    vars: Record<string, string | number>, player: boolean, carId?: string,
  ) => {
    cands.push({ prio, seq: seq++, ev: { lap, kind, carId, text: fill(txt.pick(tpls), vars), player } })
  }

  // ---- qualifying
  const qualiTimes: Record<string, number> = {}
  for (const e of entrants) qualiTimes[e.id] = lt + e.lapDelta + e.qualiDelta + rng.gauss() * 0.18
  const gridEntrants = entrants
    .map((e, i) => ({ e, i }))
    .sort((a, b) => qualiTimes[a.e.id] - qualiTimes[b.e.id] || a.i - b.i)
    .map((x) => x.e)
  const grid = gridEntrants.map((e) => e.id)

  // ---- car set-up for the race
  // Two-stoppers run a softer tyre: quicker per lap, wears faster. The pace gain is sized so
  // the extra stop roughly pays for itself in clear air.
  const softGain = (0.8 * (track.pitLoss + 3)) / laps
  // easy-passing circuits are hard on tyres: there, losing places in the pits costs little
  // and fresh rubber wins them back. Processional circuits reward track position.
  const stress = tyreStress(track)
  const cars: Car[] = gridEntrants.map((e, gi) => {
    const two = e.stops === 2
    const stopLaps: number[] = []
    if (laps >= 5) {
      if (two && laps >= 9) {
        const a = clamp(Math.round(laps * rng.range(0.29, 0.38)), 2, laps - 4)
        const b = clamp(Math.round(laps * rng.range(0.61, 0.7)), a + 2, laps - 2)
        stopLaps.push(a, b)
      } else {
        stopLaps.push(clamp(Math.round(laps * rng.range(0.42, 0.58)), 2, laps - 2))
      }
    }
    const relChance = clamp(e.reliability - (e.push ? PUSH_REL * (1 - e.reliability) + 0.02 : 0), 0, 1)
    const fails = rng.next() < 1 - relChance
    const failLap = fails ? rng.int(1, laps) : 0
    const crashes = rng.next() < e.crashRisk * (e.push ? PUSH_CRASH : 1)
    const crashLap = crashes ? rng.int(1, laps) : 0
    const crashRetire = rng.next() < 0.6
    const crashLoss = rng.range(8, 25)
    return {
      e, name: surname(e.driver),
      T: gi * 0.28,
      running: true, status: 'finished',
      form: rng.gauss() * 0.12,
      wear: (two ? rng.range(0.044, 0.05) : rng.range(0.03, 0.038)) * (e.tyreWear ?? 1),
      compound: two ? -softGain * stress * (e.tyreWear ?? 1) : 0,
      tyreAge: 0, stopLaps, pitLaps: [],
      failLap, crashLap, crashRetire, crashLoss,
      damaged: false, bestLap: Infinity, lapsDone: 0, retiredOrder: 0,
      grid: gi + 1, raw: 0, heldBy: '', heldLaps: 0, stuckNotes: 0,
    }
  })
  const byId = new Map(cars.map((c) => [c.e.id, c]))
  const V = (c: Car) => ({ d: c.name, t: c.e.teamName, full: c.e.driver })

  const frames: LapFrame[] = []
  const pushFrame = (lap: number, sc: boolean): string[] => {
    const run = cars.filter((c) => c.running).sort((a, b) => a.T - b.T || a.grid - b.grid)
    // nobody crosses the line in a dead heat
    for (let i = 1; i < run.length; i++) if (run[i].T < run[i - 1].T + 0.12) run[i].T = run[i - 1].T + 0.12
    const gap: Record<string, number> = {}
    const lead = run.length ? run[0].T : 0
    for (const c of run) gap[c.e.id] = Math.round((c.T - lead) * 1000) / 1000
    const order = run.map((c) => c.e.id)
    frames.push({ lap, order, gap, safetyCar: sc })
    return order
  }
  let order = pushFrame(0, false)

  if (cars.length) {
    const p = cars[0]
    say(0, 0, 'start', [
      'Lights out at {place}! {d} launches from pole.',
      'And away they go at {place} - {d} leads the field off the line.',
      'Five lights... and gone! {d} starts from pole for {t}.',
      'Green flag at {place}. {d} has the best seat in the house: pole position.',
    ], { ...V(p), place: track.place }, p.e.isPlayer, p.e.id)
  }

  const thrBase = 0.12 + Math.pow(1 - clamp(track.overtaking, 0, 1), 1.5) * 1.3
  let scLeft = 0
  let scCount = 0
  let scPending = 0
  let retiredCount = 0
  let fastest = { id: '', time: Infinity, lap: 0 }
  let lastFastestNote = 0
  let nonNotablePasses = 0

  for (let lap = 1; lap <= laps; lap++) {
    if (scPending > 0) { scLeft = scPending; scPending = 0 }
    const sc = scLeft > 0
    const prev = order.map((id) => byId.get(id)!)
    const prevPos = new Map(order.map((id, i) => [id, i + 1]))
    const prevLeader = prev[0]

    // ---- retirements during this lap
    let retiredThisLap = false
    for (const c of prev) {
      const crashOut = c.crashLap === lap && c.crashRetire
      const mech = c.failLap === lap
      if (!crashOut && !mech) continue
      c.running = false
      c.lapsDone = lap - 1
      c.retiredOrder = ++retiredCount
      retiredThisLap = true
      const pos = prevPos.get(c.e.id)!
      if (crashOut) {
        c.status = 'crash'
        c.damaged = true
        const lap1 = lap === 1
        say(0, lap, 'crash', lap1 ? [
          'Chaos at the first corner - {d} is in the barriers and out!',
          '{d} is tagged on the opening lap and spins into retirement.',
          'Contact off the line! {d}\'s {t} car is out before it began.',
        ] : [
          '{d} is in the wall! The {t} car is out from P{p}.',
          'Big moment for {d} - into the barriers, race over.',
          '{d} locks up, runs out of road and that is that. Out from P{p}.',
          'Yellow flags: {d} has crashed out of P{p}.',
          '{d} loses the rear and finds the tyre wall. Retirement for {t}.',
        ], { ...V(c), p: pos }, c.e.isPlayer, c.e.id)
      } else {
        c.status = 'mechanical'
        say(0, lap, 'dnf', [
          'Smoke from the back of {d}\'s car! The {t} car pulls over from P{p}.',
          '{d} slows... gearbox gone. Out from P{p}.',
          '"No power, no power!" - {d} parks the {t} car.',
          '{d} crawls into the pits and retires with a hydraulics failure.',
          'Engine failure for {d}! A long walk back from P{p}.',
          '{d} coasts to a halt - an electrical gremlin ends the day for {t}.',
        ], { ...V(c), p: pos }, c.e.isPlayer, c.e.id)
      }
    }
    if (retiredThisLap && !sc && scCount < 2 && lap <= laps - 3 && rng.next() < 0.45) {
      scCount++
      scPending = rng.int(2, 3)
      say(0, lap, 'safetycar', [
        'Safety car deployed while the marshals clear the wreckage.',
        'SAFETY CAR - the field bunches right up.',
        'Out comes the safety car. Every gap on the board is about to vanish.',
        'Safety car! Strategists up and down the pit wall reach for their calculators.',
      ], {}, false)
    }

    // ---- lap times, traffic and stops
    const fuel = 0.035 * (laps - lap)
    const road: Car[] = [] // already timed this lap, on track (not pitting, no incident)
    let scRoadT = -1
    const passes: { by: Car; on: Car }[] = []
    const pitted: { c: Car; stat: number; slow: boolean; pos: number }[] = []
    const survived: Car[] = []

    for (const c of prev) {
      if (!c.running) continue
      let raw = lt + c.e.lapDelta + c.form + rng.gauss() * 0.25 + c.tyreAge * c.wear + c.compound + fuel
      if (c.e.push) raw -= PUSH_GAIN
      if (lap === 1) raw += 3 + rng.gauss() * 0.45
      c.raw = raw

      let incident = 0
      if (c.crashLap === lap && !c.crashRetire) {
        incident = c.crashLoss
        c.damaged = true
        survived.push(c)
      }

      // pit decision: planned lap, or dive in when the safety car comes out
      let pit = c.stopLaps.includes(lap)
      if (!pit && sc && lap >= 2 && lap <= laps - 2) {
        const nextStop = c.stopLaps.find((l) => l > lap)
        if (nextStop !== undefined && nextStop - lap <= 6 && c.tyreAge >= 3) {
          c.stopLaps[c.stopLaps.indexOf(nextStop)] = lap
          pit = true
        }
      }
      let pitCost = 0
      if (pit) {
        let stat = Math.max(1.7, c.e.pitTime + rng.gauss() * 0.35)
        const slowChance = 0.04 * clamp(c.e.pitTime / 3.2, 0.35, 1.8)
        const slow = rng.next() < slowChance
        if (slow) stat += rng.range(3, 8)
        pitCost = track.pitLoss * (sc ? 0.55 : 1) + stat
        pitted.push({ c, stat, slow, pos: prevPos.get(c.e.id)! })
        c.pitLaps.push(lap)
      }

      let t: number
      let held = ''
      if (sc) {
        // crawl round behind the safety car, closing up to the car ahead
        t = scRoadT < 0 ? c.T + lt * 1.35 : Math.max(c.T + raw, scRoadT + rng.range(0.45, 0.65))
        if (!pit) scRoadT = t
        t += pitCost + incident
      } else {
        t = c.T + raw + incident + pitCost
        if (!pit && !incident) {
          const ahead = road.slice().sort((a, b) => b.T - a.T)
          const thr = thrBase * (lap === 1 ? 0.3 : 1)
          for (const x of ahead) {
            if (t >= x.T + 0.3) break
            if (t < x.T) {
              const adv = x.raw - raw
              const p = clamp(0.5 + (0.5 * (adv - thr)) / (0.5 * thr + 0.1), 0.02, 0.97)
              if (rng.next() < p) {
                t += 0.05
                passes.push({ by: c, on: x })
                continue
              }
            }
            t = x.T + rng.range(0.3, 0.5)
            held = x.e.id
            break
          }
          const lapTime = t - c.T
          if (lap > 1 && lapTime < c.bestLap) c.bestLap = lapTime
          if (lap > 1 && lapTime < fastest.time) {
            const changed = fastest.id !== c.e.id
            fastest = { id: c.e.id, time: lapTime, lap }
            if (lap >= 4 && lap < laps && (changed || lap - lastFastestNote >= 6) && lap - lastFastestNote >= 4) {
              lastFastestNote = lap
              say(2, lap, 'fastest', [
                '{d} goes purple: fastest lap so far, {time}.',
                'Fastest lap of the race for {d} - a {time}.',
                '{d} lights up the timing screen with a {time}.',
                'New benchmark: {d}, {time}.',
              ], { ...V(c), time: fmtLap(lapTime) }, c.e.isPlayer, c.e.id)
            }
          }
          road.push(c)
        }
      }
      if (held && held === c.heldBy) c.heldLaps++
      else { c.heldBy = held; c.heldLaps = held ? 1 : 0 }
      c.T = t
      c.lapsDone = lap
      c.tyreAge = pit ? 0 : c.tyreAge + (sc ? 0.5 : 1)
    }

    order = pushFrame(lap, sc)
    const pos = new Map(order.map((id, i) => [id, i + 1]))
    const leader = order.length ? byId.get(order[0])! : undefined

    // ---- commentary for this lap
    for (const c of survived) {
      say(c.e.isPlayer ? 0 : 1, lap, 'crash', [
        '{d} spins! Gets it going again, but that cost a heap of time.',
        'Contact for {d} - the {t} car limps on with damage, now P{p}.',
        '{d} takes a trip through the gravel and rejoins P{p}.',
        '{d} brushes the wall and loses the front wing endplate. Still running, P{p}.',
      ], { ...V(c), p: pos.get(c.e.id) ?? 0 }, c.e.isPlayer, c.e.id)
    }

    if (lap === 1) {
      if (leader) {
        const pole = byId.get(grid[0])!
        if (leader !== pole) {
          say(0, 1, 'start', [
            '{d} steals the lead on the opening lap! {o} is bundled back.',
            'What a getaway from {d} - leads at the end of lap one, ahead of {o}.',
            '{d} sweeps round the outside and takes the lead from {o}!',
          ], { ...V(leader), o: pole.name }, leader.e.isPlayer || pole.e.isPlayer, leader.e.id)
        } else {
          const second = order[1] ? byId.get(order[1])! : undefined
          say(0, 1, 'start', second ? [
            '{d} holds the lead through lap one, {o} tucked in behind.',
            'Clean start at the front: {d} from {o}.',
            '{d} converts pole into the lead. {o} gives chase.',
          ] : ['{d} leads at the end of lap one.'], { ...V(leader), o: second?.name ?? '' },
            leader.e.isPlayer, leader.e.id)
        }
      }
      let best: Car | undefined
      let bestGain = 2
      for (const c of cars) {
        if (!c.running) continue
        const gain = c.grid - pos.get(c.e.id)!
        if (c.e.isPlayer && c !== leader && Math.abs(gain) >= 2) {
          say(1, 1, 'start', gain > 0 ? [
            'Flying start for {d}: up {n} places to P{p}.',
            '{d} threads through the pack - P{g} to P{p} on lap one.',
          ] : [
            'Poor getaway for {d}, shuffled back from P{g} to P{p}.',
            '{d} gets boxed in off the line and drops {n} places.',
          ], { ...V(c), n: Math.abs(gain), p: pos.get(c.e.id)!, g: c.grid }, true, c.e.id)
        } else if (!c.e.isPlayer && c !== leader && gain > bestGain) {
          best = c
          bestGain = gain
        }
      }
      if (best) {
        say(2, 1, 'start', [
          'Mover of the opening lap: {d}, up {n} places to P{p}.',
          '{d} makes hay at the start - P{g} to P{p}.',
        ], { ...V(best), n: bestGain, p: pos.get(best.e.id)!, g: best.grid }, false, best.e.id)
      }
    } else if (!sc) {
      // on-track passes: keep the last one each driver made this lap
      const last = new Map<string, { by: Car; on: Car }>()
      for (const p of passes) last.set(p.by.e.id, p)
      for (const { by, on } of last.values()) {
        const p = pos.get(by.e.id)
        const po = pos.get(on.e.id)
        if (p === undefined || po === undefined || p > po) continue
        const player = by.e.isPlayer || on.e.isPlayer
        const vars = { ...V(by), o: on.name, ot: on.e.teamName, p }
        if (p === 1 && on === prevLeader) {
          say(0, lap, 'overtake', [
            'NEW LEADER! {d} dives past {o} and takes P1.',
            '{d} gets the run on {o} and sweeps into the lead!',
            'Lead change - {d} outbrakes {o} and the {t} car is in front.',
            '{o} can\'t hold on: {d} leads the race!',
          ], vars, player, by.e.id)
        } else if (by.e.isPlayer) {
          say(p <= 6 ? 0 : 1, lap, 'overtake', [
            '{d} makes it stick on {o} - up to P{p}.',
            'Lovely move from {d}, round the outside of {o} for P{p}.',
            '{d} sends it down the inside of {o}. P{p}!',
            '{d} picks off {o} and climbs to P{p}.',
            'Slipstream, late brakes, done: {d} passes {o} for P{p}.',
          ], vars, true, by.e.id)
        } else if (on.e.isPlayer) {
          say(p <= 6 ? 0 : 1, lap, 'overtake', [
            '{o} loses out to {d} and drops to P{q}.',
            '{d} muscles past {o} for P{p}.',
            'No defence possible: {d} breezes past {o}. P{q} now for {o}.',
            '{o} is swamped by {d}\'s {t} car and falls to P{q}.',
          ], { ...vars, q: po }, true, by.e.id)
        } else if (p <= 3) {
          say(1, lap, 'overtake', [
            '{d} takes P{p} from {o} - a podium place changes hands.',
            '{d} is past {o}! P{p} for {t}.',
            'Brave on the brakes: {d} relieves {o} of P{p}.',
          ], vars, false, by.e.id)
        } else if (p <= 10 && nonNotablePasses < 10) {
          nonNotablePasses++
          say(3, lap, 'overtake', [
            '{d} passes {o} for P{p}.',
            '{d} finds a way by {o}. P{p}.',
            '{o} runs wide and {d} says thank you very much - P{p}.',
            'Side by side... and {d} has P{p} from {o}.',
          ], vars, false, by.e.id)
        }
      }
    }

    for (const { c, stat, slow, pos: was } of pitted) {
      const now = pos.get(c.e.id) ?? 0
      const vars = { ...V(c), s: stat.toFixed(1), p: now, was, n: leader && leader !== c ? leader.name : '' }
      const wasLeader = c === prevLeader
      if (slow) {
        say(c.e.isPlayer || wasLeader ? 0 : was <= 8 ? 2 : 9, lap, 'pit', [
          'Disaster in the pits for {d}: a sticking wheel, {s}s stationary. Rejoins P{p}.',
          'Slow stop! {d} sits for {s}s and drops to P{p}.',
          'The {t} crew fumble it - {s}s for {d}. Back out in P{p}.',
        ], vars, c.e.isPlayer, c.e.id)
      } else if (wasLeader && vars.n) {
        say(0, lap, 'pit', [
          '{d} pits from the lead ({s}s) and rejoins P{p}. {n} inherits P1.',
          'In comes the leader: {d}, {s}s. {n} takes over at the front.',
          'Leader {d} stops for fresh tyres - {s}s - and {n} leads.',
        ], vars, c.e.isPlayer, c.e.id)
      } else if (c.e.isPlayer) {
        say(0, lap, 'pit', stat < 2.6 ? [
          'Lightning stop for {d}: {s}s! Rejoins P{p}.',
          'Superb work by the {t} crew - {s}s - {d} is out in P{p}.',
        ] : [
          '{d} pits from P{was}. {s}s stationary, rejoins P{p}.',
          'Fresh rubber for {d}: {s}s in the box, back out in P{p}.',
          '{d} boxes this lap - {s}s - and emerges P{p}.',
        ], vars, true, c.e.id)
      }
    }

    // a player car stuck in traffic
    for (const c of cars) {
      if (!c.running || !c.e.isPlayer || c.heldLaps < 3 || c.stuckNotes >= 2) continue
      if (c.heldLaps !== 3 && c.heldLaps !== 8) continue
      const x = byId.get(c.heldBy)
      if (!x) continue
      c.stuckNotes++
      say(1, lap, 'info', [
        '{d} is bottled up behind {o} - quicker, but can\'t find a way past.',
        '{d} is all over the back of {o}. Nowhere to go at {place}.',
        'Lap after lap in {o}\'s dirty air for {d}. The tyres won\'t enjoy that.',
        '{d} is losing time stuck behind {o}.',
      ], { ...V(c), o: x.name, place: track.place }, true, c.e.id)
    }

    if (sc) {
      scLeft--
      if (scLeft === 0 && lap < laps) {
        say(0, lap, 'safetycar', [
          'Safety car in this lap - {d} will control the restart.',
          'Lights out on the safety car. {d} backs the pack up... and goes!',
          'We go green again! {d} leads them away.',
        ], leader ? V(leader) : { d: 'The leader' }, false)
      }
    } else if (leader && order.length > 1) {
      const second = byId.get(order[1])!
      const g = second.T - leader.T
      const vars = { ...V(leader), o: second.name, g: g.toFixed(1), left: laps - lap }
      const player = leader.e.isPlayer || second.e.isPlayer
      if (lap === Math.floor(laps / 2)) {
        say(1, lap, 'info', g < 1.5 ? [
          'Half distance: {d} leads, but {o} is right there, {g}s back.',
          'Halfway, and nothing in it - {d} from {o} by {g}s.',
        ] : [
          'Half distance: {d} leads {o} by {g}s.',
          'Halfway home. {d} has {g}s in hand over {o}.',
        ], vars, player)
      } else if (lap === laps - 5 && laps >= 14) {
        say(g < 2 ? 1 : 2, lap, 'info', g < 2 ? [
          'Five to go and {o} is hunting: just {g}s behind {d}.',
          'Five laps left. {d} has {o} filling the mirrors, {g}s.',
        ] : [
          'Five laps to go. {d} is managing a {g}s lead.',
          '{d} ticks them off: five to go, {g}s clear of {o}.',
        ], vars, player)
      } else if (lap === laps - 1 && g < 1) {
        say(1, lap, 'info', [
          'Last lap! {o} is {g}s behind {d} - this is going to the flag.',
          'One lap to go and {d} cannot shake {o}. {g}s!',
        ], vars, player)
      }
    }
  }

  // ---- classification
  const finishers = cars.filter((c) => c.running).sort((a, b) => a.T - b.T)
  const retired = cars
    .filter((c) => !c.running)
    .sort((a, b) => b.lapsDone - a.lapsDone || b.retiredOrder - a.retiredOrder)
  const classified = [...finishers, ...retired]
  const fastestLapId = fastest.id || grid[0] || ''
  const winT = finishers.length ? finishers[0].T : 0
  const results: CarResult[] = classified.map((c, i) => {
    const fin = c.running
    let points = fin && i < POINTS.length ? POINTS[i] : 0
    if (fin && i < 10 && c.e.id === fastestLapId) points += 1
    return {
      id: c.e.id,
      pos: i + 1,
      grid: c.grid,
      status: c.status,
      lapsDone: c.lapsDone,
      gap: fin ? Math.round((c.T - winT) * 1000) / 1000 : 0,
      bestLap: Number.isFinite(c.bestLap) ? Math.round(c.bestLap * 1000) / 1000 : 0,
      points,
      stopsMade: c.pitLaps.length,
      damaged: c.damaged,
    }
  })

  if (fastest.id) {
    const c = byId.get(fastest.id)!
    const bonus = c.running && finishers.indexOf(c) < 10
    say(0, laps, 'fastest', bonus ? [
      'Fastest lap goes to {d}: {time} on lap {l}. That is a bonus point.',
      '{d} bags the extra point with a {time}, the fastest lap of the race.',
    ] : [
      'Fastest lap of the day: {d}, {time} on lap {l} - but no bonus point from there.',
      '{d} set the fastest lap, {time}. No point for it outside the top ten.',
    ], { ...V(c), time: fmtLap(fastest.time), l: fastest.lap }, c.e.isPlayer, c.e.id)
  }
  if (finishers.length) {
    const w = finishers[0]
    const second = finishers[1]
    const margin = second ? (second.T - w.T).toFixed(1) : '0'
    say(0, laps, 'finish', second ? [
      'CHEQUERED FLAG! {d} wins at {place} for {t}, {m}s ahead of {o}.',
      '{d} takes the win at {place}! {o} follows the {t} car home, {m}s back.',
      'Victory for {d} and {t}! {m}s the margin over {o}.',
    ] : ['{d} wins at {place} - the only car still running!'],
      { ...V(w), place: track.place, m: margin, o: second?.name ?? '' }, w.e.isPlayer, w.e.id)
    if (finishers.length >= 3) {
      const [, b, c] = finishers
      say(0, laps, 'finish', [
        '{b} and {c} complete the podium.',
        'On the podium with the winner: {b} in second, {c} third.',
        'P2 for {b}, P3 for {c}.',
      ], { b: b.name, c: c.name }, b.e.isPlayer || c.e.isPlayer)
    }
    finishers.forEach((c, i) => {
      if (!c.e.isPlayer || i === 0) return
      const p = i + 1
      const gain = c.grid - p
      const vars = { ...V(c), p, g: c.grid, pts: results[i].points }
      say(0, laps, 'finish', p <= 3 ? [
        '{d} brings the {t} car home on the podium - P{p}!',
        'Champagne for {d}: P{p} and {pts} points.',
      ] : p <= 10 ? [
        '{d} crosses the line P{p}: {pts} points in the bag.',
        'Points for {d} - P{p} from P{g} on the grid.',
        '{d} finishes P{p}. {pts} points for {t}.',
      ] : gain >= 3 ? [
        '{d} finishes P{p}, up from P{g} - no points, but a good recovery.',
      ] : [
        '{d} comes home P{p}. Nothing to show for it today.',
        'P{p} at the flag for {d}, outside the points.',
        '{d} takes the flag in P{p}. Work to do back at the factory.',
      ], vars, true, c.e.id)
    })
  } else {
    say(0, laps, 'finish', ['Nobody reaches the flag at {place}. Extraordinary.'], { place: track.place }, false)
  }

  // ---- pick the events: all the important ones, then fill with colour up to a sensible count
  const chosen = cands.filter((c) => c.prio === 0)
  for (const [prio, cap] of [[1, 50], [2, 40], [3, 30]] as const) {
    const pool = cands.filter((c) => c.prio === prio)
    while (pool.length && chosen.length < cap) chosen.push(pool.splice(Math.floor(txt.next() * pool.length), 1)[0])
  }
  // hard ceiling: thin out the overtakes first, never the lead changes
  while (chosen.length > 58) {
    const idx = chosen.map((c, i) => (c.ev.kind === 'overtake' && !c.ev.text.startsWith('NEW') ? i : -1)).filter((i) => i >= 0)
    if (!idx.length) break
    chosen.splice(idx[Math.floor(txt.next() * idx.length)], 1)
  }
  chosen.sort((a, b) => a.seq - b.seq)
  const events = chosen.map((c) => c.ev)

  const pitLaps: Record<string, number[]> = {}
  for (const c of cars) pitLaps[c.e.id] = c.pitLaps.slice()

  return { trackId: track.id, grid, qualiTimes, frames, events, results, fastestLapId, pitLaps }
}
