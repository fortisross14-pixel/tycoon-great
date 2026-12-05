import { describe, expect, it } from 'vitest'
import { SPEC_SLOTS, TIERS, type Layout, type TrackKind } from '../src/data'
import { bestStops } from '../src/race/race'
import { trackById } from '../src/race/tracks'
import { applyLayout, removeItem } from '../src/sim/plan'
import { step } from '../src/sim/sim'
import * as team from '../src/sim/team'
import { day, type State } from '../src/sim/state'

/* A simple automatic player for the career: it builds sensible extensions as money allows,
   hires, keeps upgrades flowing and signs sponsors. Used to check the ladder is climbable
   but not a walkover. Coordinates are relative to the garage origin (16,18). */
const OX = 16, OZ = 18
// the empty lot is rel x 0..15, z 0..11
const START: Layout = {
  rooms: [['bay', 0, 5, 8, 7], ['design', 8, 4, 5, 4]],
  doors: [[3, 11, 'S'], [7, 6, 'E']],
  items: [['kartstand', 1, 6, 0], ['workbench', 1, 9, 0], ['drawdesk', 10, 4, 0]],
}
const STAND2: Layout = { rooms: [], doors: [], items: [['kartstand', 4, 6, 0]] }
const REST: Layout = {
  rooms: [['staff', 0, 1, 5, 4], ['wc', 5, 2, 3, 3]],
  doors: [[2, 5, 'N'], [6, 5, 'N']],
  items: [['canteen', 1, 2, 0], ['coffee', 0, 1, 0], ['toilet', 5, 2, 0], ['sink', 7, 2, 0]],
}
const TOOLS: Layout = { rooms: [], doors: [], items: [['cad', 12, 6, 1], ['testbench', 14, 10, 1]] }
const KSHOP: Layout = { rooms: [['machine', 13, 5, 3, 7]], doors: [[13, 9, 'W']], items: [['lathe', 14, 6, 1], ['toolchest', 0, 5, 0]] }
// trading-estate unit: rel x -5..20, z -6..11
const UNIT: Layout = {
  rooms: [['locker', -5, 2, 5, 5], ['bay', 7, -5, 5, 5]],
  doors: [[-1, 3, 'E'], [9, -1, 'S']],
  items: [['lockers', -5, 2, 0], ['lockers', -3, 2, 0], ['shower', -5, 5, 0]],
}
// once the first win unlocks them
const UNIT2: Layout = {
  rooms: [['training', -5, 7, 5, 5], ['raceeng', 0, -5, 6, 5]],
  doors: [[-1, 9, 'E'], [-3, 7, 'N'], [2, -1, 'S']],
  items: [['traindesk', -5, 8, 1], ['traindesk', -5, 10, 1], ['pitrig', 8, -5, 0]],
}

// race works: a small car factory to the right of the kart shop
const CARSHOP: Layout = {
  rooms: [['machine', 17, 3, 7, 8, 'block'], ['clean', 17, -3, 6, 5], ['stores', 8, 8, 4, 4]],
  doors: [[17, 6, 'W'], [17, -1, 'W'], [7, 9, 'E']],
  items: [['cnc', 18, 3, 0], ['autoclave', 21, 3, 0], ['trim', 18, 9, 2], ['extractor', 23, 9, 0], ['layup', 18, -3, 0], ['layup', 21, -3, 0], ['hepa', 22, 1, 0], ['matrack', 8, 11, 0], ['partsrack', 10, 11, 0]],
}

function raceLine(s: State): string {
  const open = s.projects.filter(p => p.state !== 'done').map(p => p.state[0] + (p.launch ? '*' : '')).join('')
  return 'S' + s.season + ' R' + s.round + '/' + s.calendar.length + ' ' + TIERS[s.tier - 1].short + ' pos ' + s.lastRace!.pos.join(',') + ' pts ' + s.points + ' P' + team.position(s)
    + ' $' + Math.round(s.money / 1000) + 'k ch' + team.bestLevel(s, 'chassis') + ' ae' + team.bestLevel(s, 'aero') + ' pw' + team.bestLevel(s, 'power') + ' open ' + open + ' staff ' + s.agents.length + ' pit ' + s.lastPit + ' | me ' + Math.round(team.carPace(s, 0, { aero: 0.33, chassis: 0.33, power: 0.33 })) + ' riv ' + [0, 4, 8].map(i => Math.round(team.rivalPace(s, i, '', false))).join('/') + ' eng' + s.engine + ' drv ' + Math.round(team.driverOf(s, 0)?.drv?.skill ?? 0)
}

function tryLayout(s: State, L: Layout, cost: number): boolean {
  if (s.money < cost) return false
  // the bot plays by the rules: nothing that is still locked
  if (L.rooms.some(r => team.roomNeed(s, r[0])) || L.items.some(i => team.itemNeed(s, i[0]))) return false
  const errs = applyLayout(s, L, OX, OZ)
  if (errs.length) throw new Error('layout: ' + errs.join('; '))
  s.money -= cost
  return true
}
const count = (s: State, role: string) => s.agents.filter(a => a.role === role).length
function hireUpTo(s: State, role: 'designer' | 'engineer' | 'technician' | 'machinist' | 'mechanic' | 'runner' | 'cleaner', n: number) {
  while (count(s, role) < n) {
    const a = s.applicants.filter(x => x.role === role).sort((x, y) => y.skill - x.skill)[0]
    if (!a || team.hire(s, a.id)) return
  }
}

export type Profile = 'smart' | 'careless' | 'hoarder' | 'plain'
interface Bot { profile: Profile; unit2: boolean; stand2: boolean; start: boolean; rest: boolean; tools: boolean; shop: boolean; unit: boolean; works: boolean; bays: boolean; notes: string[] }
/** the big car choices: smart fits the calendar, careless picks the worst fit it can */
function pickSpec(s: State, b: Bot) {
  if (!team.specOpen(s) || b.profile === 'plain' || b.profile === 'hoarder') return
  const kinds = s.calendar.map(id => trackById(id).kind as TrackKind)
  for (const sl of SPEC_SLOTS) {
    const score = (o: typeof sl.opts[number]) => kinds.reduce((t, k) => t + (o.pace[k] ?? 0), 0) / Math.max(1, kinds.length) + (o.rel ?? 0) * 900 + (o.adjust ?? 0) * 60 - (o.crash ?? 0) * 60
    const open = sl.opts.filter(o => team.optOpen(s, o))
    const pick = b.profile === 'smart' ? open.sort((x, y) => score(y) - score(x))[0] : open.filter(o => o.id !== 'basic').sort((x, y) => score(x) - score(y))[0]
    if (pick && team.specOpt(s, sl.id).id !== pick.id) team.setSpec(s, sl.id, pick.id)
  }
}
/** the race plan: smart reads the circuit, the car and the driver; careless does the opposite and pushes */
function plan(s: State, b: Bot) {
  const tr = team.nextTrack(s); if (!tr) return
  for (let c = 0; c < s.cars.length; c++) {
    const best = bestStops(tr, 1 + team.specSum(s, 'tyres')), d = team.driverOf(s, c)?.drv
    if (b.profile === 'careless') { s.strategy.stops[c] = (3 - best) as 1 | 2; s.strategy.push[c] = true }
    else if (b.profile === 'smart') { s.strategy.stops[c] = best; s.strategy.push[c] = team.carReliability(s, c) >= 0.9 && (d?.crash ?? 0.08) <= 0.07 }
  }
}
function manage(s: State, b: Bot) {
  const m = team.tier(s).money
  pickSpec(s, b); plan(s, b)
  for (const o of [...s.offers]) team.signSponsor(s, o.id)
  s.autoFit = true
  if (!b.start && tryLayout(s, START, 7000)) b.start = true
  hireUpTo(s, 'designer', 1); hireUpTo(s, 'mechanic', 1)
  if (b.start && !s.cars[0].built && !s.projects.some(p => p.first)) team.firstKart(s, 1)
  if (!b.shop && s.cars[0].built && s.money > 7000 && tryLayout(s, KSHOP, 4500)) b.shop = true
  if (!s.entered) {
    const car = s.cars[0]
    if (car.built && !car.driver) {
      b.notes.push(`day ${day(s)}: kart built, worth ${team.carLevel(s, 0, 'chassis')} ms`)
      const best = [...s.driverMarket].filter(d => d.drv!.fee * 12 < s.money).sort((x, y) => y.drv!.skill - x.drv!.skill)[0]
      if (best) team.hireDriver(s, best.id, 0)
    }
    if (car.built && car.driver && !team.enterSeries(s)) b.notes.push(`day ${day(s)}: entered with $${Math.round(s.money / 1000)}k`)
    return
  }
  if (!b.rest && s.money > 12000 && tryLayout(s, REST, 6000)) b.rest = true
  if (b.rest && b.shop && !b.tools && s.money > 22000 && tryLayout(s, TOOLS, 11000)) b.tools = true
  if (s.cars.length < 2 && s.money > team.carFee(s) * 2.5 && !team.buyCar(s)) b.notes.push(`day ${day(s)}: second car bought`)
  if (s.cars.length > 1 && !b.stand2 && s.tier < 3 && tryLayout(s, STAND2, 600)) b.stand2 = true
  if (b.shop && !b.unit && s.land < 1 && s.money > 60000) team.buyLand(s)
  if (b.shop && !b.unit && s.land >= 1 && tryLayout(s, UNIT, 25000)) b.unit = true
  if (b.unit && !b.unit2 && s.money > 40000 && tryLayout(s, UNIT2, 20000)) b.unit2 = true
  if (b.unit && !b.works && s.tier >= 3 && s.land < 2 && s.money > 360000) team.buyLand(s)
  if (b.unit && !b.works && s.land >= 2) {
    if (tryLayout(s, CARSHOP, 150000)) b.works = true
    else if (day(s) % 30 === 0) {
      const locked = [...CARSHOP.rooms.map(r => r[0] + ':' + team.roomNeed(s, r[0])), ...CARSHOP.items.map(i => i[0] + ':' + team.itemNeed(s, i[0]))].filter(x => !x.endsWith('null'))
      b.notes.push('day ' + day(s) + ': factory refused: ' + locked.join(' ') + ' $' + Math.round(s.money / 1000) + 'k')
    }
  }
  if (s.tier >= 3 && !b.bays && s.money > 20000) {
    // racing cars do not fit on kart stands: clear the garage and put proper bays in
    for (const it of Object.values(s.items)) if (['kartstand', 'workbench'].includes(it.def)) removeItem(s, it.id)
    if (tryLayout(s, { rooms: [], doors: [], items: [['carbay', 1, 6, 0], ['carbay', 4, 6, 0]] }, 10000)) b.bays = true
  }
  // no car factory yet: buy the season's car from a supplier rather than race last year's
  if (s.tier >= 3 && !b.works) for (const p of s.projects) if (p.state === 'build' && (p.launch || s.money > 120000 * m) && s.money > 40000 * m) team.outsource(s, p.id)
  if (b.works) { hireUpTo(s, 'technician', 2); hireUpTo(s, 'runner', 1); hireUpTo(s, 'cleaner', 1); hireUpTo(s, 'designer', 3) }
  hireUpTo(s, 'mechanic', b.unit ? 3 : b.rest ? 2 : 1)
  if (b.unit) hireUpTo(s, 'designer', 2)
  if (b.works) hireUpTo(s, 'machinist', 2)
  const eng = team.tier(s).engine
  if (!s.raceWeekend) { if (s.money > eng[2].fee * 30) s.engine = 2; else if (s.money > eng[1].fee * 25) s.engine = Math.max(s.engine, 1) }
  for (let c = 0; c < s.cars.length; c++) {
    const cur = team.driverOf(s, c)?.drv?.skill ?? 0
    const best = [...s.driverMarket].sort((x, y) => y.drv!.skill - x.drv!.skill)[0]
    if (b.profile !== 'hoarder' && best && best.drv!.skill > cur + 45 && s.money > best.drv!.fee * 8 + 20000 * m) team.hireDriver(s, best.id, c)
    else if (cur && s.money < (team.driverOf(s, c)?.drv?.fee ?? 0) * 8) { const cheap = [...s.driverMarket].sort((x, y) => x.drv!.fee - y.drv!.fee)[0]; if (cheap && cheap.drv!.fee * 2 < s.money && cheap.drv!.fee < team.driverOf(s, c)!.drv!.fee / 2) team.hireDriver(s, cheap.id, c) }
    else if (!cur) { const cheap = [...s.driverMarket].filter(d => d.drv!.fee * 6 < s.money).sort((x, y) => y.drv!.skill - x.drv!.skill)[0]; if (cheap) team.hireDriver(s, cheap.id, c) }
  }
  {
    const open = s.projects.filter(p => p.state !== 'done')
    const rich = s.money > team.projectCost(s, 'L') * 12
    if (b.profile !== 'hoarder' && open.filter(p => p.state === 'design').length < (rich ? 2 : 1) && open.length < (rich ? 5 : 4)) {
      const areas = (['chassis', 'aero', 'power'] as const).filter(a => team.areaOpen(s, a))
      const a = areas.sort((x, y) => team.bestLevel(s, x) - team.bestLevel(s, y))[0]
      const size = s.money > team.projectCost(s, 'L') * 6 && team.sizeOpen(s, 'L') ? 'L' : s.money > team.projectCost(s, 'M') * 4 && team.sizeOpen(s, 'M') ? 'M' : 'S'
      if (s.money > team.projectCost(s, size) * 2) team.startProject(s, a, size)
    }
  }
}

export function playSeasons(seed: number, seasons: number, until?: (s: State) => boolean, profile: Profile = 'smart'): { s: State; lines: string[] } {
  const s = team.newGame('career', seed)
  const b: Bot = { profile, unit2: false, stand2: false, start: false, rest: false, tools: false, shop: false, unit: false, works: false, bays: false, notes: [] }
  const lines: string[] = []
  let guard = 0, lastDay = -1
  while (s.season <= seasons && guard++ < 4e7 && s.over !== 'bankrupt') {
    if (s.pendingRace) {
      team.finishRace(s)
      lines.push(raceLine(s))
    }
    if (s.event) {
      if (s.event.id === 'season') lines.push(`  -> end S${s.season - 1}: ${s.event.title} | money $${Math.round(s.money / 1000)}k tier ${s.tier} staff ${s.agents.length} fans ${s.fans}`)
      if (s.event.id === 'promo') lines.push(`  -> ${s.event.title} | $${Math.round(s.money / 1000)}k unlocks ${s.unlocks.join(',')}`)
      const nt = TIERS[s.tier]
      const afford = nt && s.money > team.seasonCostUp(s)
      const up = afford ? s.event.options.findIndex(o => o.act === 'promo:1') : -1
      team.resolveEvent(s, up >= 0 ? up : s.event.options.length - 1)
    }
    if (day(s) !== lastDay) { lastDay = day(s); manage(s, b); while (b.notes.length) lines.push(b.notes.shift()!) }
    if (!s.entered && day(s) > 60) break
    if (until?.(s)) break
    step(s)
  }
  return { s, lines }
}

describe('career balance', () => {
  for (const seed of [11, 23, 37]) it(`seed ${seed}: a competent player climbs out of karts`, () => {
    const { s, lines } = playSeasons(seed, 9)
    console.log(`\n=== seed ${seed} ===\n` + lines.join('\n'))
    console.log('alerts', s.alerts.map(a => a.text).join(' | '))
    console.log('week', JSON.stringify(s.finLast), 'skills', s.agents.filter(a => a.kind === 'staff').map(a => a.role[0] + a.skill).join(' '))
    expect(s.over).not.toBe('bankrupt')
    expect(s.promoted).toBeGreaterThanOrEqual(2)
  }, 300000)
  it('a team that sits on its money and never develops stays stuck', () => {
    const { s } = playSeasons(11, 9, undefined, 'hoarder')
    expect(s.tier).toBeLessThanOrEqual(2)
  }, 300000)
})
