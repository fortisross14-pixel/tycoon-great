import './ui/style.css'
import { ITEM, ROOM, SCENARIO, fmtMoney, type AreaId, type MatId, type RoomTypeId, type SpecSlot } from './data'
import { openRaceScreen } from './race/raceScreen'
import { trackById } from './race/tracks'
import { recalcEnv } from './sim/env'
import { buildRoom, canPlace, edgeKey, eraseTiles, footprint, isWallEdge, moveItem, placeItem, previewRoom, removeItem, roomAt, setWall, toggleEdge } from './sim/plan'
import { isNight, step } from './sim/sim'
import { clamp, day, idx, inB, type State } from './sim/state'
import * as team from './sim/team'
import { MENUS, UI, guideSteps, menus } from './ui/ui'
import { Stage, type Overlay } from './view/stage'

export interface Tool { kind: 'none' | 'room' | 'erase' | 'door' | 'window' | 'item' | 'move'; room?: RoomTypeId; item?: string; rot: number; moveId?: number }
const SAVE = 'apexworks.save.v4', MEDALS = 'apexworks.medals.v1', PREFS = 'apexworks.prefs.v1'

export class Game {
  s: State | null = null
  stage: Stage
  ui: UI
  tool: Tool = { kind: 'none', rot: 0 }
  tab = 'goals'
  itemCat = 'bay'
  staffOpen = ''
  buildOpen = false; viewOpen = false
  private lastPage: Record<string, string> = {}
  private partDrag: { wi: number; sx: number; sy: number; moved: boolean; ghost: HTMLElement | null; el: HTMLElement } | null = null
  menuOpen = false; helpOpen = false; briefOpen = false
  medals: Record<string, string[]> = {}
  teamName = 'Apex Works'; teamColor = '#ff5a36'; teamColor2 = '#141a22'; teamLogo = '⚡'; info = false
  budget = 1
  private raceOpen = false
  dragNote = ''
  private acc = 0; private lastT = 0; private lastDay = -1; private lastUi = 0
  private hover: { x: number; z: number } | null = null
  private drag: { x0: number; z0: number; sx: number; sy: number; moved: boolean; mode: 'pan' | 'rect' | 'none'; id: number } | null = null
  private pointers = new Map<number, { x: number; y: number }>()
  private pinch = 0
  private keys = new Set<string>()

  constructor() {
    try { this.medals = JSON.parse(localStorage.getItem(MEDALS) || '{}') } catch { /* fresh start */ }
    try { const p = JSON.parse(localStorage.getItem(PREFS) || '{}'); if (p.name) this.teamName = p.name; if (p.color) this.teamColor = p.color; if (p.color2) this.teamColor2 = p.color2; if (p.logo) this.teamLogo = p.logo } catch { /* defaults */ }
    this.ui = new UI(this)
    this.stage = new Stage(document.getElementById('stage') as HTMLCanvasElement, document.getElementById('labels')!)
    this.bind()
    requestAnimationFrame(t => this.frame(t))
  }

  /* ---------- saving ---------- */
  hasSave(): string | null {
    try { const raw = localStorage.getItem(SAVE); if (!raw) return null; const s = JSON.parse(raw) as State; return `${s.teamName ?? SCENARIO[s.scenario].name}, day ${Math.floor(s.t / 1440) + 1}` } catch { return null }
  }
  save() { if (this.s) try { localStorage.setItem(SAVE, JSON.stringify(this.s)) } catch { /* storage full or blocked */ } }
  private begin(s: State) {
    this.s = s
    this.stage.setState(s)
    recalcEnv(s, false)
    this.tool = { kind: 'none', rot: 0 }; this.tab = guideSteps(s) ? '' : 'goals'; this.lastDay = day(s); this.raceOpen = false
  }
  private syncMedals() {
    const s = this.s; if (!s) return
    const have = this.medals[s.scenario] ?? []
    const add = s.medals.filter(m => !have.includes(m))
    if (add.length) { this.medals[s.scenario] = [...have, ...add]; try { localStorage.setItem(MEDALS, JSON.stringify(this.medals)) } catch { /* ignore */ } }
  }

  input(k: string, v: string) { if (k === 'name') { this.teamName = v.slice(0, 18); this.prefs() } }
  private prefs() { try { localStorage.setItem(PREFS, JSON.stringify({ name: this.teamName, color: this.teamColor, color2: this.teamColor2, logo: this.teamLogo })) } catch { /* ignore */ } }

  toolHelp(): string {
    const t = this.tool
    if (t.kind === 'room' && this.dragNote && this.drag) return `<b>${this.dragNote}</b>`
    if (t.kind === 'room') return t.room ? `<b>${ROOM[t.room].name}</b>: drag on the ground to build. Start inside an existing ${ROOM[t.room].name} to extend it.` : 'Pick a room type below.'
    if (t.kind === 'erase') return '<b>Remove</b>: drag over floor to tear it out. Equipment on it is sold.'
    if (t.kind === 'door') return '<b>Door</b>: click a wall. Click a door to remove it.'
    if (t.kind === 'window') return '<b>Window</b>: click a wall. Outside walls give daylight; inside walls give visitors a view.'
    if (t.kind === 'item') return t.item ? `<b>${ITEM[t.item].name}</b>: click to place. <b>R</b> turns it.` : 'Pick something below.'
    if (t.kind === 'move') return 'Click where it should go. <b>R</b> turns it.'
    return ''
  }

  /* ---------- every button in the game ---------- */
  act(a: string) {
    const [cmd, p1, p2] = a.split(':')
    const s = this.s
    const say = (e: string | null) => { if (e) this.ui.toast(e, 'bad') }
    if (!s) {
      if (cmd === 'color') { this.teamColor = p1; this.prefs() }
      if (cmd === 'color2') { this.teamColor2 = p1; this.prefs() }
      if (cmd === 'logo') { this.teamLogo = p1; this.prefs() }
      if (cmd === 'start') { this.begin(team.newGame(p1, (Date.now() & 0x7fffffff), this.teamName.trim() || 'Apex Works', this.teamColor, this.teamColor2, this.teamLogo)); this.briefOpen = true; this.s!.paused = true }
      if (cmd === 'continue') { try { this.begin(JSON.parse(localStorage.getItem(SAVE)!)) } catch { this.ui.toast('That save could not be read.', 'bad') } }
      return
    }
    switch (cmd) {
      case 'tool': this.setTool(p1 === 'none' ? { kind: 'none', rot: 0 } : this.tool.kind === p1 ? { kind: 'none', rot: 0 } : { kind: p1 as Tool['kind'], rot: 0, room: p1 === 'room' ? this.tool.room : undefined }); break
      case 'room': this.setTool({ kind: 'room', room: p1 as RoomTypeId, rot: 0 }); break
      case 'item': this.setTool({ kind: 'item', item: p1, rot: 0 }); break
      case 'cat': this.itemCat = p1; break
      case 'equip': this.itemCat = p1; this.setTool({ kind: 'item', rot: 0 }); break
      case 'extend': this.setTool({ kind: 'room', room: p1 as RoomTypeId, rot: 0 }); break
      case 'overlay': this.stage.overlay = this.stage.overlay === p1 ? 'none' : p1 as Overlay; break
      case 'walls': this.stage.wallsUp = !this.stage.wallsUp; break
      case 'rotcam': this.stage.rotate(1); break
      case 'build': if (this.buildOpen || this.tool.kind !== 'none') { this.buildOpen = false; this.setTool({ kind: 'none', rot: 0 }) } else this.buildOpen = true; break
      case 'viewmenu': this.viewOpen = !this.viewOpen; break
      case 'tab': this.tab = this.tab === p1 ? '' : p1; this.remember(); break
      case 'page': this.tab = p1; this.remember(); break
      case 'menu2': {
        const m = menus(s).find(x => x.id === p1) ?? MENUS.find(x => x.id === p1)!
        const open = m.pages.some(pg => pg[0] === this.tab)
        this.tab = open ? '' : this.lastPage[p1] ?? m.pages[0][0]
        if (this.tab && this.tool.kind !== 'none') this.setTool({ kind: 'none', rot: 0 })
        break
      }
      case 'gitem': this.itemCat = ITEM[p1].rooms[0]; this.setTool({ kind: 'item', item: p1, rot: 0 }); this.tab = ''; break
      case 'groom': this.setTool({ kind: 'room', room: p1 as RoomTypeId, rot: 0 }); this.tab = ''; break
      case 'enter': { const e = team.enterSeries(s); say(e); break }
      case 'assign': say(team.assignPart(s, +p1, +p2)); break
      case 'supplier': say(team.outsource(s, +p1)); break
      case 'autofit': s.autoFit = !s.autoFit; if (s.autoFit) team.autoAssign(s); break
      case 'alerts': this.tab = 'alerts'; break
      case 'speed': if (p1 === '0') s.paused = !s.paused; else { s.paused = false; s.speed = +p1 } break
      case 'menu': this.menuOpen = !this.menuOpen; break
      case 'help': this.helpOpen = !this.helpOpen; this.menuOpen = false; break
      case 'brief': this.briefOpen = false; s.paused = false; break
      case 'save': this.save(); this.ui.toast('Saved.', 'good'); this.menuOpen = false; break
      case 'quit': if (s.over !== 'bankrupt') this.save(); else localStorage.removeItem(SAVE); this.s = null; this.menuOpen = false; break
      case 'event': { const ev = s.event?.options[+p1]?.act; team.resolveEvent(s, +p1); if (ev === 'spec') this.tab = 'upgrades'; break }
      case 'spec': say(team.setSpec(s, p1 as SpecSlot, p2)); break
      case 'info': this.info = !this.info; break
      case 'proj': say(team.startProject(s, p1 as AreaId, p2 as 'S', this.budget)); break
      case 'budget': this.budget = +p1; break
      case 'kart': say(team.firstKart(s, +p1)); if (s.projects.some(p => p.first)) this.tab = ''; break
      case 'buycar': say(team.buyCar(s)); break
      case 'unsign': team.leaveSponsor(s, +p1); break
      case 'copies': { const p = s.projects.find(x => x.id === +p1); if (p) team.setCopies(s, p.id, p.copies + +p2); break }
      case 'skiptest': team.skipTest(s, +p1); break
      case 'projup': team.moveProject(s, +p1, -1); break
      case 'cancel': team.cancelProject(s, +p1); break
      case 'rebuild': say(team.rebuildLost(s, +p1, +p2)); break
      case 'stops': s.strategy.stops[+p1] = s.strategy.stops[+p1] === 1 ? 2 : 1; break
      case 'push': s.strategy.push[+p1] = !s.strategy.push[+p1]; break
      case 'engine': team.setEngine(s, +p1); break
      case 'driver': say(team.hireDriver(s, +p1, +p2)); break
      case 'staffopen': this.staffOpen = this.staffOpen === p1 ? '' : p1; break
      case 'focus': { const ag = s.agents.find(x => x.id === +p1); if (ag?.onsite) { this.stage.focus(ag.x, ag.z); this.stage.selAgent = ag.id } break }
      case 'fire': team.fire(s, +p1); if (this.stage.selAgent === +p1) { this.stage.selAgent = 0; this.tab = 'staff' } break
      case 'hire': say(team.hire(s, +p1)); break
      case 'crunch': s.crunch = !s.crunch; break
      case 'sign': say(team.signSponsor(s, +p1)); break
      case 'tech': say(team.buyTech(s, p1)); break
      case 'mat': s.matTarget[p1 as MatId] = clamp(s.matTarget[p1 as MatId] + +p2, 0, 60); break
      case 'loan': team.loan(s, +p1); break
      case 'buyland': say(team.buyLand(s)); break
      case 'wall': say(setWall(s, +p1, p2)); recalcEnv(s, false); break
      case 'move': this.setTool({ kind: 'move', moveId: +p1, item: s.items[+p1]?.def, rot: s.items[+p1]?.rot ?? 0 }); break
      case 'sell': removeItem(s, +p1); this.stage.selItem = 0; this.tab = ''; recalcEnv(s, false); break
    }
  }

  private remember() { const m = MENUS.find(x => x.pages.some(pg => pg[0] === this.tab)); if (m) this.lastPage[m.id] = this.tab }

  /* ---------- dragging a finished part onto a car ---------- */
  private bindParts() {
    const root = this.ui.el('labels')
    root.addEventListener('pointerdown', e => {
      const el = (e.target as HTMLElement).closest('.partbub') as HTMLElement | null
      if (!el || !this.s) return
      e.preventDefault(); e.stopPropagation()
      el.setPointerCapture(e.pointerId)
      this.partDrag = { wi: +el.dataset.wi!, sx: e.clientX, sy: e.clientY, moved: false, ghost: null, el }
    })
    root.addEventListener('pointermove', e => {
      const d = this.partDrag, s = this.s
      if (!d || !s) return
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) {
        d.moved = true
        const wi = s.wis[d.wi]
        this.stage.dropCars = wi ? team.carsWanting(s, wi.proj) : []
        d.ghost = d.el.cloneNode(true) as HTMLElement
        d.ghost.className = 'partbub ghost'
        d.ghost.style.transform = ''
        document.body.appendChild(d.ghost)
        d.el.classList.add('lifted')
      }
      if (d.ghost) { d.ghost.style.left = e.clientX + 'px'; d.ghost.style.top = e.clientY + 'px' }
    })
    const end = (e: PointerEvent, drop: boolean) => {
      const d = this.partDrag, s = this.s
      if (!d) return
      this.partDrag = null
      d.ghost?.remove(); d.el.classList.remove('lifted')
      const among = this.stage.dropCars
      this.stage.dropCars = []
      if (!s) return
      if (!d.moved) { this.tab = 'cars'; this.remember() }
      else if (drop) {
        const pt = this.stage.pick(e.clientX, e.clientY)
        const car = pt ? this.stage.carNear(pt.x, pt.z, among) : -1
        if (car < 0) this.ui.toast(among.length ? 'Drop it on a car in its bay.' : 'No car can take this part right now.', 'bad')
        else { const err = team.assignPart(s, d.wi, car); if (err) this.ui.toast(err, 'bad'); else this.ui.toast('A mechanic will fit it.', 'good') }
      }
      this.ui.render()
    }
    root.addEventListener('pointerup', e => end(e, true))
    root.addEventListener('pointercancel', e => end(e, false))
  }

  setTool(t: Tool) {
    this.tool = t
    this.stage.setGhost(null)
    if (t.kind !== 'none') { this.stage.selItem = 0; this.stage.selAgent = 0; this.stage.selRoom = 0; if (this.tab === 'sel') this.tab = ''; if (window.innerWidth < 900) this.tab = '' }
  }

  /* ---------- pointer and keyboard ---------- */
  private nearestEdge(x: number, z: number): string {
    const tx = Math.floor(x), tz = Math.floor(z), fx = x - tx, fz = z - tz
    const d = [fz, 1 - fx, 1 - fz, fx]
    const i = d.indexOf(Math.min(...d))
    return edgeKey(tx, tz, (['N', 'E', 'S', 'W'] as const)[i])
  }
  private itemOrigin(def: string, rot: number, x: number, z: number): [number, number] {
    const [fw, fd] = footprint(ITEM[def], rot)
    return [Math.round(x - fw / 2), Math.round(z - fd / 2)]
  }
  private updateGhost() {
    const s = this.s, t = this.tool, h = this.hover
    if (!s || !h || t.kind === 'none') { this.stage.setGhost(null); return }
    if (t.kind === 'room' && t.room) {
      const d = this.drag?.mode === 'rect' ? this.drag : null
      const p = previewRoom(s, t.room, d ? d.x0 : Math.floor(h.x), d ? d.z0 : Math.floor(h.z), Math.floor(h.x), Math.floor(h.z))
      this.stage.setGhost({ tiles: { list: p.tiles.length ? p.tiles : inB(s, Math.floor(h.x), Math.floor(h.z)) ? [idx(s, Math.floor(h.x), Math.floor(h.z))] : [], ok: !p.err } })
      this.dragNote = d && p.tiles.length ? `${p.tiles.length} tiles · ${fmtMoney(p.cost)}${p.err ? ' · ' + p.err : ''}` : ''
    } else if (t.kind === 'erase') {
      const d = this.drag?.mode === 'rect' ? this.drag : null
      const x0 = d ? d.x0 : Math.floor(h.x), z0 = d ? d.z0 : Math.floor(h.z), x1 = Math.floor(h.x), z1 = Math.floor(h.z)
      const list: number[] = []
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (roomAt(s, x, z)) list.push(idx(s, x, z))
      this.stage.setGhost({ tiles: { list, ok: false } })
    } else if (t.kind === 'door' || t.kind === 'window') {
      const k = this.nearestEdge(h.x, h.z)
      this.stage.setGhost({ edge: { key: k, ok: isWallEdge(s, k) } })
    } else if ((t.kind === 'item' || t.kind === 'move') && t.item) {
      const [x, z] = this.itemOrigin(t.item, t.rot, h.x, h.z)
      this.stage.setGhost({ item: { def: t.item, x, z, rot: t.rot, ok: !canPlace(s, t.item, x, z, t.rot, t.moveId ?? 0) } })
    } else this.stage.setGhost(null)
  }
  private click(x: number, z: number) {
    const s = this.s!, t = this.tool
    const say = (e: string | null) => { if (e) this.ui.toast(e, 'bad') }
    if (t.kind === 'door' || t.kind === 'window') { say(toggleEdge(s, this.nearestEdge(x, z), t.kind === 'door' ? 1 : 2)); recalcEnv(s, false) }
    else if (t.kind === 'item' && t.item) {
      const [ox, oz] = this.itemOrigin(t.item, t.rot, x, z)
      const r = placeItem(s, t.item, ox, oz, t.rot)
      if (typeof r === 'string') say(r); else recalcEnv(s, false)
    } else if (t.kind === 'move' && t.moveId && t.item) {
      const [ox, oz] = this.itemOrigin(t.item, t.rot, x, z)
      const e = moveItem(s, t.moveId, ox, oz, t.rot)
      if (e) say(e); else { this.stage.selItem = t.moveId; this.setTool({ kind: 'none', rot: 0 }); this.stage.selItem = t.moveId; this.tab = 'sel'; recalcEnv(s, false) }
    } else if (t.kind === 'none') {
      const ag = this.stage.agentNear(x, z)
      const tx = Math.floor(x), tz = Math.floor(z)
      const it = inB(s, tx, tz) ? s.block[idx(s, tx, tz)] : 0
      const room = roomAt(s, tx, tz)
      this.stage.selAgent = ag ? ag.id : 0
      this.stage.selItem = ag ? 0 : it
      this.stage.selRoom = ag || it ? 0 : room
      this.tab = ag || it || room ? 'sel' : this.tab === 'sel' ? '' : this.tab
    }
    this.updateGhost()
  }
  private finishRect(d: { x0: number; z0: number }, x1: number, z1: number) {
    const s = this.s!, t = this.tool
    if (t.kind === 'room' && t.room) {
      const p = previewRoom(s, t.room, d.x0, d.z0, x1, z1)
      if (p.err) this.ui.toast(p.err, 'bad')
      else { const id = buildRoom(s, t.room, d.x0, d.z0, x1, z1); if (id) recalcEnv(s, false) }
    } else if (t.kind === 'erase') { if (eraseTiles(s, d.x0, d.z0, x1, z1)) recalcEnv(s, false) }
  }

  private bind() {
    const cv = this.stage.canvas
    this.bindParts()
    window.addEventListener('resize', () => this.stage.resize())
    cv.addEventListener('contextmenu', e => e.preventDefault())
    cv.addEventListener('wheel', e => { e.preventDefault(); this.stage.zoomBy(e.deltaY > 0 ? 1.12 : 0.89) }, { passive: false })
    cv.addEventListener('pointerdown', e => {
      if (!this.s) return
      cv.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.pointers.size === 2) { const [a, b] = [...this.pointers.values()]; this.pinch = Math.hypot(a.x - b.x, a.y - b.y); if (this.drag) this.drag.mode = 'none'; return }
      const p = this.stage.pick(e.clientX, e.clientY)
      if (e.button === 2 && this.tool.kind !== 'none') { this.setTool({ kind: 'none', rot: 0 }); this.ui.render(); return }
      const rectTool = (this.tool.kind === 'room' && !!this.tool.room) || this.tool.kind === 'erase'
      this.drag = { x0: p ? Math.floor(p.x) : 0, z0: p ? Math.floor(p.z) : 0, sx: e.clientX, sy: e.clientY, moved: false, id: e.pointerId, mode: e.button === 0 && rectTool && p ? 'rect' : 'pan' }
      this.hover = p
    })
    cv.addEventListener('pointermove', e => {
      if (!this.s) return
      const prev = this.pointers.get(e.pointerId)
      if (prev && this.pointers.size === 2) {
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        const [a, b] = [...this.pointers.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (this.pinch) this.stage.zoomBy(this.pinch / d)
        this.pinch = d
        this.stage.panPx((e.clientX - prev.x) / 2, (e.clientY - prev.y) / 2)
        return
      }
      if (prev) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const d = this.drag
      if (d && d.id === e.pointerId) {
        if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) d.moved = true
        if (d.mode === 'pan' && d.moved && prev) this.stage.panPx(e.clientX - prev.x, e.clientY - prev.y)
      }
      this.hover = this.stage.pick(e.clientX, e.clientY)
      this.updateGhost()
    })
    const up = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId)
      this.pinch = 0
      const d = this.drag
      if (!d || d.id !== e.pointerId || !this.s) return
      this.drag = null
      const p = this.stage.pick(e.clientX, e.clientY)
      if (d.mode === 'rect' && p) this.finishRect(d, Math.floor(p.x), Math.floor(p.z))
      else if (d.mode === 'pan' && !d.moved && p && e.button === 0) this.click(p.x, p.z)
      this.updateGhost()
      this.ui.render()
    }
    cv.addEventListener('pointerup', up)
    cv.addEventListener('pointercancel', e => { this.pointers.delete(e.pointerId); this.drag = null })
    window.addEventListener('keydown', e => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || !this.s || this.raceOpen) return
      const k = e.key.toLowerCase()
      this.keys.add(k)
      if (k === 'escape') { if (this.menuOpen || this.helpOpen) { this.menuOpen = false; this.helpOpen = false } else if (this.tool.kind !== 'none') this.setTool({ kind: 'none', rot: 0 }); else if (this.tab) this.tab = ''; else this.menuOpen = true }
      else if (k === ' ') { e.preventDefault(); this.s.paused = !this.s.paused }
      else if (k === '1') { this.s.paused = false; this.s.speed = 1 } else if (k === '2') { this.s.paused = false; this.s.speed = 2 } else if (k === '3') { this.s.paused = false; this.s.speed = 4 }
      else if (k === 'q') this.stage.rotate(-1)
      else if (k === 'e') this.stage.rotate(1)
      else if (k === 'r') { this.tool.rot = (this.tool.rot + 1) % 4; this.updateGhost() }
      else if (k === 'b') this.act('tool:room')
      else if (k === 'n') this.act('overlay:noise')
      else if (k === 'm') this.act('overlay:dust')
      else if (k === 'x') this.act('tool:erase')
      else return
      this.ui.render()
    })
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()))
    window.addEventListener('beforeunload', () => this.save())
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save() })
  }

  step1() { if (this.s) step(this.s) }

  /* ---------- the loop ---------- */
  private frame(t: number) {
    requestAnimationFrame(tt => this.frame(tt))
    const dt = Math.min(100, t - (this.lastT || t)); this.lastT = t
    const s = this.s
    if (s) {
      const k = this.keys, sp = dt * 0.9
      if (k.has('w') || k.has('arrowup')) this.stage.panPx(0, sp)
      if (k.has('s') || k.has('arrowdown')) this.stage.panPx(0, -sp)
      if (k.has('a') || k.has('arrowleft')) this.stage.panPx(sp, 0)
      if (k.has('d') || k.has('arrowright')) this.stage.panPx(-sp, 0)
      const blocked = s.paused || this.menuOpen || this.helpOpen || this.briefOpen || !!s.event || !!s.pendingRace || s.over === 'bankrupt'
      if (!blocked) {
        this.acc += dt / 16.667 * s.speed * (isNight(s) ? 14 : 1)
        const t0 = performance.now()
        while (this.acc >= 1) { this.acc -= 1; step(s); if (s.pendingRace || s.event || performance.now() - t0 > 12) { this.acc = Math.min(this.acc, 1); break } }
      }
      if (s.pendingRace && !this.raceOpen) this.openRace()
      if (day(s) !== this.lastDay) { this.lastDay = day(s); this.save() }
      this.syncMedals()
      this.stage.render()
    }
    if (t - this.lastUi > 240) { this.lastUi = t; this.ui.render() }
  }
  private openRace() {
    const s = this.s!, pr = s.pendingRace!
    this.raceOpen = true
    this.setTool({ kind: 'none', rot: 0 })
    openRaceScreen(this.ui.el('race'), {
      track: trackById(pr.trackId), entrants: pr.entrants, result: pr.result, round: pr.round, rounds: s.calendar.length, seriesName: team.tier(s).name, kart: !!team.tier(s).kart, logo: s.logo,
      onDone: () => { team.finishRace(s); this.raceOpen = false; this.tab = 'season'; this.save(); this.ui.render() },
    })
  }
}

const game = new Game()
;(window as unknown as { game: Game }).game = game
;(window as unknown as { dbg: unknown }).dbg = { team, placeItem, buildRoom, toggleEdge, edgeKey }
