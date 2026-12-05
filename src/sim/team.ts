import { AREA, AREAS, BUDGETS, FIRST, ITEM, ITEM_NEED, KPROTO, LAST, MATS, MILESTONE, ROOM_NEED, SECTOR_BUFF, type BuffId, type RoomTypeId, RIVALS, ROLE, ROOM, SCENARIO, SIZES, SPONSORS, TECH, TIERS, fmtMoney, type AreaId, type Goal, type MatId, type RoleId, type TierDef, type LandDef, SPEC_SLOTS, SPEC_SLOT, BASIC_SPEC, type SpecSlot, type SpecOpt, type TrackKind } from '../data'
import { bestStops, simulateRace } from '../race/race'
import { TRACKS, trackById } from '../race/tracks'
import type { Entrant } from '../race/types'
import { roomQuality, viewpoints } from './env'
import { applyLayout, assignBays, refreshRooms } from './plan'
import { abortJob, arrive, bayOf, endHour, staffed, stationItems, stepsOf, WORK_START } from './sim'
import { clamp, day, dow, earn, emptyFin, fx, hour, log, pay, pick, ri, rnd, rr, type Act, type Item, type Agent, type Alert, type Car, type Project, type SponsorDeal, type State, type WorkItem } from './state'

/* ============================================================
   The team: cars, upgrades, race weekends, money, sponsors,
   staff, visitors, goals. Everything that is not "a person
   walking somewhere" lives here.
   ============================================================ */

export const tier = (s: State): TierDef => TIERS[s.tier - 1]
export const scen = (s: State) => SCENARIO[s.scenario]
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/* --- progression: the sandbox opens up as the team grows ----------- */
export const sandbox = (s: State) => !!scen(s).fromScratch
export const reached = (s: State, id: string) => !sandbox(s) || s.unlocks.includes(id)
export const hasFeat = (s: State, f: string) => !sandbox(s) || s.unlocks.some(u => MILESTONE[u]?.feats?.includes(f))
export const roomNeed = (s: State, type: RoomTypeId): string | null => { const n = ROOM_NEED[type]; return !sandbox(s) || !n || s.unlocks.includes(n) ? null : n }
/** the milestone still needed before this item can be bought, or null */
export function itemNeed(s: State, def: string): string | null {
  if (!sandbox(s)) return null
  const own = ITEM_NEED[def]
  if (own) return s.unlocks.includes(own) ? null : own
  const rooms = ITEM[def].rooms
  if (!Array.isArray(rooms)) return null
  const needs = rooms.map(r => roomNeed(s, r))
  return needs.some(n => !n) ? null : needs[0]
}
const ROLE_FEAT: Partial<Record<RoleId, string>> = { engineer: 'raceeng', technician: 'factory', machinist: 'factory', runner: 'factory', cleaner: 'cleaner', host: 'host', marketer: 'marketer' }
export const roleOpen = (s: State, r: RoleId) => !ROLE_FEAT[r] || hasFeat(s, ROLE_FEAT[r]!)
function unlock(s: State, id: string) {
  if (s.unlocks.includes(id)) return
  s.unlocks.push(id)
  if (id === 'start') return
  s.unlockQueue.push(id)
  log(s, `${MILESTONE[id].title}! Unlocked: ${MILESTONE[id].gives}.`, 'good')
  if (id === 'podium1') s.offers.unshift(genOffer(s, 1.1, 'partner'))
  if (id === 'tier2') s.offers.unshift(genOffer(s, 1.1, 'title'))
  if (s.offers.length > 5) s.offers.length = 5
  refreshApplicants(s)
}
export function checkMilestones(s: State) {
  if (!sandbox(s)) return
  if (s.cars.some(c => c.built)) unlock(s, 'car1')
  if (s.lastRace) unlock(s, 'race1')
  if (s.careerPts > 0) unlock(s, 'points1')
  if (s.podiums > 0) unlock(s, 'podium1')
  if (s.wins > 0) unlock(s, 'win1')
  for (const n of [2, 3, 4]) if (s.tier >= n) unlock(s, 'tier' + n)
  if (!s.event && !s.pendingRace && s.unlockQueue.length) {
    const ms = s.unlockQueue.map(id => MILESTONE[id])
    s.unlockQueue = []
    s.event = { id: 'unlock', title: ms.length > 1 ? 'New things unlocked!' : `${ms[0].title}: new things unlocked!`,
      text: ms.map(m => `🔓 ${m.gives}`).join('\n'), options: [{ label: 'Great', note: 'See Team → Overview for what comes next', act: 'none' }] }
  }
}
/** what sponsors bring besides money: owners count three times, partners twice */
export function buff(s: State, id: BuffId): number {
  let k = 0
  for (const sp of s.sponsors) if (sp.buff === id) k += sp.slot === 'title' ? 3 : sp.slot === 'partner' ? 2 : 1
  return k
}
/** extra chance for a point to land: the budget, the room it is made in, the sponsors */
export function chanceBonus(s: State, p: Project | undefined, roomId: number, kind: 'design' | 'quality'): number {
  return BUDGETS[p?.budget ?? 1].bonus + (roomQuality(s, roomId) - 0.6) * 0.2 + buff(s, kind) * 0.025
}
/** the name and colours on the car: the founder's, unless a sponsor has bought its way on */
export function applyIdentity(s: State) {
  if (!sandbox(s)) return
  const own = s.sponsors.find(x => x.slot === 'title'), par = s.sponsors.find(x => x.slot === 'partner')
  const name = own ? `${own.short ?? own.name} Racing` : par ? `${s.baseName}-${par.short ?? par.name}` : s.baseName
  const color = own ? own.color : s.baseColor
  const acc = (own ? s.sponsors.find(x => x.slot === 'supplier')?.color : par?.color) ?? s.baseColor2 ?? '#141a22'
  if (name !== s.teamName || color !== s.color || acc !== s.color2) { s.teamName = name; s.color = color; s.color2 = acc; s.planV++ }
}

/* --- people ------------------------------------------------------ */
let tmpId = 1
export function makeAgent(s: State, role: RoleId, skill: number): Agent {
  const name = `${pick(s, FIRST)} ${pick(s, LAST)}`
  const wage = Math.round(ROLE[role].wage * (0.62 + 0.19 * skill) / 5) * 5
  return {
    id: s.nextId++, kind: 'staff', role, name, skill, wage, x: s.gateX + 0.5, z: s.d - 0.5, dir: 0, path: [], pi: 0, acts: [], ai: 0,
    carry: 0, carryKind: '', mats: null, energy: 100, mood: 70, onsite: false, away: false, wait: 0, seed: Math.floor(rnd(s) * 1e6),
    idleMin: 0, workMin: 0, walkMin: 0, hired: day(s), fail: 0, pv: -1, think: 0, low: 0,
  }
}
/** driver pace in each series: the weakest on the market, and how much better the best is */
const DRV_BASE = [0, 0, 30, 60, 130, 200], DRV_SPREAD = [0, 90, 110, 130, 230, 380]
/** star drivers cost far more than the rest, and the gap is widest at the top */
const DRV_STAR = [0, 0.6, 1, 1.6, 2.8, 4.5]
export function driverPrice(s: State, skill: number, t = s.tier): number {
  const q = clamp((skill - DRV_BASE[t]) / DRV_SPREAD[t], 0, 1.2)
  return Math.max(100, Math.round(skill * TIERS[t - 1].money * 14 / 100 * (0.6 + DRV_STAR[t] * q * q * q)) * 100)
}
/** one of the very best on the market: from Club Formula up, the kind you need for a title */
export const isStar = (s: State, skill: number) => s.tier >= 3 && (skill - DRV_BASE[s.tier]) / DRV_SPREAD[s.tier] >= 0.85
/** about what a season one series up costs: entry, travel, the cheapest engine, and the drivers' new contracts */
export function seasonCostUp(s: State): number {
  const up = TIERS[s.tier]; if (!up) return 0
  const rounds = scen(s).roundsByTier?.[s.tier] ?? scen(s).rounds
  const drivers = s.cars.reduce((t, c) => { const d = s.agents.find(a => a.id === c.driver)?.drv; return t + (d ? driverPrice(s, d.skill, s.tier + 1) : 0) }, 0)
  return up.entry * s.cars.length + (up.travel + up.engine[0].fee + drivers) * rounds
}
function makeDriver(s: State, t: number, q: number): Agent {
  const a = makeAgent(s, 'driver', 3)
  const skill = Math.round(DRV_BASE[t] + q * DRV_SPREAD[t])
  a.drv = { skill, quali: Math.round(rr(s, -80, 220)), crash: +(rr(s, 0.04, 0.11)).toFixed(3), fee: driverPrice(s, skill), appeal: ri(s, 1, 5), prep: 0, fitness: ri(s, 30, 60), age: ri(s, 18, 36) }
  a.skill = clamp(Math.round(1 + q * 4), 1, 5)
  a.wage = 0
  return a
}
export function refreshApplicants(s: State) {
  const quota = ([['designer', 2], ['mechanic', 2], ['engineer', 2], ['technician', 1], ['machinist', 1], ['runner', 1], ['cleaner', 1], ['host', 1], ['marketer', 1]] as [RoleId, number][]).filter(q => roleOpen(s, q[0]))
  s.applicants = s.applicants.filter(() => rnd(s) < 0.6)
  const top = clamp(scen(s).staffSkill + (s.tier >= 3 ? 1 : 0) + (s.tier >= 5 ? 1 : 0) + (s.fans > 20000 ? 1 : 0), 2, 5)
  for (const [role, n] of quota) while (s.applicants.filter(a => a.role === role).length < n) s.applicants.push(makeAgent(s, role, clamp(ri(s, 1, top), 1, 5)))
}
export function refreshDrivers(s: State) {
  // from Club Formula up there is always one star on the market, at a star's price
  s.driverMarket = [0, 1, 2].map(i => makeDriver(s, s.tier, i === 0 && s.tier >= 3 ? rr(s, 0.88, 1) : rnd(s) * 0.85))
}
export function hire(s: State, id: number): string | null {
  const i = s.applicants.findIndex(a => a.id === id)
  if (i < 0) return 'Gone'
  const a = s.applicants[i]
  const fee = a.wage * 3
  if (s.money < fee) return 'Not enough money for the signing fee'
  pay(s, fee, 'wages')
  s.applicants.splice(i, 1)
  a.hired = day(s)
  s.agents.push(a)
  const h = hour(s)
  if (h >= WORK_START && h < endHour(s) - 1) arrive(s, a)
  return null
}
export function fire(s: State, id: number) {
  const a = s.agents.find(x => x.id === id)
  if (!a || a.role === 'driver') return
  abortJob(s, a)
  pay(s, a.wage * 2, 'wages')
  s.agents = s.agents.filter(x => x !== a)
}
export function hireDriver(s: State, id: number, seat: number): string | null {
  const d = s.driverMarket.find(a => a.id === id)
  if (!d || !s.cars[seat]) return 'Gone'
  const fee = d.drv!.fee * 2
  if (s.money < fee) return 'Not enough money for the signing fee'
  pay(s, fee, 'race')
  const old = s.agents.find(a => a.id === s.cars[seat].driver)
  if (old) { abortJob(s, old); s.agents = s.agents.filter(a => a !== old) }
  s.driverMarket = s.driverMarket.filter(a => a !== d)
  s.agents.push(d); s.cars[seat].driver = d.id
  d.away = s.raceWeekend
  if (!d.away && hour(s) >= WORK_START && hour(s) < endHour(s) - 1) arrive(s, d)
  log(s, `${d.name} signs to drive car ${seat + 1}.`, 'good')
  return null
}
export const staffOf = (s: State, role: RoleId) => s.agents.filter(a => a.role === role)
export const driverOf = (s: State, car: number) => s.agents.find(a => a.id === s.cars[car].driver)

/* --- premises ---------------------------------------------------- */
export function landRect(s: State, l: LandDef): [number, number, number, number] {
  const x0 = clamp(s.gateX - Math.floor(l.w / 2), 1, s.w - 1 - l.w), z1 = s.d - 3
  return [x0, z1 - l.d + 1, x0 + l.w - 1, z1]
}
export const nextLand = (s: State): LandDef | null => scen(s).lands?.[s.land + 1] ?? null
export function buyLand(s: State): string | null {
  const l = nextLand(s)
  if (!l) return 'Nothing bigger to move to'
  if (!hasFeat(s, 'land')) return 'Unlocks with your first podium'
  if (s.tier < l.tier) return `Only once you race in ${TIERS[l.tier - 1].name}`
  if (s.money < l.cost) return 'Not enough money'
  pay(s, l.cost, 'build')
  s.land++; s.landRect = landRect(s, l); s.planV++
  log(s, `The team has taken on bigger premises: ${l.name}.`, 'good')
  return null
}
export const roundsOf = (s: State) => scen(s).roundsByTier?.[s.tier - 1] ?? scen(s).rounds
/** days of winter before the first race week */
export const preSeason = (s: State) => s.season === 1 ? (scen(s).pre ?? 7) : s.promotedAt === s.season ? 21 : 14

function addCar(s: State, base: Record<AreaId, number>, built: boolean) {
  s.cars.push({ base: { ...base }, fits: { aero: [], chassis: [], power: [], systems: [] }, home: true, serviced: true, damage: 0, flaws: 0, driver: 0, lost: [], built })
  s.strategy.stops.push(1); s.strategy.push.push(false)
}
/** a second car: registration, a bought-in chassis, and it needs a stand and a driver */
export const carFee = (s: State) => tier(s).entry * 4
export function buyCar(s: State): string | null {
  if (!hasFeat(s, 'car2')) return 'Unlocks with your first podium'
  if (s.cars.length >= 2) return 'Two cars is the limit'
  if (!s.cars[0]?.built) return 'Build your first kart first'
  if (s.money < carFee(s)) return 'Not enough money'
  pay(s, carFee(s), 'race')
  const base = {} as Record<AreaId, number>
  for (const a of AREAS) base[a.id] = Math.round(carLevel(s, 0, a.id) * 0.7)
  addCar(s, base, true)
  assignBays(s); s.planV++
  log(s, `A second ${tier(s).kart ? 'kart' : 'car'} is registered. It needs its own ${tier(s).kart ? 'stand' : 'bay'} and a driver.`, 'good')
  return null
}
/** pay the fee and join the series: enter by Thursday and you race this Sunday */
export function enterSeries(s: State): string | null {
  if (s.entered) return 'Already entered'
  if (!s.cars.some(c => c.built)) return 'Build a kart first'
  if (!s.cars.some(c => c.built && c.driver)) return 'Hire a driver first'
  const fee = tier(s).entry
  if (s.money < fee) return 'Not enough money for the entry fee'
  pay(s, fee, 'race')
  s.entered = true
  const soon = sandbox(s) && dow(s) <= 3
  s.seasonStart = day(s) - dow(s) - (soon ? preSeason(s) : 0)
  log(s, `${s.teamName} has entered the ${tier(s).name}. First race ${soon ? 'this Sunday' : 'a week on Sunday'}.`, 'good')
  return null
}

/* --- new game ------------------------------------------------------ */
function initRivals(s: State, carry: Record<string, number> = {}) {
  const t = tier(s)
  s.rivals = RIVALS.map(r => {
    const k = r.rank / 8
    const sk = [0, 0, 30, 60, 150, 260][s.tier]
    return {
      id: r.id, base: Math.round(lerp(t.field[0], t.field[1], k) + rr(s, -40, 40) + (carry[r.id] ?? 0)), dev: lerp(t.dev[0], t.dev[1], k), gained: 0, points: 0, wins: 0,
      d1: `${pick(s, FIRST)[0]}. ${pick(s, LAST)}`, d2: `${pick(s, FIRST)[0]}. ${pick(s, LAST)}`,
      s1: Math.round(sk + (8 - r.rank) * 13 + rr(s, 0, 60)), s2: Math.round(sk + (8 - r.rank) * 9 + rr(s, -20, 40)),
      rel: 0.945 - r.rank * 0.009, pit: 2.45 + r.rank * 0.13 + (5 - s.tier) * 0.22,
    }
  })
}
function newCalendar(s: State, rounds: number) {
  const pool = TRACKS.map(t => t.id)
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
  s.calendar = pool.slice(0, rounds)
}

export function newGame(scenarioId: string, seed = 12345, teamName = 'Apex Works', color = '#ff5a36', color2 = '#141a22', logo = '⚡'): State {
  const sc = SCENARIO[scenarioId]
  const n = sc.w * sc.d
  const s: State = {
    v: 1, scenario: scenarioId, seed, rng: seed | 0, t: 6 * 60, speed: 1, paused: false,
    w: sc.w, d: sc.d, gateX: sc.gateX,
    tile: new Array(n).fill(0), rock: new Array(n).fill(0), block: new Array(n).fill(0), edges: {}, rooms: {}, items: {}, agents: [], wis: {}, projects: [], cars: [],
    nextId: 1, planV: 1, money: sc.money, debt: sc.debt ?? 0,
    fin: emptyFin(), finWeek: emptyFin(), finLast: emptyFin(), finSeason: emptyFin(),
    mats: { carbon: 10, metal: 8, elec: 4 }, matTarget: { carbon: 10, metal: 8, elec: 4 }, matOrder: { carbon: 0, metal: 0, elec: 0 },
    techs: [...sc.techs], techGoing: null, tier: sc.tier, season: 1, round: 0, calendar: [],
    points: 0, wins: 0, podiums: 0, winsSeason: 0, rivals: [], engine: sc.engine,
    teamName, color, color2, fans: sc.fans, trophies: 0, titles: 0,
    sponsors: [], offers: [], leads: 0, applicants: [], driverMarket: [], seasonStart: 0, boundaryPeak: 0, raceWeekend: false,
    pitSkill: 20, setup: 0, lastPit: 0, strategy: { stops: [], push: [] }, crunch: false,
    tourPrice: 15, toursOpen: true, visitorsToday: 0, visitorsWeek: 0, visitorsBestWeek: 0, tourRating: 0, tourN: 0,
    noiseBoundary: 40, quietWeeks: 0, finedThisWeek: false, capSpent: 0,
    bestSeasonPoints: 0, bestPos: 99, lastPos: 0, medals: [], promoted: sc.tier, over: null, brokeDays: 0,
    entered: !sc.fromScratch, unlocks: ['start'], unlockQueue: [], baseName: teamName, baseColor: color, baseColor2: color2, spec: { ...BASIC_SPEC }, logo, careerPts: 0, autoFit: false, fx: [], fxId: 0,
    land: 0, landRect: null, concept: 'balanced', conceptPick: false,
    pendingRace: null, lastRace: null, event: null, eventCool: 5, eventsSeen: [], alerts: [], log: [], hist: [], designBoost: 0, hints: [],
  }
  for (const [x, z, w, d] of sc.rocks ?? []) for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) s.rock[(z + dz) * sc.w + x + dx] = 1
  for (let c = 0; c < (sc.fromScratch ? 1 : tier(s).cars); c++) addCar(s, sc.car, !sc.fromScratch)
  if (sc.lands) s.landRect = landRect(s, sc.lands[0])
  if (sc.layout) { const errs = applyLayout(s, sc.layout, sc.layoutAt?.[0] ?? 1, sc.layoutAt?.[1] ?? 2); if (errs.length) console.warn('layout', errs) }
  refreshRooms(s)
  for (const role of Object.keys(sc.staff) as RoleId[]) for (let i = 0; i < sc.staff[role]!; i++) s.agents.push(makeAgent(s, role, clamp(sc.staffSkill + ri(s, -1, 0), 1, 5)))
  if (!sc.fromScratch) for (let c = 0; c < s.cars.length; c++) { const d = makeDriver(s, s.tier, 0.25 + rnd(s) * 0.35); s.agents.push(d); s.cars[c].driver = d.id }
  initRivals(s)
  newCalendar(s, roundsOf(s))
  refreshApplicants(s); refreshDrivers(s)
  if (!sc.fromScratch) if (AREAS.every(a => !sc.car[a.id])) launchProjects(s, { aero: 0, chassis: 0, power: 0, systems: 0 })
  if (!sc.fromScratch) s.sponsors.push({ id: s.nextId++, name: 'Local Garage Co.', color: '#8d99a8', sector: 'Motor trade', slot: 'supplier', perRace: Math.round(5000 * tier(s).money), bonus: 0, races: roundsOf(s), want: { kind: 'none' }, happy: 70 })
  for (let i = 0; i < 3; i++) s.offers.push(genOffer(s, 1))
  if (sc.fromScratch) s.eventCool = 9999
  log(s, sc.intro, 'info')
  return s
}

/* --- the cars ------------------------------------------------------ */
export function carLevel(s: State, c: number, a: AreaId): number {
  const car = s.cars[c]
  let v = car.base[a]
  for (const f of car.fits[a]) v += f.gain
  return v
}
export const bestLevel = (s: State, a: AreaId) => Math.max(...s.cars.map((_, c) => carLevel(s, c, a)))
export const gainedLevel = (s: State, a: AreaId) => Math.max(...s.cars.map(c => c.fits[a].reduce((t, f) => t + f.gain, 0)))
export const pitTime = (s: State) => +(4.9 - 2.5 * s.pitSkill / 100 - (stationItems(s, 'pit').length ? 0 : 0) - (Object.values(s.items).some(i => i.def === 'opswall') ? 0.2 : 0)).toFixed(2)

export function carPace(s: State, c: number, w: { aero: number; chassis: number; power: number }, kind = ''): number {
  const car = s.cars[c], d = driverOf(s, c)?.drv
  const eng = tier(s).engine[s.engine].level
  let p = 3 * w.aero * carLevel(s, c, 'aero') + 3 * w.chassis * carLevel(s, c, 'chassis') + 3 * w.power * (carLevel(s, c, 'power') + eng) + 0.5 * carLevel(s, c, 'systems')
  if (d) p += d.skill + 3 * (s.setup * 0.55 + d.prep * 0.45) * (1 + specSum(s, 'adjust')) + d.fitness * 0.5
  p += buff(s, 'power') * 8 * s.tier
  if (car.damage > 0) p -= 150
  return p + conceptBonus(s, kind)
}
export const CONCEPTS: Record<State['concept'], { name: string; blurb: string }> = {
  downforce: { name: 'High downforce', blurb: 'Quick on twisty downforce circuits' },
  power: { name: 'Low drag', blurb: 'Quick on long-straight power circuits' },
  street: { name: 'Mechanical grip', blurb: 'Quick on bumpy street circuits' },
  balanced: { name: 'All-rounder', blurb: 'A little quicker everywhere' },
}
export function conceptBonus(s: State, kind: string): number {
  const k = kind as TrackKind
  return 22 + Math.round(SPEC_SLOTS.reduce((t, sl) => t + (specOpt(s, sl.id).pace[k] ?? 0), 0) * 1.5 * Math.max(1, (tier(s).field[0] - tier(s).field[1]) / 420))
}
/* --- the car spec ------------------------------------------------------------ */
export const specOf = (s: State) => s.spec ?? { ...BASIC_SPEC }
export function specOpt(s: State, slot: SpecSlot): SpecOpt {
  const d = SPEC_SLOT[slot]
  return d.opts.find(o => o.id === specOf(s)[slot]) ?? d.opts[0]
}
export const specSum = (s: State, k: 'rel' | 'adjust' | 'crash' | 'tyres') => SPEC_SLOTS.reduce((t, sl) => t + (specOpt(s, sl.id)[k] ?? 0), 0)
export const optOpen = (s: State, o: SpecOpt) => !o.feat || hasFeat(s, o.feat)
/** the spec can change while the new car is still on the drawing board */
export const specOpen = (s: State) => (!s.cars.some(c => c.built) && !s.projects.some(p => p.first && p.state !== 'design')) || s.projects.some(p => p.launch && p.state === 'design')
export function setSpec(s: State, slot: SpecSlot, id: string): string | null {
  const o = SPEC_SLOT[slot]?.opts.find(x => x.id === id)
  if (!o) return 'No such choice'
  if (!optOpen(s, o)) return 'Not unlocked yet'
  if (!specOpen(s)) return 'The car is already built: the next chance is the new car next winter'
  s.spec = { ...specOf(s), [slot]: id }
  return null
}
/** how the spec suits each kind of circuit, after the tier scaling */
export const specFit = (s: State, k: TrackKind) => conceptBonus(s, k) - 22
export function carReliability(s: State, c: number): number {
  const car = s.cars[c]
  return clamp(0.86 + tier(s).engine[s.engine].rel + carLevel(s, c, 'systems') / 5000 + (car.serviced ? 0.045 : -0.07) - car.flaws * 0.09 + buff(s, 'reliab') * 0.008 + specSum(s, 'rel'), 0.4, 0.99)
}
export function rivalPace(s: State, i: number, kind: string, second: boolean): number {
  const r = s.rivals[i]
  return r.base + r.gained + (RIVALS[i].like === kind ? 45 : 0) + (second ? r.s2 : r.s1) + 150
}

/* --- upgrade projects ---------------------------------------------- */
export function areaOpen(s: State, a: AreaId) { const t = AREA[a].tech; return !t || s.techs.includes(t) || (!!tier(s).kart && a === 'power') }
export function projectCost(s: State, size: 'S' | 'M' | 'L', budget = 1) { return Math.round(SIZES.find(z => z.id === size)!.cost * tier(s).money * BUDGETS[budget].mult / 50) * 50 }
export const sizeOpen = (s: State, size: 'S' | 'M' | 'L') => size === 'S' || hasFeat(s, 'size' + size)
export function capLeft(s: State): number | null { const c = scen(s).budgetCap; return c ? c - s.capSpent : null }
function spendDev(s: State, n: number) { pay(s, n, 'dev'); s.capSpent += n }

/** chance that one design point lands: the engineer, the desk, the room */
export function designChance(s: State, a: Agent | null, desk: Item | null, p?: Project): number {
  if (!a || !desk) return 0.6
  const tools = ITEM[desk.def].tier ?? 1
  const board = Object.values(s.items).some(i => i.room === desk.room && i.def === 'whiteboard') ? 0.05 : 0
  const r = s.rooms[desk.room]
  const calm = r ? clamp(1 - Math.max(0, r.noise - 58) * 0.02, 0.5, 1) : 1
  return clamp((0.2 + 0.11 * a.skill + 0.13 * tools + board + (a.mood - 60) * 0.002) * calm + chanceBonus(s, p, desk.room, 'design'), 0.08, 0.96)
}
function blankProject(s: State, area: AreaId, size: 'S' | 'M' | 'L', name: string, need: number, nominal: number, bub: number, spent: number): Project {
  return { id: s.nextId++, area, size, name, state: 'design', pts: 0, need, nominal, skipTest: false, testQ: -1, gain: 0, revealed: true, copies: s.cars.length, made: 0, fitted: [], spent, day: day(s), d: 0, dMax: bub, dRolled: 0 }
}
export function startProject(s: State, area: AreaId, size: 'S' | 'M' | 'L', budget = 1): string | null {
  const z = SIZES.find(x => x.id === size)!
  const cost = projectCost(s, size, budget)
  if (!sizeOpen(s, size)) return 'Not unlocked yet'
  if (!s.cars.some(c => c.built)) return 'Build your first kart before improving it'
  if (!areaOpen(s, area)) return 'Not unlocked yet'
  if (s.projects.filter(p => p.state !== 'done').length >= 6) return 'Six projects at once is the limit'
  if (s.money < cost) return 'Not enough money'
  const cap = capLeft(s); if (cap !== null && cap < cost) return 'Over the budget cap'
  const n = s.projects.filter(p => p.area === area && !p.launch).length
  spendDev(s, cost)
  s.projects.push(blankProject(s, area, size, `${AREA[area].name} ${z.name.toLowerCase()} #${n + 1}`, Math.round(z.pts * Math.pow(1.05, n)), Math.round(z.gain * Math.pow(0.94, n)), z.bub, cost))
  s.projects[s.projects.length - 1].budget = budget
  return null
}
/** the very first kart: one design, one build, and then you have something to race */
export const KART_COST = [1500, 3500, 7000]
export function firstKart(s: State, budget = 1): string | null {
  if (s.projects.some(p => p.first) || s.cars.some(c => c.built)) return 'You already have a kart'
  if (s.money < KART_COST[budget]) return 'Not enough money'
  spendDev(s, KART_COST[budget])
  const p = blankProject(s, 'chassis', 'M', 'Your first kart', 18, 150, 6, KART_COST[budget])
  p.first = true; p.launch = true; p.copies = 1; p.budget = budget
  s.projects.push(p)
  return null
}
/** the new car for the season: one free design per main area, worth more the better last year's car was */
export function launchProjects(s: State, prev: Record<AreaId, number>) {
  s.projects = s.projects.filter(p => !p.launch || p.state === 'done')
  for (const a of ['chassis', 'aero'] as const) {
    const nominal = Math.round(Math.max(prev[a] * 0.36 + 100, tier(s).field[1] * 0.3))
    const p = blankProject(s, a, 'L', `Season ${s.season} car: ${a === 'chassis' ? 'chassis' : 'aero package'}`, Math.round(60 + 15 * s.tier), nominal, 8, 0)
    p.launch = true
    s.projects.unshift(p)
  }
}
/** what a part is worth on the car, given how its design and its build turned out */
export function partGain(p: Project, q: number, qMax: number): number {
  const frac = 0.5 * p.d / Math.max(1, p.dMax) + 0.5 * q / Math.max(1, qMax)
  return Math.round(p.nominal * (0.3 + 0.7 * frac))
}
const protoOf = (s: State, a: AreaId) => tier(s).kart ? KPROTO : AREA[a].proto
const lastTest = (s: State, a: AreaId) => protoOf(s, a)[protoOf(s, a).length - 1].st
export const canTest = (s: State, a: AreaId) => protoOf(s, a).every(st => stationItems(s, st.st).length > 0)
export const testName = (s: State, a: AreaId) => tier(s).kart ? 'Test bench' : AREA[a].testName

function newWI(s: State, p: Project, kind: 'proto' | 'part', car: number): WorkItem {
  const wi: WorkItem = { id: s.nextId++, proj: p.id, kind, area: p.area, step: 0, state: 'queued', at: 0, carrier: 0, claimed: 0, tLeft: 0, qSum: 0, qN: 0, car, checked: false, flaw: false, kart: !!tier(s).kart, assy: kind === 'part' && !!p.first, q: 0, qMax: p.dMax }
  s.wis[wi.id] = wi
  return wi
}
function toBuild(s: State, p: Project) {
  p.state = 'build'
  p.gain = partGain(p, p.dMax * 0.6, p.dMax)
  while (p.made < p.copies) { newWI(s, p, 'part', -1); p.made++ }
}
function untested(s: State, p: Project) {
  p.testQ = -1
  toBuild(s, p)
}
/** which cars could still take a part of this design */
export function carsWanting(s: State, projId: number): number[] {
  const p = s.projects.find(x => x.id === projId)
  if (!p) return []
  return s.cars.map((_, c) => c).filter(c => !p.fitted.includes(c) && !Object.values(s.wis).some(w => w.proj === projId && w.car === c))
}
/** the player drops a finished part on a car: a mechanic will fit it */
export function assignPart(s: State, wiId: number, car: number): string | null {
  const wi = s.wis[wiId]
  if (!wi || wi.kind !== 'part') return 'That part is gone'
  if (!s.cars[car]) return 'No such car'
  if (wi.car === car) return null
  if (!carsWanting(s, wi.proj).includes(car)) return 'That car already has this part'
  wi.car = car
  return null
}
export function autoAssign(s: State) {
  for (const wi of Object.values(s.wis)) {
    if (wi.kind !== 'part' || wi.car >= 0 || wi.state !== 'done') continue
    const c = carsWanting(s, wi.proj)[0]
    if (c !== undefined) wi.car = c
  }
}
export function addDesign(s: State, pts: number, areaOnly?: AreaId, who: Agent | null = null, desk: Item | null = null) {
  const p = s.projects.find(x => x.state === 'design' && (!areaOnly || x.area === areaOnly))
  if (!p) return
  p.pts += pts
  // every slice of the work is a chance for a design point to land
  while (p.dRolled < p.dMax && p.pts >= (p.dRolled + 1) * p.need / p.dMax) {
    p.dRolled++
    const hit = rnd(s) < designChance(s, who, desk, p)
    if (hit) p.d++
    fx(s, who, hit ? 'd' : 'miss')
  }
  if (p.pts < p.need) return
  p.pts = p.need
  if (!p.skipTest && canTest(s, p.area)) { p.state = 'test'; newWI(s, p, 'proto', -1); log(s, `${p.name}: design finished with ${p.d} of ${p.dMax} design points. Off to testing.`, 'info') }
  else { untested(s, p); log(s, `${p.name}: design finished with ${p.d} of ${p.dMax} design points. Now to build it.`, 'info') }
}
/** testing gives every design point that was missed a second chance */
export function testDone(s: State, projId: number, q: number, who: Agent | null = null) {
  const p = s.projects.find(x => x.id === projId)
  if (!p) return
  const facility = stationItems(s, lastTest(s, p.area)).reduce((m, i) => Math.max(m, ITEM[i.def].tier ?? 1), 1)
  p.testQ = clamp(0.2 + q / 160 + (facility - 1) * 0.15, 0.25, 0.9)
  let won = 0
  for (let i = p.d; i < p.dMax; i++) if (rnd(s) < p.testQ) { won++; fx(s, who, 'd') }
  p.d += won
  toBuild(s, p)
  log(s, `${p.name} tested: ${won ? `testing found ${won} more design point${won > 1 ? 's' : ''}` : 'nothing new found'} (${p.d} of ${p.dMax}).`, won ? 'good' : 'info')
}
export function skipTest(s: State, id: number) {
  const p = s.projects.find(x => x.id === id)
  if (!p) return
  if (p.state === 'design') { p.skipTest = !p.skipTest; return }
  if (p.state !== 'test') return
  for (const wi of Object.values(s.wis)) if (wi.proj === id && wi.kind === 'proto') removeWI(s, wi)
  untested(s, p)
}
/** parts of a design that nobody has started making yet */
export const unstarted = (s: State, id: number) => Object.values(s.wis).filter(w => w.proj === id && w.kind === 'part' && w.state === 'queued' && w.step === 0 && !w.claimed && !w.carrier && !w.at)
export const supplierCost = (s: State) => Math.round(9000 * tier(s).money)
/** no factory for it yet: an outside supplier makes the parts. Quick, dear, and only middling quality */
export function outsource(s: State, id: number): string | null {
  const p = s.projects.find(x => x.id === id)
  if (!p || p.state !== 'build') return 'Finish the design first'
  const wis = unstarted(s, id)
  if (!wis.length) return 'Those parts are already being made'
  const cost = supplierCost(s) * wis.length
  if (s.money < cost) return 'Not enough money'
  spendDev(s, cost)
  for (const wi of wis) { wi.state = 'done'; wi.q = Math.round(wi.qMax * 0.3); wi.step = 99 }
  autoAssign(s)
  log(s, `A supplier delivered ${wis.length} part${wis.length > 1 ? 's' : ''} for ${p.name}. Middling quality, but it is on the shelf.`, 'info')
  return null
}
export function removeWI(s: State, wi: WorkItem) {
  for (const a of s.agents) if (wi.claimed === a.id || wi.carrier === a.id) abortJob(s, a)
  const it = s.items[wi.at]
  if (it) it.holder = it.holder.filter(x => x !== wi.id)
  delete s.wis[wi.id]
}
export function setCopies(s: State, id: number, n: number) {
  const p = s.projects.find(x => x.id === id)
  if (!p) return
  n = clamp(n, 1, 4)
  if (p.state === 'design' || p.state === 'test') { p.copies = n; return }
  if (n > p.copies) { p.copies = n; if (p.state === 'done') p.state = 'build'; toBuild(s, p) }
}
export function cancelProject(s: State, id: number) {
  const p = s.projects.find(x => x.id === id)
  if (!p || p.state === 'done' || p.first) return
  for (const wi of Object.values(s.wis)) if (wi.proj === id) removeWI(s, wi)
  if (p.fitted.length) p.state = 'done'
  else s.projects = s.projects.filter(x => x !== p)
}
export function moveProject(s: State, id: number, dir: number) {
  const i = s.projects.findIndex(x => x.id === id), j = i + dir
  if (i < 0 || j < 0 || j >= s.projects.length) return
  ;[s.projects[i], s.projects[j]] = [s.projects[j], s.projects[i]]
}
export function fitPart(s: State, wi: WorkItem) {
  const p = s.projects.find(x => x.id === wi.proj), car = s.cars[wi.car]
  delete s.wis[wi.id]
  if (!p || !car) return
  const gain = partGain(p, wi.q, wi.qMax)
  if (p.first) car.base[p.area] += gain   // the kart itself: a crash cannot take it away
  else car.fits[p.area].push({ proj: p.id, gain })
  if (wi.flaw) car.flaws++
  car.lost = car.lost.filter(l => l.proj !== p.id)
  if (!p.fitted.includes(wi.car)) p.fitted.push(wi.car)
  if (p.fitted.length >= Math.min(p.copies, s.cars.length) || !Object.values(s.wis).some(w => w.proj === p.id)) p.state = 'done'
  p.gain = Math.max(p.gain, gain)
  if (p.first) { car.built = true; assignBays(s); s.planV++; log(s, `Your first kart is built: worth ${gain} ms. Now it needs a driver and a series to race in.`, 'good'); checkMilestones(s) }
  else log(s, `${p.name} fitted to ${tier(s).kart ? 'kart' : 'car'} ${wi.car + 1}: +${gain} ms a lap.`, 'good')
}
export function partsOf(s: State, id: number) { return Object.values(s.wis).filter(w => w.proj === id) }

/* --- technology, materials, loans ------------------------------------ */
export function buyTech(s: State, id: string): string | null {
  const t = TECH[id]
  if (s.techs.includes(id)) return 'Already owned'
  if (s.techGoing) return 'One programme at a time'
  if (t.req?.some(r => !s.techs.includes(r))) return 'Needs: ' + t.req.map(r => TECH[r].name).join(', ')
  const cost = Math.round(t.cost * Math.sqrt(tier(s).money))
  if (s.money < cost) return 'Not enough money'
  pay(s, cost, 'build')
  s.techGoing = { id, left: t.days }
  return null
}
export const techCost = (s: State, id: string) => Math.round(TECH[id].cost * Math.sqrt(tier(s).money))
export const matCap = (s: State) => stationItems(s, 'mat').reduce((t, i) => t + (ITEM[i.def].cap ?? 0), 0)
export function loan(s: State, amount: number) {
  if (amount > 0) { const max = Math.round(400000 * tier(s).money) + (scen(s).debt ?? 0); if (s.debt + amount > max) return; s.debt += amount; s.money += amount }
  else { const r = Math.min(-amount, s.debt, Math.max(0, s.money)); s.debt -= r; s.money -= r }
}
export function setEngine(s: State, i: number) { if (!s.raceWeekend) s.engine = i }

/* --- sponsors -------------------------------------------------------- */
const SLOT_MAX = { title: 1, partner: 2, supplier: 2 }
function genOffer(s: State, boost: number, force?: SponsorDeal['slot']): SponsorDeal {
  const pool: SponsorDeal['slot'][] = !sandbox(s) ? ['title', 'partner', 'partner', 'supplier', 'supplier'] : ['supplier', 'supplier', ...(hasFeat(s, 'partner') ? ['partner' as const] : []), ...(hasFeat(s, 'owner') ? ['title' as const] : [])]
  const slot = force ?? pick(s, pool)
  const base = { title: 30000, partner: 12000, supplier: 5000 }[slot]
  const taken = new Set([...s.offers, ...s.sponsors].map(x => x.name))
  const free = SPONSORS.filter(x => !taken.has(x.name))
  const sp = pick(s, free.length ? free : SPONSORS)
  const perRace = Math.round(base * tier(s).money * (0.55 + Math.min(1.1, Math.sqrt(s.fans) / 110)) * boost * rr(s, 0.8, 1.2) / 500) * 500
  const wants: SponsorDeal['want'][] = [{ kind: 'none' }, { kind: 'points', n: ri(s, 1, 6) }, { kind: 'top', n: ri(s, 3, 8) }, { kind: 'tour', n: ri(s, 2, 4) }]
  let want = pick(s, wants)
  if (sandbox(s)) want = slot === 'supplier' ? { kind: 'none' } : slot === 'partner' ? { kind: 'top', n: ri(s, 5, 8) } : { kind: 'top', n: ri(s, 3, 5) }
  const mult = want.kind === 'none' ? 0.8 : want.kind === 'points' ? 1 + want.n * 0.05 : want.kind === 'top' ? 1 + (9 - want.n) * 0.06 : 1.15
  return { id: s.nextId++, name: sp.name, color: sp.color, sector: sp.sector, slot, perRace: Math.round(perRace * mult / 500) * 500, bonus: Math.round(perRace * 1.5 / 1000) * 1000, races: slot === 'title' && sandbox(s) ? roundsOf(s) * 2 : ri(s, 5, 10), want, happy: 60,
    buff: SECTOR_BUFF[sp.sector], short: sp.name.split(' ')[0], yearly: slot === 'title' ? Math.round(perRace * mult * 3 / 1000) * 1000 : 0 }
}
export const regularSlots = (s: State) => 1 + (hasFeat(s, 'slot2') ? 1 : 0) + (hasFeat(s, 'slot3') ? 1 : 0)
export function slotFree(s: State, slot: SponsorDeal['slot']): boolean {
  if (!sandbox(s)) return s.sponsors.filter(x => x.slot === slot).length < SLOT_MAX[slot]
  if (slot === 'supplier') return s.sponsors.filter(x => x.slot === slot).length < regularSlots(s)
  return !s.sponsors.some(x => x.slot !== 'supplier')
}
export const LEVEL: Record<SponsorDeal['slot'], string> = { title: 'Team owner', partner: 'Name partner', supplier: 'Sponsor' }
export function signSponsor(s: State, id: number): string | null {
  const o = s.offers.find(x => x.id === id)
  if (!o) return 'Gone'
  if (!slotFree(s, o.slot)) return sandbox(s) ? (o.slot === 'supplier' ? 'No free sponsor space on the car' : 'One owner or name partner at a time') : `No free ${o.slot} slot`
  if (s.sponsors.some(x => x.name === o.name)) return 'Already a partner'
  s.offers = s.offers.filter(x => x !== o)
  s.sponsors.push(o)
  earn(s, o.bonus + (o.yearly ?? 0), 'sponsor')
  applyIdentity(s)
  log(s, o.slot === 'supplier' || !sandbox(s) ? `${o.name} signs as ${o.slot} sponsor: ${fmtMoney(o.perRace)} a race.` : `${o.name} signs as ${LEVEL[o.slot].toLowerCase()}. The team now races as ${s.teamName}.`, 'good')
  return null
}
export function dropSponsor(s: State, id: number) { s.sponsors = s.sponsors.filter(x => x.id !== id); applyIdentity(s) }
/** what it costs to walk out of a deal early */
export const exitFee = (sp: SponsorDeal) => sp.slot === 'title' ? sp.perRace * 2 : sp.slot === 'partner' ? sp.perRace : 0
export function leaveSponsor(s: State, id: number) {
  const sp = s.sponsors.find(x => x.id === id)
  if (!sp) return
  if (sandbox(s) && exitFee(sp)) { pay(s, exitFee(sp), 'fines'); log(s, `You bought your way out of the ${sp.name} deal for ${fmtMoney(exitFee(sp))}.`, 'info') }
  dropSponsor(s, id)
}
export function wantText(w: SponsorDeal['want']): string {
  return w.kind === 'none' ? 'No demands' : w.kind === 'points' ? `Wants ${w.n}+ points a race` : w.kind === 'top' ? `Wants a top-${w.n} finish` : `Wants a ${w.n}★ factory tour`
}
export function loungeScore(s: State): number {
  const bars = stationItems(s, 'bar')
  if (!bars.length) return 0
  let ap = 0
  for (const it of Object.values(s.items)) if (it.room && s.rooms[it.room]?.type === 'lounge') ap += ITEM[it.def].appeal ?? 0
  const r = s.rooms[bars[0].room]
  return clamp(1 + ap * 0.5 - Math.max(0, (r?.noise ?? 40) - 50) * 0.08, 0, 5)
}

/* --- race weekend ------------------------------------------------------ */
export const raceWeek = (s: State) => s.entered && day(s) - s.seasonStart >= preSeason(s) && s.round < s.calendar.length
export const nextTrack = (s: State) => s.entered && s.round < s.calendar.length ? trackById(s.calendar[s.round]) : null
export function daysToRace(s: State): number {
  if (!s.entered || s.round >= s.calendar.length) return -1
  const d = day(s) - s.seasonStart
  const pre = preSeason(s)
  return d < pre ? pre - d + 6 : 6 - dow(s)
}

export function buildEntrants(s: State): Entrant[] {
  const tr = nextTrack(s)!
  const paces: { e: Omit<Entrant, 'lapDelta'>; pace: number }[] = []
  s.rivals.forEach((r, i) => {
    const R = RIVALS[i]
    for (let k = 0; k < tier(s).cars; k++) paces.push({ pace: rivalPace(s, i, tr.kind, k === 1), e: { id: `${r.id}${k}`, teamId: r.id, teamName: R.name, driver: k ? r.d2 : r.d1, color: R.color, isPlayer: false, qualiDelta: rr(s, -0.15, 0.15), reliability: r.rel, crashRisk: 0.05 + R.rank * 0.004, pitTime: r.pit, stops: rnd(s) < 0.75 ? bestStops(tr) : (3 - bestStops(tr)) as 1 | 2, push: false } })
  })
  for (let c = 0; c < s.cars.length; c++) {
    const d = driverOf(s, c)
    if (!s.cars[c].built || !d) continue
    const nm = d ? `${d.name.split(' ')[0][0]}. ${d.name.split(' ').slice(1).join(' ')}` : `Car ${c + 1}`
    paces.push({ pace: carPace(s, c, tr.weights, tr.kind), e: { id: `player${c}`, teamId: 'player', teamName: s.teamName, driver: nm, color: s.color, isPlayer: true, qualiDelta: -(d?.drv?.quali ?? 0) / 1000, reliability: carReliability(s, c), crashRisk: (d?.drv?.crash ?? 0.08) * (1.25 - (d?.drv?.fitness ?? 50) / 200) * (1 + specSum(s, 'crash')), pitTime: pitTime(s), stops: s.strategy.stops[c] ?? 1, push: !!s.strategy.push[c], tyreWear: 1 + specSum(s, 'tyres') } })
  }
  const mean = paces.reduce((t, p) => t + p.pace, 0) / paces.length
  return paces.map(p => ({ ...p.e, lapDelta: -(p.pace - mean) / 1000 }))
}

export function prepareRace(s: State) {
  const tr = nextTrack(s)
  if (!tr) return
  const entrants = buildEntrants(s)
  const result = simulateRace(tr, entrants, (s.seed + s.season * 1000 + s.round * 77) | 0)
  s.pendingRace = { round: s.round + 1, trackId: tr.id, entrants, result, quali: false }
}

export interface Standing { id: string; name: string; color: string; points: number; player: boolean }
export function standings(s: State): Standing[] {
  const out: Standing[] = s.rivals.map((r, i) => ({ id: r.id, name: RIVALS[i].name, color: RIVALS[i].color, points: r.points, player: false }))
  out.push({ id: 'player', name: s.teamName, color: s.color, points: s.points, player: true })
  return out.sort((a, b) => b.points - a.points || (a.player ? 1 : -1))
}
export const position = (s: State) => standings(s).findIndex(x => x.player) + 1

/** apply the race the player has just watched */
export function finishRace(s: State) {
  const pr = s.pendingRace
  if (!pr) return
  s.pendingRace = null
  const t = tier(s), tr = trackById(pr.trackId)
  let pts = 0
  const pos: number[] = s.cars.map(() => 0)
  for (const r of pr.result.results) {
    const e = pr.entrants.find(x => x.id === r.id)!
    if (!e.isPlayer) { const rv = s.rivals.find(x => x.id === e.teamId)!; rv.points += r.points; if (r.pos === 1) rv.wins++; continue }
    const c = +r.id.slice(-1), car = s.cars[c]
    pts += r.points; pos[c] = r.status === 'finished' ? r.pos : 0
    if (r.status === 'finished') {
      if (r.pos === 1) { s.wins++; s.winsSeason++ }
      if (r.pos <= 3) { s.podiums++; s.trophies++ }
    }
    if (r.damaged) car.damage += Math.round(rr(s, 2, 6))
    if (r.status === 'crash') car.damage += Math.round(rr(s, 5, 10))
    car.damage = Math.min(car.damage, 12)   // past this it is a rebuild, not a repair: the crash already took a part
    if (r.status === 'crash') {
      const areas = AREAS.filter(a => car.fits[a.id].length)
      if (areas.length) { const a = pick(s, areas); const f = car.fits[a.id].pop()!; car.lost.push({ area: a.id, proj: f.proj }); log(s, `Car ${c + 1} crashed and wrecked its newest ${a.name.toLowerCase()} part.`, 'bad') }
    }
    if (r.status === 'mechanical' && car.flaws > 0) { car.flaws--; log(s, `Car ${c + 1} retired: a faulty part that was never inspected gave way.`, 'bad') }
    car.serviced = false
    const d = driverOf(s, c)?.drv
    if (d) { d.prep = 0; d.fitness = clamp(d.fitness - 12, 0, 100); pay(s, d.fee, 'race') }
  }
  s.points += pts; s.careerPts += pts
  const prize = Math.round((t.appearance + pts * t.prizePerPoint) * (1 + buff(s, 'money') * 0.05))
  earn(s, prize, 'prize')
  pay(s, Math.round(t.travel * Math.max(0.4, 1 - buff(s, 'travel') * 0.12)) + t.engine[s.engine].fee, 'race')
  const best = Math.min(...pos.filter(p => p > 0), 99)
  const lounge = loungeScore(s)
  for (const sp of [...s.sponsors]) {
    earn(s, sp.perRace, 'sponsor')
    const w = sp.want
    let d = w.kind === 'points' ? (pts >= w.n ? 8 : -8) : w.kind === 'top' ? (best <= w.n ? 10 : -6) : w.kind === 'tour' ? (s.tourRating >= w.n ? 6 : -7) : 1
    d += lounge >= 3 ? 4 : lounge > 0 ? 2 : 0
    if (sandbox(s) && sp.slot === 'title') {
      d *= 2
      if (d < 0) { const fine = Math.round(sp.perRace * 0.3 / 100) * 100; pay(s, fine, 'fines'); log(s, `${sp.name} is not pleased with that result: ${fmtMoney(fine)} docked.`, 'bad') }
    }
    sp.happy = clamp(sp.happy + d, 0, 100)
    sp.races--
    if (sp.happy < 15) { log(s, `${sp.name} has had enough and walks away.`, 'bad'); dropSponsor(s, sp.id) }
    else if (sp.races <= 0) {
      dropSponsor(s, sp.id)
      if (sp.happy >= 55) { s.offers.unshift({ ...sp, id: s.nextId++, perRace: Math.round(sp.perRace * 1.15 / 500) * 500, races: 8, bonus: sp.perRace, happy: 65 }); log(s, `${sp.name}'s deal has ended. They want to renew on better terms.`, 'good') }
      else log(s, `${sp.name}'s deal has ended and they are not renewing.`, 'info')
    }
  }
  const fk = [0.3, 0.6, 1, 2, 3][s.tier - 1]
  s.fans = Math.round(s.fans + (s.fans * pts * 0.003 + pts * 12 * fk + (best === 1 ? 400 * fk : 0) + 20) * (1 + buff(s, 'fans') * 0.1))
  for (const r of s.rivals) r.gained += r.dev * rr(s, 0.5, 1.5)
  s.lastPit = pitTime(s)
  s.setup = 0
  s.round++
  const text = best === 1 ? 'Victory!' : best <= 3 ? `Podium: P${best}` : pts > 0 ? `${pts} points` : 'No points'
  s.lastRace = { round: pr.round, trackId: pr.trackId, pos, pts, text }
  log(s, `${tr.name}: ${text}${pos.some(p => !p) ? ' (a car retired)' : ''}. Prize ${fmtMoney(prize)}.`, pts > 0 ? 'good' : 'info')
  for (const a of s.agents) if (a.kind === 'staff') a.mood = clamp(a.mood + (best === 1 ? 12 : best <= 3 ? 7 : pts > 0 ? 2 : -3), 0, 100)
  checkGoals(s)
  checkMilestones(s)
}

function endSeason(s: State) {
  const pos = position(s), t = tier(s), sc = scen(s)
  const share = [1, 0.62, 0.42, 0.3, 0.22, 0.16, 0.12, 0.09, 0.06, 0.04][pos - 1] ?? 0.04
  earn(s, Math.round(t.titlePrize * share), 'prize')
  s.lastPos = pos; s.bestPos = Math.min(s.bestPos, pos); s.bestSeasonPoints = Math.max(s.bestSeasonPoints, s.points)
  if (pos === 1) { s.titles++; s.trophies += 3; if (s.tier === TIERS.length) s.worldTitles = (s.worldTitles ?? 0) + 1 }
  log(s, `Season ${s.season} over: P${pos} in ${t.name} with ${s.points} points. Prize fund ${fmtMoney(t.titlePrize * share)}.`, pos <= 3 ? 'good' : 'info')
  checkGoals(s)
  if (!sandbox(s)) { nextSeason(s, !!sc.promotion && pos <= 2); return }
  // the sandbox: moving up is a choice, and it costs the next series' entry fee
  s.seasonEnded = true
  const up = TIERS[s.tier], n = s.cars.length
  const upCost = seasonCostUp(s)
  const ready = up ? s.money >= upCost : false
  const stay = { label: `Stay in ${t.name}`, note: `Entry ${fmtMoney(t.entry * n)}. Rivals keep some of what they learned.`, act: 'promo:0' }
  if (!up || pos > 3) s.event = { id: 'promo', title: `Season ${s.season} complete: P${pos}`, text: up ? `P${pos} of 9 in the ${t.name}. Finish in the top three and the ${up.name} will offer you a place.` : `P${pos} of 9 at the very top of the sport.`, options: [{ ...stay, label: 'On to next season' }] }
  else s.event = { id: 'promo', title: `P${pos}: the ${up.name} wants you`, text: `You finished in the top three, so there is a place for you one series up. The racing is faster, the bills are bigger and so are the prizes. Entry is ${fmtMoney(up.entry)} a car, and a season of travel, engines and driver contracts costs about ${fmtMoney(upCost - up.entry * n)} more.${s.money < up.entry * n ? ' You cannot afford it yet.' : ready ? '' : ' You can pay the entry, but money will be tight: think about staying a season.'}`,
    options: s.money < up.entry * n ? [stay] : [{ label: `Move up to ${up.name}`, note: `Entry ${fmtMoney(up.entry * n)}. A much quicker field.${ready ? '' : ' Tight on money.'}`, act: 'promo:1' }, stay] }
}
function nextSeason(s: State, promote: boolean) {
  const pos = s.lastPos, sc = scen(s)
  s.seasonEnded = false
  let promoted = false
  if (promote && s.tier < TIERS.length) { s.tier++; s.promoted = s.tier; promoted = true; s.engine = 0; s.promotedAt = s.season + 1; log(s, `Promoted to ${tier(s).name}!`, 'good') }
  const carry: Record<string, number> = {}
  // rivals keep part of what they built; at the top they are big teams with long memories
  const keep = !sandbox(s) ? 0.3 : [0.25, 0.25, 0.3, 0.4, 0.65][s.tier - 1]
  if (!promoted) s.rivals.forEach((r, i) => { const t0 = tier(s); carry[r.id] = Math.round(Math.max(0, r.base + r.gained - lerp(t0.field[0], t0.field[1], RIVALS[i].rank / 8)) * (sandbox(s) ? keep : 0) + (sandbox(s) ? 0 : r.gained * keep)) })
  const nt = tier(s)
  const prev = { aero: bestLevel(s, 'aero'), chassis: bestLevel(s, 'chassis'), power: bestLevel(s, 'power'), systems: bestLevel(s, 'systems') }
  for (const car of s.cars) {
    for (const a of AREAS) {
      let v = Math.round((car.base[a.id] + car.fits[a.id].reduce((x, f) => x + f.gain, 0)) * (sandbox(s) && !promoted ? 0.6 : 0.5))
      if (promoted && (a.id === 'aero' || a.id === 'chassis')) v = Math.max(v, Math.round(nt.field[1] * 0.3))
      car.base[a.id] = v; car.fits[a.id] = []
    }
    car.lost = []; car.flaws = 0
  }
  for (const wi of Object.values(s.wis)) removeWI(s, wi)
  s.projects = s.projects.filter(p => p.state === 'design' && !p.launch)
  while (!sandbox(s) && s.cars.length < nt.cars) { addCar(s, s.cars[0].base, true); log(s, `${nt.name} teams run ${nt.cars} cars: a second one has been bought. It needs a bay and a driver.`, 'info') }
  assignBays(s)
  pay(s, nt.entry * (sandbox(s) ? s.cars.length : 1), 'race')
  for (const sp of s.sponsors) if (sp.yearly) { earn(s, sp.yearly, 'sponsor'); log(s, `${sp.name} has paid this season's budget: ${fmtMoney(sp.yearly)}.`, 'good') }
  s.season++; s.round = 0; s.points = 0; s.winsSeason = 0; s.capSpent = 0; s.finSeason = emptyFin()
  s.seasonStart = day(s)
  initRivals(s, carry); newCalendar(s, roundsOf(s)); refreshDrivers(s); refreshApplicants(s)
  // new season, new contracts: drivers are paid what their pace is worth in this series
  for (const car of s.cars) {
    const d = s.agents.find(a => a.id === car.driver)?.drv
    if (!d) continue
    const fee = driverPrice(s, d.skill)
    if (Math.abs(fee - d.fee) > d.fee * 0.05) log(s, `${s.agents.find(a => a.id === car.driver)!.name}'s new contract: ${fmtMoney(fee)} a race (was ${fmtMoney(d.fee)}).`, fee > d.fee ? 'bad' : 'info')
    d.fee = fee
  }
  launchProjects(s, prev)
  if (s.season > sc.seasons && !s.over) { s.over = 'done'; log(s, 'The scenario has run its course. You can keep playing.', 'info') }
  const mix: Record<string, number> = {}
  for (const id of s.calendar) { const k = trackById(id).kind; mix[k] = (mix[k] ?? 0) + 1 }
  const mixTxt = Object.entries(mix).map(([k, n]) => `${n} ${k}`).join(', ')
  s.concept = 'balanced'
  s.event = { id: 'season', title: promoted ? `Welcome to the ${nt.name}` : sandbox(s) ? `Season ${s.season} begins` : `Season ${s.season - 1} complete: P${pos}`,
    text: `Winter. The rules change and ${sandbox(s) && !promoted ? 'part' : 'half'} of what the old car knew is lost, so your designers start on a new one, to build and fit before the first race in ${promoted ? 'three' : 'two'} weeks. Next season: ${mixTxt}. Choose its engine, aero, chassis and systems in Develop.`,
    options: [{ label: 'Design the new car', note: 'Pick the spec while it is on the drawing board', act: 'spec' }] }
}

/* --- visitors ------------------------------------------------------------ */
export function toursPossible(s: State) { return s.techs.includes('tours') && stationItems(s, 'recdesk').length > 0 }
export function visitorsPerDay(s: State): number {
  let sign = 1
  for (const it of Object.values(s.items)) if (!it.room) sign += (ITEM[it.def].appeal ?? 0) * 0.03
  const price = clamp(1.7 - s.tourPrice / 28, 0.15, 1.4)
  const word = 0.6 + s.tourRating * 0.2
  return clamp((5 + Math.sqrt(s.fans) * 0.85) * Math.min(1.6, sign) * price * word, 0, 170)
}
export function spawnVisitors(s: State) {
  const h = hour(s), dw = dow(s)
  if (!s.toursOpen || !toursPossible(s) || h < 10 || h >= 15.5 || dw === 0 || dw === 6) return
  const desk = stationItems(s, 'recdesk').find(d => staffed(s, d))
  if (!desk) return
  if (s.agents.filter(a => a.kind === 'visitor').length >= 45) return
  let rate = visitorsPerDay(s) / 33
  while (rate > 0) {
    if (rnd(s) < rate) spawnVisitor(s, desk.id)
    rate -= 1
  }
}
function spawnVisitor(s: State, desk: number) {
  const a = makeAgent(s, 'runner', 1)
  a.kind = 'visitor'; a.role = 'fan'; a.onsite = true; a.sat = 30; a.spent = 0; a.seen = 0
  a.x = s.gateX + 0.5 + (rnd(s) - 0.5) * 0.6; a.z = s.d - 0.5
  const acts: Act[] = [{ t: 'go', item: desk }, { t: 'work', item: desk, mins: 3, what: 'buy' }]
  // the best window onto each interesting room
  const best = new Map<number, { tile: number; value: number }>()
  for (const v of viewpoints(s)) { const b = best.get(v.target); if (!b || rnd(s) < 0.4) best.set(v.target, v) }
  const sights = [...best.entries()].sort((x, y) => y[1].value - x[1].value).slice(0, 6)
  for (const [target, v] of sights) acts.push({ t: 'tile', idx: v.tile }, { t: 'work', item: -target, mins: 5, what: 'look', wi: Math.round(v.value * 10) })
  const shows = Object.values(s.items).filter(i => (ITEM[i.def].appeal ?? 0) >= 1 && !ITEM[i.def].station && i.room && ROOM[s.rooms[i.room].type].pub)
  for (const it of shows.sort(() => rnd(s) - 0.5).slice(0, 4)) acts.push({ t: 'go', item: it.id }, { t: 'work', item: it.id, mins: 4, what: 'look' })
  const till = stationItems(s, 'till')[0]; if (till) acts.push({ t: 'go', item: till.id }, { t: 'work', item: till.id, mins: 3, what: 'buy' })
  const bar = stationItems(s, 'bar')[0]; if (bar && rnd(s) < 0.6) acts.push({ t: 'go', item: bar.id }, { t: 'work', item: bar.id, mins: 10, what: 'buy' })
  acts.push({ t: 'leave' })
  a.acts = acts
  s.agents.push(a)
}
export function visitorDid(s: State, a: Agent, c: Extract<Act, { t: 'work' }>) {
  if (c.what === 'look') {
    if (c.item < 0) {
      const r = s.rooms[-c.item]
      let v = (c.wi ?? 10) / 10
      if (r) { if (Object.values(s.items).some(i => i.room === r.id && i.run > 0)) v *= 1.4; if (r.type === 'bay' && s.cars.some(x => x.home)) v *= 1.3 }
      a.sat! += v * 5.5 * Math.pow(0.9, a.seen!); a.seen!++
    } else {
      const it = s.items[c.item]; if (!it) return
      let v = ITEM[it.def].appeal ?? 0
      if (it.def === 'trophycab') v += Math.min(10, s.trophies) * 0.6
      if (it.def === 'fame') v += Math.min(6, s.titles * 2 + s.wins * 0.5)
      a.sat! += v * 2.6
    }
    return
  }
  const it = s.items[c.item]; if (!it) return
  const st = ITEM[it.def].station
  if (st === 'recdesk') {
    if (staffed(s, it)) { earn(s, s.tourPrice, 'tours'); a.sat! += 5 - s.tourPrice * 0.25 }
    else { a.sat = 5; a.acts = [{ t: 'leave' }]; a.ai = -1 }
  } else if (st === 'till') {
    if (!staffed(s, it)) { a.sat! -= 4; return }
    let ap = 0
    for (const o of Object.values(s.items)) if (o.room === it.room) ap += ITEM[o.def].appeal ?? 0
    const spend = Math.round((6 + Math.min(8, ap) * 4) * rr(s, 0.3, 1.7) * (0.7 + a.sat! / 120))
    earn(s, spend, 'merch'); a.sat! += 5
  } else if (st === 'bar') {
    if (!staffed(s, it)) return
    earn(s, ri(s, 6, 14), 'merch'); a.sat! += 4 + loungeScore(s) * 1.5
  }
}
export function visitorLeft(s: State, a: Agent) {
  let dirt = 0, n = 0
  for (const r of Object.values(s.rooms)) if (ROOM[r.type].pub) { dirt += r.dirt; n++ }
  const stars = clamp((a.sat! - (n ? dirt / n : 0) * 0.3) / 18, 0, 5)
  s.tourN++
  s.tourRating = s.tourN < 8 ? (s.tourRating * (s.tourN - 1) + stars) / s.tourN : s.tourRating * 0.94 + stars * 0.06
  s.fans += Math.round(Math.max(0, stars - 1.5) * 4)
  s.visitorsToday++; s.visitorsWeek++
  s.visitorsBestWeek = Math.max(s.visitorsBestWeek, s.visitorsWeek)
}

/* --- the calendar ---------------------------------------------------------- */
export function hourly(s: State, h: number) {
  const dw = dow(s)
  if (h === WORK_START && dw === 0 && s.raceWeekend) {
    s.raceWeekend = false
    for (const c of s.cars) c.home = true
    for (const a of s.agents) if (a.away) { a.away = false; arrive(s, a) }
  }
  if (h === 18 && dw === 4 && raceWeek(s)) {
    s.raceWeekend = true
    for (const it of stationItems(s, 'bay').concat(stationItems(s, 'pit'))) { const a = s.agents.find(x => x.id === it.user); if (a) abortJob(s, a) }
    const un = s.cars.filter(c => !c.serviced || c.damage > 0).length
    for (const c of s.cars) c.home = false
    for (const a of s.agents) if (a.role === 'mechanic' || a.role === 'driver') a.away = true
    log(s, un ? `The transporter has left. ${un} car${un > 1 ? 's were' : ' was'} not fully serviced: expect trouble.` : 'The transporter has left with both cars ready.', un ? 'bad' : 'info')
  }
  if (h === 14 && dw === 6 && raceWeek(s) && s.raceWeekend) prepareRace(s)
  if (h === 6) {
    const cap = matCap(s)
    for (const m of MATS) {
      const total = s.mats.carbon + s.mats.metal + s.mats.elec
      const n = Math.min(s.matOrder[m.id], Math.max(0, cap - total))
      s.mats[m.id] += n; s.matOrder[m.id] = 0
    }
  }
  if (h === 18) for (const m of MATS) {
    const n = Math.max(0, s.matTarget[m.id] - s.mats[m.id] - s.matOrder[m.id])
    if (n > 0 && s.money > 0) { s.matOrder[m.id] += n; pay(s, n * m.price, 'materials') }
  }
  // CFD racks never sleep, but they do overheat
  const racks = Object.values(s.items).filter(i => i.def === 'cfd')
  if (racks.length) {
    const byRoom: Record<number, number> = {}
    for (const it of Object.values(s.items)) if (ITEM[it.def].cool) byRoom[it.room] = (byRoom[it.room] ?? 0) + ITEM[it.def].cool!
    let pts = 0
    const used: Record<number, number> = {}
    for (const r of racks) { used[r.room] = (used[r.room] ?? 0) + 1; pts += used[r.room] <= (byRoom[r.room] ?? 0) ? 1.5 : 0.35 }
    addDesign(s, pts, 'aero')
  }
  if (s.leads >= 100) { s.leads -= 100; s.offers.unshift(genOffer(s, 1.3)); if (s.offers.length > 5) s.offers.length = 5; log(s, 'Your commercial team has landed a new sponsor offer.', 'good') }
  s.alerts = computeAlerts(s)
  checkGoals(s)
  checkMilestones(s)
}

export function newDay(s: State) {
  const t = tier(s), sc = scen(s)
  let wages = 0
  for (const a of s.agents) if (a.kind === 'staff') wages += a.wage * (s.crunch ? 1.35 : 1)
  pay(s, Math.round(wages), 'wages')
  let up = 0
  for (const it of Object.values(s.items)) up += ITEM[it.def].upkeep ?? 0
  pay(s, up, 'upkeep')
  if (sc.noiseLimit && s.boundaryPeak > sc.noiseLimit + 0.5) {
    const fine = Math.round(1500 + (s.boundaryPeak - sc.noiseLimit) * 400)
    pay(s, fine, 'fines'); s.finedThisWeek = true
    log(s, `Noise complaint: ${Math.round(s.boundaryPeak)} dB at the fence (limit ${sc.noiseLimit}). Fined ${fmtMoney(fine)}.`, 'bad')
  }
  s.boundaryPeak = 0
  for (const r of Object.values(s.rooms)) r.peak = 0
  if (s.techGoing && --s.techGoing.left <= 0) { s.techs.push(s.techGoing.id); log(s, `${TECH[s.techGoing.id].name} is ready.`, 'good'); s.techGoing = null }
  // mood
  const hasCanteen = stationItems(s, 'rest').length > 0, hasWc = stationItems(s, 'wc').length > 0
  const nStaff = s.agents.filter(a => a.kind === 'staff').length
  const lockerOk = Object.values(s.rooms).some(r => r.type === 'locker') && Object.values(s.items).filter(i => i.def === 'lockers').length * 5 >= nStaff
  for (const a of [...s.agents]) {
    if (a.kind !== 'staff') continue
    let d = 0
    d += hasCanteen ? 1 : nStaff <= 4 ? -1.5 : -4
    d += hasWc ? 0.5 : nStaff <= 4 ? -1 : -3
    d += lockerOk ? 1.2 : 0
    if (s.crunch) d -= 5
    if (a.walkMin > a.workMin * 0.6 && a.workMin > 60) d -= 2
    if (a.idleMin > 400 && !a.away) d -= 1
    d += (60 - a.mood) * 0.04
    a.mood = clamp(a.mood + d, 0, 100)
    a.idleMin = 0; a.workMin = 0; a.walkMin = 0
    a.energy = Math.max(a.energy, 85)
    if (!s.entered || !reached(s, 'race1')) a.mood = Math.max(a.mood, 45)   // nobody walks out before the first race
    a.low = a.mood < 22 ? a.low + 1 : 0
    if (a.low >= 4 && a.role !== 'driver') { log(s, `${a.name} (${ROLE[a.role as RoleId].name}) has quit: too unhappy for too long.`, 'bad'); abortJob(s, a); s.agents = s.agents.filter(x => x !== a) }
  }
  s.pitSkill = Math.max(0, s.pitSkill - 1.1)
  for (const a of s.agents) if (a.drv) a.drv.fitness = Math.max(0, a.drv.fitness - 1.5)
  refreshApplicants(s)
  s.visitorsToday = 0
  s.hist.push({ day: day(s), money: Math.round(s.money - s.debt) }); if (s.hist.length > 120) s.hist.shift()
  s.fin = emptyFin()
  // weekly
  if (dow(s) === 0) {
    if (s.debt > 0) pay(s, Math.round(s.debt * 0.004), 'other')
    s.finLast = s.finWeek; s.finWeek = emptyFin()
    s.visitorsWeek = 0
    const loud = Object.values(s.items).some(i => i.def === 'dyno' || i.def.startsWith('tunnel'))
    s.quietWeeks = s.finedThisWeek || !loud ? 0 : s.quietWeeks + 1
    s.finedThisWeek = false
    while (s.offers.length < 3) s.offers.push(genOffer(s, 1))
    if (rnd(s) < 0.5) { s.offers.pop(); s.offers.unshift(genOffer(s, 1)) }
    if (s.entered && !s.seasonEnded && s.round >= s.calendar.length && day(s) - s.seasonStart >= 7) endSeason(s)
  }
  const floor = -150000 * t.money
  s.brokeDays = s.money < floor ? s.brokeDays + 1 : 0
  if (s.brokeDays >= 10) { s.over = 'bankrupt'; log(s, 'The bank has called in the receivers.', 'bad') }
  if (sandbox(s) && s.eventCool > 999 && reached(s, 'race1')) s.eventCool = 6
  if (!s.event && --s.eventCool <= 0) { rollEvent(s); s.eventCool = ri(s, 5, 9) }
  if (s.crunch && dow(s) === 5) s.crunch = false
}

/* --- decisions ------------------------------------------------------------ */
function rollEvent(s: State) {
  const m = tier(s).money
  const cards: (() => State['event'])[] = [
    () => ({ id: 'press', title: 'A magazine wants a feature', text: 'A motorsport magazine offers a six-page feature on the factory. They would like a contribution to "production costs".', options: [
      { label: `Pay ${fmtMoney(6000 * m)}`, note: 'Fans up sharply', act: 'press' }, { label: 'Decline politely', note: 'Nothing changes', act: 'none' }] }),
    () => { const d = staffOf(s, 'designer').sort((a, b) => b.skill - a.skill)[0]; return d ? ({ id: 'poach', title: 'A rival is circling', text: `${d.name}, your best designer, has an offer from a rival team at a much better salary.`, options: [
      { label: 'Match it', note: `Wage up 40% to ${fmtMoney(d.wage * 1.4)} a day`, act: 'poach:' + d.id }, { label: 'Let them go', note: 'You lose the designer', act: 'leave:' + d.id }] }) : null },
    () => ({ id: 'carbon', title: 'Carbon is about to get dearer', text: 'Your supplier warns of a shortage. They can sell you ten units of carbon now at a third off, if your stores have the room.', options: [
      { label: `Buy ten for ${fmtMoney(4700)}`, note: 'Delivered at once', act: 'carbon' }, { label: 'No thanks', note: '', act: 'none' }] }),
    () => ({ id: 'openday', title: 'Community open day', text: 'The town council asks whether you would open the gates to local families for an afternoon.', options: [
      { label: `Host it (${fmtMoney(3000 * m)})`, note: 'Fans up, staff happier', act: 'openday' }, { label: 'Too busy', note: '', act: 'none' }] }),
    () => ({ id: 'apprentice', title: 'An apprentice at the gate', text: 'A college leaver with a toolbox and a lot of nerve asks for a chance. They will work for a runner\'s wage.', options: [
      { label: 'Take them on', note: 'A new low-skill runner joins', act: 'apprentice' }, { label: 'Not now', note: '', act: 'none' }] }),
    () => ({ id: 'design', title: 'An old design finds a buyer', text: 'A team from a lower series would like to buy the drawings for one of last year\'s parts.', options: [
      { label: `Sell for ${fmtMoney(9000 * m)}`, note: 'Easy money', act: 'sell' }, { label: 'Keep our secrets', note: 'Staff approve', act: 'proud' }] }),
    () => { const sp = s.sponsors[0]; return sp ? ({ id: 'guests', title: `${sp.name} is sending guests`, text: `${sp.name} wants to bring clients to the factory this week.${loungeScore(s) > 0 ? ' Your lounge can host them.' : ' You have no lounge to receive them.'}`, options: loungeScore(s) > 0
      ? [{ label: 'Welcome them', note: 'Sponsor much happier', act: 'guests:' + sp.id }]
      : [{ label: `Hire a hotel suite (${fmtMoney(4000 * m)})`, note: 'Sponsor a little happier', act: 'hotel:' + sp.id }, { label: 'Make excuses', note: 'Sponsor less happy', act: 'snub:' + sp.id }] }) : null },
    () => ({ id: 'power', title: 'Power cut on the estate', text: 'The whole estate has lost power. A generator would keep you working; otherwise the autoclaves lose their cycle.', options: [
      { label: `Hire a generator (${fmtMoney(2500 * m)})`, note: 'Nothing lost', act: 'generator' }, { label: 'Wait it out', note: 'Anything curing starts again', act: 'blackout' }] }),
  ]
  for (let k = 0; k < 6; k++) {
    const ev = pick(s, cards)()
    if (ev && s.eventsSeen[s.eventsSeen.length - 1] !== ev.id) { s.event = ev; s.eventsSeen.push(ev.id); return }
  }
}
export function resolveEvent(s: State, i: number) {
  const ev = s.event
  if (!ev) return
  s.event = null
  const [act, arg] = ev.options[i].act.split(':')
  const m = tier(s).money
  const sp = s.sponsors.find(x => x.id === +arg)
  switch (act) {
    case 'promo': nextSeason(s, arg === '1'); break
    case 'concept': s.concept = arg as State['concept']; log(s, `The new car will be a ${CONCEPTS[s.concept].name.toLowerCase()} design.`, 'info'); break
    case 'press': pay(s, 6000 * m, 'other'); s.fans = Math.round(s.fans * 1.12 + 300); break
    case 'poach': { const a = s.agents.find(x => x.id === +arg); if (a) { a.wage = Math.round(a.wage * 1.4); a.mood = clamp(a.mood + 20, 0, 100) } break }
    case 'leave': { const a = s.agents.find(x => x.id === +arg); if (a) { abortJob(s, a); s.agents = s.agents.filter(x => x !== a) } break }
    case 'carbon': pay(s, 4700, 'materials'); s.mats.carbon += 10; break
    case 'openday': pay(s, 3000 * m, 'other'); s.fans = Math.round(s.fans * 1.06 + 200); for (const a of s.agents) a.mood = clamp(a.mood + 5, 0, 100); break
    case 'apprentice': { const a = makeAgent(s, 'runner', 1); s.agents.push(a); if (hour(s) >= WORK_START && hour(s) < endHour(s) - 1) arrive(s, a); break }
    case 'sell': earn(s, 9000 * m, 'other'); break
    case 'proud': for (const a of s.agents) a.mood = clamp(a.mood + 4, 0, 100); break
    case 'guests': if (sp) sp.happy = clamp(sp.happy + 15, 0, 100); break
    case 'hotel': pay(s, 4000 * m, 'other'); if (sp) sp.happy = clamp(sp.happy + 6, 0, 100); break
    case 'snub': if (sp) sp.happy = clamp(sp.happy - 12, 0, 100); break
    case 'generator': pay(s, 2500 * m, 'other'); break
    case 'blackout': for (const wi of Object.values(s.wis)) if (wi.state === 'auto') wi.tLeft = stepsOf(wi)[wi.step].hrs * 60; break
  }
}

/* --- goals ------------------------------------------------------------------ */
export function goalProgress(s: State, g: Goal): { cur: number; target: number; done: boolean; label: string } {
  const o = g.obj
  let cur = 0, target = 1, lower = false
  switch (o.kind) {
    case 'points': cur = Math.max(s.points, s.bestSeasonPoints); target = o.n; break
    case 'champPos': cur = s.bestPos === 99 ? 0 : s.bestPos; target = o.n; lower = true; break
    case 'wins': cur = s.wins; target = o.n; break
    case 'podiums': cur = s.podiums; target = o.n; break
    case 'money': cur = s.money; target = o.n; break
    case 'fans': cur = s.fans; target = o.n; break
    case 'visitors': cur = s.visitorsBestWeek; target = o.n; break
    case 'tourRating': cur = s.sponsors.length >= 3 ? +s.tourRating.toFixed(1) : Math.min(+s.tourRating.toFixed(1), o.n - 0.1); target = o.n; break
    case 'sponsors': cur = s.sponsors.length; target = o.n; break
    case 'level': cur = Math.round(gainedLevel(s, o.area)); target = o.n; break
    case 'pit': cur = s.lastPit || 9; target = o.n; lower = true; break
    case 'quietWeeks': cur = s.quietWeeks; target = o.n; break
    case 'debtFree': cur = s.debt <= 0 ? 1 : 0; target = 1; break
    case 'promoted': cur = s.promoted; target = o.tier; break
    case 'worldChamp': cur = s.tier === TIERS.length && s.bestPos === 1 && s.titles > 0 && s.worldTitles ? 1 : 0; target = 1; break
  }
  const done = lower ? cur > 0 && cur <= target : cur >= target
  const label = o.kind === 'champPos' ? (cur ? `Best: P${cur}` : 'No season finished yet') : o.kind === 'pit' ? (s.lastPit ? `${s.lastPit.toFixed(2)} s` : 'No race yet') : o.kind === 'debtFree' ? (done ? 'Cleared' : `${fmtMoney(s.debt)} owed`) : o.kind === 'promoted' || o.kind === 'worldChamp' ? tier(s).name : `${Math.round(cur * 10) / 10} / ${target}`
  return { cur, target, done, label }
}
export function checkGoals(s: State) {
  for (const g of scen(s).goals) {
    const key = g.medal
    if (s.medals.includes(key)) continue
    if (goalProgress(s, g).done) { s.medals.push(key); log(s, `${g.medal.toUpperCase()} medal: ${g.title}!`, 'good') }
  }
}

/* --- things the player should know about ------------------------------------- */
function computeAlerts(s: State): Alert[] {
  const out: Alert[] = []
  const add = (id: string, text: string, sev: 0 | 1 | 2 = 1) => { if (!out.some(a => a.id === id)) out.push({ id, text, sev }) }
  const bays = stationItems(s, 'bay')
  const kart = !!tier(s).kart
  const okBays = bays.filter(b => kart || b.def !== 'kartstand')
  if (s.entered && okBays.length < s.cars.length) add('bay', kart ? `Each kart needs a stand (you have ${okBays.length} of ${s.cars.length}).` : `Each car needs a Car Bay (you have ${okBays.length} of ${s.cars.length}). Kart stands are too small.`, 2)
  if (s.entered && s.cars.some(c => c.built && !c.driver)) add('driver', 'A car has no driver and will not race. Hire one in Talent.', 2)
  const waiting = Object.values(s.wis).filter(w => w.kind === 'part' && w.state === 'done' && w.car < 0 && carsWanting(s, w.proj).length).length
  if (waiting) add('drag', `${waiting} finished part${waiting > 1 ? 's are' : ' is'} waiting: drag ${waiting > 1 ? 'them' : 'it'} onto a car.`, 1)
  const roles = new Set(s.agents.filter(a => a.kind === 'staff').map(a => a.role))
  for (const wi of Object.values(s.wis)) {
    if (wi.claimed || wi.carrier || wi.state === 'working' || wi.state === 'auto') continue
    const p = s.projects.find(x => x.id === wi.proj)
    if (wi.state === 'done') {
      if (wi.car >= 0 && !bayOf(s, wi.car)) add('nobay', `A finished part is waiting: car ${wi.car + 1} has no bay.`, 2)
      else if (wi.car >= 0 && !roles.has('mechanic')) add('nomech', 'Finished parts are waiting: hire a mechanic to fit them.', 2)
      continue
    }
    const def = stepsOf(wi)[wi.step]
    if (!def) continue
    const sts = stationItems(s, def.st)
    const nm = p?.name ?? 'A part'
    if (!sts.length) add('st' + def.st, `${nm} is stuck at "${def.label}": you have no ${stationName(def.st)}.`, 2)
    else if (def.role && !roles.has(def.role)) add('role' + def.role, `${nm} is waiting at "${def.label}": hire a ${ROLE[def.role].name.toLowerCase()}.`, 2)
    else if (def.mat && (Object.keys(def.mat) as MatId[]).some(k => s.mats[k] < def.mat![k]!)) add('mat', stationItems(s, 'mat').length ? `Out of materials for "${def.label}". Raise the stock level in Stores.` : 'No materials rack: build one in a Stores room.', 2)
  }
  if (s.entered && s.projects.some(p => p.state === 'design') && !roles.has('designer') && !Object.values(s.items).some(i => i.def === 'cfd')) add('nodes', 'A design is waiting and you have no designer.', 2)
  if (roles.has('designer') && !s.projects.some(p => p.state === 'design')) add('idle', 'Your design engineers have nothing to design. Start an upgrade.', 1)
  const few = sandbox(s) ? (reached(s, 'race1') ? 1 : 99) : 3
  if (!stationItems(s, 'rest').length && s.agents.length > few) add('canteen', 'No canteen: staff cannot rest and will grow unhappy.', 1)
  if (!stationItems(s, 'wc').length && s.agents.length > few) add('wc', 'No restroom on site.', 1)
  const sc = scen(s)
  if (sc.noiseLimit && s.boundaryPeak > sc.noiseLimit) add('noise', `Too loud at the fence: ${Math.round(s.boundaryPeak)} dB (limit ${sc.noiseLimit}).`, 2)
  if (raceWeek(s) && dow(s) >= 3 && dow(s) <= 4 && !s.raceWeekend && s.cars.some(c => c.home && (!c.serviced || c.damage > 0))) add('service', 'A car is still not serviced and the transporter leaves Friday 18:00.', 2)
  for (const r of Object.values(s.rooms)) {
    const lim = ROOM[r.type].clean
    if (lim !== undefined && r.dust > lim + 1 && Object.values(s.items).some(i => i.room === r.id && ITEM[i.def].station)) add('dust' + r.id, `${ROOM[r.type].name} is too dusty (${Math.round(r.dust)}, limit ${lim}): parts made there will be poor.`, 1)
    if (ROOM[r.type].quiet && r.noise > 62 && Object.values(s.items).some(i => i.room === r.id && ITEM[i.def].station)) add('loud' + r.id, `${ROOM[r.type].name} is noisy (${Math.round(r.noise)} dB): people there work slowly.`, 1)
  }
  if (toursPossible(s) && !roles.has('host')) add('host', 'Reception has no host: no tours can run.', 1)
  const lp = s.projects.filter(p => p.launch && p.state !== 'done')
  if (lp.length && s.entered && daysToRace(s) <= 9 && s.round === 0) add('launch', `The new car is not finished: ${lp.map(p => p.name.split(': ')[1] ?? p.name).join(' and ')} still to do before round 1.`, 2)
  if (s.cars.some(c => c.home && c.damage > 0)) add('repair', 'A car is damaged. Mechanics repair it in its bay; a Repair Jig halves the time.', 1)
  if (s.cars.some(c => c.lost.length)) add('lost', 'A crashed car is missing a part. Build a replacement in Upgrades.', 1)
  if (s.money < 0) add('money', 'You are overdrawn.', 2)
  return out.sort((a, b) => b.sev - a.sev).slice(0, 8)
}
export function stationName(k: string): string {
  const it = Object.values(ITEM).find(i => i.station === k)
  return it ? it.name.toLowerCase() : k
}
/** rebuild a part lost in a crash */
export function rebuildLost(s: State, car: number, i: number): string | null {
  const l = s.cars[car].lost[i]
  const p = s.projects.find(x => x.id === l?.proj)
  if (!l || !p) return 'That design is gone'
  if (Object.values(s.wis).some(w => w.proj === p.id && w.car === car)) return 'Already being built'
  const spare = Object.values(s.wis).find(w => w.proj === p.id && w.car < 0 && w.kind === 'part')
  if (spare) { spare.car = car; return null }
  newWI(s, p, 'part', car); p.made++
  if (p.state === 'done') p.state = 'build'
  return null
}
export { tmpId }
