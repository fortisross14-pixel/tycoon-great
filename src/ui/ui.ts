import { AREA, AREAS, DOW, ITEM, ITEMS, MATS, ROLE, ROLES, ROOM, ROOMS, SCENARIO, SCENARIOS, SIZES, TECHS, TIERS, WALLS, fmtMoney, type RoleId, type RoomTypeId } from '../data'
import { trackById } from '../race/tracks'
import { focus } from '../sim/env'
import { sellValue } from '../sim/plan'
import { bayOf, endHour, staffed, stepsOf } from '../sim/sim'
import { day, dow, hour, type Agent, type State } from '../sim/state'
import * as team from '../sim/team'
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

export const TABS: [string, string, string][] = [
  ['goals', '🎯', 'Goals'], ['upgrades', '🛠️', 'Upgrades'], ['cars', '🏎️', 'Cars'], ['season', '🏁', 'Season'], ['staff', '👷', 'Staff'],
  ['sponsors', '🤝', 'Sponsors'], ['stores', '📦', 'Stores'], ['tech', '💡', 'Tech'], ['money', '💰', 'Money'], ['log', '📰', 'News'],
]

/** the single most useful next thing to do, or null */
export function nextHint(s: State, g: Game): string | null {
  const has = (st: string) => Object.values(s.items).some(i => ITEM[i.def].station === st)
  const role = (r: RoleId) => s.agents.some(a => a.role === r)
  const room = (t: RoomTypeId) => Object.values(s.rooms).some(r => r.type === t)
  if (!Object.keys(s.rooms).length) return 'Empty plot. Pick <b>Rooms</b> on the left and drag out a Race Bay first.'
  if (Object.values(s.items).filter(i => i.def === 'carbay').length < 2) return 'Each car needs a <b>Car Bay</b>: build a Race Bay and place two.'
  const kart = !!team.tier(s).kart, nl = team.nextLand(s)
  if (s.projects.some(p => p.launch && p.state === 'design') && !role('designer')) return 'The new car needs drawing: hire a <b>Designer</b>.'
  if (kart) {
    if (!s.projects.length && !s.cars.some(c => AREAS.some(a => c.fits[a.id].length))) return 'Open <b>Upgrades</b> and start your first chassis tweak.'
    if (!role('designer')) return 'Hire a <b>Designer</b> in Staff so designs get drawn.'
    if (!has('cad')) return 'Designers need a <b>CAD Desk</b> in a Design Office.'
    if (!room('machine')) return 'Kart parts are made in a <b>Machine Shop</b>. Drag out a small one beside the garage.'
    if (!has('cnc')) return 'Put a <b>Lathe & Welder</b> in the Machine Shop for chassis and engine parts.'
    if (!has('trim')) return 'Add a <b>Finishing Bench</b> to shape bodywork.'
    if (!has('kbench')) return 'A <b>Test Bench</b> proves a design before you build it. Untested parts are a gamble.'
    if (!role('machinist')) return 'Hire a <b>Machinist</b> to make the parts.'
    if (!role('mechanic')) return 'Hire a <b>Mechanic</b> to fit parts and repair the karts.'
    if (s.sponsors.length < 2 && s.offers.length) return 'Money is tight early on: sign a sponsor in <b>Sponsors</b>.'
    if (nl && s.tier >= nl.tier && s.money > nl.cost * 1.4) return `You can afford bigger premises: see <b>Goals</b> for the ${nl.name}.`
    if (!has('pit')) return 'A <b>Pit-Stop Rig</b> in the Race Bay lets mechanics drill stops: seconds gained on Sunday.'
    if (!has('train')) return 'A <b>Training Room</b> turns idle time into skill.'
    return null
  }
  if (nl && s.tier >= nl.tier && s.money > nl.cost * 1.4) return `You can afford bigger premises: see <b>Goals</b> for the ${nl.name}.`
  if (!s.projects.length && !s.cars.some(c => AREAS.some(a => c.fits[a.id].length))) return 'Open <b>Upgrades</b> and start your first aero upgrade.'
  if (!role('designer')) return 'Hire a <b>Designer</b> in Staff so designs get drawn.'
  if (!has('cad')) return 'Designers need a <b>CAD Desk</b> in a Design Office.'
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
  if (s.sponsors.length < 2 && s.offers.length) return 'Money is tight early on: sign a sponsor in <b>Sponsors</b>.'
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
    this.root.innerHTML = `<div id="labels"></div><div id="top"></div><div id="dock"></div><div id="hint"></div><div id="palette"></div><div id="rail"></div><div id="panel"></div><div id="toasts"></div><div id="modal"></div><div id="title"></div><div id="race"></div>`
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
    el.innerHTML = html
    const ns = el.querySelector('.scroll'); if (ns) ns.scrollTop = sc
  }
  toast(text: string, tone = 'info') { this.toasts.push({ text, tone, until: performance.now() + 6000 }); if (this.toasts.length > 4) this.toasts.shift() }

  render(_force = false) {
    const g = this.g, s = g.s
    if (!s) { this.renderTitle(); for (const id of ['top', 'dock', 'hint', 'palette', 'rail', 'panel', 'modal']) this.set(id, ''); return }
    this.set('title', '')
    // news -> toasts
    if (s.log.length && this.seenLog !== s.log.length + s.log[0].text.length) {
      const l = s.log[0]
      if (this.seenLog) this.toast(l.text, l.tone)
      this.seenLog = s.log.length + l.text.length
    }
    this.renderTop(s); this.renderDock(); this.renderRail(s); this.renderPalette(s); this.renderPanel(s); this.renderModal(s)
    const hint = g.tool.kind !== 'none' ? g.toolHelp() : nextHint(s, g)
    this.set('hint', hint ? `<div class="hint ${g.tool.kind !== 'none' ? 'tool' : ''}">${g.tool.kind !== 'none' ? '' : '💡 '}${hint}${g.tool.kind !== 'none' ? ` ${btn('tool:none', 'Done', 'small')}` : ''}</div>` : '')
    const now = performance.now()
    this.toasts = this.toasts.filter(t => t.until > now)
    this.set('toasts', this.toasts.map(t => `<div class="toast ${t.tone}">${esc(t.text)}</div>`).join(''))
  }

  private renderTop(s: State) {
    const tr = team.nextTrack(s), dtr = team.daysToRace(s)
    const raced = s.raceWeekend && s.lastRace && dow(s) === 6 && hour(s) >= 14
    const raceChip = raced ? `<div class="chip" data-a="tab:season">🏁 ${esc(s.lastRace!.text)} · cars home Monday</div>` : s.raceWeekend ? `<div class="chip hot">🏁 Race weekend: ${tr ? esc(tr.name) : ''}</div>`
      : tr ? `<div class="chip ${dtr <= 2 ? 'hot' : ''}" data-a="tab:season">🏁 R${s.round + 1}/${s.calendar.length} ${esc(tr.place)} · ${dtr <= 6 ? `truck leaves ${dtr <= 2 ? (dtr === 2 ? 'today 18:00' : 'gone') : 'in ' + (dtr - 2) + 'd'}` : `in ${dtr}d`}</div>`
        : `<div class="chip">Off-season</div>`
    const al = s.alerts.length
    this.set('top', `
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
    this.set('dock', `
      ${b('tool:room', '🧱', 'Rooms', t === 'room')}${b('tool:item', '🪑', 'Equip', t === 'item' || t === 'move')}${b('tool:door', '🚪', 'Door', t === 'door')}${b('tool:window', '🪟', 'Window', t === 'window')}${b('tool:erase', '🧨', 'Remove', t === 'erase')}
      <hr>
      ${b('overlay:noise', '🔊', 'Noise', g.stage.overlay === 'noise')}${b('overlay:dust', '🌫️', 'Dust', g.stage.overlay === 'dust')}${b('walls', '🧱', g.stage.wallsUp ? 'Walls up' : 'Walls low', g.stage.wallsUp)}${b('rotcam', '🔄', 'Turn', false)}`)
  }

  private renderRail(s: State) {
    const g = this.g
    const medals = s.medals.length
    this.set('rail', TABS.map(([id, ic, label]) => `<button class="rbtn ${g.tab === id ? 'on' : ''}" data-a="tab:${id}"><span>${ic}</span>${label}${id === 'goals' && medals ? `<em>${medals}</em>` : ''}${id === 'sponsors' && s.offers.length ? `<em>${s.offers.length}</em>` : ''}</button>`).join(''))
  }

  private renderPalette(s: State) {
    const g = this.g
    if (g.tool.kind === 'room') {
      const groups = ['Race', 'Design', 'Build', 'People', 'Public'] as const
      this.set('palette', `<div class="pal scrollx">${groups.map(gr => `<div class="palgroup"><h5>${gr}</h5><div class="row">${ROOMS.filter(r => r.group === gr).map(r => {
        const locked = !!r.tech && !s.techs.includes(r.tech)
        return `<button class="card ${g.tool.room === r.id ? 'on' : ''} ${locked ? 'locked' : ''}" data-a="room:${r.id}" ${locked ? 'disabled' : ''} title="${esc(r.blurb)}"><i style="background:${r.color}"></i><b>${r.name}</b><small>${locked ? '🔒 Tech' : `$${r.cost}/tile`}</small></button>`
      }).join('')}</div></div>`).join('')}</div>${g.tool.room ? `<div class="palnote">${esc(ROOM[g.tool.room].blurb)}</div>` : ''}`)
    } else if (g.tool.kind === 'item' || g.tool.kind === 'move') {
      const built = new Set(Object.values(s.rooms).map(r => r.type))
      const cats: [string, string][] = [...ROOMS.filter(r => built.has(r.id) && ITEMS.some(i => Array.isArray(i.rooms) && i.rooms.includes(r.id))).map(r => [r.id, r.name] as [string, string]), ['any', 'Anywhere'], ['outdoor', 'Outdoors']]
      if (!cats.some(c => c[0] === g.itemCat)) g.itemCat = cats[0][0]
      const list = ITEMS.filter(i => i.rooms === g.itemCat || (Array.isArray(i.rooms) && i.rooms.includes(g.itemCat as RoomTypeId)))
      const cur = g.tool.item ? ITEM[g.tool.item] : null
      this.set('palette', `<div class="cats scrollx">${cats.map(([id, n]) => `<button class="cat ${g.itemCat === id ? 'on' : ''}" data-a="cat:${id}">${n}</button>`).join('')}</div>
        <div class="pal scrollx"><div class="row">${list.map(i => {
          const locked = !!i.tech && !s.techs.includes(i.tech)
          return `<button class="card ${g.tool.item === i.id ? 'on' : ''} ${locked ? 'locked' : ''}" data-a="item:${i.id}" ${locked ? 'disabled' : ''} title="${esc(i.blurb)}"><b>${i.name}</b><small>${locked ? '🔒 Tech' : fmtMoney(i.cost)} · ${i.w}×${i.d}</small></button>`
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
    else if (g.tab === 'sponsors') html = this.pSponsors(s)
    else if (g.tab === 'tech') html = this.pTech(s)
    else if (g.tab === 'stores') html = this.pStores(s)
    else if (g.tab === 'season') html = this.pSeason(s)
    else if (g.tab === 'goals') html = this.pGoals(s)
    else if (g.tab === 'money') html = this.pMoney(s)
    else if (g.tab === 'log') html = this.pLog(s)
    else if (g.tab === 'alerts') html = this.pAlerts(s)
    this.el('panel').classList.toggle('open', !!html)
    this.set('panel', html ? `<div class="phead">${html.split('<!--body-->')[0]}${btn('tab:', '✕', 'icon')}</div><div class="scroll">${html.split('<!--body-->')[1] ?? ''}</div>` : '')
  }

  private pAlerts(s: State) {
    return `<h3>Needs attention</h3><!--body-->${s.alerts.map(a => `<div class="box ${a.sev === 2 ? 'bad' : 'warn'}">${esc(a.text)}</div>`).join('') || '<p class="muted">All quiet.</p>'}`
  }

  private pGoals(s: State) {
    const sc = team.scen(s)
    const nl = team.nextLand(s), cur = sc.lands?.[s.land]
    const premises = cur ? `<h4>Premises</h4><div class="box"><div class="arow"><b>🏠 ${cur.name}</b><span class="muted">${cur.w}×${cur.d} tiles</span></div>
      ${nl ? `<div class="line"><span>Next: <b>${nl.name}</b> (${nl.w}×${nl.d})</span><span>${fmtMoney(nl.cost)}</span></div><small class="muted">${esc(nl.blurb)}</small>
      <div class="tools">${btn('buyland', s.tier < nl.tier ? `Needs ${TIERS[nl.tier - 1].name}` : 'Move in', 'small', s.tier < nl.tier || s.money < nl.cost)}</div>` : '<small class="muted">The biggest site there is.</small>'}</div>` : ''
    const ladder = sc.promotion ? `<h4>The ladder</h4>${TIERS.map(t => `<div class="line ${t.id === s.tier ? '' : 'muted'}"><span>${t.id < s.tier ? '✓' : t.id === s.tier ? '▶' : '·'} ${t.name}</span><span>${t.id === s.tier ? 'you are here' : ''}</span></div>`).join('')}<p class="muted">Finish a season first or second to move up.</p>` : ''
    return `<h3>${sc.icon} ${sc.name}</h3><!--body--><p>${esc(sc.brief)}</p>${premises}
      ${sc.goals.map(gl => { const p = team.goalProgress(s, gl); const got = s.medals.includes(gl.medal); return `<div class="box goal ${got ? 'done' : ''}"><div class="medal ${gl.medal}">${got ? '✓' : ''}</div><div><b>${gl.title}</b><div>${gl.text}</div><small>${got ? 'Achieved' : p.label}</small></div></div>` }).join('')}
      ${ladder}<p class="muted">${sc.seasons < 90 ? `Season ${Math.min(s.season, sc.seasons)} of ${sc.seasons}.` : 'No deadline.'} ${sc.noiseLimit ? `Noise limit at the fence: ${sc.noiseLimit} dB (now ${Math.round(s.noiseBoundary)}).` : ''} ${sc.budgetCap ? `Development cap: ${fmtMoney(sc.budgetCap)} a season.` : ''}</p>`
  }

  private pUpgrades(s: State) {
    const cap = team.capLeft(s)
    const areaRows = AREAS.map(a => {
      const open = team.areaOpen(s, a.id)
      const l0 = team.carLevel(s, 0, a.id), l1 = team.carLevel(s, 1, a.id)
      return `<div class="box area"><div class="arow"><b>${a.icon} ${a.name}</b><span class="muted">Car 1: ${l0} · Car 2: ${l1} ms</span></div>
        ${open ? `<div class="row3">${SIZES.map(z => btn(`proj:${a.id}:${z.id}`, `${z.name}<small>${fmtMoney(team.projectCost(s, z.id))} · ~${z.gain} ms</small>`, 'stack', s.money < team.projectCost(s, z.id))).join('')}</div>` : `<small class="muted">🔒 Needs the ${a.id === 'power' ? 'Powertrain Programme' : 'Systems Department'} in Tech</small>`}</div>`
    }).join('')
    const projs = s.projects.filter(p => p.state !== 'done').map(p => {
      const a = AREA[p.area], wis = team.partsOf(s, p.id)
      let body = ''
      if (p.state === 'design') body = `${bar(p.pts, p.need)}<small>Design ${Math.round(p.pts)}/${p.need} · ${p.skipTest ? 'will skip testing' : team.canTest(s, p.area) ? `then ${team.testName(s, p.area).toLowerCase()} test` : `no ${team.testName(s, p.area).toLowerCase()}: will go untested`}</small>`
      else if (p.state === 'test') { const wi = wis[0]; body = `<small>Testing: ${wi ? `${stepsOf(wi)[wi.step]?.label ?? ''} (${wi.state === 'working' ? 'in progress' : 'waiting'})` : ''}</small>` }
      else body = wis.map(w => `<div class="wi"><span>${w.car >= 0 ? `Car ${w.car + 1}` : 'Spare'}</span><span class="steps">${stepsOf(w).map((st, i) => `<i class="${i < w.step ? 'd' : i === w.step && w.state !== 'done' ? (w.state === 'working' || w.state === 'auto' ? 'a' : 'w') : w.state === 'done' ? 'd' : ''}" title="${st.label}"></i>`).join('')}</span><small>${w.state === 'done' ? 'ready to fit' : (stepsOf(w)[w.step]?.label ?? '') + (w.state === 'working' || w.state === 'auto' ? '' : ' (waiting)')}</small></div>`).join('')
      const gain = p.state === 'design' ? `~${p.nominal} ms hoped` : p.revealed ? `<b class="good">${p.gain} ms</b> proven` : p.testQ < 0 && p.state !== 'test' ? `~${p.nominal} ms <span class="warn">untested</span>` : `~${p.nominal} ms hoped`
      return `<div class="box proj ${p.launch ? 'on' : ''}"><div class="arow"><b>${a.icon} ${esc(p.name)}</b><span>${gain}</span></div>${p.launch ? '<small class="warn">New car: get it on before round 1</small>' : ''}${body}
        <div class="tools">${p.state === 'design' || p.state === 'test' ? `<span class="muted">Parts:</span>${btn(`copies:${p.id}:-1`, '−', 'small')}<b>${p.copies}</b>${btn(`copies:${p.id}:1`, '+', 'small')}` : btn(`copies:${p.id}:1`, '+ spare', 'small')}
        ${p.state === 'design' ? btn(`skiptest:${p.id}`, p.skipTest ? 'Test it' : 'Skip test', 'small') : p.state === 'test' ? btn(`skiptest:${p.id}`, 'Skip test', 'small') : ''}
        ${p.state === 'design' ? btn(`projup:${p.id}`, '↑', 'small', false, 'Design this first') : ''}${btn(`cancel:${p.id}`, 'Cancel', 'small danger')}</div></div>`
    }).join('')
    const done = s.projects.filter(p => p.state === 'done')
    return `<h3>Upgrades</h3><!--body-->
      ${cap !== null ? `<div class="box ${cap < 50000 ? 'warn' : ''}">Budget cap left this season: <b>${fmtMoney(cap)}</b></div>` : ''}
      <h4>In progress</h4>${projs || '<p class="muted">Nothing in the works. Start one below.</p>'}
      <h4>Start an upgrade</h4>${areaRows}
      <p class="muted">${team.tier(s).kart ? 'Karts are simple: parts are made on the lathe and finishing bench.' : 'Cars need a clean room, autoclave and machines.'} Design → test → build parts → fit. Designers work on the top design first. A lap is won in milliseconds: 100 ms is a good upgrade.</p>
      ${done.length ? `<h4>On the cars</h4>${done.map(p => `<div class="line"><span>${AREA[p.area].icon} ${esc(p.name)}</span><span>${p.gain} ms · car ${p.fitted.map(c => c + 1).sort().join(' & ')}</span></div>`).join('')}` : ''}`
  }

  private pCars(s: State) {
    const tr = team.nextTrack(s), t = team.tier(s)
    const cars = s.cars.map((car, c) => {
      const d = team.driverOf(s, c), dv = d?.drv
      const rel = team.carReliability(s, c)
      return `<div class="box"><div class="arow"><b>Car ${c + 1} · ${d ? esc(d.name) : 'no driver'}</b><span>${car.home ? (bayOf(s, c) ? 'In its bay' : '<span class="bad">No bay!</span>') : 'At the circuit'}</span></div>
        ${AREAS.filter(a => team.areaOpen(s, a.id) || a.id === 'aero' || a.id === 'chassis').map(a => `<div class="line"><span>${a.icon} ${a.name}</span><span>${team.carLevel(s, c, a.id)} ms</span></div>`).join('')}
        <div class="line"><span>Reliability</span><span class="${rel < 0.85 ? 'bad' : ''}">${Math.round(rel * 100)}%</span></div>
        <div class="line"><span>Service</span><span>${car.serviced && car.damage <= 0 ? '<span class="good">Ready</span>' : car.damage > 0 ? `<span class="bad">Damaged: ${car.damage} h repair, about ${fmtMoney(car.damage * 1500 * t.money)}</span>` : '<span class="warn">Needs its service</span>'}</span></div>
        ${dv ? `<div class="line"><span>Driver pace</span><span>${Math.round(dv.skill)} ms</span></div><div class="line"><span>Knows the circuit</span><span>${bar(dv.prep, 100)}</span></div><div class="line"><span>Fitness</span><span>${bar(dv.fitness, 100)}</span></div>` : ''}
        ${car.lost.map((l, i) => `<div class="line warn"><span>Lost in crash: ${AREA[l.area].name} part</span>${btn(`rebuild:${c}:${i}`, 'Rebuild', 'small')}</div>`).join('')}
        <div class="tools"><span class="muted">Race plan:</span>${btn(`stops:${c}`, s.strategy.stops[c] === 1 ? 'One stop' : 'Two stops', 'small')}${btn(`push:${c}`, s.strategy.push[c] ? 'Engine: push' : 'Engine: normal', 'small ' + (s.strategy.push[c] ? 'on' : ''), false, 'Push: quicker, more likely to break')}</div></div>`
    }).join('')
    return `<h3>${t.kart ? 'Karts' : 'Cars'}</h3><!--body-->
      <div class="box"><div class="line"><span>This season's concept</span><span><b>${team.CONCEPTS[s.concept].name}</b></span></div><small class="muted">${team.CONCEPTS[s.concept].blurb}. Chosen each winter with the new car.</small></div>
      <div class="box"><div class="line"><span>Setup for ${tr ? esc(tr.place) : 'next race'}</span><span>${bar(s.setup, 100)}</span></div>
      <div class="line"><span>Pit stop</span><span><b>${team.pitTime(s).toFixed(2)} s</b> (crew drill ${Math.round(s.pitSkill)}%)</span></div>
      <small class="muted">Setup comes from engineers at telemetry desks; circuit knowledge from the simulator; pit stops from the pit-stop rig. All three fade after each race.</small></div>
      ${cars}
      <h4>Engine supply</h4>${t.engine.map((e, i) => `<div class="box pick ${s.engine === i ? 'on' : ''}"><div><b>${e.name}</b><small>${e.level >= 0 ? '+' : ''}${e.level} ms · ${fmtMoney(e.fee)} a race</small></div>${s.engine === i ? '<span class="good">In the car</span>' : btn(`engine:${i}`, 'Switch', 'small', s.raceWeekend)}</div>`).join('')}
      <h4>Driver market</h4>${s.driverMarket.map(d => `<div class="box"><div class="arow"><b>${esc(d.name)}</b><span>${Math.round(d.drv!.skill)} ms pace · ${d.drv!.age}</span></div><small>${fmtMoney(d.drv!.fee)} a race · crash risk ${Math.round(d.drv!.crash * 100)}% · qualifying ${d.drv!.quali >= 0 ? '+' : ''}${d.drv!.quali}</small><div class="tools">${btn(`driver:${d.id}:0`, 'Sign for car 1', 'small')}${btn(`driver:${d.id}:1`, 'Sign for car 2', 'small')}</div></div>`).join('')}`
  }

  private pStaff(s: State) {
    const g = this.g
    const by = ROLES.filter(r => r.id !== 'driver').map(r => {
      const list = team.staffOf(s, r.id)
      const open = g.staffOpen === r.id
      return `<div class="box"><div class="arow click" data-a="staffopen:${r.id}"><b><i class="dot" style="background:${r.shirt}"></i>${r.name}s</b><span>${list.length} ${open ? '▾' : '▸'}</span></div>
        ${open ? `<small class="muted">${r.blurb}</small>` + list.map(a => `<div class="line person"><span data-a="focus:${a.id}">${moodFace(a.mood)} ${esc(a.name)} ${stars(a.skill)}</span><span><small>${describe(s, a)}</small> ${btn(`fire:${a.id}`, '✕', 'small danger', false, 'Let go (two days\' pay)')}</span></div>`).join('') : ''}</div>`
    }).join('')
    const wages = s.agents.reduce((t, a) => t + a.wage, 0)
    return `<h3>Staff</h3><!--body-->
      <div class="box"><div class="line"><span>Wages</span><span>${fmtMoney(wages)} a day</span></div><div class="line"><span>Hours</span><span>07:00 – ${endHour(s)}:00</span></div>
      <div class="tools">${btn('crunch', s.crunch ? 'Crunch is ON (to 22:00)' : 'Call a crunch week', 'small ' + (s.crunch ? 'on' : ''), false, 'Work to 22:00 until Saturday: +35% wages, unhappy staff')}</div></div>
      <small class="muted">People with nothing to do study in a Training Room and gain stars. A Changing Room with lockers lifts everyone's mood.</small>
      <h4>Applicants</h4>${s.applicants.map(a => `<div class="box pick"><div><b><i class="dot" style="background:${ROLE[a.role as RoleId].shirt}"></i>${ROLE[a.role as RoleId].name}</b> ${stars(a.skill)}<small>${esc(a.name)} · ${fmtMoney(a.wage)}/day</small></div>${btn(`hire:${a.id}`, 'Hire', 'small', s.money < a.wage * 3)}</div>`).join('')}
      <h4>Your people</h4>${by}`
  }

  private pSponsors(s: State) {
    const deal = (d: State['sponsors'][0], offer: boolean) => `<div class="box"><div class="arow"><b><i class="dot" style="background:${d.color}"></i>${esc(d.name)}</b><span class="tag">${d.slot}</span></div>
      <div class="line"><span>${fmtMoney(d.perRace)} a race · ${d.races} races</span><span>${offer ? `+${fmtMoney(d.bonus)} on signing` : ''}</span></div>
      <small>${team.wantText(d.want)}</small>${offer ? `<div class="tools">${btn(`sign:${d.id}`, 'Sign', 'small', !team.slotFree(s, d.slot))}${team.slotFree(s, d.slot) ? '' : '<small class="muted">slot full</small>'}</div>` : `<div class="line"><span>Happy</span><span>${bar(d.happy, 100, d.happy < 35 ? 'red' : '')}</span></div>`}</div>`
    return `<h3>Sponsors</h3><!--body-->
      <p class="muted">One title sponsor, two partners, two suppliers. They pay after every race.</p>
      <h4>Signed</h4>${s.sponsors.map(d => deal(d, false)).join('') || '<p class="muted">Nobody yet.</p>'}
      <h4>Offers</h4>${s.offers.map(d => deal(d, true)).join('') || '<p class="muted">No offers this week.</p>'}
      <div class="box"><div class="line"><span>Next lead from your commercial team</span><span>${bar(s.leads, 100)}</span></div><small class="muted">Commercial managers at commercial desks find better deals. Fans and results raise every offer.</small>
      <div class="line"><span>Hospitality</span><span>${team.loungeScore(s) > 0 ? stars(team.loungeScore(s)) : 'No lounge'}</span></div></div>`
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
    return `<h3>${team.tier(s).name}</h3><!--body-->${team.scen(s).promotion && s.tier < TIERS.length ? `<p class="muted">Finish first or second to be promoted to ${TIERS[s.tier].name}.</p>` : ''}
      ${tr ? `<div class="box on"><div class="arow"><b>Round ${s.round + 1}: ${esc(tr.name)}</b><span class="tag">${tr.kind}</span></div><small>What matters here: ${wtxt}</small><small>${s.raceWeekend ? 'The cars are at the circuit. Race on Sunday 14:00.' : `Transporter leaves Friday 18:00. Race in ${team.daysToRace(s)} days.`}</small></div>` : '<div class="box">Season over. The winter break lasts until Monday.</div>'}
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
        <div class="line"><span>Work speed here</span><span class="${f < 0.8 ? 'bad' : f > 1 ? 'good' : ''}">${Math.round(f * 100)}%</span></div>
        <div class="line"><span>Cleanliness</span><span>${bar(100 - room.dirt, 100, room.dirt > 50 ? 'red' : '')}</span></div>
        ${rt.pub ? `<div class="line"><span>Things to see from here</span><span>${room.sights.toFixed(1)}</span></div>` : ''}</div>
        <h4>Walls</h4><div class="row3">${WALLS.map(w => { const locked = !!w.tech && !s.techs.includes(w.tech); const cost = Math.max(0, (w.cost - WALLS.find(x => x.id === room.wall)!.cost) * room.tiles); return btn(`wall:${room.id}:${w.id}`, `${w.name}<small>${room.wall === w.id ? 'current' : locked ? '🔒 Tech' : fmtMoney(cost)} · −${w.att} dB</small>`, 'stack ' + (room.wall === w.id ? 'on' : ''), locked || room.wall === w.id, w.blurb) }).join('')}</div>
        <div class="tools">${btn(`equip:${room.type}`, 'Add equipment', 'small')}${btn(`extend:${room.type}`, 'Extend room', 'small')}</div>
        <p class="muted">Windows to outdoors add comfort; a door leaks far more sound and dust than a wall.</p>`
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
        <div class="cols"><div><h4>The season</h4><p>Each winter you choose a concept and your designers draw a <b>new car</b>: build it and fit it before round 1, then upgrade it race by race. Finish in the top two of a career season to move up a series.</p><h4>The week</h4><p>Monday to Friday you develop the cars. The transporter leaves <b>Friday 18:00</b>; whatever is not on the car stays behind. Sunday is race day.</p>
        <h4>An upgrade</h4><p><b>Design</b> (designers at CAD desks) → <b>Test</b> (tunnel, rig or dyno; optional but wise) → <b>Build</b> (karts: lathe and finishing bench; cars: clean room, autoclave, machines) → <b>Fit</b> (mechanics in the race bay).</p>
        <h4>Why layout matters</h4><p><b>Noise</b> leaks through walls and pours through doors; designers, engineers and drivers work slowly in a racket. <b>Dust</b> drifts through doorways and ruins carbon parts. <b>Distance</b> is time: everything is carried by hand.</p></div>
        <div><h4>Building</h4><p><b>Rooms</b>: pick a type and drag. Start the drag inside a room of the same type to extend it. <b>Remove</b> tears floor out. <b>Door</b> and <b>Window</b>: click a wall.</p>
        <h4>Controls</h4><p>Drag to move the view · wheel or pinch to zoom · <b>Q/E</b> turn · <b>R</b> rotate an item · <b>Space</b> pause · <b>1 2 3</b> speed · <b>Esc</b> drop the tool · right-click cancels.</p>
        <h4>Overlays</h4><p>The <b>Noise</b> and <b>Dust</b> buttons colour every room from green to red.</p></div></div>
        ${btn('help', 'Got it', 'big')}</div></div>`)
    } else if (s.event) {
      const ev = s.event
      this.set('modal', `<div class="veil"><div class="dialog"><h2>${esc(ev.title)}</h2><p>${esc(ev.text)}</p><div class="col">${ev.options.map((o, i) => btn(`event:${i}`, `${esc(o.label)}${o.note ? `<small>${esc(o.note)}</small>` : ''}`, 'big stack')).join('')}</div></div></div>`)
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
    const medals = g.medals
    const save = g.hasSave()
    const cols = ['#ff5a36', '#3a86ff', '#3ddc97', '#ffd23f', '#9b5de5', '#f72585', '#2ec4b6', '#e5e5e5']
    this.set('title', `<div class="title"><div class="tbox">
      <div class="logo"><span>APEX</span> WORKS</div><p class="tag2">Draw the factory. Build the car. Win on Sunday.</p>
      <div class="trow"><label>Team name <input data-in="name" value="${esc(g.teamName)}" maxlength="22"></label><div class="swatches">${cols.map(c => `<button class="sw ${g.teamColor === c ? 'on' : ''}" style="background:${c}" data-a="color:${c}"></button>`).join('')}</div>${save ? btn('continue', `Continue: ${esc(save)}`, 'big') : ''}</div>
      <div class="scen">${SCENARIOS.map(sc => {
        const locked = !!sc.needs && !(medals[sc.needs]?.length)
        const m = medals[sc.id] ?? []
        return `<button class="scard ${locked ? 'locked' : ''}" data-a="start:${sc.id}" ${locked ? 'disabled' : ''}><div class="sic">${sc.icon}</div><b>${sc.name}</b><small>${locked ? `🔒 Earn a medal in “${SCENARIO[sc.needs!].name}”` : esc(sc.intro)}</small><div class="smed">${(['bronze', 'silver', 'gold'] as const).map(k => `<i class="medal ${k} ${m.includes(k) ? '' : 'off'}"></i>`).join('')}<span>${['', 'Club', 'GP2', 'World'][sc.tier]}</span></div></button>`
      }).join('')}</div></div></div>`)
  }
}
