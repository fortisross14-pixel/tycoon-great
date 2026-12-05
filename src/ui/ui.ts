import { AREA, AREAS, BUDGETS, BUFF, DOW, ITEM, ITEMS, LOGOS, MATS, MILESTONE, MILESTONES, ROLE, ROLES, ROOM, ROOMS, SCENARIO, SCENARIOS, SIZES, TECHS, TIERS, WALLS, fmtMoney, type RoleId, type RoomTypeId, SPEC_SLOTS, KIND_NAME } from '../data'
import { trackById } from '../race/tracks'
import { focus, roomQuality } from '../sim/env'
import { sellValue } from '../sim/plan'
import { bayOf, endHour, staffed, stepsOf } from '../sim/sim'
import { day, dow, hour, type Agent, type State } from '../sim/state'
import * as team from '../sim/team'
import { bestStops } from '../race/race'
import type { TrackDef } from '../race/types'
import type { Game } from '../main'

/* ============================================================
   The interface: plain DOM, rebuilt from the State a few times
   a second. Buttons carry data-a="action:arg" and are handled
   in one place (Game.act).
   ============================================================ */

const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const stars = (n: number, of = 5) => `<span class="stars">${'★'.repeat(Math.round(n))}<i>${'★'.repeat(of - Math.round(n))}</i></span>`
const bar = (v: number, max: number, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, v / max * 100))}%"></i></div>`
const btn = (a: string, label: string, cls = '', dis = false, title = '') => `<button class="btn ${cls}" data-a="${a}" ${dis ? 'disabled' : ''} ${title ? `title="${esc(title)}"` : ''}>${label}</button>`
const clock = (s: State) => { const h = Math.floor(hour(s)), m = Math.floor(s.t % 60); return `${String(h).padStart(2, '0')}:${String(Math.floor(m / 10) * 10).padStart(2, '0')}` }

/** the four menus on the right, each with its pages */
export const MENUS: { id: string; icon: string; name: string; pages: [string, string][] }[] = [
  { id: 'car', icon: '🏎️', name: 'Car', pages: [['upgrades', 'Develop'], ['cars', 'Garage'], ['tech', 'Research']] },
  { id: 'talent', icon: '🌟', name: 'Talent', pages: [['engineers', 'Engineers'], ['mechanics', 'Mechanics'], ['drivers', 'Drivers']] },
  { id: 'staff', icon: '👷', name: 'Employees', pages: [['staff', 'Employees']] },
  { id: 'team', icon: '🏁', name: 'Team', pages: [['goals', 'Overview'], ['season', 'Season'], ['sponsors', 'Sponsors'], ['money', 'Money'], ['stores', 'Stores'], ['log', 'News']] },
]
export const menuOf = (tab: string) => MENUS.find(m => m.pages.some(pg => pg[0] === tab))
const PAGE_FEAT: Record<string, string> = { tech: 'research', drivers: 'drivers', sponsors: 'sponsors', stores: 'stores', staff: 'cleaner' }
/** the menus as they stand today: pages appear as the team earns them */
export function menus(s: State) {
  return MENUS.map(m => ({ ...m, pages: m.pages.filter(pg => !PAGE_FEAT[pg[0]] || team.hasFeat(s, PAGE_FEAT[pg[0]])) })).filter(m => m.pages.length)
}
/** the next milestone the player has not reached */
export const nextMilestone = (s: State) => team.sandbox(s) ? MILESTONES.find(m => !s.unlocks.includes(m.id)) ?? null : null
const need = (id: string) => `🔒 ${MILESTONE[id].title}`
const duo = (a: string, b?: string) => b ? `linear-gradient(135deg, ${a} 62%, ${b} 62%)` : a
/** the car from above, in the team's colours, with its sponsors on it */
export function livery(s: State, wide = false): string {
  const kart = !!team.tier(s).kart, c1 = s.color, c2 = s.color2
  const main = s.sponsors.find(x => x.slot !== 'supplier'), regs = s.sponsors.filter(x => x.slot === 'supplier')
  const txt = (x: number, y: number, t: string, size: number, fill = '#fff', rot = 0) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="800" fill="${fill}" text-anchor="middle" font-family="system-ui,sans-serif" ${rot ? `transform="rotate(${rot} ${x} ${y})"` : ''}>${esc(t)}</text>`
  const wheels = (xs: number[], ys: number[], w: number, h: number) => xs.flatMap(x => ys.map(y => `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="3" fill="#15181d"/>`)).join('')
  const body = kart
    ? `${wheels([62, 238], [22, 98], 34, 20)}
      <rect x="50" y="34" width="200" height="52" rx="10" fill="#2a3038"/>
      <rect x="92" y="18" width="110" height="20" rx="6" fill="${c1}"/><rect x="92" y="82" width="110" height="20" rx="6" fill="${c1}"/>
      <path d="M210 34 h44 q22 0 22 26 t-22 26 h-44 z" fill="${c1}"/><rect x="262" y="26" width="10" height="68" rx="4" fill="${c2}"/>
      <rect x="28" y="30" width="12" height="60" rx="4" fill="${c1}"/><rect x="216" y="56" width="50" height="8" fill="${c2}"/>
      <rect x="120" y="44" width="46" height="32" rx="8" fill="#15181d"/><circle cx="182" cy="60" r="11" fill="none" stroke="#15181d" stroke-width="5"/>
      <rect x="70" y="40" width="34" height="22" rx="4" fill="#8a929c"/><circle cx="143" cy="60" r="10" fill="${c2}" stroke="#fff" stroke-width="2"/>`
    : `${wheels([64, 232], [16, 104], 40, 22)}
      <rect x="14" y="22" width="18" height="76" rx="4" fill="${c2}"/><rect x="266" y="12" width="16" height="96" rx="4" fill="${c2}"/>
      <path d="M30 44 h70 l30 -14 h60 l80 22 v16 l-80 22 h-60 l-30 -14 h-70 z" fill="${c1}"/>
      <path d="M100 30 h70 v14 h-70 z M100 76 h70 v14 h-70 z" fill="${c1}" opacity=".85"/>
      <rect x="186" y="56" width="84" height="8" fill="${c2}"/><rect x="34" y="56" width="60" height="8" fill="${c2}"/>
      <ellipse cx="150" cy="60" rx="20" ry="11" fill="#15181d"/><circle cx="150" cy="60" r="7" fill="${c2}" stroke="#fff" stroke-width="2"/>`
  const logo = `<text x="${kart ? 236 : 222}" y="${kart ? 53 : 52}" font-size="15" text-anchor="middle">${s.logo}</text>`
  const names = [main ? txt(kart ? 147 : 135, kart ? 33 : 41, (main.short ?? main.name).toUpperCase(), 11, '#fff') : '', regs[0] ? txt(kart ? 147 : 135, kart ? 97 : 87, (regs[0].short ?? regs[0].name).toUpperCase(), 9, '#fff') : '', regs[1] ? txt(kart ? 34 : 23, 60, (regs[1].short ?? '').slice(0, 7).toUpperCase(), 7, '#fff', -90) : ''].join('')
  return `<svg class="livery ${wide ? 'wide' : ''}" viewBox="0 0 300 120" role="img" aria-label="Your ${kart ? 'kart' : 'car'}">${body}${logo}${names}</svg>`
}
const TALENT: RoleId[] = ['designer', 'engineer', 'mechanic']
const dots = (n: number, max: number, ic: string) => `<span class="dots">${ic}${'<i class="on"></i>'.repeat(Math.max(0, n))}${'<i></i>'.repeat(Math.max(0, max - n))}</span>`

export interface GuideStep { title: string; text: string; act?: string; label?: string }
/** the guided start: what to do next on the empty lot, or null once the team is racing */
export function guideSteps(s: State): { steps: GuideStep[]; at: number } | null {
  if (!team.scen(s).fromScratch || s.entered) return null
  const BUD = 'Pick a budget: dearer means more points land.'
  const has = (st: string) => Object.values(s.items).some(i => ITEM[i.def].station === st)
  const room = (t: RoomTypeId) => Object.values(s.rooms).some(r => r.type === t)
  const role = (r: RoleId) => s.agents.some(a => a.role === r)
  const first = s.projects.find(p => p.first)
  const part = Object.values(s.wis).find(w => w.kind === 'part' && first && w.proj === first.id)
  const built = s.cars.some(c => c.built)
  const steps: (GuideStep & { done: boolean })[] = [
    { title: 'Build a garage', text: 'Drag out a Race Bay on your lot, about 5 by 5 tiles.', act: 'groom:bay', label: 'Pick Race Bay', done: room('bay') },
    { title: 'Place a kart stand', text: 'Your kart will live on it.', act: 'gitem:kartstand', label: 'Pick Kart Stand', done: has('bay') },
    { title: 'Build a design office', text: 'A small room next door, 4 by 4 is plenty.', act: 'groom:design', label: 'Pick Design Office', done: room('design') },
    { title: 'Add a drawing board', text: 'Where the kart gets designed.', act: 'gitem:drawdesk', label: 'Pick Drawing Board', done: has('cad') },
    { title: 'Hire a design engineer', text: 'More stars means more 💡 design points.', act: 'tab:engineers', label: 'Open Talent', done: role('designer') },
    { title: 'Start your first kart', text: BUD, act: 'tab:upgrades', label: 'Open Car', done: built || !!first },
    { title: 'Design the kart', text: 'Your engineer is at work. Watch the 💡 bubbles.', done: built || (!!first && first.state !== 'design') },
    { title: 'Add an assembly bench', text: 'Put it in the garage: the kart is built on it.', act: 'gitem:workbench', label: 'Pick Assembly Bench', done: has('kassy') },
    { title: 'Hire a mechanic', text: 'More stars means more 🔧 quality points.', act: 'tab:mechanics', label: 'Open Talent', done: role('mechanic') },
    { title: 'Build the kart', text: 'Your mechanic is building it. Watch the 🔧 bubbles.', done: built || (!!part && part.state === 'done') },
    { title: 'Put it on the stand', text: 'Drag the floating kart icon onto the kart stand.', done: built || (!!part && part.car >= 0) },
    { title: 'Wait for the mechanic', text: 'The kart is being bolted together.', done: built },
    { title: 'Hire a driver', text: 'Pace is what you pay for.', act: 'tab:drivers', label: 'Open Talent', done: s.cars.some(c => !!c.driver) },
    { title: 'Enter the county cup', text: `The fee is ${fmtMoney(team.tier(s).entry)}. Enter by Thursday and you race this Sunday.`, act: 'tab:season', label: 'Open Team', done: s.entered },
  ]
  const at = steps.findIndex(x => !x.done)
  return { steps, at: at < 0 ? steps.length : at }
}

/** the single most useful next thing to do, or null */
export function nextHint(s: State, g: Game): string | null {
  const has = (st: string) => Object.values(s.items).some(i => ITEM[i.def].station === st)
  const role = (r: RoleId) => s.agents.some(a => a.role === r)
  const room = (t: RoomTypeId) => Object.values(s.rooms).some(r => r.type === t)
  if (!Object.keys(s.rooms).length) return 'Empty plot. Open <b>Build</b> on the left, pick Rooms and drag out a Race Bay first.'
  if (Object.values(s.items).filter(i => i.def === 'carbay').length < s.cars.length && !team.tier(s).kart) return 'Each car needs a <b>Car Bay</b>: build a Race Bay and place one per car.'
  const kart = !!team.tier(s).kart, nl = team.nextLand(s)
  if (s.projects.some(p => p.launch && p.state === 'design') && !role('designer')) return 'The new car needs drawing: hire a <b>design engineer</b> in Talent.'
  if (guideSteps(s)) return null
  if (kart) {
    const open = s.projects.filter(p => p.state !== 'done')
    if (Object.values(s.wis).some(w => w.kind === 'part' && w.state === 'done' && w.car < 0)) return 'A part is finished: <b>drag its icon onto a kart</b> to fit it.'
    const F = (f: string) => team.hasFeat(s, f), nm = nextMilestone(s)
    if (team.sandbox(s) && !s.lastRace) return has('kbuild') || !room('machine') && s.money < 6000 ? 'Race day is <b>Sunday 14:00</b>. Speed time up with ▶▶▶ at the top.' : room('machine') ? 'Put a <b>Parts Lathe</b> in the Workshop: your mechanic makes upgrade parts on it.' : 'Unlocked: build a <b>Workshop</b> to make upgrade parts for the kart.'
    if (F('sponsors') && s.sponsors.length < 1 && s.offers.length) return 'Sign a sponsor in <b>Team</b>: they pay after every race.'
    if (!room('machine')) return 'Build a <b>Workshop</b>: upgrade parts are made there.'
    if (!has('kbuild')) return 'Put a <b>Parts Lathe</b> in the Workshop.'
    if (!has('rest') && !team.roomNeed(s, 'staff')) return 'Your people need a break: build a <b>Canteen</b> and put a table in it.'
    if (!has('wc') && !team.roomNeed(s, 'wc')) return 'Add a small <b>Restroom</b> with a toilet, or the mood drops.'
    if (team.sandbox(s) && s.cars.length < 2 && F('car2') && s.money > team.carFee(s) * 1.6) return 'You can afford a <b>second kart</b>: see Car → Garage.'
    if (team.sandbox(s) && open.length && nm && !(s.money > 15000)) return `Next unlock: <b>${nm.how.toLowerCase()}</b>.`
    if (!open.length) return 'Open <b>Car</b> and start an upgrade. Each one earns 💡 design and 🔧 quality points.'
    if (!role('designer')) return 'Hire a <b>design engineer</b> in Talent so designs get drawn.'
    if (!role('mechanic')) return 'Hire a <b>mechanic</b> in Talent to build and fit parts.'
    if (!Object.values(s.items).some(i => i.def === 'toolchest')) return 'A <b>Tool Chest</b> in the garage: better tools, more 🔧 quality points.'
    if (!team.itemNeed(s, 'cad') && !Object.values(s.items).some(i => i.def === 'cad' || i.def === 'cad2') && s.money > 8000) return 'Swap the drawing board for a <b>CAD Desk</b>: more 💡 design points.'
    if (!team.itemNeed(s, 'testbench') && !has('kbench') && s.money > 9000) return 'A <b>Test Bench</b> gives missed 💡 design points a second chance.'
    if (nl && F('land') && s.tier >= nl.tier && s.money > nl.cost * 1.4) return `You can afford bigger premises: open <b>Land</b> for the ${nl.name}.`
    if (!team.roomNeed(s, 'training') && !has('train') && s.money > 15000) return 'A <b>Training Room</b> turns idle time into skill.'
    return nm ? `Next unlock: <b>${nm.how.toLowerCase()}</b>.` : null
  }
  if (nl && s.tier >= nl.tier && s.money > nl.cost * 1.4) return `You can afford bigger premises: open <b>Land</b> for the ${nl.name}.`
    if (!has('pit')) return 'A <b>Pit-Stop Rig</b> in the Race Bay lets mechanics drill stops: seconds gained on Sunday.'
  if (!role('designer')) return 'Hire a <b>design engineer</b> in Talent so designs get drawn.'
  if (!has('cad')) return 'Design engineers need a <b>CAD Desk</b> in a Design Office.'
  if (!room('clean')) return 'Carbon parts start in a <b>Clean Room</b>. Drag one out, away from the machines.'
  if (!has('layup')) return 'Put a <b>Lay-up Table</b> in the Clean Room.'
  if (!room('machine')) return 'Build a <b>Machine Shop</b> for the autoclave, CNC and finishing bench.'
  if (!has('cure')) return 'Parts must be cured: put an <b>Autoclave</b> in the Machine Shop.'
  if (!has('trim')) return 'Add a <b>Finishing Bench</b> to trim cured parts.'
  if (!has('cnc')) return 'Chassis parts need a <b>CNC Mill</b> in the Machine Shop.'
  if (!has('mat')) return 'Materials live on a <b>Materials Rack</b> in a Stores room.'
  if (!role('technician')) return 'Hire a <b>Technician</b> to lay up carbon.'
  if (!role('machinist')) return 'Hire a <b>Machinist</b> to run the machines.'
  if (!role('mechanic')) return 'Hire a <b>Mechanic</b> to fit parts to the cars.'
  if (!has('rest')) return 'Staff need a <b>Canteen</b> with a table to rest.'
  if (!has('pit')) return 'A <b>Pit-Stop Rig</b> in the Race Bay lets mechanics drill stops: seconds gained on Sunday.'
  if (s.sponsors.length < 2 && s.offers.length) return 'Money is tight early on: sign a sponsor in <b>Team</b>.'
  if (!has('qc')) return 'An <b>Inspection Lab</b> catches faulty parts before they cost you a race.'
  if (!has('tunnel') && s.money > 160000 * Math.sqrt(team.tier(s).money)) return 'A <b>Wind Tunnel</b> proves aero designs, so far more of each upgrade reaches the track.'
  void g
  return null
}

function describe(s: State, a: Agent): string {
  if (a.away) return 'At the race'
  if (!a.onsite) return 'Off shift'
  const c = a.acts[a.ai]
  if (!c) return a.energy < 24 ? 'Needs a break, no free seat' : 'Idle'
  const w = a.acts.find((x, i) => i >= a.ai && x.t === 'work') as { what: string; item: number; wi?: number } | undefined
  if (c.t === 'rest') return 'On a break'
  if (c.t === 'leave') return 'Going home'
  if (c.t === 'wait') return 'Worn out, nowhere to rest'
  const verb = c.t === 'work' ? '' : 'Walking to: '
  if (!w) return 'Carrying a part'
  const it = s.items[w.item]
  switch (w.what) {
    case 'step': { const wi = s.wis[w.wi!]; return verb + (wi ? stepsOf(wi)[wi.step]?.label ?? 'work' : 'work') }
    case 'design': return verb + 'Designing'
    case 'fit': return verb + 'Fitting a part'
    case 'service': return verb + 'Servicing a car'
    case 'pit': return verb + 'Pit-stop practice'
    case 'sim': return verb + 'Simulator'
    case 'gym': return verb + 'Gym'
    case 'data': return verb + 'Setup work'
    case 'train': return verb + 'Training'
    case 'clean': return verb + 'Cleaning'
    case 'post': return verb + (it ? ITEM[it.def].name : 'Desk')
    case 'comm': return verb + 'Chasing sponsors'
  }
  return 'Busy'
}
const moodFace = (m: number) => m > 70 ? '😀' : m > 45 ? '🙂' : m > 25 ? '😕' : '😠'

export class UI {
  private last: Record<string, string> = {}
  private seenLog = 0
  private toasts: { text: string; tone: string; until: number }[] = []
  root: HTMLElement
  constructor(private g: Game) {
    this.root = document.getElementById('ui')!
    this.root.innerHTML = `<div id="labels"></div><div id="top"></div><div id="dock"></div><div id="hint"></div><div id="wip"></div><div id="palette"></div><div id="rail"></div><div id="panel"></div><div id="toasts"></div><div id="modal"></div><div id="title"></div><div id="race"></div>`
    this.root.addEventListener('click', e => {
      const el = (e.target as HTMLElement).closest('[data-a]') as HTMLElement | null
      if (!el || (el as HTMLButtonElement).disabled) return
      e.stopPropagation()
      this.g.act(el.dataset.a!)
      this.render(true)
    })
    this.root.addEventListener('input', e => {
      const el = e.target as HTMLInputElement
      if (el.dataset.in) this.g.input(el.dataset.in, el.value)
    })
  }
  el(id: string) { return document.getElementById(id)! }
  private set(id: string, html: string) {
    if (this.last[id] === html) return
    this.last[id] = html
    const el = this.el(id)
    const sc = el.querySelector('.scroll')?.scrollTop ?? 0
    const act = document.activeElement as HTMLInputElement | null
    const key = act && el.contains(act) ? act.dataset?.in : undefined
    const sel = key ? [act!.selectionStart ?? 0, act!.selectionEnd ?? 0] : null
    el.innerHTML = html
    if (key) { const n = el.querySelector(`[data-in="${key}"]`) as HTMLInputElement | null; if (n) { n.focus(); n.setSelectionRange(sel![0], sel![1]) } }
    const ns = el.querySelector('.scroll'); if (ns) ns.scrollTop = sc
  }
  toast(text: string, tone = 'info') { this.toasts.push({ text, tone, until: performance.now() + 6000 }); if (this.toasts.length > 4) this.toasts.shift() }

  render(_force = false) {
    const g = this.g, s = g.s
    if (!s) { this.renderTitle(); for (const id of ['top', 'dock', 'hint', 'wip', 'palette', 'rail', 'panel', 'modal']) this.set(id, ''); return }
    this.set('title', '')
    // news -> toasts
    if (s.log.length && this.seenLog !== s.log.length + s.log[0].text.length) {
      const l = s.log[0]
      if (this.seenLog) this.toast(l.text, l.tone)
      this.seenLog = s.log.length + l.text.length
    }
    this.renderTop(s); this.renderDock(); this.renderRail(s); this.renderPalette(s); this.renderPanel(s); this.renderModal(s)
    const guide = guideSteps(s)
    const hint = g.tool.kind !== 'none' ? g.toolHelp() : nextHint(s, g)
    if (g.tool.kind !== 'none') this.set('hint', `<div class="hint tool">${hint} ${btn('tool:none', 'Done', 'small')}</div>`)
    else if (guide && guide.at < guide.steps.length) {
      const st = guide.steps[guide.at]
      this.set('hint', `<div class="hint guide"><div class="gtop"><small>GETTING STARTED · ${guide.at + 1} of ${guide.steps.length}</small><span class="gticks">${guide.steps.map((_, i) => `<i class="${i < guide.at ? 'd' : i === guide.at ? 'a' : ''}"></i>`).join('')}</span></div>
        <b>${st.title}</b><div>${st.text}</div>${st.act ? `<div class="tools">${btn(st.act, st.label ?? 'Go', 'small on')}</div>` : ''}</div>`)
    } else this.set('hint', hint ? `<div class="hint">💡 ${hint}</div>` : '')
    this.renderWip(s)
    const now = performance.now()
    this.toasts = this.toasts.filter(t => t.until > now)
    this.set('toasts', this.toasts.map(t => `<div class="toast ${t.tone}">${esc(t.text)}</div>`).join(''))
  }

  private renderTop(s: State) {
    const tr = team.nextTrack(s), dtr = team.daysToRace(s)
    const raced = s.raceWeekend && s.lastRace && dow(s) === 6 && hour(s) >= 14
    const raceChip = raced ? `<div class="chip" data-a="tab:season">🏁 ${esc(s.lastRace!.text)} · cars home Monday</div>` : s.raceWeekend ? `<div class="chip hot">🏁 Race weekend: ${tr ? esc(tr.name) : ''}</div>`
      : tr ? `<div class="chip ${dtr <= 2 ? 'hot' : ''}" data-a="tab:season">🏁 R${s.round + 1}/${s.calendar.length} ${esc(tr.place)} · ${dtr <= 6 ? `truck leaves ${dtr <= 2 ? (dtr === 2 ? 'today 18:00' : 'gone') : 'in ' + (dtr - 2) + 'd'}` : `in ${dtr}d`}</div>`
        : `<div class="chip" data-a="tab:season">${s.entered ? 'Off-season' : '🏁 Not racing yet'}</div>`
    const al = s.alerts.length
    this.set('top', `
      <div class="chip teamchip" data-a="tab:goals"><i class="badge" style="background:${duo(s.color, s.color2)}">${s.logo ?? '🏁'}</i><b>${esc(s.teamName)}</b></div>
      <div class="chip money ${s.money < 0 ? 'bad' : ''}" data-a="tab:money">${fmtMoney(s.money)}${s.debt ? `<small>debt ${fmtMoney(s.debt)}</small>` : ''}</div>
      <div class="chip" data-a="tab:season">P${team.position(s)} · ${s.points} pts<small>${team.tier(s).short} S${s.season}</small></div>
      <div class="chip">👥 ${s.fans.toLocaleString('en-US')}</div>
      ${raceChip}
      <div class="grow"></div>
      ${al ? `<div class="chip alert" data-a="alerts">⚠️ ${al}</div>` : ''}
      <div class="chip clock">${DOW[dow(s)]} ${clock(s)}<small>day ${day(s) + 1}${s.crunch ? ' · CRUNCH' : ''}</small></div>
      <div class="speed">${btn('speed:0', '⏸', s.paused ? 'on' : '')}${btn('speed:1', '▶', !s.paused && s.speed === 1 ? 'on' : '')}${btn('speed:2', '▶▶', !s.paused && s.speed === 2 ? 'on' : '')}${btn('speed:4', '▶▶▶', !s.paused && s.speed === 4 ? 'on' : '')}</div>
      ${btn('menu', '☰', 'icon')}`)
  }

  private renderDock() {
    const g = this.g, t = g.tool.kind
    const b = (a: string, ic: string, label: string, on: boolean) => `<button class="dbtn ${on ? 'on' : ''}" data-a="${a}"><span>${ic}</span>${label}</button>`
    const build = g.buildOpen || t !== 'none'
    this.set('dock', `${b('build', '🏗️', 'Build', build)}
      ${build ? `${b('tool:room', '🧱', 'Rooms', t === 'room')}${b('tool:item', '🪑', 'Equip', t === 'item' || t === 'move')}${b('tool:door', '🚪', 'Door', t === 'door')}${b('tool:window', '🪟', 'Window', t === 'window')}${b('tool:erase', '🧨', 'Remove', t === 'erase')}${team.scen(g.s!).lands && team.hasFeat(g.s!, 'land') ? b('tab:premises', '🏠', 'Land', g.tab === 'premises') : ''}<hr>` : ''}
      ${b('viewmenu', '👁️', 'View', g.viewOpen)}
      ${g.viewOpen ? `${b('overlay:noise', '🔊', 'Noise', g.stage.overlay === 'noise')}${b('overlay:dust', '🌫️', 'Dust', g.stage.overlay === 'dust')}${b('walls', '🧱', g.stage.wallsUp ? 'Walls up' : 'Walls low', g.stage.wallsUp)}${b('rotcam', '🔄', 'Turn', false)}` : ''}`)
  }

  private renderRail(s: State) {
    const g = this.g
    const waiting = Object.values(s.wis).filter(w => w.kind === 'part' && w.state === 'done' && w.car < 0).length
    const badge: Record<string, number> = { car: waiting, team: team.hasFeat(s, 'sponsors') ? s.offers.filter(o => team.slotFree(s, o.slot)).length : 0, talent: 0, staff: 0 }
    this.set('rail', menus(s).map(m => `<button class="rbtn ${menuOf(g.tab)?.id === m.id ? 'on' : ''}" data-a="menu2:${m.id}"><span>${m.icon}</span>${m.name}${badge[m.id] ? `<em>${badge[m.id]}</em>` : ''}</button>`).join(''))
  }

  /** work in progress: what is being designed or built right now, and how it is going */
  private renderWip(s: State) {
    const live = s.projects.filter(p => p.state !== 'done').slice(0, 2)
    if (!live.length || s.pendingRace) { this.set('wip', ''); return }
    this.set('wip', live.map(p => {
      const wis = team.partsOf(s, p.id).filter(w => w.kind === 'part')
      const steps = wis.reduce((t, w) => t + stepsOf(w).length, 0), doneSteps = wis.reduce((t, w) => t + (w.state === 'done' ? stepsOf(w).length : w.step), 0)
      const phase = p.state === 'design' ? 'Designing' : p.state === 'test' ? 'Testing' : wis.every(w => w.state === 'done') ? 'Ready to fit' : 'Building'
      const prog = p.state === 'design' ? p.pts / p.need : p.state === 'test' ? 0.5 : steps ? doneSteps / steps : 0
      const q = wis.length ? Math.max(...wis.map(w => w.q)) : 0
      return `<div class="wipcard" data-a="tab:upgrades"><div class="arow"><b>${AREA[p.area].icon} ${esc(p.name)}</b><small>${phase}</small></div>${bar(prog, 1)}
        <div class="wrow">${dots(p.d, p.dMax, '💡')}${p.state === 'build' ? dots(q, wis[0]?.qMax ?? p.dMax, "🔧") : `<span class="dots muted">🔧 ${p.state === 'design' ? 'after design' : 'after testing'}</span>`}</div></div>`
    }).join(''))
  }

  private renderPalette(s: State) {
    const g = this.g
    if (g.tool.kind === 'room') {
      const nmId = nextMilestone(s)?.id
      const show = (r: typeof ROOMS[0]) => { const nd = team.roomNeed(s, r.id); return !nd || nd === nmId }
      const groups = (['Race', 'Design', 'Build', 'People', 'Public'] as const).filter(gr => ROOMS.some(r => r.group === gr && show(r)))
      this.set('palette', `<div class="pal scrollx">${groups.map(gr => `<div class="palgroup"><h5>${gr}</h5><div class="row">${ROOMS.filter(r => r.group === gr && show(r)).map(r => {
        const nd = team.roomNeed(s, r.id)
        const locked = !!nd || (!!r.tech && !s.techs.includes(r.tech))
        return `<button class="card ${g.tool.room === r.id ? 'on' : ''} ${locked ? 'locked' : ''}" data-a="room:${r.id}" ${locked ? 'disabled' : ''} title="${esc(r.blurb)}"><i style="background:${r.color}"></i><b>${r.name}</b><small>${nd ? need(nd) : locked ? '🔒 Research' : `$${r.cost}/tile`}</small></button>`
      }).join('')}</div></div>`).join('')}</div>${g.tool.room ? `<div class="palnote">${esc(ROOM[g.tool.room].blurb)}</div>` : ''}`)
    } else if (g.tool.kind === 'item' || g.tool.kind === 'move') {
      const built = new Set(Object.values(s.rooms).map(r => r.type))
      const cats: [string, string][] = [...ROOMS.filter(r => built.has(r.id) && ITEMS.some(i => Array.isArray(i.rooms) && i.rooms.includes(r.id))).map(r => [r.id, r.name] as [string, string]), ['any', 'Anywhere'], ['outdoor', 'Outdoors']]
      if (!cats.some(c => c[0] === g.itemCat)) g.itemCat = cats[0][0]
      const nmId = nextMilestone(s)?.id
      const list = ITEMS.filter(i => i.rooms === g.itemCat || (Array.isArray(i.rooms) && i.rooms.includes(g.itemCat as RoomTypeId))).filter(i => { const nd = team.itemNeed(s, i.id); return !nd || nd === nmId })
      const cur = g.tool.item ? ITEM[g.tool.item] : null
      this.set('palette', `<div class="cats scrollx">${cats.map(([id, n]) => `<button class="cat ${g.itemCat === id ? 'on' : ''}" data-a="cat:${id}">${n}</button>`).join('')}</div>
        <div class="pal scrollx"><div class="row">${list.map(i => {
          const nd = team.itemNeed(s, i.id)
          const locked = !!nd || (!!i.tech && !s.techs.includes(i.tech))
          return `<button class="card ${g.tool.item === i.id ? 'on' : ''} ${locked ? 'locked' : ''}" data-a="item:${i.id}" ${locked ? 'disabled' : ''} title="${esc(i.blurb)}"><b>${i.name}</b><small>${nd ? need(nd) : locked ? '🔒 Research' : `${fmtMoney(i.cost)} · ${i.w}×${i.d}`}</small></button>`
        }).join('')}</div></div>${cur ? `<div class="palnote"><b>${cur.name}</b> — ${esc(cur.blurb)}${cur.noise ? ` <span class="tag">🔊 ${cur.noise} dB</span>` : ''}${cur.dust ? ' <span class="tag">🌫️ dusty</span>' : ''}${cur.upkeep ? ` <span class="tag">${fmtMoney(cur.upkeep)}/day</span>` : ''}</div>` : ''}`)
    } else this.set('palette', '')
  }

  /* ---------------- right-hand panel ---------------- */
  private renderPanel(s: State) {
    const g = this.g
    let html = ''
    if (g.tab === 'sel') html = this.pSel(s)
    else if (g.tab === 'upgrades') html = this.pUpgrades(s)
    else if (g.tab === 'cars') html = this.pCars(s)
    else if (g.tab === 'staff') html = this.pStaff(s)
    else if (g.tab === 'engineers' || g.tab === 'mechanics' || g.tab === 'drivers') html = this.pTalent(s, g.tab)
    else if (g.tab === 'premises') html = this.pPremises(s)
    else if (g.tab === 'sponsors') html = this.pSponsors(s)
    else if (g.tab === 'tech') html = this.pTech(s)
    else if (g.tab === 'stores') html = this.pStores(s)
    else if (g.tab === 'season') html = this.pSeason(s)
    else if (g.tab === 'goals') html = this.pGoals(s)
    else if (g.tab === 'money') html = this.pMoney(s)
    else if (g.tab === 'log') html = this.pLog(s)
    else if (g.tab === 'alerts') html = this.pAlerts(s)
    this.el('panel').classList.toggle('open', !!html)
    const m = menus(s).find(x => x.pages.some(pg => pg[0] === g.tab)) ?? (g.tab === 'sel' || g.tab === 'alerts' || g.tab === 'premises' ? undefined : menuOf(g.tab))
    const pages = m && m.pages.length > 1 ? `<div class="pages scrollx">${m.pages.map(([id, n]) => `<button class="cat ${g.tab === id ? 'on' : ''}" data-a="page:${id}">${id === 'cars' && team.tier(s).kart ? 'Garage' : n}</button>`).join('')}</div>` : ''
    this.set('panel', html ? `<div class="phead">${m ? `<h3>${m.icon} ${m.name}</h3>` : html.split('<!--body-->')[0]}${btn('tab:', '✕', 'icon')}</div>${pages}<div class="scroll">${html.split('<!--body-->')[1] ?? ''}</div>` : '')
  }

  private pAlerts(s: State) {
    return `<h3>Needs attention</h3><!--body-->${s.alerts.map(a => `<div class="box ${a.sev === 2 ? 'bad' : 'warn'}">${esc(a.text)}</div>`).join('') || '<p class="muted">All quiet.</p>'}`
  }

  private pGoals(s: State) {
    const sc = team.scen(s)
    if (team.sandbox(s)) {
      const nm = nextMilestone(s)
      return `<h3>Overview</h3><!--body-->
        <div class="box teamcard"><i class="badge big" style="background:${duo(s.color, s.color2)}">${s.logo}</i><div><b>${esc(s.teamName)}</b><small class="muted">${team.tier(s).name} · season ${s.season} · ${s.wins} win${s.wins === 1 ? '' : 's'} · ${s.podiums} podium${s.podiums === 1 ? '' : 's'}</small></div></div>
        ${livery(s, true)}
        <h4>Your road so far</h4>
        ${MILESTONES.filter(m => m.id !== 'start').map(m => { const got = s.unlocks.includes(m.id), nx = m === nm; return `<div class="box mile ${got ? 'done' : nx ? 'on' : 'dim'}"><div class="arow"><b>${got ? '✓' : nx ? '▶' : '🔒'} ${m.how}</b></div><small>${got || nx ? `Unlocks: ${m.gives}` : 'Keeps its secrets for now'}</small></div>` }).join('')}
        <h4>The ladder</h4>${TIERS.map(t => `<div class="line ${t.id === s.tier ? '' : 'muted'}"><span>${t.id < s.tier ? '✓' : t.id === s.tier ? '▶' : '·'} ${t.name}</span><span>${t.id === s.tier ? 'you are here' : t.id > s.tier ? fmtMoney(t.entry) + ' a car' : ''}</span></div>`).join('')}
        <p class="muted">Finish a season in the top three, then pay the entry fee to move up.</p>`
    }
    return `<h3>${sc.icon} ${sc.name}</h3><!--body--><p>${esc(sc.brief)}</p>
      ${sc.goals.map(gl => { const p = team.goalProgress(s, gl); const got = s.medals.includes(gl.medal); return `<div class="box goal ${got ? 'done' : ''}"><div class="medal ${gl.medal}">${got ? '✓' : ''}</div><div><b>${gl.title}</b><div>${gl.text}</div><small>${got ? 'Achieved' : p.label}</small></div></div>` }).join('')}`
  }

  private pPremises(s: State) {
    const sc = team.scen(s), nl = team.nextLand(s), cur = sc.lands?.[s.land]
    if (!cur) return ''
    return `<h3>🏠 Land</h3><!--body-->
      <div class="box on"><div class="arow"><b>${cur.name}</b><span class="muted">${cur.w}×${cur.d} tiles</span></div><small class="muted">${esc(cur.blurb)}</small></div>
      ${nl ? `<h4>Move up</h4><div class="box"><div class="arow"><b>${nl.name}</b><span>${fmtMoney(nl.cost)}</span></div><small class="muted">${nl.w}×${nl.d} tiles. ${esc(nl.blurb)}</small>
      <div class="tools">${btn('buyland', s.tier < nl.tier ? `Needs ${TIERS[nl.tier - 1].name}` : 'Move in', 'small on', s.tier < nl.tier || s.money < nl.cost)}</div></div>` : '<p class="muted">The biggest site there is.</p>'}
      <p class="muted">Everything you have built stays where it is. The fence simply moves out.</p>`
  }

  private pUpgrades(s: State) {
    const cap = team.capLeft(s), kart = !!team.tier(s).kart, veh = kart ? 'Kart' : 'Car'
    const built = s.cars.some(c => c.built), bud = this.g.budget
    const first = s.projects.some(p => p.first)
    const budRow = `<div class="box"><div class="arow"><b>Budget</b><span class="muted">${BUDGETS[bud].blurb}</span></div><div class="row3">${BUDGETS.map((b, i) => btn(`budget:${i}`, `${b.name}${this.g.info ? `<small>${b.bonus ? (b.bonus > 0 ? '+' : '') + Math.round(b.bonus * 100) + '% points' : 'normal'}</small>` : ''}`, 'stack ' + (bud === i ? 'on' : ''))).join('')}</div></div>`
    const info = this.g.info
    const ib = btn('info', 'ⓘ', 'small ibtn ' + (info ? 'on' : ''), false, 'Show the details')
    const spec = this.specBox(s, kart, ib)
    const why = !info ? '' : `<div class="box"><b>What decides the points</b><div class="line"><span>👷 The engineer and the mechanic</span><span>stars</span></div><div class="line"><span>🛠️ Their desk and tools</span><span>equipment</span></div><div class="line"><span>🏠 The room they work in</span><span>room quality</span></div><div class="line"><span>💰 The budget you set</span><span>${BUDGETS[bud].name}</span></div><div class="line"><span>🤝 Sponsors</span><span>${team.buff(s, 'design') + team.buff(s, 'quality') ? 'helping' : 'none yet'}</span></div><div class="line"><span>🎲 And a bit of luck</span><span></span></div></div>`
    if (team.sandbox(s) && !built && !first) return `<h3>Develop</h3><!--body-->
      ${spec}
      <div class="box on"><b>🏎️ Build it</b><small class="muted">How much do you want to spend?</small>
      <div class="row3">${BUDGETS.map((b, i) => btn(`kart:${i}`, `${b.name}<small>${fmtMoney(team.KART_COST[i])}</small>${info ? `<small>${b.bonus ? (b.bonus > 0 ? '+' : '') + Math.round(b.bonus * 100) + '% points' : 'normal'}</small>` : ''}`, 'stack ' + (i === 1 ? 'on' : ''), s.money < team.KART_COST[i])).join('')}</div></div>${why}`
    const areaRows = AREAS.map(a => {
      const open = team.areaOpen(s, a.id)
      return `<div class="box area"><div class="arow"><b>${a.icon} ${a.name}</b>${info ? `<span class="muted">${s.cars.map((_, c) => `${veh} ${c + 1}: ${team.carLevel(s, c, a.id)}`).join(' · ')} ms</span>` : ''}</div>
        ${open ? `<div class="row3">${SIZES.map(z => team.sizeOpen(s, z.id) ? btn(`proj:${a.id}:${z.id}`, `${z.name}<small>${fmtMoney(team.projectCost(s, z.id, bud))}${info ? ` · up to ${z.gain} ms` : ''}</small>${info ? `<small>${z.bub}💡 ${z.bub}🔧</small>` : ''}`, 'stack', !built || s.money < team.projectCost(s, z.id, bud)) : btn('', `${z.name}<small>🔒 ${z.id === 'M' ? 'First race' : 'First podium'}</small>`, 'stack', true)).join('')}</div>` : `<small class="muted">🔒 Needs the ${a.id === 'power' ? 'Powertrain Programme' : 'Systems Department'} in Research</small>`}</div>`
    }).join('')
    const projs = s.projects.filter(p => p.state !== 'done').map(p => {
      const a = AREA[p.area], wis = team.partsOf(s, p.id)
      let body = ''
      if (p.state === 'design') body = `${bar(p.pts, p.need)}<small>Designing · ${p.skipTest ? 'will skip testing' : team.canTest(s, p.area) ? `then a ${team.testName(s, p.area).toLowerCase()} test` : `no ${team.testName(s, p.area).toLowerCase()}: no second chance for missed points`}</small>`
      else if (p.state === 'test') { const wi = wis[0]; body = `<small>Testing: ${wi ? `${stepsOf(wi)[wi.step]?.label ?? ''} (${wi.state === 'working' ? 'in progress' : 'waiting'})` : ''}</small>` }
      else body = wis.map(w => `<div class="wi"><span>${w.state === 'done' ? (w.car >= 0 ? `→ ${veh} ${w.car + 1}` : 'Ready') : 'Part'}</span><span class="steps">${stepsOf(w).map((st, i) => `<i class="${i < w.step ? 'd' : i === w.step && w.state !== 'done' ? (w.state === 'working' || w.state === 'auto' ? 'a' : 'w') : w.state === 'done' ? 'd' : ''}" title="${st.label}"></i>`).join('')}</span><small>${dots(w.q, w.qMax, '🔧')} ${w.state === 'done' ? `<b class="good">+${team.partGain(p, w.q, w.qMax)} ms</b>` : ''}</small></div>
        ${w.state === 'done' && w.car < 0 ? `<div class="tools"><span class="muted">Drag its icon onto a ${veh.toLowerCase()}, or:</span>${team.carsWanting(s, p.id).map(c => btn(`assign:${w.id}:${c}`, `Fit to ${veh} ${c + 1}`, 'small on')).join('')}</div>` : ''}`).join('')
      return `<div class="box proj ${p.launch ? 'on' : ''}"><div class="arow"><b>${a.icon} ${esc(p.name)}</b><span>${p.budget !== undefined && p.budget !== 1 ? `<span class="tag">${BUDGETS[p.budget].name}</span> ` : ''}up to ${p.nominal} ms</span></div>
        <div class="wrow">${dots(p.d, p.dMax, '💡')}<small class="muted">${p.dRolled < p.dMax ? `${p.dMax - p.dRolled} still to come` : 'design points'}</small></div>${body}
        <div class="tools">${p.state === 'design' && !p.first ? btn(`skiptest:${p.id}`, p.skipTest ? 'Test it' : 'Skip test', 'small') : p.state === 'test' ? btn(`skiptest:${p.id}`, 'Skip test', 'small') : ''}
        ${p.state === 'build' && !p.first && team.unstarted(s, p.id).length ? btn(`supplier:${p.id}`, `Buy from a supplier ${fmtMoney(team.supplierCost(s) * team.unstarted(s, p.id).length)}`, 'small', false, 'Delivered at once, but only middling quality') : ''}
        ${p.state === 'design' && !p.first ? btn(`projup:${p.id}`, '↑', 'small', false, 'Design this first') : ''}${p.first ? '' : btn(`cancel:${p.id}`, 'Cancel', 'small danger')}</div></div>`
    }).join('')
    const done = s.projects.filter(p => p.state === 'done' && !p.first)
    return `<h3>Develop</h3><!--body-->
      ${team.specOpen(s) ? spec : ''}
      ${cap !== null ? `<div class="box ${cap < 50000 ? 'warn' : ''}">Budget cap left this season: <b>${fmtMoney(cap)}</b></div>` : ''}
      <h4>In progress</h4>${projs || '<p class="muted">Nothing in the works. Start one below.</p>'}
      <h4>Start an upgrade ${ib}</h4>${built ? budRow : '<p class="muted">Build your first kart before improving it.</p>'}${areaRows}
      ${team.specOpen(s) ? '' : spec}
      ${why}
      ${done.length ? `<h4>On the ${veh.toLowerCase()}s</h4>${done.map(p => `<div class="line"><span>${AREA[p.area].icon} ${esc(p.name)}</span><span>${dots(p.d, p.dMax, '💡')} +${p.gain} ms</span></div>`).join('')}` : ''}`
  }

  /** the big choices for a new car: one row per part of it */
  private specBox(s: State, kart: boolean, ib: string) {
    const open = team.specOpen(s), info = this.g.info
    const rows = SPEC_SLOTS.map(sl => {
      const cur = team.specOpt(s, sl.id)
      const opts = !open ? `<b>${cur.name}</b>` : sl.opts.map(o => {
        const ok = team.optOpen(s, o)
        return btn(`spec:${sl.id}:${o.id}`, `${ok ? '' : '🔒 '}${o.name}`, 'small ' + (cur.id === o.id ? 'on' : ''), !ok, ok ? o.blurb : 'Unlocks as the team grows: see Team → Overview')
      }).join('')
      return `<div class="spec"><span>${sl.icon} ${kart ? sl.kartName : sl.name}</span><div class="tools">${opts}</div>${info && cur.id !== 'basic' ? `<small class="muted">${cur.blurb}</small>` : ''}</div>`
    }).join('')
    return `<div class="box ${open ? 'on' : ''}"><div class="arow"><b>${open ? `Design the new ${kart ? 'kart' : 'car'}` : 'The spec'}</b>${open ? ib : '<span class="muted">fixed until next winter</span>'}</div>
      ${rows}<small class="muted">${this.specLine(s)}</small></div>`
  }
  /** what the circuit asks of the race plan; the race engineer spells it out once you have one */
  private planHint(s: State, tr: TrackDef) {
    const pass = tr.overtaking >= 0.6 ? 'easy to pass, hard on tyres' : tr.overtaking <= 0.35 ? 'hard to pass, easy on tyres' : 'some passing'
    const advice = team.hasFeat(s, 'raceeng') ? ` Race engineer: ${bestStops(tr, 1 + team.specSum(s, 'tyres')) === 2 ? 'two stops' : 'one stop'}${team.carReliability(s, 0) >= 0.9 ? ', the car can take a push' : ', don\'t push this car'}.` : ''
    return `${esc(tr.place)}: ${pass}.${advice}`
  }
  /** one line: what the spec is good and bad at */
  private specLine(s: State) {
    const kinds = ['power', 'downforce', 'street', 'balanced'] as const
    const fit = kinds.map(k => [k, team.specFit(s, k)] as const)
    const best = fit.filter(f => f[1] >= 25).sort((a, b) => b[1] - a[1]).map(f => KIND_NAME[f[0]])
    const weak = fit.filter(f => f[1] <= -15).map(f => KIND_NAME[f[0]])
    const rel = team.specSum(s, 'rel'), crash = team.specSum(s, 'crash'), adj = team.specSum(s, 'adjust')
    const bits = [best.length ? `Strong on ${best.join(', ')}` : '', weak.length ? `weak on ${weak.join(', ')}` : '', rel > 0.01 ? 'reliable' : rel < -0.01 ? 'fragile' : '', crash < 0 ? 'easy to drive' : crash > 0 ? 'edgy' : '', adj > 0 ? 'adjustable' : ''].filter(Boolean)
    return bits.length ? bits.join(' · ') : 'Basic all round'
  }

  private pCars(s: State) {
    const tr = team.nextTrack(s), t = team.tier(s), veh = t.kart ? 'Kart' : 'Car'
    const ready = Object.values(s.wis).filter(w => w.kind === 'part' && w.state === 'done' && w.car < 0)
    const cars = s.cars.map((car, c) => {
      const d = team.driverOf(s, c), dv = d?.drv
      if (!car.built) return `<div class="box"><div class="arow"><b>${veh} ${c + 1}</b><span class="warn">Not built yet</span></div><small class="muted">Design it, build it, then drag it onto a stand.</small></div>`
      const rel = team.carReliability(s, c)
      return `<div class="box"><div class="arow"><b>${veh} ${c + 1} · ${d ? esc(d.name) : '<span class="bad">no driver</span>'}</b><span>${car.home ? (bayOf(s, c) ? 'In its bay' : '<span class="bad">No bay!</span>') : 'At the circuit'}</span></div>
        ${AREAS.filter(a => team.areaOpen(s, a.id) || a.id === 'aero' || a.id === 'chassis').map(a => `<div class="line"><span>${a.icon} ${a.name}</span><span>${team.carLevel(s, c, a.id)} ms</span></div>`).join('')}
        <div class="line"><span>Reliability</span><span class="${rel < 0.85 ? 'bad' : ''}">${Math.round(rel * 100)}%</span></div>
        <div class="line"><span>Service</span><span>${car.serviced && car.damage <= 0 ? '<span class="good">Ready</span>' : car.damage > 0 ? `<span class="bad">Damaged: ${car.damage} h repair, about ${fmtMoney(car.damage * 1500 * t.money)}</span>` : '<span class="warn">Needs its service</span>'}</span></div>
        ${dv ? `<div class="line"><span>Driver pace</span><span>${Math.round(dv.skill)} ms</span></div><div class="line"><span>Mistakes</span><span class="${dv.crash > 0.08 ? 'warn' : ''}">${dv.crash <= 0.06 ? 'Rare' : dv.crash <= 0.08 ? 'Some' : 'Often'}</span></div><div class="line"><span>Knows the circuit</span><span>${bar(dv.prep, 100)}</span></div><div class="line"><span>Fitness</span><span>${bar(dv.fitness, 100)}</span></div>` : ''}
        ${car.lost.map((l, i) => `<div class="line warn"><span>Lost in crash: ${AREA[l.area].name} part</span>${btn(`rebuild:${c}:${i}`, 'Rebuild', 'small')}</div>`).join('')}
        <div class="tools"><span class="muted">Race plan:</span>${btn(`stops:${c}`, (s.strategy.stops[c] ?? 1) === 1 ? 'One stop' : 'Two stops', 'small')}${btn(`push:${c}`, s.strategy.push[c] ? 'Engine: push' : 'Engine: normal', 'small ' + (s.strategy.push[c] ? 'on' : ''), false, 'Push: quicker, but a fragile car breaks and a wild driver crashes')}</div>
        ${tr && c === 0 ? `<small class="muted">${this.planHint(s, tr)}</small>` : ''}</div>`
    }).join('')
    const second = team.sandbox(s) && s.cars.length < 2 ? (team.hasFeat(s, 'car2')
      ? `<div class="box on"><div class="arow"><b>A second ${veh.toLowerCase()}</b><span>${fmtMoney(team.carFee(s))}</span></div><small class="muted">Registration and a bought-in chassis. Two ${veh.toLowerCase()}s score twice. It needs its own stand and a driver.</small><div class="tools">${btn('buycar', 'Register it', 'small on', s.money < team.carFee(s))}</div></div>`
      : `<div class="box dim"><b>🔒 A second ${veh.toLowerCase()}</b><small class="muted">Unlocks with your first podium.</small></div>`) : ''
    return `<h3>Garage</h3><!--body-->
      <div class="box liverybox">${livery(s)}<small class="muted">${esc(s.teamName)}${s.sponsors.length ? ' · ' + s.sponsors.map(x => esc(x.short ?? x.name)).join(' · ') : ' · no sponsors on it yet'}</small></div>
      ${ready.length ? `<h4>Parts ready to fit</h4>${ready.map(w => { const p = s.projects.find(x => x.id === w.proj); return p ? `<div class="box on"><div class="arow"><b>${AREA[w.area].icon} ${esc(p.name)}</b><span class="good">+${team.partGain(p, w.q, w.qMax)} ms</span></div><div class="tools">${team.carsWanting(s, p.id).map(c => btn(`assign:${w.id}:${c}`, `Fit to ${veh} ${c + 1}`, 'small on')).join('') || '<small class="muted">A spare</small>'}</div></div>` : '' }).join('')}` : ''}
      ${cars}${second}
      <div class="box"><div class="line"><span>Fit new parts automatically</span>${btn('autofit', s.autoFit ? 'On' : 'Off', 'small ' + (s.autoFit ? 'on' : ''))}</div><small class="muted">Off: drag each finished part onto the car you want.</small></div>
      <div class="box"><div class="line"><span>Spec</span><span><b>${this.specLine(s)}</b></span></div>
      <div class="line"><span>Setup for ${tr ? esc(tr.place) : 'next race'}</span><span>${bar(s.setup, 100)}</span></div>
      <div class="line"><span>Pit stop</span><span><b>${team.pitTime(s).toFixed(2)} s</b> (crew drill ${Math.round(s.pitSkill)}%)</span></div>
      <small class="muted">${team.hasFeat(s, 'raceeng') ? 'Setup: race engineers at telemetry desks. Pit stops: mechanics on a pit-stop rig.' : 'Race engineers and pit-stop practice unlock with your first win.'}</small></div>
      ${team.hasFeat(s, 'engine') ? '<h4>Engine supply</h4>' : ''}${(team.hasFeat(s, 'engine') ? t.engine : []).map((e, i) => `<div class="box pick ${s.engine === i ? 'on' : ''}"><div><b>${e.name}</b><small>${e.level >= 0 ? '+' : ''}${e.level} ms · ${fmtMoney(e.fee)} a race</small></div>${s.engine === i ? '<span class="good">In use</span>' : btn(`engine:${i}`, 'Switch', 'small', s.raceWeekend)}</div>`).join('')}`
  }

  private people(s: State, roles: RoleId[]) {
    roles = roles.filter(r => team.roleOpen(s, r) || team.staffOf(s, r).length)
    const mine = roles.map(rid => {
      const r = ROLE[rid], list = team.staffOf(s, rid)
      return `<div class="box"><div class="arow"><b><i class="dot" style="background:${r.shirt}"></i>${r.name}s</b><span>${list.length}</span></div><small class="muted">${r.blurb}</small>
        ${list.map(a => `<div class="line person"><span data-a="focus:${a.id}">${moodFace(a.mood)} ${esc(a.name)} ${stars(a.skill)}</span><span><small>${describe(s, a)}</small> ${btn(`fire:${a.id}`, '✕', 'small danger', false, 'Let go (two days\' pay)')}</span></div>`).join('')}</div>`
    }).join('')
    const pool = s.applicants.filter(a => roles.includes(a.role as RoleId))
    const hire = pool.map(a => `<div class="box pick"><div><b><i class="dot" style="background:${ROLE[a.role as RoleId].shirt}"></i>${ROLE[a.role as RoleId].name}</b> ${stars(a.skill)}<small>${esc(a.name)} · ${fmtMoney(a.wage)}/day · ${fmtMoney(a.wage * 3)} to sign</small></div>${btn(`hire:${a.id}`, 'Hire', 'small on', s.money < a.wage * 3)}</div>`).join('')
    return `<h4>Available to hire</h4>${hire || '<p class="muted">Nobody today. New faces turn up most mornings.</p>'}<h4>On the team</h4>${mine}`
  }

  private pTalent(s: State, page: string) {
    if (page === 'engineers') return `<h3>Engineers</h3><!--body--><p class="muted">Design engineers earn 💡 design points.${team.roleOpen(s, 'engineer') ? ' Race engineers run tests and set the car up.' : ''}</p>${this.people(s, ['designer', 'engineer'])}`
    if (page === 'mechanics') return `<h3>Mechanics</h3><!--body--><p class="muted">Mechanics build karts, fit parts, repair damage and change tyres on Sunday. Their skill earns 🔧 quality points.</p>${this.people(s, ['mechanic'])}`
    const veh = team.tier(s).kart ? 'Kart' : 'Car'
    const seats = s.cars.map((car, c) => { const d = team.driverOf(s, c); return `<div class="box"><div class="arow"><b>${veh} ${c + 1}</b><span>${d ? esc(d.name) : '<span class="warn">Seat empty</span>'}</span></div>${d?.drv ? `<small>${Math.round(d.drv.skill)} ms pace · ${fmtMoney(d.drv.fee)} a race · crash risk ${Math.round(d.drv.crash * 100)}%</small>` : ''}</div>` }).join('')
    return `<h3>Drivers</h3><!--body--><p class="muted">Pace is lap time the driver finds on their own. Paid per race.</p>${seats}
      <h4>Driver market</h4>${s.driverMarket.map(d => `<div class="box"><div class="arow"><b>${esc(d.name)}${team.isStar(s, d.drv!.skill) ? ' <span class="tag">⭐ Star</span>' : ''}</b><span>${Math.round(d.drv!.skill)} ms pace · age ${d.drv!.age}</span></div><small>${fmtMoney(d.drv!.fee)} a race · ${fmtMoney(d.drv!.fee * 2)} to sign · crash risk ${Math.round(d.drv!.crash * 100)}% · qualifying ${d.drv!.quali >= 0 ? '+' : ''}${d.drv!.quali}</small>
      <div class="tools">${s.cars.map((_, c) => btn(`driver:${d.id}:${c}`, `Sign for ${veh.toLowerCase()} ${c + 1}`, 'small on', s.money < d.drv!.fee * 2)).join('')}</div></div>`).join('')}`
  }

  private pStaff(s: State) {
    const wages = s.agents.reduce((t, a) => t + a.wage, 0)
    const early = team.tier(s).kart ? '<p class="muted">A kart team needs few of these. Technicians and machinists matter once you build racing cars.</p>' : ''
    return `<h3>Employees</h3><!--body-->
      <div class="box"><div class="line"><span>Wages, everyone</span><span>${fmtMoney(wages)} a day</span></div><div class="line"><span>Hours</span><span>07:00 – ${endHour(s)}:00</span></div>
      <div class="tools">${btn('crunch', s.crunch ? 'Crunch is ON (to 22:00)' : 'Call a crunch week', 'small ' + (s.crunch ? 'on' : ''), false, 'Work to 22:00 until Saturday: +35% wages, unhappy staff')}</div></div>
      ${early}${this.people(s, ROLES.map(r => r.id).filter(r => r !== 'driver' && !TALENT.includes(r)))}`
  }

  private pSponsors(s: State) {
    const sb = team.sandbox(s)
    const deal = (d: State['sponsors'][0], offer: boolean) => {
      const k = d.slot === 'title' ? 3 : d.slot === 'partner' ? 2 : 1
      const nameAs = d.slot === 'title' ? `${d.short ?? d.name} Racing` : `${s.baseName}-${d.short ?? d.name}`
      return `<div class="box sp ${d.slot}"><div class="arow"><b><i class="dot" style="background:${d.color}"></i>${esc(d.name)}</b><span class="tag">${sb ? team.LEVEL[d.slot] : d.slot}</span></div>
      <div class="line"><span>${fmtMoney(d.perRace)} a race · ${d.races} races</span><span>${offer ? `+${fmtMoney(d.bonus)} on signing` : ''}</span></div>
      ${d.yearly ? `<div class="line"><span>Season budget</span><span class="good">${fmtMoney(d.yearly)} a year</span></div>` : ''}
      ${d.buff ? `<div class="line"><span>${'★'.repeat(k)} ${BUFF[d.buff].name}</span><span class="muted">${BUFF[d.buff].text}</span></div>` : ''}
      ${sb && d.slot !== 'supplier' && offer ? `<small class="warn">${d.slot === 'title' ? `You race as “${esc(nameAs)}” in their colours. Missed targets cost you money.` : `You race as “${esc(nameAs)}”.`}</small>` : ''}
      <small>${team.wantText(d.want)}</small>${offer ? `<div class="tools">${btn(`sign:${d.id}`, 'Sign', 'small on', !team.slotFree(s, d.slot))}${team.slotFree(s, d.slot) ? '' : `<small class="muted">${sb ? (d.slot === 'supplier' ? 'no space on the car' : 'one owner or partner at a time') : 'slot full'}</small>`}</div>`
        : `<div class="line"><span>Happy</span><span>${bar(d.happy, 100, d.happy < 35 ? 'red' : '')}</span></div><div class="tools">${btn(`unsign:${d.id}`, team.exitFee(d) && sb ? `End the deal (${fmtMoney(team.exitFee(d))})` : 'End the deal', 'small danger')}</div>`}</div>` }
    const levels = sb ? `<div class="box"><b>Three kinds of deal</b>
      <div class="line"><span>Sponsor · ${s.sponsors.filter(x => x.slot === 'supplier').length} of ${team.regularSlots(s)}</span><span class="muted">logo, money, no pressure</span></div>
      <div class="line"><span>${team.hasFeat(s, 'partner') ? '' : '🔒 '}Name partner</span><span class="muted">${team.hasFeat(s, 'partner') ? 'shares your name, more of both' : 'first podium'}</span></div>
      <div class="line"><span>${team.hasFeat(s, 'owner') ? '' : '🔒 '}Team owner</span><span class="muted">${team.hasFeat(s, 'owner') ? 'their name, their colours, their rules' : 'reach the National series'}</span></div></div>` : '<p class="muted">One title sponsor, two partners, two suppliers. They pay after every race.</p>'
    return `<h3>Sponsors</h3><!--body-->
      ${levels}
      <h4>Signed</h4>${s.sponsors.map(d => deal(d, false)).join('') || '<p class="muted">Nobody yet.</p>'}
      <h4>Offers</h4>${s.offers.map(d => deal(d, true)).join('') || '<p class="muted">No offers this week.</p>'}
      ${team.hasFeat(s, 'marketer') ? `<div class="box"><div class="line"><span>Next lead from your commercial team</span><span>${bar(s.leads, 100)}</span></div><small class="muted">Commercial managers at commercial desks find better deals. Fans and results raise every offer.</small>
      <div class="line"><span>Hospitality</span><span>${team.loungeScore(s) > 0 ? stars(team.loungeScore(s)) : 'No lounge'}</span></div></div>` : '<p class="muted">New offers arrive most weeks. Fans and results make them bigger.</p>'}`
  }

  private pTech(s: State) {
    return `<h3>Technology</h3><!--body-->
      ${s.techGoing ? `<div class="box on"><b>${TECHS.find(t => t.id === s.techGoing!.id)!.name}</b><small>Ready in ${s.techGoing.left} day${s.techGoing.left > 1 ? 's' : ''}</small></div>` : ''}
      ${TECHS.filter(t => !s.techs.includes(t.id) && s.techGoing?.id !== t.id).map(t => { const locked = t.req?.some(r => !s.techs.includes(r)); return `<div class="box pick ${locked ? 'dim' : ''}"><div><b>${t.name}</b><small>${esc(t.blurb)}</small><small>${fmtMoney(team.techCost(s, t.id))} · ${t.days} days${locked ? ' · needs ' + t.req!.map(r => TECHS.find(x => x.id === r)!.name).join(', ') : ''}</small></div>${btn(`tech:${t.id}`, 'Buy', 'small', !!locked || !!s.techGoing || s.money < team.techCost(s, t.id))}</div>` }).join('')}
      <h4>Owned</h4><p class="muted">${s.techs.map(id => TECHS.find(t => t.id === id)!.name).join(' · ') || 'Nothing yet.'}</p>`
  }

  private pStores(s: State) {
    const cap = team.matCap(s), tot = s.mats.carbon + s.mats.metal + s.mats.elec
    return `<h3>Stores</h3><!--body-->
      <div class="box"><div class="line"><span>Racking</span><span>${tot} / ${cap} units</span></div>${bar(tot, Math.max(1, cap), tot >= cap ? 'red' : '')}${cap ? '' : '<small class="bad">No materials rack: nothing can be stored.</small>'}</div>
      ${MATS.map(m => `<div class="box"><div class="arow"><b><i class="dot" style="background:${m.color}"></i>${m.name}</b><span>${s.mats[m.id]} in stock${s.matOrder[m.id] ? ` · ${s.matOrder[m.id]} arriving 06:00` : ''}</span></div>
        <div class="tools"><span class="muted">Keep in stock:</span>${btn(`mat:${m.id}:-2`, '−', 'small')}<b>${s.matTarget[m.id]}</b>${btn(`mat:${m.id}:2`, '+', 'small')}<small class="muted">${fmtMoney(m.price)} each</small></div></div>`).join('')}
      <p class="muted">Stock is topped up automatically each evening and delivered in the morning. Workers walk to a rack for every job, so keep stores near the workshops.</p>`
  }

  private pSeason(s: State) {
    const tr = team.nextTrack(s), st = team.standings(s)
    const wtxt = tr ? (['aero', 'chassis', 'power'] as const).map(k => `${AREA[k].icon} ${Math.round(tr.weights[k] * 100)}%`).join(' · ') : ''
    return `<h3>${team.tier(s).name}</h3><!--body-->${team.scen(s).promotion && s.tier < TIERS.length ? `<p class="muted">Finish the season in the top three and you may buy a place in the ${TIERS[s.tier].name} (${fmtMoney(TIERS[s.tier].entry)} a car).</p>` : ''}
      ${s.entered ? '' : `<div class="box on"><div class="arow"><b>Enter the ${team.tier(s).name}</b><span>${fmtMoney(team.tier(s).entry)}</span></div><small class="muted">${s.calendar.length} races, one every Sunday. Enter by Thursday to race this week. You need a built kart and a driver.</small><div class="tools">${btn('enter', 'Enter the series', 'small on', !s.cars.some(c => c.built && c.driver) || s.money < team.tier(s).entry)}</div></div>`}
      ${!s.entered ? '' : tr ? `<div class="box on"><div class="arow"><b>Round ${s.round + 1}: ${esc(tr.name)}</b><span class="tag">${tr.kind}</span></div><small>What matters here: ${wtxt}</small><small>${s.raceWeekend ? 'The cars are at the circuit. Race on Sunday 14:00.' : `Transporter leaves Friday 18:00. Race in ${team.daysToRace(s)} days.`}</small></div>` : '<div class="box">Season over. The winter break lasts until Monday.</div>'}
      ${s.lastRace ? `<div class="box"><b>Last race: ${esc(trackById(s.lastRace.trackId).place)}</b><small>${s.lastRace.text} · cars finished ${s.lastRace.pos.map(p => p ? 'P' + p : 'DNF').join(' and ')}</small></div>` : ''}
      <h4>Championship</h4><table class="tbl">${st.map((r, i) => `<tr class="${r.player ? 'me' : ''}"><td>${i + 1}</td><td><i class="dot" style="background:${r.color}"></i>${esc(r.name)}</td><td>${r.points}</td></tr>`).join('')}</table>
      <h4>Calendar</h4>${s.calendar.map((id, i) => { const t = trackById(id); return `<div class="line ${i < s.round ? 'muted' : ''}"><span>${i + 1}. ${esc(t.place)}</span><span>${i < s.round ? 'done' : t.kind}</span></div>` }).join('')}`
  }

  private pMoney(s: State) {
    const rows = (f: State['fin']) => {
      const inc: [string, number][] = [['Prize money', f.prize], ['Sponsors', f.sponsor], ['Tours', f.tours], ['Store & bar', f.merch], ['Other', 0]]
      const out: [string, number][] = [['Wages', f.wages], ['Development', f.dev], ['Materials', f.materials], ['Race costs', f.race], ['Building', f.build], ['Running costs', f.upkeep], ['Fines', f.fines], ['Other', f.other]]
      const ti = inc.reduce((t, r) => t + r[1], 0), to = out.reduce((t, r) => t + r[1], 0)
      return inc.filter(r => r[1]).map(r => `<div class="line"><span>${r[0]}</span><span class="good">${fmtMoney(r[1])}</span></div>`).join('') + out.filter(r => r[1]).map(r => `<div class="line"><span>${r[0]}</span><span class="bad">−${fmtMoney(r[1])}</span></div>`).join('') + `<div class="line total"><span>Net</span><span class="${ti - to >= 0 ? 'good' : 'bad'}">${fmtMoney(ti - to)}</span></div>`
    }
    const h = s.hist
    let spark = ''
    if (h.length > 2) { const mn = Math.min(...h.map(x => x.money)), mx = Math.max(...h.map(x => x.money)); spark = `<svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none"><polyline points="${h.map((x, i) => `${(i / (h.length - 1) * 100).toFixed(1)},${(28 - (x.money - mn) / Math.max(1, mx - mn) * 26).toFixed(1)}`).join(' ')}"/></svg>` }
    const step = Math.round(50000 * team.tier(s).money)
    return `<h3>Money</h3><!--body-->
      <div class="box"><div class="arow"><b>${fmtMoney(s.money)}</b><span>${s.debt ? 'debt ' + fmtMoney(s.debt) : 'no debt'}</span></div>${spark}
      <div class="tools">${btn(`loan:${step}`, `Borrow ${fmtMoney(step)}`, 'small')}${btn(`loan:-${step}`, `Repay ${fmtMoney(step)}`, 'small', !s.debt || s.money < 1)}</div><small class="muted">Interest: 0.4% a week.</small></div>
      <h4>This week</h4><div class="box">${rows(s.finWeek)}</div><h4>Last week</h4><div class="box">${rows(s.finLast)}</div><h4>This season</h4><div class="box">${rows(s.finSeason)}</div>`
  }

  private pLog(s: State) {
    return `<h3>News</h3><!--body-->${s.log.map(l => `<div class="line news ${l.tone}"><small>Day ${l.day + 1}</small><span>${esc(l.text)}</span></div>`).join('')}`
  }

  private pSel(s: State) {
    const g = this.g
    const it = s.items[g.stage.selItem], room = s.rooms[g.stage.selRoom], a = s.agents.find(x => x.id === g.stage.selAgent)
    if (a) {
      const role = a.kind === 'visitor' ? null : ROLE[a.role as RoleId]
      return `<h3>${esc(a.name)}</h3><!--body--><div class="box">${role ? `<div class="line"><span>${role.name}</span><span>${stars(a.skill)}</span></div><div class="line"><span>Doing</span><span>${describe(s, a)}</span></div><div class="line"><span>Mood ${moodFace(a.mood)}</span><span>${bar(a.mood, 100, a.mood < 30 ? 'red' : '')}</span></div><div class="line"><span>Energy</span><span>${bar(a.energy, 100)}</span></div><div class="line"><span>Wage</span><span>${fmtMoney(a.wage)}/day</span></div>` : `<div class="line"><span>Visitor</span><span>enjoying it: ${Math.round(a.sat ?? 0)}</span></div>`}</div>${role && a.role !== 'driver' ? `<div class="tools">${btn(`fire:${a.id}`, 'Let go', 'small danger')}</div>` : ''}`
    }
    if (it) {
      const d = ITEM[it.def]
      const wis = it.holder.map(id => s.wis[id]).filter(Boolean)
      const user = s.agents.find(x => x.id === it.user)
      return `<h3>${d.name}</h3><!--body--><p>${esc(d.blurb)}</p><div class="box">
        ${d.station ? `<div class="line"><span>In use by</span><span>${user ? esc(user.name) : 'nobody'}</span></div>` : ''}
        ${wis.map(w => `<div class="line"><span>Holding</span><span>${esc(s.projects.find(p => p.id === w.proj)?.name ?? 'part')} (${w.state === 'auto' ? Math.ceil(w.tLeft / 60) + ' h left' : w.state})</span></div>`).join('')}
        ${d.station === 'bay' ? `<div class="line"><span>Home of</span><span>${it.car >= 0 ? 'Car ' + (it.car + 1) : 'no car (you only have two)'}</span></div>` : ''}
        ${d.noise ? `<div class="line"><span>Noise when running</span><span>${d.noise} dB</span></div>` : ''}${d.upkeep ? `<div class="line"><span>Running cost</span><span>${fmtMoney(d.upkeep)}/day</span></div>` : ''}
        ${['recdesk', 'till', 'bar'].includes(d.station ?? '') ? `<div class="line"><span>Staffed</span><span>${staffed(s, it) ? 'yes' : '<span class="warn">no host here</span>'}</span></div>` : ''}</div>
        <div class="tools">${btn(`move:${it.id}`, 'Move', 'small')}${btn(`sell:${it.id}`, `Sell (${fmtMoney(sellValue(s, it))})`, 'small danger')}</div>`
    }
    if (room) {
      const rt = ROOM[room.type]
      const f = focus(s, room.id)
      return `<h3><i class="dot" style="background:${rt.color}"></i>${rt.name}</h3><!--body--><p>${esc(rt.blurb)}</p><div class="box">
        <div class="line"><span>Size</span><span>${room.tiles} tiles</span></div>
        <div class="line"><span>🔊 Noise</span><span class="${rt.quiet && room.noise > 58 ? 'bad' : ''}">${Math.round(room.noise)} dB${rt.quiet ? (room.noise > 58 ? ' · too loud' : ' · fine') : ''}</span></div>
        <div class="line"><span>🌫️ Dust</span><span class="${rt.clean !== undefined && room.dust > rt.clean ? 'bad' : ''}">${Math.round(room.dust)}${rt.clean !== undefined ? ` (must stay under ${rt.clean})` : ''}</span></div>
        <div class="line"><span>Comfort</span><span>${bar(room.comfort, 100)}</span></div>
        <div class="line"><span>Room quality</span><span>${stars(1 + roomQuality(s, room.id) * 4)}</span></div>
        <div class="line"><span>Work speed here</span><span class="${f < 0.8 ? 'bad' : f > 1 ? 'good' : ''}">${Math.round(f * 100)}%</span></div>
        <div class="line"><span>Cleanliness</span><span>${bar(100 - room.dirt, 100, room.dirt > 50 ? 'red' : '')}</span></div>
        ${rt.pub ? `<div class="line"><span>Things to see from here</span><span>${room.sights.toFixed(1)}</span></div>` : ''}</div>
        <h4>Walls</h4><div class="row3">${WALLS.map(w => { const locked = !!w.tech && !s.techs.includes(w.tech); const cost = Math.max(0, (w.cost - WALLS.find(x => x.id === room.wall)!.cost) * room.tiles); return btn(`wall:${room.id}:${w.id}`, `${w.name}<small>${room.wall === w.id ? 'current' : locked ? '🔒 Tech' : fmtMoney(cost)} · −${w.att} dB</small>`, 'stack ' + (room.wall === w.id ? 'on' : ''), locked || room.wall === w.id, w.blurb) }).join('')}</div>
        <div class="tools">${btn(`equip:${room.type}`, 'Add equipment', 'small')}${btn(`extend:${room.type}`, 'Extend room', 'small')}</div>
        <p class="muted">Room quality adds 💡 and 🔧 points: comfort, elbow room for each workplace, and quiet. Windows to outdoors add comfort.</p>`
    }
    return ''
  }

  private renderModal(s: State) {
    const g = this.g
    if (g.menuOpen) {
      this.set('modal', `<div class="veil"><div class="dialog"><h2>Apex Works</h2><p>${team.scen(s).icon} ${team.scen(s).name} · day ${day(s) + 1}</p>
        <div class="col">${btn('menu', 'Back to the factory', 'big')}${btn('save', 'Save now', 'big')}${btn('help', 'How to play', 'big')}${btn('quit', 'Save and quit to title', 'big')}</div></div></div>`)
    } else if (g.helpOpen) {
      this.set('modal', `<div class="veil"><div class="dialog wide"><h2>How it works</h2>
        <div class="cols"><div><h4>The season</h4><p>Each winter your designers draw a <b>new car</b>: choose its engine, aero, chassis and systems: build it and fit it before round 1, then upgrade it race by race. Finish a season in the top three and you can pay to move up a series.</p><h4>Unlocks</h4><p>You start with two rooms. First kart, first race, first points, first podium, first win: each one opens new rooms, tools and deals. See <b>Team → Overview</b>.</p><h4>The week</h4><p>Monday to Friday you develop the cars. The transporter leaves <b>Friday 18:00</b>; whatever is not on the car stays behind. Sunday is race day.</p>
        <h4>An upgrade</h4><p><b>Design</b> (designers at CAD desks) → <b>Test</b> (tunnel, rig or dyno; optional but wise) → <b>Build</b> (karts: a mechanic at a parts lathe; cars: clean room, autoclave, machines, or buy from a supplier) → <b>Fit</b> (mechanics in the race bay).</p>
        <h4>Why layout matters</h4><p><b>Noise</b> leaks through walls and pours through doors; designers, engineers and drivers work slowly in a racket. <b>Dust</b> drifts through doorways and ruins carbon parts. <b>Distance</b> is time: everything is carried by hand.</p></div>
        <div><h4>Building</h4><p>Open <b>Build</b> on the left. <b>Rooms</b>: pick a type and drag. Start the drag inside a room of the same type to extend it. <b>Remove</b> tears floor out. <b>Door</b> and <b>Window</b>: click a wall.</p>
        <h4>Points</h4><p>Every design earns 💡 <b>design points</b> and every part 🔧 <b>quality points</b>. Better people, better tools, a better room and a bigger budget land more of them. Drag a finished part onto a car to fit it.</p><h4>Controls</h4><p>Drag to move the view · wheel or pinch to zoom · <b>Q/E</b> turn · <b>R</b> rotate an item · <b>Space</b> pause · <b>1 2 3</b> speed · <b>Esc</b> drop the tool · right-click cancels.</p>
        <h4>Overlays</h4><p>The <b>Noise</b> and <b>Dust</b> buttons colour every room from green to red.</p></div></div>
        ${btn('help', 'Got it', 'big')}</div></div>`)
    } else if (s.event) {
      const ev = s.event
      this.set('modal', `<div class="veil"><div class="dialog"><h2>${esc(ev.title)}</h2><p>${esc(ev.text).replace(/\n/g, '<br>')}</p><div class="col">${ev.options.map((o, i) => btn(`event:${i}`, `${esc(o.label)}${o.note ? `<small>${esc(o.note)}</small>` : ''}`, 'big stack')).join('')}</div></div></div>`)
    } else if (s.over === 'bankrupt') {
      this.set('modal', `<div class="veil"><div class="dialog"><h2>The receivers are in</h2><p>The money ran out and stayed out. The team is wound up.</p><div class="col">${btn('quit', 'Back to title', 'big')}</div></div></div>`)
    } else if (g.briefOpen) {
      const sc = team.scen(s)
      this.set('modal', `<div class="veil"><div class="dialog"><div class="bigicon">${sc.icon}</div><h2>${sc.name}</h2><p><i>${esc(sc.intro)}</i></p><p>${esc(sc.brief)}</p>
        ${sc.goals.map(gl => `<div class="box goal"><div class="medal ${gl.medal}"></div><div><b>${gl.title}</b><div>${gl.text}</div></div></div>`).join('')}
        <div class="col">${btn('brief', 'Open the factory', 'big')}</div></div></div>`)
    } else this.set('modal', '')
  }

  private renderTitle() {
    const g = this.g
    const save = g.hasSave()
    const cols = ['#ff5a36', '#3a86ff', '#3ddc97', '#ffd23f', '#9b5de5', '#f72585', '#2ec4b6', '#e5e5e5']
    const cols2 = ['#141a22', '#ffffff', '#c0c7d1', '#ffd23f', '#ff5a36', '#3a86ff', '#3ddc97', '#9b5de5']
    this.set('title', `<div class="title"><div class="tbox">
      <div class="logo"><span>APEX</span> WORKS</div><p class="tag2">Two small rooms, one kart, and a long way up.</p>
      ${save ? `<div class="trow">${btn('continue', `Continue: ${esc(save)}`, 'big')}</div>` : ''}
      <div class="create"><h4>Create your team</h4>
        <div class="crow"><div class="preview"><i class="badge huge" style="background:${duo(g.teamColor, g.teamColor2)}">${g.teamLogo}</i><b>${esc(g.teamName.trim() || 'Apex Works')}</b></div>
        <div class="cform"><label>Team name <input data-in="name" value="${esc(g.teamName)}" maxlength="18"></label>
        <label>Logo</label><div class="logos">${LOGOS.map(l => `<button class="lg ${g.teamLogo === l ? 'on' : ''}" data-a="logo:${l}">${l}</button>`).join('')}</div>
        <label>Main colour</label><div class="swatches">${cols.map(c => `<button class="sw ${g.teamColor === c ? 'on' : ''}" style="background:${c}" data-a="color:${c}"></button>`).join('')}</div>
        <label>Second colour</label><div class="swatches">${cols2.map(c => `<button class="sw ${g.teamColor2 === c ? 'on' : ''}" style="background:${c}" data-a="color2:${c}"></button>`).join('')}</div></div></div>
        ${btn('start:career', save ? 'Start a new team' : 'Start', 'big go')}
        <p class="muted">You begin on an empty lot with enough money for a garage, an office and one kart. Everything else you earn.</p></div></div></div>`)
  }
}
