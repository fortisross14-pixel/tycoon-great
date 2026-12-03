import { describe, expect, it } from 'vitest'
import { simulateRace } from '../src/race/race'
import { TRACKS, trackById } from '../src/race/tracks'
import { POINTS } from '../src/race/types'
import type { Entrant } from '../src/race/types'

function field(over: (i: number) => Partial<Entrant> = () => ({})): Entrant[] {
  return Array.from({ length: 20 }, (_, i) => ({
    id: `c${i}`,
    teamId: `t${i >> 1}`,
    teamName: `Team ${i >> 1}`,
    driver: `D. Driver${i}`,
    color: '#888888',
    isPlayer: i < 2,
    lapDelta: ((i % 7) - 3) * 0.08,
    qualiDelta: 0,
    reliability: 0.97,
    crashRisk: 0.03,
    pitTime: 3,
    stops: (i % 4 === 0 ? 2 : 1) as 1 | 2,
    push: i % 5 === 0,
    ...over(i),
  }))
}

const track = trackById('kestrel')

describe('tracks', () => {
  it('has 14 well-formed circuits', () => {
    expect(TRACKS.length).toBe(14)
    expect(new Set(TRACKS.map((t) => t.id)).size).toBe(14)
    for (const t of TRACKS) {
      expect(t.path.length).toBeGreaterThanOrEqual(40)
      expect(t.path.length).toBeLessThanOrEqual(90)
      expect(t.laps).toBeGreaterThanOrEqual(18)
      expect(t.laps).toBeLessThanOrEqual(32)
      expect(t.lapTime).toBeGreaterThanOrEqual(70)
      expect(t.lapTime).toBeLessThanOrEqual(110)
      expect(t.weights.aero + t.weights.chassis + t.weights.power).toBeCloseTo(1, 6)
      for (const [x, y] of t.path) {
        expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1)
        expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(1)
      }
      expect(trackById(t.id)).toBe(t)
    }
    for (const k of ['power', 'downforce', 'balanced', 'street']) {
      expect(TRACKS.some((t) => t.kind === k)).toBe(true)
    }
  })

  it('no circuit crosses itself', () => {
    const cross = (a: number[], b: number[], c: number[], d: number[]) => {
      const o = (p: number[], q: number[], r: number[]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))
      return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b)
    }
    for (const t of TRACKS) {
      const n = t.path.length
      for (let i = 0; i < n; i++) {
        for (let j = i + 2; j < n; j++) {
          if (i === 0 && j === n - 1) continue
          expect(cross(t.path[i], t.path[(i + 1) % n], t.path[j], t.path[(j + 1) % n]), `${t.id} ${i}/${j}`).toBe(false)
        }
      }
    }
  })
})

describe('simulateRace', () => {
  it('is deterministic', () => {
    const a = simulateRace(track, field(), 1234)
    const b = simulateRace(track, field(), 1234)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    const c = simulateRace(track, field(), 1235)
    expect(JSON.stringify(c)).not.toBe(JSON.stringify(a))
  })

  it('classifies every car exactly once, with consistent frames', () => {
    for (const t of TRACKS) {
      for (let seed = 1; seed <= 6; seed++) {
        const f = field()
        const r = simulateRace(t, f, seed * 31 + t.laps)
        expect(r.trackId).toBe(t.id)
        expect(r.frames.length).toBe(t.laps + 1)
        expect(r.results.map((x) => x.id).sort()).toEqual(f.map((e) => e.id).sort())
        expect(r.results.map((x) => x.pos)).toEqual(f.map((_, i) => i + 1))
        expect([...r.grid].sort()).toEqual(f.map((e) => e.id).sort())
        r.frames.forEach((fr, k) => {
          expect(fr.lap).toBe(k)
          expect(new Set(fr.order).size).toBe(fr.order.length)
          for (let i = 0; i < fr.order.length; i++) {
            const g = fr.gap[fr.order[i]]
            expect(g).toBeGreaterThanOrEqual(i ? fr.gap[fr.order[i - 1]] : 0)
          }
          if (fr.order.length) expect(fr.gap[fr.order[0]]).toBe(0)
        })
        expect(r.frames[0].order).toEqual(r.grid)
        // finishers first, in the order of the last frame; retirements after
        const fin = r.results.filter((x) => x.status === 'finished')
        expect(fin.map((x) => x.id)).toEqual(r.frames[t.laps].order)
        expect(r.results.slice(0, fin.length).every((x) => x.status === 'finished')).toBe(true)
        for (const x of r.results) {
          expect(x.grid).toBe(r.grid.indexOf(x.id) + 1)
          if (x.status === 'finished') expect(x.lapsDone).toBe(t.laps)
          else {
            expect(x.lapsDone).toBeLessThan(t.laps)
            expect(x.points).toBe(0)
            expect(r.frames[x.lapsDone].order).toContain(x.id)
            expect(r.frames[x.lapsDone + 1].order).not.toContain(x.id)
          }
          if (x.status === 'crash') expect(x.damaged).toBe(true)
        }
        expect(r.events.length).toBeGreaterThanOrEqual(15)
        expect(r.events.length).toBeLessThanOrEqual(60)
        for (let i = 1; i < r.events.length; i++) expect(r.events[i].lap).toBeGreaterThanOrEqual(r.events[i - 1].lap)
        expect(r.events[r.events.length - 1].kind).toBe('finish')
      }
    }
  })

  it('awards points sensibly', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const r = simulateRace(track, field(), seed)
      const fin = r.results.filter((x) => x.status === 'finished')
      const flPos = fin.findIndex((x) => x.id === r.fastestLapId)
      const bonus = flPos >= 0 && flPos < 10 ? 1 : 0
      const expected = POINTS.slice(0, Math.min(10, fin.length)).reduce((a, b) => a + b, 0) + bonus
      expect(r.results.reduce((a, x) => a + x.points, 0)).toBe(expected)
      fin.forEach((x, i) => {
        expect(x.points).toBe((POINTS[i] ?? 0) + (i < 10 && x.id === r.fastestLapId ? 1 : 0))
      })
      // the fastest lap really is the fastest
      const best = Math.min(...r.results.filter((x) => x.bestLap > 0).map((x) => x.bestLap))
      expect(r.results.find((x) => x.id === r.fastestLapId)!.bestLap).toBe(best)
    }
  })

  it('a clearly faster car wins most races', () => {
    let wins = 0
    for (let seed = 1; seed <= 40; seed++) {
      const f = field((i) => (i === 7 ? { lapDelta: -1.0, isPlayer: true } : {}))
      const r = simulateRace(track, f, seed * 977)
      if (r.results[0].id === 'c7') wins++
    }
    expect(wins).toBeGreaterThanOrEqual(26)
  })

  it('reliability 0.5 retires about half the cars', () => {
    let dnf = 0
    let total = 0
    for (let seed = 1; seed <= 60; seed++) {
      const r = simulateRace(track, field(() => ({ reliability: 0.5, crashRisk: 0, push: false })), seed * 13)
      total += r.results.length
      dnf += r.results.filter((x) => x.status === 'mechanical').length
      expect(r.results.some((x) => x.status === 'crash')).toBe(false)
    }
    expect(dnf / total).toBeGreaterThan(0.44)
    expect(dnf / total).toBeLessThan(0.56)
  })

  it('grid position matters more where passing is hard', () => {
    // one quick car starts last: it should recover further on an easy-passing circuit
    const run = (id: string) => {
      let sum = 0
      for (let seed = 1; seed <= 30; seed++) {
        const f = field((i) => ({ reliability: 1, crashRisk: 0, push: false, stops: 1,
          ...(i === 5 ? { lapDelta: -0.9, qualiDelta: 4 } : {}) }))
        const r = simulateRace(trackById(id), f, seed * 7)
        sum += r.results.find((x) => x.id === 'c5')!.pos
      }
      return sum / 30
    }
    expect(run('alzafira')).toBeLessThan(run('portsabre') - 1)
  })

  it('copes with tiny fields', () => {
    expect(simulateRace(track, [], 1).results).toEqual([])
    const one = simulateRace(track, field().slice(0, 1), 1)
    expect(one.results.length).toBe(1)
    expect(one.frames.length).toBe(track.laps + 1)
  })
})
