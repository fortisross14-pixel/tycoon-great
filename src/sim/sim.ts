import { AREA, ITEM, KASSY, KPROTO, ROLE, ROOM, type MatId, type StationKind, type StepDef } from '../data'
import { dustLoss, focus, recalcEnv, viewpoints } from './env'
import { findPath, gateTile, itemCentre, useTiles } from './plan'
import { clamp, day, dow, earn, fx, hour, idx, log, pay, rnd, rr, type Act, type Agent, type Item, type State, type WorkItem, type WorkKind } from './state'
import * as team from './team'

/* ============================================================
   The factory at work: people walking, carrying and working.
   One call to step() advances the world by DT game minutes.
   ============================================================ */

export const DT = 0.25
export const WORK_START = 7, WORK_END = 19, CRUNCH_END = 22
const WALK = 0.3            // tiles per game minute
const TIER_SPEED = [0.7, 1, 1.45, 1.9]

export const stepsOf = (wi: WorkItem): StepDef[] => wi.kind === 'proto' ? (wi.kart ? KPROTO : AREA[wi.area].proto) : wi.assy ? KASSY : wi.kart ? AREA[wi.area].kpart : AREA[wi.area].part
export const stationItems = (s: State, kind: StationKind): Item[] => Object.values(s.items).filter(i => ITEM[i.def].station === kind)
export const staffed = (s: State, it: Item): boolean => it.user > 0 && it.run > 0
export const isNight = (s: State): boolean => !s.agents.some(a => a.onsite)
const capOf = (it: Item) => ITEM[it.def].cap ?? 1
const isFree = (it: Item) => it.holder.length + it.resv < capOf(it) && it.user === 0
const dist = (a: Agent, it: Item) => { const [cx, cz] = itemCentre(it); return Math.abs(a.x - cx) + Math.abs(a.z - cz) }
const agentTile = (s: State, a: Agent) => idx(s, Math.floor(a.x), Math.floor(a.z))
export const endHour = (s: State) => s.crunch ? CRUNCH_END : WORK_END

function boostOf(s: State, it: Item): number {
  const kind = ITEM[it.def].station
  let b = 0, n = 0
  for (const o of Object.values(s.items)) {
    if (o.room !== it.room) continue
    const bo = ITEM[o.def].boost
    if (bo && (bo[0] === kind || (bo[0] === 'bay' && kind === 'kbuild')) && n < 3) { b += bo[1]; n++ }
  }
  return 1 + b
}
/** how fast this person works at this station (1 = textbook) */
export function workRate(s: State, a: Agent, it: Item): number {
  const tier = ITEM[it.def].tier ?? 1
  return (0.7 + 0.15 * a.skill) * TIER_SPEED[tier] * boostOf(s, it) * focus(s, it.room) * (0.85 + a.mood * 0.0025) * (a.energy < 8 ? 0.6 : 1)
}

/* --- jobs ------------------------------------------------------ */
function nearest(a: Agent, items: Item[]): Item | null {
  let best: Item | null = null, bd = 1e9
  for (const it of items) {
    const d = dist(a, it) - (ITEM[it.def].tier ?? 1) * 6
    if (d < bd) { bd = d; best = it }
  }
  return best
}

function matsFor(s: State, a: Agent, mat: Partial<Record<MatId, number>> | undefined): Act[] | null {
  if (!mat) return []
  for (const k of Object.keys(mat) as MatId[]) if (s.mats[k] < mat[k]!) return null
  const rack = nearest(a, stationItems(s, 'mat'))
  if (!rack) return null
  for (const k of Object.keys(mat) as MatId[]) s.mats[k] -= mat[k]!
  return [{ t: 'go', item: rack.id }, { t: 'mats', rack: rack.id, mat }]
}

/** a production step this person's trade can do */
function stepJob(s: State, a: Agent): Act[] | null {
  let best: { wi: WorkItem; st: Item; d: number } | null = null
  for (const wi of Object.values(s.wis)) {
    if (wi.claimed || wi.carrier) continue
    if (wi.state !== 'queued' && wi.state !== 'ready' && wi.state !== 'idle') continue
    const def = stepsOf(wi)[wi.step]
    if (!def || def.role !== a.role) continue
    if (def.mat) { let ok = true; for (const k of Object.keys(def.mat) as MatId[]) if (s.mats[k] < def.mat[k]!) ok = false; if (!ok) continue }
    let st: Item | null
    if (wi.state === 'idle') { st = s.items[wi.at]; if (!st || st.user) continue }
    else st = nearest(a, stationItems(s, def.st).filter(isFree))
    if (!st) continue
    const d = dist(a, st) + (wi.kind === 'proto' ? -30 : 0) + wi.id * 0.01
    if (!best || d < best.d) best = { wi, st, d }
  }
  if (!best) return null
  const { wi, st } = best
  const def = stepsOf(wi)[wi.step]
  const mats = matsFor(s, a, wi.tLeft > 0 ? undefined : def.mat)
  if (!mats) return null
  const acts: Act[] = []
  if (wi.state !== 'idle') {
    if (wi.at) acts.push({ t: 'go', item: wi.at }, { t: 'pick', wi: wi.id })
    acts.push(...mats, { t: 'go', item: st.id }, { t: 'drop', item: st.id, wi: wi.id, then: 'working' })
    st.resv++
  } else acts.push(...mats, { t: 'go', item: st.id })
  acts.push({ t: 'work', item: st.id, mins: wi.tLeft > 0 ? wi.tLeft : def.hrs * 60, what: 'step', wi: wi.id })
  wi.tLeft = 0
  wi.claimed = a.id
  st.user = a.id
  return acts
}

/** carrying work items between stations */
function haulJob(s: State, a: Agent): Act[] | null {
  for (const wi of Object.values(s.wis)) {
    if (wi.claimed || wi.carrier || !wi.at) continue
    if (wi.state === 'ready') {
      const def = stepsOf(wi)[wi.step]
      if (!def) continue
      if (def.role && a.role !== 'runner') continue
      const st = nearest(a, stationItems(s, def.st).filter(isFree))
      if (!st) continue
      st.resv++; wi.claimed = a.id
      const then = def.role ? 'idle' as const : 'auto' as const
      return [{ t: 'go', item: wi.at }, { t: 'pick', wi: wi.id }, { t: 'go', item: st.id }, { t: 'drop', item: st.id, wi: wi.id, then, tLeft: def.hrs * 60 / TIER_SPEED[ITEM[st.def].tier ?? 1] }]
    }
    if (wi.state === 'done' && wi.kind === 'part' && ITEM[s.items[wi.at]?.def]?.station !== 'parts' && (a.role === 'runner' || a.role === 'mechanic')) {
      if (wi.car >= 0 && s.cars[wi.car].home && bayOf(s, wi.car) && a.role !== 'runner') continue
      const rack = nearest(a, stationItems(s, 'parts').filter(r => r.holder.length + r.resv < capOf(r)))
      if (!rack) continue
      rack.resv++; wi.claimed = a.id
      return [{ t: 'go', item: wi.at }, { t: 'pick', wi: wi.id }, { t: 'go', item: rack.id }, { t: 'drop', item: rack.id, wi: wi.id, then: 'done' }]
    }
  }
  return null
}

export const bayOf = (s: State, car: number): Item | null => stationItems(s, 'bay').find(b => b.car === car) ?? null

function mechanicJob(s: State, a: Agent): Act[] | null {
  // 1. fit finished parts
  for (const wi of Object.values(s.wis)) {
    if (wi.state !== 'done' || wi.kind !== 'part' || wi.claimed || wi.carrier || wi.car < 0) continue
    const car = s.cars[wi.car]
    const bay = bayOf(s, wi.car)
    if (!car.home || !bay || bay.user) continue
    wi.claimed = a.id; bay.user = a.id
    const acts: Act[] = []
    if (wi.at) acts.push({ t: 'go', item: wi.at }, { t: 'pick', wi: wi.id })
    acts.push({ t: 'go', item: bay.id }, { t: 'work', item: bay.id, mins: AREA[wi.area].fitHrs * 60, what: 'fit', wi: wi.id })
    return acts
  }
  // 2. service and repair
  for (let c = 0; c < s.cars.length; c++) {
    const car = s.cars[c], bay = bayOf(s, c)
    if (!car.built || !car.home || !bay || bay.user || (car.serviced && car.damage <= 0)) continue
    bay.user = a.id
    const jig = Object.values(s.items).some(i => i.def === 'jig')
    return [{ t: 'go', item: bay.id }, { t: 'work', item: bay.id, mins: (car.serviced ? 0 : team.tier(s).kart ? 90 : 180) + car.damage * (jig ? 30 : 60) * (team.tier(s).kart ? 0.5 : 1), what: 'service' }]
  }
  // 3. build and test kart parts
  const st = stepJob(s, a)
  if (st) return st
  // 4. pit-stop practice
  if (s.pitSkill < 99) {
    const rig = nearest(a, stationItems(s, 'pit').filter(r => !r.user))
    if (rig) { rig.user = a.id; return [{ t: 'go', item: rig.id }, { t: 'work', item: rig.id, mins: 90, what: 'pit' }] }
  }
  return null
}

function postJob(s: State, a: Agent, kinds: StationKind[], what: WorkKind, mins: number): Act[] | null {
  for (const k of kinds) {
    const it = nearest(a, stationItems(s, k).filter(i => !i.user))
    if (it) { it.user = a.id; return [{ t: 'go', item: it.id }, { t: 'work', item: it.id, mins, what }] }
  }
  return null
}

function cleanJob(s: State, a: Agent): Act[] | null {
  let best = null as null | { id: number; score: number }
  for (const r of Object.values(s.rooms)) {
    if (r.dirt < 18) continue
    if (s.agents.some(o => o !== a && o.acts.some(c => c.t === 'work' && c.what === 'clean' && c.item === r.id))) continue
    const score = r.dirt * (ROOM[r.type].clean !== undefined ? 2.5 : ROOM[r.type].pub ? 1.5 : 1)
    if (!best || score > best.score) best = { id: r.id, score }
  }
  if (!best) return null
  const tiles: number[] = []
  for (let i = 0; i < s.tile.length; i++) if (s.tile[i] === best.id && !s.block[i]) tiles.push(i)
  if (!tiles.length) return null
  const t = tiles[Math.floor(rnd(s) * tiles.length)]
  return [{ t: 'tile', idx: t }, { t: 'work', item: best.id, mins: 20 + s.rooms[best.id].tiles * 0.8, what: 'clean' }]
}

function restJob(s: State, a: Agent): Act[] | null {
  const tables = stationItems(s, 'rest').filter(t => t.seats < capOf(t))
  const t = nearest(a, tables)
  if (!t) return null
  t.seats++
  return [{ t: 'go', item: t.id }, { t: 'rest', item: t.id }]
}

const HOME: Record<string, string[]> = {
  designer: ['design'], engineer: ['raceeng', 'tunnel', 'test', 'design'], technician: ['clean', 'model', 'engine'], machinist: ['machine'], mechanic: ['bay'],
  runner: ['stores', 'bay'], cleaner: ['staff'], host: ['reception', 'shop', 'lounge'], marketer: ['commercial'], driver: ['sim', 'gym', 'staff'],
}
/** nothing to do: learn something */
function trainJob(s: State, a: Agent): Act[] | null {
  if (a.role === 'driver' || a.skill >= 5) return null
  const h = hour(s)
  if (h >= endHour(s) - 1 || h < WORK_START) return null
  const it = nearest(a, stationItems(s, 'train').filter(i => !i.user))
  if (!it) return null
  it.user = a.id
  return [{ t: 'go', item: it.id }, { t: 'work', item: it.id, mins: 60, what: 'train' }]
}

/** nothing to do: drift to where this trade belongs and hang about */
function idleActs(s: State, a: Agent): Act[] {
  const here = s.tile[agentTile(s, a)]
  const want = [...(HOME[a.role] ?? []), 'staff', 'bay']
  let room = 0
  for (const t of want) { const r = Object.values(s.rooms).find(x => x.type === t); if (r) { room = r.id; break } }
  if (!room || room === here) return [{ t: 'wait', mins: 12, idle: true }]
  const tiles: number[] = []
  for (let i = 0; i < s.tile.length; i++) if (s.tile[i] === room && !s.block[i]) tiles.push(i)
  if (!tiles.length) return [{ t: 'wait', mins: 12, idle: true }]
  return [{ t: 'tile', idx: tiles[Math.floor(rnd(s) * tiles.length)] }, { t: 'wait', mins: 12, idle: true }]
}

function findJob(s: State, a: Agent): Act[] | null {
  const h = hour(s)
  if (h >= endHour(s) || h < WORK_START) return [{ t: 'leave' }]
  if (a.energy < 24) {
    const r = restJob(s, a)
    if (r) return r
    if (a.energy < 8) return [{ t: 'wait', mins: 45 }]
  }
  switch (a.role) {
    case 'designer': return s.projects.some(p => p.state === 'design') ? postJob(s, a, ['cad'], 'design', 120) : null
    case 'engineer': return stepJob(s, a) ?? (s.setup < 100 && !s.raceWeekend ? postJob(s, a, ['data'], 'data', 120) : null)
    case 'technician': return stepJob(s, a) ?? haulJob(s, a)
    case 'machinist': return stepJob(s, a) ?? haulJob(s, a)
    case 'mechanic': return mechanicJob(s, a) ?? haulJob(s, a)
    case 'runner': return haulJob(s, a)
    case 'cleaner': return cleanJob(s, a)
    case 'host': return h >= 9 && h < 17.5 ? postJob(s, a, ['recdesk', 'till', 'bar'], 'post', 180) : null
    case 'marketer': return postJob(s, a, ['comm'], 'comm', 120)
    case 'driver': {
      const d = a.drv!
      if (d.prep < 100) { const j = postJob(s, a, ['sim'], 'sim', 120); if (j) return j }
      if (d.fitness < 100) return postJob(s, a, ['gym'], 'gym', 90)
      return null
    }
  }
  return null
}

/** give back everything a person had claimed */
export function abortJob(s: State, a: Agent) {
  for (let i = a.ai; i < a.acts.length; i++) {
    const c = a.acts[i]
    if (c.t === 'drop') { const it = s.items[c.item]; if (it && it.resv > 0) it.resv-- }
    if (c.t === 'mats') for (const k of Object.keys(c.mat) as MatId[]) s.mats[k] += c.mat[k]!
    if (c.t === 'rest') { const it = s.items[c.item]; if (it && it.seats > 0) it.seats-- }
  }
  if (a.mats) { for (const k of Object.keys(a.mats) as MatId[]) s.mats[k] += a.mats[k]!; a.mats = null }
  for (const it of Object.values(s.items)) if (it.user === a.id) it.user = 0
  for (const wi of Object.values(s.wis)) {
    if (wi.claimed === a.id) { wi.claimed = 0; if (wi.state === 'working') wi.state = 'idle' }
    if (wi.carrier === a.id) { wi.carrier = 0; wi.at = 0; if (wi.state !== 'done') wi.state = 'queued' }
  }
  a.carry = 0; a.carryKind = ''
  a.acts = []; a.ai = 0; a.path = []; a.pi = 0
}

/* --- what happens when work finishes ---------------------------- */
function stationsExist(s: State, kind: StationKind) { return stationItems(s, kind).length > 0 }

export function advance(s: State, wi: WorkItem, who: Agent | null = null) {
  const steps = stepsOf(wi)
  wi.step++
  while (wi.step < steps.length && steps[wi.step].optional && !stationsExist(s, steps[wi.step].st)) wi.step++
  wi.claimed = 0
  if (wi.step < steps.length) { wi.state = 'ready'; return }
  // finished
  const q = wi.qN ? wi.qSum / wi.qN : 60
  if (wi.kind === 'proto') {
    const it = s.items[wi.at]
    if (it) it.holder = it.holder.filter(x => x !== wi.id)
    delete s.wis[wi.id]
    team.testDone(s, wi.proj, q, who)
  } else { wi.state = 'done'; if (s.autoFit) team.autoAssign(s) }
}

function finishWork(s: State, a: Agent, c: Extract<Act, { t: 'work' }>) {
  const it = s.items[c.item]
  switch (c.what) {
    case 'step': {
      const wi = s.wis[c.wi!]; if (!wi || !it) break
      const def = stepsOf(wi)[wi.step]
      const tier = ITEM[it.def].tier ?? 1
      if (def.st === 'qc') {
        wi.checked = true
        if (wi.flaw && rnd(s) < (tier >= 2 ? 0.97 : 0.8)) {
          wi.flaw = false; wi.qSum = 0; wi.qN = 0; wi.q = 0; wi.step = 0; wi.state = 'queued'; wi.claimed = 0
          it.holder = it.holder.filter(x => x !== wi.id); wi.at = 0
          fx(s, a, 'bug')
          log(s, `Inspection caught a faulty ${AREA[wi.area].name.toLowerCase()} part. It is being remade.`, 'info')
          break
        }
      } else {
        const q = clamp(38 + a.skill * 10 + tier * 6 - dustLoss(s, it.room) + rr(s, -6, 6), 5, 100)
        wi.qSum += q; wi.qN++
        const steps = stepsOf(wi)
        if (wi.kind === 'part') {
          // each hands-on step is a share of the part's quality points
          const hands = steps.filter(x => x.role && x.st !== 'qc')
          const k = hands.indexOf(def), n = hands.length
          const rolls = Math.floor(wi.qMax / n) + (k < wi.qMax % n ? 1 : 0)
          const chance = clamp(q / 100 + (boostOf(s, it) - 1) * 0.5 + team.chanceBonus(s, s.projects.find(x => x.id === wi.proj), it.room, 'quality'), 0.08, 0.96)
          for (let i = 0; i < rolls; i++) { const hit = rnd(s) < chance; if (hit) wi.q++; fx(s, a, hit ? 'q' : 'miss') }
        }
        const lastMake = !steps.slice(wi.step + 1).some(x => x.st !== 'qc')
        if (lastMake && wi.kind === 'part') wi.flaw = rnd(s) < clamp((64 - wi.qSum / wi.qN) / 90, 0.02, 0.55)
      }
      advance(s, wi, a)
      break
    }
    case 'fit': {
      const wi = s.wis[c.wi!]; if (!wi) break
      team.fitPart(s, wi)
      a.carry = 0; a.carryKind = ''
      break
    }
    case 'service': {
      const car = s.cars[it?.car ?? -1]; if (!car) break
      if (car.damage > 0) pay(s, Math.round(car.damage * 1500 * team.tier(s).money), 'race')
      car.serviced = true; car.damage = 0
      break
    }
    case 'pit': s.pitSkill = clamp(s.pitSkill + (2.4 + 0.6 * a.skill) * (1 - s.pitSkill / 112), 0, 100); break
    case 'sim': { const t = ITEM[it.def].tier ?? 1; a.drv!.prep = clamp(a.drv!.prep + 22 * t * focus(s, it.room), 0, 100); a.drv!.skill += 0.4; break }
    case 'gym': a.drv!.fitness = clamp(a.drv!.fitness + 9 * (ITEM[it.def].tier ?? 1), 0, 100); break
    case 'train': {
      a.xp = (a.xp ?? 0) + 3 * focus(s, it.room) * boostOf(s, it)
      if (a.skill < 5 && a.xp >= 100 * a.skill) { a.xp = 0; a.skill++; a.wage = Math.round(a.wage * 1.08 / 5) * 5; a.mood = clamp(a.mood + 10, 0, 100); log(s, `${a.name} (${ROLE[a.role as string].name}) has trained up to ${a.skill} stars.`, 'good') }
      break
    }
    case 'data': s.setup = clamp(s.setup + (9 + 3 * a.skill) * focus(s, it.room), 0, 100); break
    case 'clean': { const r = s.rooms[c.item]; if (r) r.dirt = Math.max(0, r.dirt - 55 - a.skill * 9) ; break }
    default: break
  }
}

/** design, commercial work and other things that pay out continuously */
function tickWork(s: State, a: Agent, c: Extract<Act, { t: 'work' }>, mins: number) {
  if (c.what === 'design') {
    const it = s.items[c.item]
    team.addDesign(s, mins / 60 * 1.05 * workRate(s, a, it) * (s.designBoost > 0 ? 1.15 : 1), undefined, a, it)
  } else if (c.what === 'comm') {
    const it = s.items[c.item]
    s.leads += mins / 60 * 1.6 * workRate(s, a, it)
  }
}

/* --- movement --------------------------------------------------- */
function goalsFor(s: State, a: Agent, c: Act): number[] {
  if (c.t === 'go') { const it = s.items[c.item]; return it ? useTiles(s, it) : [] }
  if (c.t === 'tile') return [c.idx]
  if (c.t === 'leave') return [gateTile(s)]
  return []
}

/** returns true when the agent has arrived */
function walk(s: State, a: Agent, c: Act, dt: number): boolean | 'fail' {
  if (a.pv !== s.planV || a.pi > a.path.length) {
    const goals = goalsFor(s, a, c)
    const p = findPath(s, agentTile(s, a), goals, a.kind === 'visitor')
    if (!p) return 'fail'
    a.path = p; a.pi = 0; a.pv = s.planV
  }
  let move = WALK * dt * (a.role === 'runner' ? 1.2 : a.role === 'fan' ? 0.8 : 1)
  while (move > 0) {
    if (a.pi >= a.path.length) return true
    const t = a.path[a.pi]
    const tx = (t % s.w) + 0.5, tz = Math.floor(t / s.w) + 0.5
    const dx = tx - a.x, dz = tz - a.z
    const d = Math.hypot(dx, dz)
    if (d <= move) { a.x = tx; a.z = tz; a.pi++; move -= d }
    else { a.x += dx / d * move; a.z += dz / d * move; a.dir = Math.atan2(dx, dz); move = 0 }
  }
  return a.pi >= a.path.length
}

function face(a: Agent, it: Item) { const [cx, cz] = itemCentre(it); if (Math.abs(cx - a.x) + Math.abs(cz - a.z) > 0.01) a.dir = Math.atan2(cx - a.x, cz - a.z) }

function stepAgent(s: State, a: Agent, dt: number) {
  if (a.wait > 0) { a.wait -= dt; return }
  const c = a.acts[a.ai]
  if (!c) {
    a.think -= dt
    if (a.think > 0) return
    a.think = 2 + rnd(s) * 1.5
    if (a.kind === 'visitor') { a.acts = [{ t: 'leave' }]; a.ai = 0; a.pv = -1; return }
    const j = findJob(s, a) ?? trainJob(s, a) ?? idleActs(s, a)
    a.acts = j; a.ai = 0; a.pv = -1
    return
  }
  // someone only loitering drops it the moment real work turns up
  if (a.kind === 'staff' && a.acts[a.acts.length - 1].t === 'wait' && (a.acts[a.acts.length - 1] as { idle?: boolean }).idle) {
    a.idleMin += dt
    a.think -= dt
    if (a.think <= 0) {
      a.think = 2 + rnd(s) * 1.5
      const j = findJob(s, a)
      if (j) { a.acts = j; a.ai = 0; a.pv = -1; a.path = []; a.pi = 0; return }
    }
  }
  switch (c.t) {
    case 'go': case 'tile': case 'leave': {
      const r = walk(s, a, c, dt)
      a.walkMin += dt
      a.energy -= dt * 0.06
      if (r === 'fail') {
        a.fail++
        if (c.t === 'leave') { a.onsite = false; a.acts = []; return }
        if (a.kind === 'visitor') { a.ai++; a.pv = -1; a.sat = (a.sat ?? 50) - 6; return }
        abortJob(s, a); a.wait = 8 + rnd(s) * 6
        return
      }
      if (r) {
        a.fail = 0
        if (c.t === 'go') { const it = s.items[c.item]; if (it) face(a, it) }
        if (c.t === 'leave') { a.onsite = false; a.acts = []; a.ai = 0; if (a.kind === 'visitor') team.visitorLeft(s, a); return }
        a.ai++; a.pv = -1
      }
      return
    }
    case 'pick': {
      const wi = s.wis[c.wi]
      if (!wi) { abortJob(s, a); return }
      const it = s.items[wi.at]
      if (it) it.holder = it.holder.filter(x => x !== wi.id)
      wi.at = 0; wi.carrier = a.id; a.carry = wi.id
      a.carryKind = wi.kind === 'proto' ? 'model' : AREA[wi.area].carry
      a.ai++; a.wait = 1
      return
    }
    case 'drop': {
      const it = s.items[c.item]
      const wi = s.wis[c.wi]
      if (!it || !wi) { abortJob(s, a); return }
      if (it.resv > 0) it.resv--
      it.holder.push(wi.id); wi.at = it.id; wi.carrier = 0; wi.state = c.then
      if (c.tLeft) wi.tLeft = c.tLeft
      if (c.then !== 'working') wi.claimed = 0
      a.carry = 0; a.carryKind = ''
      a.ai++; a.wait = 1
      return
    }
    case 'mats': {
      a.mats = c.mat; if (!a.carryKind) a.carryKind = c.mat.carbon ? 'roll' : 'crate'
      a.ai++; a.wait = 2
      return
    }
    case 'work': {
      if (a.kind === 'visitor') {
        c.left = (c.left ?? c.mins) - dt
        if (c.left <= 0) { team.visitorDid(s, a, c); a.ai++; a.pv = -1 }
        return
      }
      const it = c.what === 'clean' ? null : s.items[c.item]
      if (c.what !== 'clean' && !it) { abortJob(s, a); return }
      if (c.left === undefined) {
        c.left = c.mins
        if (a.mats) { a.mats = null; if (!a.carry) a.carryKind = '' }
        if (c.what === 'step' && c.wi) { const wi = s.wis[c.wi]; if (wi) wi.state = 'working' }
      }
      const rate = it ? (c.what === 'post' || c.what === 'design' || c.what === 'comm' ? 1 : workRate(s, a, it)) : 1
      c.left -= dt * rate
      a.workMin += dt
      a.energy -= dt * (s.crunch ? 0.2 : 0.16)
      if (it) { it.run = 6; face(a, it) }
      tickWork(s, a, c, dt)
      if (a.energy < 0) a.energy = 0
      // home time: open-ended work stops, a production step is parked with its progress kept
      if (c.left > 15 && hour(s) >= endHour(s)) {
        if (c.what === 'step' && c.wi && s.wis[c.wi]) s.wis[c.wi].tLeft = c.left
        abortJob(s, a)
        return
      }
      if (c.left <= 0) {
        finishWork(s, a, c)
        if (it && it.user === a.id) it.user = 0
        a.ai++; a.pv = -1
      }
      return
    }
    case 'rest': {
      const it = s.items[c.item]
      if (!it) { a.ai++; return }
      const r = s.rooms[it.room]
      const nice = 1 + (r ? (r.comfort - 50) / 120 : 0)
      a.energy += dt * 1.7 * nice
      if (a.energy >= 96 || hour(s) >= endHour(s)) { a.energy = Math.min(100, a.energy); if (it.seats > 0) it.seats--; a.mood = clamp(a.mood + 2 * nice, 0, 100); a.ai++; a.pv = -1 }
      return
    }
    case 'wait': {
      c.mins -= dt; a.energy = Math.min(100, a.energy + dt * (c.idle ? 0.15 : 0.5))
      if (c.mins <= 0) { a.ai++; if (!c.idle) a.mood = clamp(a.mood - 3, 0, 100) }
      return
    }
  }
}

/* --- the clock --------------------------------------------------- */
function minuteTick(s: State) {
  // autoclaves and other unattended steps
  for (const wi of Object.values(s.wis)) {
    if (wi.state !== 'auto') continue
    const it = s.items[wi.at]
    if (it) it.run = 6
    wi.tLeft -= 1
    if (wi.tLeft <= 0) advance(s, wi)
  }
  for (const it of Object.values(s.items)) if (it.run > 0) it.run -= 1
}

function hourTick(s: State) {
  const h = Math.floor(hour(s))
  // dirt from footfall
  const occ: Record<number, number> = {}
  for (const a of s.agents) if (a.onsite) { const r = s.tile[agentTile(s, a)]; if (r) occ[r] = (occ[r] ?? 0) + 1 }
  for (const r of Object.values(s.rooms)) r.dirt = clamp(r.dirt + (occ[r.id] ?? 0) * (r.type === 'machine' ? 1.1 : 0.7) * 6 / Math.max(6, r.tiles), 0, 100)
  recalcEnv(s)
  s.boundaryPeak = Math.max(s.boundaryPeak, s.noiseBoundary)
  team.hourly(s, h)
}

export function arrive(s: State, a: Agent) {
  a.onsite = true
  a.x = s.gateX + 0.5 + (rnd(s) - 0.5) * 0.4; a.z = s.d - 0.5
  a.acts = []; a.ai = 0; a.path = []; a.pi = 0; a.pv = -1; a.wait = rnd(s) * 6; a.think = 0; a.fail = 0
}

export function step(s: State) {
  if (s.pendingRace || s.event || s.over === 'bankrupt') return
  const before = s.t
  s.t += DT
  const m0 = Math.floor(before), m1 = Math.floor(s.t)
  if (m1 !== m0) {
    minuteTick(s)
    if (m1 % 60 === 0) {
      const h = (m1 / 60) % 24
      if (h === 0) team.newDay(s)
      if (h === WORK_START) for (const a of s.agents) if (a.kind === 'staff' && !a.away && !a.onsite) arrive(s, a)
      hourTick(s)
    }
    if (m1 % 10 === 0) team.spawnVisitors(s)
  }
  for (const a of s.agents) if (a.onsite) stepAgent(s, a, DT)
  if (s.agents.some(a => a.kind === 'visitor' && !a.onsite)) s.agents = s.agents.filter(a => a.kind !== 'visitor' || a.onsite)
}

export { earn, day, dow }
