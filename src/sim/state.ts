import type { AreaId, BuffId, MatId, RoleId, RoomTypeId, StepDef } from '../data'
import type { RaceResult, Entrant } from '../race/types'

export interface Room {
  id: number; type: RoomTypeId; wall: string
  tiles: number; cx: number; cz: number
  noise: number; dust: number; comfort: number; dirt: number
  srcNoise: number          // loudest thing inside this hour
  peak: number              // loudest hour today
  daylight: number          // exterior window count
  sights: number            // visitor interest visible from here
}

export interface Item {
  id: number; def: string; x: number; z: number; rot: number
  room: number
  holder: number[]          // work items sitting here
  resv: number              // work items on their way here
  user: number              // agent using / posted here (0 none)
  seats: number             // rest seats taken
  run: number               // >0 while running (minutes of noise left)
  car: number               // car bays: which car lives here (-1 none)
  day: number               // day bought
}

export type WIState = 'queued' | 'idle' | 'working' | 'auto' | 'ready' | 'done'
export interface WorkItem {
  id: number; proj: number; kind: 'proto' | 'part'; area: AreaId
  step: number; state: WIState
  at: number                // item id where it sits (0 = nowhere yet / carried)
  carrier: number; claimed: number
  tLeft: number
  qSum: number; qN: number
  car: number               // target car, -1 = spare
  checked: boolean; flaw: boolean
  kart?: boolean            // made the simple kart way
  assy?: boolean            // a whole kart, built on the assembly bench
  q: number; qMax: number   // quality points earned / possible
}

export interface Project {
  id: number; area: AreaId; size: 'S' | 'M' | 'L'; name: string
  state: 'design' | 'test' | 'build' | 'done'
  pts: number; need: number
  nominal: number           // expected gain in ms
  skipTest: boolean
  testQ: number             // 0..1, -1 = untested
  gain: number              // true gain in ms once the design is finished
  revealed: boolean         // player knows the true gain
  copies: number            // parts to build
  made: number              // part work items created
  fitted: number[]          // car indexes it is on
  spent: number
  day: number
  launch?: boolean          // part of this season's new car
  first?: boolean           // the very first kart: fitting it creates the car
  budget?: number           // 0 shoestring, 1 standard, 2 lavish
  d: number; dMax: number; dRolled: number   // design points earned / possible / attempted
}

export interface FitPart { proj: number; gain: number }   // gain actually delivered by that part
export interface Car {
  base: Record<AreaId, number>        // level carried into this season, ms
  fits: Record<AreaId, FitPart[]>     // in order fitted
  home: boolean
  serviced: boolean
  damage: number            // repair hours outstanding
  flaws: number             // faulty parts on the car
  driver: number            // agent id
  lost: { area: AreaId; proj: number }[]   // parts broken in a crash and not yet replaced
  built: boolean            // false until the first kart has been put together
}

export interface Driver { skill: number; quali: number; crash: number; fee: number; appeal: number; prep: number; fitness: number; age: number }

export interface Agent {
  xp?: number               // training progress towards the next skill star
  id: number; kind: 'staff' | 'visitor'
  role: RoleId | 'fan'
  name: string; skill: number; wage: number
  x: number; z: number; dir: number
  path: number[]; pi: number
  acts: Act[]; ai: number
  carry: number             // work item id
  carryKind: string         // what to draw in the hands
  mats: Partial<Record<MatId, number>> | null
  energy: number; mood: number
  onsite: boolean; away: boolean      // away = at the race
  wait: number
  seed: number
  drv?: Driver
  // staff bookkeeping
  idleMin: number; workMin: number; walkMin: number
  // visitors
  sat?: number; spent?: number; todo?: string[]; seen?: number
  hired: number
  fail: number              // consecutive path failures
  pv: number                // plan version the current path was made for
  think: number             // minutes until the next look for work
  low: number               // days in a row with poor mood
}

export type Act =
  | { t: 'go'; item: number }                 // walk to a usable tile next to the item
  | { t: 'tile'; idx: number }                // walk to a tile
  | { t: 'pick'; wi: number }
  | { t: 'drop'; item: number; wi: number; then: WIState; tLeft?: number }
  | { t: 'mats'; rack: number; mat: Partial<Record<MatId, number>> }
  | { t: 'work'; item: number; mins: number; what: WorkKind; wi?: number; left?: number }
  | { t: 'rest'; item: number }
  | { t: 'leave' }
  | { t: 'wait'; mins: number; idle?: boolean }

export type WorkKind = 'step' | 'design' | 'fit' | 'service' | 'pit' | 'sim' | 'gym' | 'data' | 'clean' | 'post' | 'comm' | 'stock' | 'look' | 'buy' | 'wc' | 'fitspare' | 'train'

export interface SponsorDeal {
  id: number; name: string; color: string; sector: string
  slot: 'title' | 'partner' | 'supplier'
  perRace: number; bonus: number; races: number
  want: { kind: 'points' | 'top'; n: number } | { kind: 'tour'; n: number } | { kind: 'none' }
  happy: number
  buff?: BuffId             // what they bring besides money
  short?: string            // the brand as it appears in a team name
  yearly?: number           // owners: budget paid at the start of every season
}

export interface RivalState { id: string; base: number; dev: number; gained: number; points: number; d1: string; d2: string; s1: number; s2: number; rel: number; pit: number; wins: number }

export interface Finance { prize: number; sponsor: number; tours: number; merch: number; wages: number; upkeep: number; materials: number; dev: number; build: number; race: number; fines: number; other: number }
export const emptyFin = (): Finance => ({ prize: 0, sponsor: 0, tours: 0, merch: 0, wages: 0, upkeep: 0, materials: 0, dev: 0, build: 0, race: 0, fines: 0, other: 0 })

export interface Alert { id: string; text: string; sev: 0 | 1 | 2; x?: number; z?: number }
export interface LogLine { day: number; text: string; tone: 'good' | 'bad' | 'info' }

export interface Fx { id: number; x: number; z: number; k: 'd' | 'q' | 'miss' | 'bug'; agent: number }
export function fx(s: State, a: { x: number; z: number; id: number } | null, k: Fx['k']) {
  if (!a) return
  s.fx.push({ id: ++s.fxId, x: a.x, z: a.z, k, agent: a.id })
  if (s.fx.length > 24) s.fx.shift()
}

export interface EventCard {
  id: string; title: string; text: string
  options: { label: string; note: string; act: string }[]
}

export interface PendingRace { round: number; trackId: string; entrants: Entrant[]; result: RaceResult; quali: boolean }

export interface State {
  v: number
  scenario: string; seed: number; rng: number
  t: number                 // game minutes since day 0 00:00
  speed: number; paused: boolean
  w: number; d: number; gateX: number
  tile: number[]            // room id per tile
  rock: number[]
  block: number[]           // item id per tile
  edges: Record<string, number>     // 'h x,z' | 'v x,z' -> 1 door, 2 window
  rooms: Record<number, Room>
  items: Record<number, Item>
  agents: Agent[]
  wis: Record<number, WorkItem>
  projects: Project[]
  cars: Car[]
  nextId: number
  planV: number             // bumped on every floor-plan change
  money: number; debt: number
  fin: Finance; finWeek: Finance; finLast: Finance; finSeason: Finance
  mats: Record<MatId, number>; matTarget: Record<MatId, number>; matOrder: Record<MatId, number>
  techs: string[]; techGoing: { id: string; left: number } | null
  tier: number; season: number; round: number        // round = races done this season
  calendar: string[]
  points: number; wins: number; podiums: number; winsSeason: number
  rivals: RivalState[]
  engine: number
  teamName: string; color: string; color2: string
  fans: number; trophies: number; titles: number
  sponsors: SponsorDeal[]; offers: SponsorDeal[]; leads: number
  applicants: Agent[]
  driverMarket: Agent[]
  seasonStart: number       // day the current season began (a Monday)
  boundaryPeak: number      // loudest the fence has been today
  raceWeekend: boolean      // crew and cars are away
  pitSkill: number; setup: number; lastPit: number
  strategy: { stops: (1 | 2)[]; push: boolean[] }
  crunch: boolean
  tourPrice: number; toursOpen: boolean
  visitorsToday: number; visitorsWeek: number; visitorsBestWeek: number; tourRating: number; tourN: number
  noiseBoundary: number; quietWeeks: number; finedThisWeek: boolean
  capSpent: number
  bestSeasonPoints: number; bestPos: number; lastPos: number
  medals: string[]          // goals achieved
  promoted: number
  worldTitles?: number
  promotedAt?: number       // season that began with a promotion: a longer winter
  entered: boolean          // racing in a series
  unlocks: string[]         // milestones reached
  unlockQueue: string[]     // milestones still to announce
  baseName: string; baseColor: string; logo: string   // the team as its founder made it
  careerPts: number         // points scored in all seasons
  nextTier?: number         // set while the promotion choice is open
  autoFit: boolean          // finished parts go to a car without being dragged there
  fx: Fx[]; fxId: number    // little bubbles for the view to show
  land: number              // premises level (index into the scenario's lands)
  landRect: [number, number, number, number] | null   // x0, z0, x1, z1 you may build on
  concept: 'balanced' | 'power' | 'downforce' | 'street'   // this season's car philosophy
  conceptPick: boolean      // the winter choice is waiting
  spec?: Record<string, string>   // the car spec: engine, aero, chassis, systems
  baseColor2?: string       // the founder's second colour
  over: null | 'done' | 'bankrupt'
  brokeDays: number
  pendingRace: PendingRace | null
  lastRace: { round: number; trackId: string; pos: number[]; pts: number; text: string } | null
  seasonEnded?: boolean     // the season is over and the promotion choice is open
  event: EventCard | null; eventCool: number; eventsSeen: string[]
  alerts: Alert[]
  log: LogLine[]
  hist: { day: number; money: number }[]
  designBoost: number       // insight points from race data
  hints: string[]           // tutorial hints already shown
  stepDefsV?: StepDef[]     // unused, keeps the import honest
}

export const idx = (s: { w: number }, x: number, z: number) => z * s.w + x
export const inB = (s: { w: number; d: number }, x: number, z: number) => x >= 0 && z >= 0 && x < s.w && z < s.d

/** deterministic rng living in the state */
export function rnd(s: State): number {
  s.rng = (s.rng + 0x6D2B79F5) | 0
  let t = s.rng
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const rr = (s: State, a: number, b: number) => a + (b - a) * rnd(s)
export const ri = (s: State, a: number, b: number) => Math.floor(rr(s, a, b + 1))
export const pick = <T>(s: State, a: T[]): T => a[Math.floor(rnd(s) * a.length)]
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

export const day = (s: State) => Math.floor(s.t / 1440)
export const hour = (s: State) => (s.t % 1440) / 60
export const dow = (s: State) => day(s) % 7
export const week = (s: State) => Math.floor(day(s) / 7)

export function log(s: State, text: string, tone: LogLine['tone'] = 'info') {
  s.log.unshift({ day: day(s), text, tone })
  if (s.log.length > 60) s.log.length = 60
}
/** spend (or, with a negative amount, refund) money under a cost heading */
export function pay(s: State, amount: number, cat: keyof Finance) {
  s.money -= amount
  s.fin[cat] += amount; s.finWeek[cat] += amount; s.finSeason[cat] += amount
}
/** income: stored as positive numbers in the income categories */
export function earn(s: State, amount: number, cat: 'prize' | 'sponsor' | 'tours' | 'merch' | 'other') {
  s.money += amount
  s.fin[cat] += amount; s.finWeek[cat] += amount; s.finSeason[cat] += amount
}
