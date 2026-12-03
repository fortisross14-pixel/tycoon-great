import { describe, expect, it } from 'vitest'
import { TIERS, type Layout } from '../src/data'
import { applyLayout } from '../src/sim/plan'
import { step } from '../src/sim/sim'
import * as team from '../src/sim/team'
import { day, type State } from '../src/sim/state'

/* A simple automatic player for the career: it builds sensible extensions as money allows,
   hires, keeps upgrades flowing and signs sponsors. Used to check the ladder is climbable
   but not a walkover. Coordinates are relative to the garage origin (16,18). */
const OX = 16, OZ = 18
const KSHOP: Layout = { rooms: [['machine', 13, 5, 3, 7]], doors: [[13, 9, 'W']], items: [['lathe', 14, 5, 1], ['trim', 14, 8, 1], ['testbench', 14, 10, 1]] }
// trading-estate unit: rel x -5..20, z -6..11
const UNIT: Layout = {
  rooms: [['training', -5, 7, 5, 5], ['locker', -5, 2, 5, 5], ['raceeng', 0, -5, 6, 5], ['bay', 7, -5, 5, 5]],
  doors: [[-1, 9, 'E'], [-3, 7, 'N'], [-1, 3, 'E'], [2, -1, 'S'], [9, -1, 'S']],
  items: [['traindesk', -5, 8, 1], ['traindesk', -5, 10, 1], ['lockers', -5, 2, 0], ['lockers', -3, 2, 0], ['shower', -5, 5, 0], ['pitrig', 8, -5, 0]],
}

// race works: a small car factory to the right of the kart shop
const CARSHOP: Layout = {
  rooms: [['machine', 17, 3, 7, 8, 'block'], ['clean', 17, -3, 6, 5]],
  doors: [[17, 6, 'W'], [17, -1, 'W']],
  items: [['cnc', 18, 3, 0], ['autoclave', 21, 3, 0], ['trim', 18, 9, 2], ['extractor', 23, 9, 0], ['layup', 18, -3, 0], ['layup', 21, -3, 0], ['hepa', 22, 1, 0]],
}

function raceLine(s: State): string {
  const open = s.projects.filter(p => p.state !== 'done').map(p => p.state[0] + (p.launch ? '*' : '')).join('')
  return 'S' + s.season + ' R' + s.round + '/' + s.calendar.length + ' ' + TIERS[s.tier - 1].short + ' pos ' + s.lastRace!.pos.join(',') + ' pts ' + s.points + ' P' + team.position(s)
    + ' $' + Math.round(s.money / 1000) + 'k ch' + team.bestLevel(s, 'chassis') + ' ae' + team.bestLevel(s, 'aero') + ' pw' + team.bestLevel(s, 'power') + ' open ' + open + ' staff ' + s.agents.length + ' pit ' + s.lastPit
}

function tryLayout(s: State, L: Layout, cost: number): boolean {
  if (s.money < cost) return false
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

interface Bot { shop: boolean; unit: boolean; works: boolean }
function manage(s: State, b: Bot) {
  const m = team.tier(s).money
  for (const o of [...s.offers]) team.signSponsor(s, o.id)
  if (!b.shop && tryLayout(s, KSHOP, 26000)) b.shop = true
  if (b.shop && !b.unit && s.money > 75000 && !team.buyLand(s)) { if (tryLayout(s, UNIT, 40000)) b.unit = true }
  if (b.unit && !b.works && s.tier >= 3 && s.money > 520000 && !team.buyLand(s)) { if (tryLayout(s, CARSHOP, 150000)) b.works = true }
  if (b.works) { hireUpTo(s, 'technician', 2); hireUpTo(s, 'runner', 1); hireUpTo(s, 'cleaner', 1); hireUpTo(s, 'designer', 3) }
  hireUpTo(s, 'mechanic', b.unit ? 3 : 2)
  if (b.unit) { hireUpTo(s, 'designer', 2); hireUpTo(s, 'machinist', 2) }
  const eng = team.tier(s).engine
  if (!s.raceWeekend) { if (s.money > eng[2].fee * 30) s.engine = 2; else if (s.money > eng[1].fee * 25) s.engine = Math.max(s.engine, 1) }
  for (let c = 0; c < 2; c++) {
    const cur = team.driverOf(s, c)?.drv?.skill ?? 0
    const best = [...s.driverMarket].sort((x, y) => y.drv!.skill - x.drv!.skill)[0]
    if (best && best.drv!.skill > cur + 45 && s.money > best.drv!.fee * 14 + 30000 * m) team.hireDriver(s, best.id, c)
  }
  if (b.shop) {
    const open = s.projects.filter(p => p.state !== 'done')
    if (open.filter(p => p.state === 'design').length < 1 && open.length < 4) {
      const areas = (['chassis', 'aero', 'power'] as const).filter(a => team.areaOpen(s, a))
      const a = areas.sort((x, y) => team.bestLevel(s, x) - team.bestLevel(s, y))[0]
      const size = s.money > team.projectCost(s, 'L') * 6 ? 'L' : s.money > team.projectCost(s, 'M') * 4 ? 'M' : 'S'
      if (s.money > team.projectCost(s, size) * 2) team.startProject(s, a, size)
    }
  }
}

function playSeasons(seed: number, seasons: number): { s: State; lines: string[] } {
  const s = team.newGame('career', seed)
  const b: Bot = { shop: false, unit: false, works: false }
  const lines: string[] = []
  let guard = 0, lastDay = -1
  while (s.season <= seasons && guard++ < 4e7 && s.over !== 'bankrupt') {
    if (s.pendingRace) {
      team.finishRace(s)
      lines.push(raceLine(s))
    }
    if (s.event) {
      if (s.event.id === 'season') lines.push(`  -> end S${s.season - 1}: ${s.event.title} | money $${Math.round(s.money / 1000)}k tier ${s.tier} staff ${s.agents.length} fans ${s.fans}`)
      team.resolveEvent(s, s.event.options.length - 1)
    }
    if (day(s) !== lastDay) { lastDay = day(s); manage(s, b) }
    step(s)
  }
  return { s, lines }
}

describe('career balance', () => {
  for (const seed of [11, 23, 37]) it(`seed ${seed}: a competent player climbs out of karts`, () => {
    const { s, lines } = playSeasons(seed, 7)
    console.log(`\n=== seed ${seed} ===\n` + lines.join('\n'))
    console.log('week', JSON.stringify(s.finLast), 'skills', s.agents.filter(a => a.kind === 'staff').map(a => a.role[0] + a.skill).join(' '))
    expect(s.over).not.toBe('bankrupt')
    expect(s.promoted).toBeGreaterThanOrEqual(2)
  }, 300000)
})
