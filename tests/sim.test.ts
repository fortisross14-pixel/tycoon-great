import { describe, expect, it } from 'vitest'
import { SCENARIOS, type Layout } from '../src/data'
import { applyLayout, findPath, gateTile, useTiles } from '../src/sim/plan'
import { step } from '../src/sim/sim'
import * as team from '../src/sim/team'
import { day, type State } from '../src/sim/state'

/** a sensible extension to the starter unit: clean room, machine shop, inspection */
const EXT: Layout = {
  rooms: [['machine', 18, 4, 7, 6], ['clean', 18, 10, 5, 4], ['corridor', 16, 10, 2, 4], ['qc', 23, 10, 3, 4]],
  doors: [[17, 6, 'E'], [16, 11, 'W'], [17, 11, 'E'], [16, 10, 'N'], [24, 10, 'N']],
  items: [['cnc', 19, 4, 0], ['autoclave', 22, 4, 0], ['trim', 19, 8, 2], ['extractor', 24, 8, 0], ['layup', 19, 10, 0], ['layup', 19, 12, 0], ['hepa', 22, 13, 0], ['cmm', 24, 12, 0]],
}

function runDays(s: State, n: number) {
  const end = (day(s) + n) * 1440
  let guard = 0
  while (s.t < end && guard++ < 5e7) {
    if (s.pendingRace) team.finishRace(s)
    if (s.event) team.resolveEvent(s, s.event.options.length - 1)
    if (s.over === 'bankrupt') break
    step(s)
  }
}
function bot(s: State) {
  const errs = applyLayout(s, EXT, 1, 2)
  expect(errs).toEqual([])
  for (const role of ['technician', 'machinist', 'engineer', 'designer', 'cleaner'] as const) {
    s.applicants.push(team.makeAgent(s, role, 3))
    expect(team.hire(s, s.applicants[s.applicants.length - 1].id)).toBeNull()
  }
}

describe('layouts', () => {
  for (const sc of SCENARIOS) it(`${sc.id} starts valid and everything is reachable`, () => {
    const warn: unknown[] = []
    const old = console.warn
    console.warn = (...a) => warn.push(a)
    const s = team.newGame(sc.id, 7)
    console.warn = old
    expect(warn).toEqual([])
    for (const it of Object.values(s.items)) {
      const p = findPath(s, gateTile(s), useTiles(s, it))
      expect(p, `${it.def} at ${it.x},${it.z}`).not.toBeNull()
    }
  })
})

describe('a season in the lock-up', () => {
  it('designs, builds and fits upgrades, and races', () => {
    const s = team.newGame('arches', 42); s.autoFit = true
    bot(s)
    s.money += 300000
    expect(team.startProject(s, 'aero', 'M')).toBeNull()
    expect(team.startProject(s, 'chassis', 'S')).toBeNull()
    const report: string[] = []
    for (let w = 0; w < 8; w++) {
      runDays(s, 7)
      if (s.projects.filter(p => p.state === 'design').length < 1) team.startProject(s, w % 2 ? 'aero' : 'chassis', 'M')
      report.push(`wk${w} $${Math.round(s.money / 1000)}k pts${s.points} pos${team.position(s)} aero${team.bestLevel(s, 'aero')} ch${team.bestLevel(s, 'chassis')} pit${s.pitSkill.toFixed(0)} proj:${s.projects.map(p => p.state[0] + Math.round(p.pts) + '/' + p.need + ':' + p.fitted.length).join(',')} wis:${Object.values(s.wis).map(x => x.kind[0] + x.step + x.state).join(',')} last:${s.lastRace?.text ?? ''} alerts:${s.alerts.map(a => a.id).join(',')}`)
    }
    console.log(report.join('\n'))
    console.log(s.log.slice(0, 25).map(l => `d${l.day} ${l.text}`).join('\n'))
    console.log('fin last week', JSON.stringify(s.finLast))
    console.log('rooms', Object.values(s.rooms).map(r => `${r.type} n${Math.round(r.noise)} d${Math.round(r.dust)} c${Math.round(r.comfort)} dirt${Math.round(r.dirt)}`).join(' | '))
    console.log('staff', s.agents.map(a => `${a.role} e${Math.round(a.energy)} m${Math.round(a.mood)}`).join(' | '))
    expect(s.season).toBe(2)
    expect(team.bestLevel(s, 'aero')).toBeGreaterThan(40)
  }, 120000)
})

describe('open doors', () => {
  it('visitors come, look, spend and rate the tour', () => {
    const s = team.newGame('opendoors', 5); s.autoFit = true
    const PUB: Layout = {
      rooms: [['reception', 4, 13, 5, 4], ['hall', 9, 13, 3, 4], ['trophy', 4, 17, 5, 3], ['shop', 9, 17, 5, 3]],
      doors: [[6, 16, 'S'], [8, 14, 'E'], [6, 19, 'S'], [10, 16, 'S'], [8, 18, 'E']],
      windows: [[5, 13, 'N'], [6, 13, 'N'], [9, 13, 'N'], [10, 13, 'N']],
      items: [['recdesk', 4, 14, 1], ['trophycab', 4, 17, 0], ['fame', 7, 17, 0], ['till', 12, 18, 0], ['merchrack', 13, 17, 0], ['merchshelf', 9, 19, 2]],
    }
    s.techs.push('merch')
    expect(applyLayout(s, PUB, 1, 2)).toEqual([])
    for (const role of ['host', 'cleaner'] as const) { s.applicants.push(team.makeAgent(s, role, 3)); team.hire(s, s.applicants[s.applicants.length - 1].id) }
    runDays(s, 6)
    console.log('visitors best week', s.visitorsBestWeek, 'rating', s.tourRating.toFixed(2), 'fans', s.fans, 'per day est', team.visitorsPerDay(s).toFixed(0), JSON.stringify(s.finWeek), s.alerts.map(a => a.text))
    expect(s.visitorsBestWeek).toBeGreaterThan(20)
    expect(s.finWeek.tours).toBeGreaterThan(0)
    expect(s.finWeek.merch).toBeGreaterThan(0)
  }, 60000)
})
