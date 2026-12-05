/* ============================================================
   APEX WORKS — the catalogue. Pure data, no logic.
   ============================================================ */

export type RoomTypeId =
  | 'corridor' | 'hall' | 'design' | 'raceeng' | 'server' | 'model' | 'tunnel' | 'clean'
  | 'machine' | 'engine' | 'test' | 'qc' | 'bay' | 'stores' | 'sim' | 'gym' | 'staff' | 'wc'
  | 'reception' | 'trophy' | 'shop' | 'lounge' | 'commercial' | 'locker' | 'training'

export interface RoomType {
  id: RoomTypeId; name: string; color: string; group: 'Design' | 'Build' | 'Race' | 'People' | 'Public'
  cost: number            // per tile
  pub?: boolean           // visitors may walk here
  quiet?: boolean         // work here suffers from noise
  clean?: number          // dust level above which work here is spoiled
  tech?: string           // technology needed
  blurb: string
}

export const ROOMS: RoomType[] = [
  { id: 'corridor', name: 'Corridor', color: '#b9c0c8', group: 'People', cost: 10, blurb: 'Staff-only passage. A short one between two doors makes an airlock.' },
  { id: 'design', name: 'Design Office', color: '#8fb8de', group: 'Design', cost: 38, quiet: true, blurb: 'Designers at CAD desks turn ideas into upgrade designs. Hates noise.' },
  { id: 'raceeng', name: 'Race Engineering', color: '#7fa6c9', group: 'Design', cost: 38, quiet: true, blurb: 'Engineers study data to sharpen the setup for the next circuit.' },
  { id: 'server', name: 'Server Room', color: '#6c7f99', group: 'Design', cost: 42, tech: 'cfd', blurb: 'CFD racks grind out aero design work day and night. Loud.' },
  { id: 'model', name: 'Model Shop', color: '#d9b98a', group: 'Design', cost: 32, blurb: 'Technicians build scale models for the wind tunnel.' },
  { id: 'tunnel', name: 'Wind Tunnel Hall', color: '#9ad0d6', group: 'Design', cost: 46, blurb: 'Proves aero designs before you spend on parts. Very loud while running.' },
  { id: 'clean', name: 'Clean Room', color: '#eef3f6', group: 'Build', cost: 64, clean: 12, blurb: 'Carbon lay-up. Dust ruins parts: filter it and keep it away from the machines.' },
  { id: 'machine', name: 'Workshop', color: '#c9a37a', group: 'Build', cost: 36, blurb: 'Where upgrade parts are made. Noisy and dusty.' },
  { id: 'engine', name: 'Powertrain Shop', color: '#c98f7a', group: 'Build', cost: 46, clean: 28, tech: 'powertrain', blurb: 'Engine and electronics assembly. Wants fairly clean air.' },
  { id: 'test', name: 'Test Cell', color: '#b98a8a', group: 'Build', cost: 56, blurb: 'Dynos and rigs. The loudest room you will ever build.' },
  { id: 'qc', name: 'Inspection Lab', color: '#b7d9c4', group: 'Build', cost: 50, clean: 28, blurb: 'Checks finished parts so a faulty one never reaches the car.' },
  { id: 'bay', name: 'Race Bay', color: '#d5d8dc', group: 'Race', cost: 40, blurb: 'Where the cars live. Mechanics fit parts, service the cars and drill pit stops.' },
  { id: 'stores', name: 'Stores', color: '#a9a08f', group: 'Race', cost: 22, blurb: 'Racking for materials and spare parts. Keep it close to the people who use it.' },
  { id: 'sim', name: 'Simulator Room', color: '#9a8fd0', group: 'Race', cost: 44, quiet: true, blurb: 'Drivers learn the next circuit before they get there.' },
  { id: 'gym', name: 'Gym', color: '#d0a8c8', group: 'People', cost: 28, blurb: 'Keeps drivers sharp for the last laps.' },
  { id: 'staff', name: 'Canteen', color: '#e3c98f', group: 'People', cost: 26, quiet: true, blurb: 'Breaks, lunch and coffee. Far-away or noisy canteens make unhappy staff.' },
  { id: 'locker', name: 'Changing Room', color: '#c8d3a8', group: 'People', cost: 24, blurb: 'Lockers and showers. Staff who can change and wash start every day happier.' },
  { id: 'training', name: 'Training Room', color: '#b0c4e8', group: 'People', cost: 30, quiet: true, blurb: 'People with nothing to do come here to learn. Skills rise over time.' },
  { id: 'wc', name: 'Restroom', color: '#bfe0e6', group: 'People', cost: 28, pub: true, blurb: 'For staff and visitors alike.' },
  { id: 'hall', name: 'Visitor Hall', color: '#e9d8b8', group: 'Public', cost: 16, pub: true, tech: 'tours', blurb: 'Public walkway. Put windows from it onto the interesting rooms.' },
  { id: 'reception', name: 'Reception', color: '#f0c9a0', group: 'Public', cost: 34, pub: true, tech: 'tours', blurb: 'Where factory tours start. Needs a staffed desk.' },
  { id: 'trophy', name: 'Trophy Room', color: '#e8cf7a', group: 'Public', cost: 40, pub: true, tech: 'tours', blurb: 'Silverware and history. Fans love it more the more you win.' },
  { id: 'shop', name: 'Team Store', color: '#f0a8a0', group: 'Public', cost: 34, pub: true, tech: 'merch', blurb: 'Caps, shirts and model cars for visiting fans.' },
  { id: 'lounge', name: 'Hospitality Lounge', color: '#c9b0e0', group: 'Public', cost: 48, pub: true, quiet: true, tech: 'hospitality', blurb: 'Keeps sponsors and their guests happy, and sells visitors a coffee.' },
  { id: 'commercial', name: 'Commercial Office', color: '#a8c9a0', group: 'People', cost: 38, quiet: true, blurb: 'The deal-makers who find and keep sponsors.' },
]
export const ROOM: Record<string, RoomType> = Object.fromEntries(ROOMS.map(r => [r.id, r]))

/* --- walls ---------------------------------------------------- */
export interface WallType { id: string; name: string; att: number; cost: number; color: string; tech?: string; blurb: string }
export const WALLS: WallType[] = [
  { id: 'stud', name: 'Stud wall', att: 22, cost: 0, color: '#eef0f2', blurb: 'Cheap. Sound goes straight through.' },
  { id: 'block', name: 'Blockwork', att: 33, cost: 45, color: '#c9cdd3', blurb: 'Solid. Stops most machine noise.' },
  { id: 'acoustic', name: 'Acoustic wall', att: 46, cost: 120, color: '#8d99a8', tech: 'acoustic', blurb: 'Lined and floated. Even a dyno becomes a murmur.' },
]
export const WALL: Record<string, WallType> = Object.fromEntries(WALLS.map(w => [w.id, w]))
export const DOOR_COST = 120, WINDOW_COST = 90

/* --- staff ---------------------------------------------------- */
export type RoleId = 'designer' | 'engineer' | 'technician' | 'machinist' | 'mechanic' | 'runner' | 'cleaner' | 'host' | 'marketer' | 'driver'
export interface RoleDef { id: RoleId; name: string; wage: number; shirt: string; pants: string; cap?: string; blurb: string }
export const ROLES: RoleDef[] = [
  { id: 'designer', name: 'Design Engineer', wage: 260, shirt: '#3a86ff', pants: '#2b3440', blurb: 'Draws the car and every upgrade. Skill decides how many design points land.' },
  { id: 'engineer', name: 'Race Engineer', wage: 280, shirt: '#f4f4f4', pants: '#2b3440', blurb: 'Runs the tunnel, rigs and dyno, inspects parts, prepares setups.' },
  { id: 'technician', name: 'Technician', wage: 210, shirt: '#2ec4b6', pants: '#39424e', blurb: 'Lays up carbon, builds models, assembles engines and electronics.' },
  { id: 'machinist', name: 'Machinist', wage: 220, shirt: '#e09f3e', pants: '#39424e', blurb: 'Runs the CNC machines and finishes parts.' },
  { id: 'mechanic', name: 'Mechanic', wage: 230, shirt: '#ff5a36', pants: '#22262b', cap: '#22262b', blurb: 'Builds karts, fits parts, repairs the cars, and is your pit crew on Sunday.' },
  { id: 'runner', name: 'Runner', wage: 140, shirt: '#ffd23f', pants: '#39424e', cap: '#39424e', blurb: 'Carries parts and materials so skilled people keep working.' },
  { id: 'cleaner', name: 'Cleaner', wage: 120, shirt: '#9b5de5', pants: '#39424e', blurb: 'Keeps rooms clean. Essential near the clean room.' },
  { id: 'host', name: 'Host', wage: 150, shirt: '#22262b', pants: '#22262b', blurb: 'Staffs reception, the store till and the lounge bar.' },
  { id: 'marketer', name: 'Commercial Manager', wage: 250, shirt: '#3ddc97', pants: '#2b3440', blurb: 'Finds sponsors and negotiates better deals.' },
  { id: 'driver', name: 'Driver', wage: 0, shirt: '#ffffff', pants: '#ffffff', cap: '#ff5a36', blurb: 'Drives on Sunday; trains in the simulator and gym in the week.' },
]
export const ROLE: Record<string, RoleDef> = Object.fromEntries(ROLES.map(r => [r.id, r]))

/* --- items ---------------------------------------------------- */
export type StationKind =
  | 'cad' | 'data' | 'model' | 'tunnel' | 'layup' | 'cure' | 'cnc' | 'trim' | 'engb' | 'elec' | 'dyno' | 'rig' | 'qc'
  | 'bay' | 'pit' | 'mat' | 'parts' | 'sim' | 'gym' | 'rest' | 'wc' | 'recdesk' | 'till' | 'bar' | 'comm' | 'kbench' | 'train' | 'kbuild' | 'kassy'

export interface ItemDef {
  id: string; name: string
  rooms: RoomTypeId[] | 'any' | 'outdoor'
  w: number; d: number; cost: number
  station?: StationKind
  tier?: number           // 0..3: speed and quality of the station
  cap?: number            // items held (cure, racks) or seats (rest)
  noise?: number          // dB while running
  hum?: number            // dB all the time
  dust?: number           // dust thrown out while running
  filter?: number         // dust removed all the time
  boost?: [StationKind, number]   // speeds that kind of station in the same room
  comfort?: number
  appeal?: number         // visitor interest
  cool?: number           // server racks it can cool
  upkeep?: number         // per day
  tech?: string
  blurb: string
}

const I = (id: string, name: string, rooms: ItemDef['rooms'], w: number, d: number, cost: number, rest: Partial<ItemDef>, blurb: string): ItemDef =>
  ({ id, name, rooms, w, d, cost, blurb, ...rest })

export const ITEMS: ItemDef[] = [
  // design
  I('drawdesk', 'Drawing Board', ['design'], 2, 1, 900, { station: 'cad', tier: 0 }, 'Pencil and paper. Slow, and fewer design points land.'),
  I('cad', 'CAD Desk', ['design'], 2, 1, 3200, { station: 'cad', tier: 1 }, 'A proper computer: faster work and more design points.'),
  I('cad2', 'Pro Workstation', ['design'], 2, 1, 9500, { station: 'cad', tier: 2, tech: 'cad2', upkeep: 20 }, 'Faster design work from the same designer.'),
  I('whiteboard', 'Whiteboard', ['design', 'raceeng', 'commercial'], 2, 1, 600, { boost: ['cad', 0.08] }, 'Design desks in the room work a little faster (max 2).'),
  I('datadesk', 'Telemetry Desk', ['raceeng'], 2, 1, 5200, { station: 'data', tier: 1 }, 'An engineer here improves the setup for the next race.'),
  I('opswall', 'Operations Wall', ['raceeng'], 3, 1, 26000, { tech: 'ops', upkeep: 40, hum: 40 }, 'Live strategy support from the factory: faster reactions on race day.'),
  I('cfd', 'CFD Rack', ['server'], 1, 1, 18000, { tech: 'cfd', hum: 72, upkeep: 90 }, 'Adds aero design work around the clock. Needs cooling: one air-con per three racks.'),
  I('aircon', 'Air-Con Unit', ['server'], 1, 1, 4500, { hum: 58, cool: 3, upkeep: 25 }, 'Cools up to three CFD racks.'),
  I('printer', '3D Printer', ['model'], 1, 1, 7000, { boost: ['model', 0.4], hum: 45 }, 'Model benches in the room work much faster.'),
  I('modelbench', 'Model Bench', ['model'], 2, 1, 4200, { station: 'model', tier: 1 }, 'A technician builds the scale model for a tunnel test.'),
  I('tunnel', 'Wind Tunnel (40%)', ['tunnel'], 3, 6, 120000, { station: 'tunnel', tier: 1, noise: 86, upkeep: 220 }, 'An engineer tests aero designs here. Good correlation.'),
  I('tunnel2', 'Wind Tunnel (60%)', ['tunnel'], 4, 8, 420000, { station: 'tunnel', tier: 2, noise: 90, upkeep: 500, tech: 'tunnel2' }, 'Bigger models, better answers, faster runs.'),
  // composites
  I('layup', 'Lay-up Table', ['clean'], 2, 1, 6000, { station: 'layup', tier: 1 }, 'A technician lays carbon into the mould.'),
  I('cutter', 'Ply Cutter', ['clean'], 2, 1, 14000, { boost: ['layup', 0.35], hum: 48, tech: 'cutter' }, 'Lay-up tables in the room work faster.'),
  I('hepa', 'HEPA Filter', ['clean', 'engine', 'qc'], 1, 1, 5500, { filter: 6, hum: 46, upkeep: 15 }, 'Scrubs dust out of the room.'),
  I('autoclave', 'Autoclave', ['machine'], 2, 2, 38000, { station: 'cure', tier: 1, cap: 2, noise: 62, upkeep: 60 }, 'Cures two carbon parts at a time, unattended.'),
  I('autoclave_l', 'Large Autoclave', ['machine'], 2, 3, 95000, { station: 'cure', tier: 2, cap: 4, noise: 64, upkeep: 110, tech: 'autoclave_l' }, 'Cures four parts at a time, and faster.'),
  // machine shop
  I('workbench', 'Assembly Bench', ['bay'], 2, 1, 700, { station: 'kassy', tier: 0, noise: 66 }, 'A mechanic puts a whole kart together here.'),
  I('lathe', 'Parts Lathe', ['machine'], 2, 1, 3500, { station: 'kbuild', tier: 1, noise: 76, dust: 40 }, 'A mechanic makes upgrade parts here.'),
  I('fabcell', 'Fabrication Cell', ['machine'], 2, 2, 24000, { station: 'kbuild', tier: 2, noise: 78, dust: 40, upkeep: 30 }, 'Faster work and more quality points than a lathe.'),
  I('testbench', 'Test Bench', ['machine', 'bay'], 2, 1, 4200, { station: 'kbench', tier: 1, noise: 70 }, 'A mechanic proves kart designs here before parts are made.'),
  I('cnc', 'CNC Mill', ['machine'], 2, 2, 42000, { station: 'cnc', tier: 1, noise: 80, dust: 55, upkeep: 50 }, 'A machinist cuts metal parts. Loud and dusty.'),
  I('cnc5', '5-Axis CNC', ['machine'], 2, 3, 130000, { station: 'cnc', tier: 2, noise: 78, dust: 45, upkeep: 110, tech: 'cnc5' }, 'Faster and more accurate.'),
  I('trim', 'Finishing Bench', ['machine'], 2, 1, 5200, { station: 'trim', tier: 1, noise: 74, dust: 40 }, 'Trims cured carbon parts to size.'),
  I('extractor', 'Dust Extractor', ['machine', 'model', 'stores', 'bay'], 1, 1, 6500, { filter: 5, hum: 66, upkeep: 15 }, 'Pulls dust out of a workshop before it wanders.'),
  // powertrain / test
  I('enginebench', 'Engine Build Stand', ['engine'], 2, 1, 16000, { station: 'engb', tier: 1 }, 'A technician assembles powertrain parts.'),
  I('elecbench', 'Electronics Bench', ['engine'], 2, 1, 12000, { station: 'elec', tier: 1 }, 'A technician builds looms, sensors and control units.'),
  I('dyno', 'Engine Dyno', ['test'], 2, 3, 150000, { station: 'dyno', tier: 1, noise: 100, upkeep: 240, tech: 'powertrain' }, 'An engineer proves powertrain designs. Deafening.'),
  I('rig', 'Seven-Post Rig', ['test'], 3, 3, 110000, { station: 'rig', tier: 1, noise: 84, upkeep: 160, tech: 'rig' }, 'An engineer shakes chassis and systems designs until they confess.'),
  I('cmm', 'Measuring Machine', ['qc'], 2, 2, 30000, { station: 'qc', tier: 1, upkeep: 30 }, 'An engineer inspects each part. Catches most faults.'),
  I('scanner', 'CT Scanner', ['qc'], 2, 2, 110000, { station: 'qc', tier: 2, upkeep: 90, tech: 'scanner', hum: 44 }, 'Sees inside the part. Catches nearly everything, quickly.'),
  // race bay
  I('kartstand', 'Kart Stand', ['bay'], 2, 2, 600, { station: 'bay', tier: 0, appeal: 2 }, 'One kart lives here. Too small for a racing car.'),
  I('carbay', 'Car Bay', ['bay'], 2, 4, 5000, { station: 'bay', tier: 1, appeal: 3 }, 'One car lives here. Holds a kart or a racing car.'),
  I('toolchest', 'Tool Chest', ['bay', 'machine'], 1, 1, 2400, { boost: ['bay', 0.12] }, 'Better tools: mechanics in the room work faster and build better (max 3).'),
  I('jig', 'Repair Jig', ['bay'], 2, 2, 9000, { boost: ['bay', 0.1], appeal: 1 }, 'Straightens bent cars: crash repairs take half the time.'),
  I('pitrig', 'Pit-Stop Rig', ['bay'], 3, 4, 22000, { station: 'pit', tier: 1, noise: 76, appeal: 3 }, 'Mechanics drill pit stops here. Every tenth counts on Sunday.'),
  // stores
  I('matrack', 'Materials Rack', ['stores'], 2, 1, 1800, { station: 'mat', cap: 30 }, 'Holds carbon, metal and electronics.'),
  I('partsrack', 'Parts Rack', ['stores', 'bay'], 2, 1, 1600, { station: 'parts', cap: 6 }, 'Holds finished parts and spares until a car is free.'),
  // sim / gym
  I('sim', 'Driver Simulator', ['sim'], 2, 3, 60000, { station: 'sim', tier: 1, hum: 50, upkeep: 60 }, 'A driver learns the next circuit.'),
  I('sim2', 'Motion Simulator', ['sim'], 3, 3, 240000, { station: 'sim', tier: 2, hum: 58, upkeep: 160, tech: 'sim2' }, 'Driver-in-the-loop. Twice the preparation per hour.'),
  I('treadmill', 'Treadmill', ['gym'], 1, 2, 2600, { station: 'gym', tier: 1, hum: 50 }, 'Driver fitness.'),
  I('weights', 'Weights', ['gym'], 2, 1, 3000, { station: 'gym', tier: 1 }, 'Driver fitness.'),
  I('reaction', 'Reaction Wall', ['gym'], 2, 1, 5200, { station: 'gym', tier: 2 }, 'Sharper reflexes: better fitness per session.'),
  // staff
  I('canteen', 'Canteen Table', ['staff'], 2, 2, 1200, { station: 'rest', cap: 4 }, 'Four people can take a break here.'),
  I('coffee', 'Coffee Machine', ['staff', 'design', 'raceeng', 'commercial'], 1, 1, 1500, { comfort: 6 }, 'Breaks in the room restore energy faster; offices like it too.'),
  I('lockers', 'Lockers', ['locker', 'staff', 'corridor', 'bay'], 2, 1, 900, { comfort: 4 }, 'A place for a coat and a helmet.'),
  I('vending', 'Vending Machine', ['staff', 'corridor', 'hall', 'reception'], 1, 1, 1100, { comfort: 3, hum: 40 }, 'Snacks. Small comfort.'),
  I('shower', 'Shower', ['locker'], 1, 1, 1600, { comfort: 5 }, 'A wash after a day in the workshop.'),
  I('cbench', 'Changing Bench', ['locker'], 2, 1, 400, { comfort: 3 }, 'Somewhere to sit and lace up.'),
  I('traindesk', 'Training Station', ['training'], 2, 1, 3800, { station: 'train', tier: 1 }, 'One person at a time studies here when they have no work.'),
  I('projector', 'Projector Screen', ['training', 'raceeng'], 2, 1, 2200, { boost: ['train', 0.3] }, 'Training stations in the room teach faster.'),
  I('toilet', 'Toilet Cubicle', ['wc'], 1, 1, 1400, { station: 'wc' }, 'One at a time.'),
  I('sink', 'Washbasin', ['wc'], 1, 1, 500, { comfort: 3 }, 'Keeps the restroom decent.'),
  // public
  I('recdesk', 'Reception Desk', ['reception'], 2, 1, 2800, { station: 'recdesk', tech: 'tours' }, 'A host here sells tour tickets.'),
  I('sofa', 'Sofa', ['reception', 'lounge', 'hall', 'trophy', 'staff'], 2, 1, 900, { comfort: 4, appeal: 0.5 }, 'Somewhere to wait.'),
  I('showcar', 'Show Car', ['reception', 'trophy', 'hall', 'shop'], 2, 4, 30000, { appeal: 6, tech: 'tours' }, 'A real car in your colours. Fans go straight to it.'),
  I('trophycab', 'Trophy Cabinet', ['trophy', 'reception'], 2, 1, 4000, { appeal: 2, tech: 'tours' }, 'Worth more the more silverware you have won.'),
  I('fame', 'Wall of Fame', ['trophy', 'hall', 'reception'], 2, 1, 2600, { appeal: 2, tech: 'tours' }, 'The story so far.'),
  I('till', 'Store Till', ['shop'], 2, 1, 2400, { station: 'till', tech: 'merch' }, 'A host here sells merchandise.'),
  I('merchrack', 'Clothing Rack', ['shop'], 1, 1, 1200, { appeal: 1, tech: 'merch' }, 'More to buy: bigger baskets.'),
  I('merchshelf', 'Model Shelf', ['shop'], 2, 1, 2000, { appeal: 1.5, tech: 'merch' }, 'Model cars and mugs.'),
  I('bar', 'Hospitality Bar', ['lounge'], 3, 1, 8000, { station: 'bar', tech: 'hospitality', hum: 42 }, 'A host here serves guests and visitors.'),
  I('loungeset', 'Lounge Seating', ['lounge'], 2, 2, 3200, { appeal: 2, comfort: 5, tech: 'hospitality' }, 'Sponsors like to sit down.'),
  I('bistro', 'Bistro Table', ['lounge', 'staff'], 1, 1, 600, { appeal: 0.8, comfort: 2 }, 'A quick coffee.'),
  I('commdesk', 'Commercial Desk', ['commercial'], 2, 1, 3600, { station: 'comm', tier: 1 }, 'A commercial manager works the phones here.'),
  I('meeting', 'Boardroom Table', ['commercial', 'lounge'], 3, 2, 7500, { boost: ['comm', 0.25], appeal: 1 }, 'Pitches land better: commercial desks in the room work faster.'),
  // anywhere
  I('plant', 'Plant', 'any', 1, 1, 250, { comfort: 4, appeal: 0.3 }, 'Greenery. People work better near it.'),
  I('cooler', 'Water Cooler', 'any', 1, 1, 450, { comfort: 5 }, 'Small comfort, big gossip.'),
  // outdoor
  I('sign', 'Team Sign', 'outdoor', 2, 1, 5000, { appeal: 3 }, 'Tells the road who lives here: more visitors.'),
  I('flag', 'Flagpole', 'outdoor', 1, 1, 800, { appeal: 0.6 }, 'Fly the colours.'),
  I('tree', 'Tree', 'outdoor', 1, 1, 300, { appeal: 0.3 }, 'Softens the car park.'),
  I('pine', 'Pine', 'outdoor', 1, 1, 300, { appeal: 0.3 }, 'Evergreen.'),
  I('bush', 'Bush', 'outdoor', 1, 1, 120, { appeal: 0.15 }, 'Cheap greenery.'),
  I('flowerbed', 'Flower Bed', 'outdoor', 2, 1, 400, { appeal: 0.5 }, 'A bit of colour by the door.'),
  I('obench', 'Bench', 'outdoor', 2, 1, 350, { appeal: 0.3, comfort: 2 }, 'A seat in the sun.'),
]
export const ITEM: Record<string, ItemDef> = Object.fromEntries(ITEMS.map(i => [i.id, i]))

/* --- car development ------------------------------------------ */
export type AreaId = 'aero' | 'chassis' | 'power' | 'systems'
export type MatId = 'carbon' | 'metal' | 'elec'
export const MATS: { id: MatId; name: string; price: number; color: string }[] = [
  { id: 'carbon', name: 'Carbon', price: 700, color: '#22262b' },
  { id: 'metal', name: 'Metal', price: 350, color: '#aeb6bf' },
  { id: 'elec', name: 'Electronics', price: 550, color: '#3ddc97' },
]
export interface StepDef { st: StationKind; role?: RoleId; hrs: number; mat?: Partial<Record<MatId, number>>; optional?: boolean; label: string }
export interface AreaDef {
  id: AreaId; name: string; icon: string; color: string; carry: 'wing' | 'metal' | 'engine' | 'crate'
  proto: StepDef[]; part: StepDef[]; kpart: StepDef[]; fitHrs: number; testName: string; tech?: string
  blurb: string
}
export const AREAS: AreaDef[] = [
  { id: 'aero', name: 'Aerodynamics', icon: '🪽', color: '#3a86ff', carry: 'wing', fitHrs: 1.5, testName: 'Wind tunnel',
    proto: [{ st: 'model', role: 'technician', hrs: 2, label: 'Build model' }, { st: 'tunnel', role: 'engineer', hrs: 3, label: 'Tunnel test' }],
    part: [{ st: 'layup', role: 'technician', hrs: 2.5, mat: { carbon: 2 }, label: 'Lay-up' }, { st: 'cure', hrs: 4, label: 'Cure' }, { st: 'trim', role: 'machinist', hrs: 1, label: 'Trim' }, { st: 'qc', role: 'engineer', hrs: 0.75, optional: true, label: 'Inspect' }],
    kpart: [{ st: 'kbuild', role: 'mechanic', hrs: 3, label: 'Build bodywork' }],
    blurb: 'Wings and floor. Matters most on twisty, high-downforce circuits.' },
  { id: 'chassis', name: 'Chassis', icon: '🛞', color: '#ffd23f', carry: 'metal', fitHrs: 3, testName: 'Seven-post rig',
    proto: [{ st: 'cnc', role: 'machinist', hrs: 1.5, mat: { metal: 1 }, label: 'Prototype' }, { st: 'rig', role: 'engineer', hrs: 3, label: 'Rig test' }],
    part: [{ st: 'layup', role: 'technician', hrs: 3, mat: { carbon: 3 }, label: 'Lay-up' }, { st: 'cure', hrs: 5, label: 'Cure' }, { st: 'cnc', role: 'machinist', hrs: 1.5, mat: { metal: 1 }, label: 'Machine' }, { st: 'qc', role: 'engineer', hrs: 0.75, optional: true, label: 'Inspect' }],
    kpart: [{ st: 'kbuild', role: 'mechanic', hrs: 4, label: 'Build chassis' }],
    blurb: 'Suspension, weight and balance. Matters everywhere, most on street circuits.' },
  { id: 'power', name: 'Powertrain', icon: '🔥', color: '#ff5a36', carry: 'engine', fitHrs: 2.5, testName: 'Dyno', tech: 'powertrain',
    proto: [{ st: 'cnc', role: 'machinist', hrs: 2, mat: { metal: 2 }, label: 'Prototype' }, { st: 'engb', role: 'technician', hrs: 2, label: 'Assemble' }, { st: 'dyno', role: 'engineer', hrs: 4, label: 'Dyno test' }],
    part: [{ st: 'cnc', role: 'machinist', hrs: 2.5, mat: { metal: 2 }, label: 'Machine' }, { st: 'engb', role: 'technician', hrs: 2.5, label: 'Assemble' }, { st: 'qc', role: 'engineer', hrs: 0.75, optional: true, label: 'Inspect' }],
    kpart: [{ st: 'kbuild', role: 'mechanic', hrs: 4, label: 'Tune engine' }],
    blurb: 'Your own engine work on top of the supplied unit. Matters most on power circuits.' },
  { id: 'systems', name: 'Systems', icon: '⚙️', color: '#3ddc97', carry: 'crate', fitHrs: 1.5, testName: 'Seven-post rig',
    proto: [{ st: 'elec', role: 'technician', hrs: 2, mat: { elec: 1 }, label: 'Prototype' }, { st: 'rig', role: 'engineer', hrs: 2, label: 'Rig test' }],
    part: [{ st: 'cnc', role: 'machinist', hrs: 1, mat: { metal: 1 }, label: 'Machine' }, { st: 'elec', role: 'technician', hrs: 2, mat: { elec: 2 }, label: 'Assemble' }, { st: 'qc', role: 'engineer', hrs: 0.75, optional: true, label: 'Inspect' }],
    kpart: [{ st: 'kbuild', role: 'mechanic', hrs: 3, label: 'Build' }],
    blurb: 'Gearbox, hydraulics, electronics. A little pace and a lot of reliability.', tech: 'systems' },
]
/** a whole kart, put together on the assembly bench */
export const KASSY: StepDef[] = [{ st: 'kassy', role: 'mechanic', hrs: 4, label: 'Assemble kart' }]
/** karts are tested on one simple bench, whatever the part */
export const KPROTO: StepDef[] = [{ st: 'kbench', role: 'mechanic', hrs: 2, label: 'Bench test' }]
export const AREA: Record<string, AreaDef> = Object.fromEntries(AREAS.map(a => [a.id, a]))

export interface SizeDef { id: 'S' | 'M' | 'L'; name: string; pts: number; gain: number; cost: number; bub: number; blurb: string }
export const SIZES: SizeDef[] = [
  { id: 'S', name: 'Tweak', pts: 40, gain: 70, cost: 6000, bub: 3, blurb: 'Quick and safe.' },
  { id: 'M', name: 'Upgrade', pts: 130, gain: 160, cost: 16000, bub: 5, blurb: 'The bread and butter.' },
  { id: 'L', name: 'New concept', pts: 270, gain: 310, cost: 38000, bub: 8, blurb: 'Slow, dear, and can transform the car.' },
]

/* --- technology ------------------------------------------------ */
export interface TechDef { id: string; name: string; cost: number; days: number; req?: string[]; fans?: number; blurb: string }
export const TECHS: TechDef[] = [
  { id: 'acoustic', name: 'Acoustic Construction', cost: 15000, days: 2, blurb: 'Unlocks acoustic walls, the cure for noisy neighbours.' },
  { id: 'cutter', name: 'Automated Ply Cutting', cost: 12000, days: 2, blurb: 'Unlocks the ply cutter for faster lay-up.' },
  { id: 'systems', name: 'Systems Department', cost: 25000, days: 3, blurb: 'Develop your own gearbox, hydraulics and electronics: a fourth area to upgrade.' },
  { id: 'rig', name: 'Seven-Post Rig', cost: 30000, days: 3, blurb: 'Test chassis and systems designs before building them.' },
  { id: 'cad2', name: 'Pro Workstations', cost: 20000, days: 2, blurb: 'Faster design desks.' },
  { id: 'tours', name: 'Factory Tours', cost: 10000, days: 2, blurb: 'Open the doors: reception, visitor halls, trophy room.' },
  { id: 'merch', name: 'Merchandise Licence', cost: 12000, days: 2, req: ['tours'], blurb: 'Unlocks the team store.' },
  { id: 'hospitality', name: 'Hospitality Programme', cost: 20000, days: 3, req: ['tours'], blurb: 'Unlocks the lounge. Sponsors stay happier, visitors spend more.' },
  { id: 'cfd', name: 'CFD Cluster', cost: 45000, days: 4, req: ['cad2'], blurb: 'Unlocks the server room: aero design work around the clock.' },
  { id: 'powertrain', name: 'Powertrain Programme', cost: 80000, days: 5, blurb: 'Develop your own engine upgrades: powertrain shop and dyno.' },
  { id: 'scanner', name: 'CT Inspection', cost: 40000, days: 3, blurb: 'Unlocks the CT scanner.' },
  { id: 'autoclave_l', name: 'Large Autoclaves', cost: 35000, days: 3, blurb: 'Cure four parts at once.' },
  { id: 'cnc5', name: '5-Axis Machining', cost: 50000, days: 4, blurb: 'Unlocks the 5-axis CNC.' },
  { id: 'ops', name: 'Remote Operations', cost: 40000, days: 3, blurb: 'Unlocks the operations wall: quicker pit calls on race day.' },
  { id: 'sim2', name: 'Motion Simulation', cost: 90000, days: 5, blurb: 'Unlocks the motion simulator.' },
  { id: 'tunnel2', name: '60% Tunnel Licence', cost: 150000, days: 6, blurb: 'Unlocks the big wind tunnel.' },
]
export const TECH: Record<string, TechDef> = Object.fromEntries(TECHS.map(t => [t.id, t]))

/* --- series, rivals, people ------------------------------------ */
export interface TierDef {
  id: number; name: string; short: string; kart?: boolean
  cars: number            // cars each team runs
  entry: number           // fee to enter a season
  money: number           // multiplier on prize, sponsor and project money
  prizePerPoint: number; appearance: number; titlePrize: number
  /** rival total pace in ms at the start of a season: [best, worst] */
  field: [number, number]
  dev: [number, number]   // ms gained per race: [best, worst]
  travel: number          // cost per race
  engine: { name: string; level: number; rel: number; fee: number }[]
}
export const TIERS: TierDef[] = [
  { id: 1, name: 'County Kart Cup', short: 'KART', kart: true, cars: 1, entry: 1500, money: 0.3, prizePerPoint: 420, appearance: 4200, titlePrize: 16000, field: [290, -130], dev: [31, 11], travel: 700,
    engine: [{ name: 'Club engine', level: -40, rel: 0.0, fee: 500 }, { name: 'Tuned engine', level: 40, rel: 0.01, fee: 1600 }, { name: 'Blueprinted engine', level: 110, rel: 0.02, fee: 3600 }] },
  { id: 2, name: 'National Kart Championship', short: 'NAT', kart: true, cars: 2, entry: 6000, money: 0.55, prizePerPoint: 800, appearance: 7000, titlePrize: 45000, field: [600, 100], dev: [48, 18], travel: 2400,
    engine: [{ name: 'Sealed spec engine', level: -40, rel: 0.0, fee: 1500 }, { name: 'Tuner-built engine', level: 60, rel: 0.01, fee: 4500 }, { name: 'Factory race engine', level: 150, rel: 0.02, fee: 9500 }] },
  { id: 3, name: 'Club Formula', short: 'CF', cars: 2, entry: 20000, money: 1, prizePerPoint: 1800, appearance: 14000, titlePrize: 120000, field: [700, 60], dev: [70, 26], travel: 6000,
    engine: [{ name: 'Crate engine', level: -60, rel: 0.0, fee: 4000 }, { name: 'Tuned customer unit', level: 60, rel: 0.01, fee: 11000 }, { name: 'Works-spec lease', level: 170, rel: 0.02, fee: 24000 }] },
  { id: 4, name: 'Continental GP2', short: 'GP2', cars: 2, entry: 60000, money: 2.6, prizePerPoint: 5200, appearance: 40000, titlePrize: 450000, field: [1500, 650], dev: [138, 55], travel: 18000,
    engine: [{ name: 'Customer unit', level: 80, rel: 0.0, fee: 14000 }, { name: 'Year-old works unit', level: 230, rel: 0.01, fee: 34000 }, { name: 'Works partnership', level: 380, rel: 0.02, fee: 70000 }] },
  { id: 5, name: 'Formula Apex World Championship', short: 'APEX', cars: 2, entry: 200000, money: 7, prizePerPoint: 10000, appearance: 90000, titlePrize: 1500000, field: [3100, 1850], dev: [285, 110], travel: 60000,
    engine: [{ name: 'Customer power unit', level: 300, rel: 0.0, fee: 60000 }, { name: 'Works-spec power unit', level: 520, rel: 0.01, fee: 130000 }, { name: 'Exclusive works deal', level: 720, rel: 0.02, fee: 260000 }] },
]

export interface RivalDef { id: string; name: string; color: string; color2: string; rank: number; like: 'power' | 'downforce' | 'balanced' | 'street' }
/** rank 0 = the series favourite. Each tier uses nine of these. */
export const RIVALS: RivalDef[] = [
  { id: 'meridian', name: 'Meridian GP', color: '#00a8a8', color2: '#0b2b33', rank: 0, like: 'balanced' },
  { id: 'rosso', name: 'Scuderia Vento', color: '#d62828', color2: '#ffd23f', rank: 1, like: 'power' },
  { id: 'kite', name: 'Kite Racing', color: '#3a0ca3', color2: '#f72585', rank: 2, like: 'downforce' },
  { id: 'aldgate', name: 'Aldgate Motorsport', color: '#f77f00', color2: '#1d3557', rank: 3, like: 'street' },
  { id: 'nordwind', name: 'Nordwind', color: '#2a9d8f', color2: '#e9c46a', rank: 4, like: 'power' },
  { id: 'halcyon', name: 'Halcyon Engineering', color: '#577590', color2: '#f9c74f', rank: 5, like: 'downforce' },
  { id: 'tsuru', name: 'Tsuru Works', color: '#e5e5e5', color2: '#bc4749', rank: 6, like: 'balanced' },
  { id: 'cobalt', name: 'Cobalt Lane', color: '#1d4ed8', color2: '#93c5fd', rank: 7, like: 'street' },
  { id: 'pampas', name: 'Equipo Pampas', color: '#7cb518', color2: '#fb6107', rank: 8, like: 'power' },
]

export const FIRST = ['Ana', 'Ben', 'Chidi', 'Dara', 'Elif', 'Finn', 'Gia', 'Hugo', 'Ines', 'Jun', 'Kofi', 'Lena', 'Mateo', 'Nia', 'Omar', 'Petra', 'Quinn', 'Rafa', 'Suki', 'Tomas', 'Uma', 'Viktor', 'Wren', 'Xavi', 'Yara', 'Zane', 'Mila', 'Noor', 'Idris', 'Tess', 'Arlo', 'Bea', 'Cato', 'Devi', 'Emre', 'Freya']
export const LAST = ['Okafor', 'Lindqvist', 'Moreau', 'Tanaka', 'Castell', 'Brandt', 'Halloran', 'Petrov', 'Salgado', 'Nakamura', 'Ferrand', 'Oduya', 'Varga', 'Kessler', 'Marchetti', 'Rautio', 'Suleiman', 'Whitlock', 'Ibarra', 'Dvorak', 'Achterberg', 'Lucero', 'Hartmann', 'Sorensen', 'Bellamy', 'Quintero', 'Maalouf', 'Stavros', 'Yilmaz', 'Coelho', 'Novak', 'Aaltonen', 'Greaves', 'Hoshino', 'Vermeer', 'Zubiri']

export type BuffId = 'design' | 'quality' | 'power' | 'money' | 'fans' | 'travel' | 'reliab'
export const BUFF: Record<BuffId, { name: string; text: string }> = {
  design: { name: 'Design know-how', text: 'more 💡 design points land' },
  quality: { name: 'Precision tooling', text: 'more 🔧 quality points land' },
  power: { name: 'Engine partner', text: 'extra straight-line pace' },
  money: { name: 'Financial backing', text: 'bigger prize cheques' },
  fans: { name: 'Brand reach', text: 'fans grow faster' },
  travel: { name: 'Logistics', text: 'cheaper travel to races' },
  reliab: { name: 'Reliability', text: 'fewer breakdowns' },
}
export const SECTOR_BUFF: Record<string, BuffId> = { Energy: 'power', Tools: 'quality', Software: 'design', Luxury: 'fans', Finance: 'money', Drinks: 'fans', Oils: 'reliab', Gaming: 'design', Travel: 'travel', Telecoms: 'fans', Apparel: 'fans', Security: 'reliab', Tailoring: 'money', Freight: 'travel', Insurance: 'money', Industry: 'quality', 'Motor trade': 'quality' }
export const LOGOS = ['⚡', '🦅', '🔥', '⭐', '🐺', '🦈', '🚀', '👑', '🐝', '🌀', '🏔️', '♠️']
export interface SponsorDef { name: string; sector: string; color: string }
export const SPONSORS: SponsorDef[] = [
  { name: 'Voltaro Energy', sector: 'Energy', color: '#ffd23f' }, { name: 'Kestrel Tools', sector: 'Tools', color: '#ff5a36' },
  { name: 'Nimbra Cloud', sector: 'Software', color: '#3a86ff' }, { name: 'Orbis Watches', sector: 'Luxury', color: '#c9a227' },
  { name: 'Halden Private Bank', sector: 'Finance', color: '#1d3557' }, { name: 'Brio Coffee', sector: 'Drinks', color: '#8d5524' },
  { name: 'Tarn Lubricants', sector: 'Oils', color: '#2ec4b6' }, { name: 'Pixelbyte Games', sector: 'Gaming', color: '#9b5de5' },
  { name: 'Aerolune Airways', sector: 'Travel', color: '#577590' }, { name: 'Sablecom', sector: 'Telecoms', color: '#f72585' },
  { name: 'Fennec Sportswear', sector: 'Apparel', color: '#f77f00' }, { name: 'Corvid Security', sector: 'Security', color: '#39424e' },
  { name: 'Lumenix Batteries', sector: 'Energy', color: '#3ddc97' }, { name: 'Marlow & Finch', sector: 'Tailoring', color: '#6d597a' },
  { name: 'Zestra Cola', sector: 'Drinks', color: '#d62828' }, { name: 'Quarry Logistics', sector: 'Freight', color: '#a9a08f' },
  { name: 'Tidewater Insurance', sector: 'Insurance', color: '#219ebc' }, { name: 'Ostrava Steel', sector: 'Industry', color: '#8d99a8' },
]

/* --- scenarios -------------------------------------------------- */
export type Objective =
  | { kind: 'points'; n: number }            // points scored in one season
  | { kind: 'champPos'; n: number }          // final championship position at or above n
  | { kind: 'wins'; n: number }              // race wins in total
  | { kind: 'podiums'; n: number }
  | { kind: 'money'; n: number }
  | { kind: 'fans'; n: number }
  | { kind: 'visitors'; n: number }          // visitors in one week
  | { kind: 'tourRating'; n: number }        // 0..5
  | { kind: 'sponsors'; n: number }          // signed at once
  | { kind: 'level'; area: AreaId; n: number }   // ms gained in an area on the best car
  | { kind: 'pit'; n: number }               // average stop at or under n seconds
  | { kind: 'quietWeeks'; n: number }        // consecutive weeks with no noise fine while owning a dyno or tunnel
  | { kind: 'debtFree' }
  | { kind: 'promoted'; tier: number }
  | { kind: 'worldChamp' }

export interface Goal { medal: 'bronze' | 'silver' | 'gold'; title: string; text: string; obj: Objective }

export interface Layout {
  rooms: [RoomTypeId, number, number, number, number, string?][]   // type, x, z, w, d, wall
  doors: [number, number, 'N' | 'E' | 'S' | 'W'][]
  windows?: [number, number, 'N' | 'E' | 'S' | 'W'][]
  items: [string, number, number, number?][]                          // id, x, z, quarter turns
}

export interface LandDef { name: string; w: number; d: number; cost: number; tier: number; blurb: string }
export interface ScenarioDef {
  id: string; name: string; icon: string; tier: number; rounds: number
  w: number; d: number; gateX: number
  money: number; debt?: number; fans: number
  car: Record<AreaId, number>       // starting level in ms
  engine: number                    // index into the tier's engine list
  techs: string[]
  staff: Partial<Record<RoleId, number>>   // starting headcount
  staffSkill: number
  layout: Layout | null
  rocks?: [number, number, number, number][]   // unbuildable rectangles
  noiseLimit?: number               // dB allowed at the boundary
  budgetCap?: number                // development spend allowed per season
  seasons: number                   // seasons before the scenario is judged over
  promotion?: boolean
  intro: string; brief: string
  goals: Goal[]
  needs?: string                    // scenario id that must have a bronze first
  fromScratch?: boolean             // no car, no staff, not entered in a series: the guided start
  lands?: LandDef[]                 // premises you grow into; without it the whole plot is yours
  pre?: number                      // days before the first race week of season one (default 7)
  layoutAt?: [number, number]       // where the starting layout sits
  roundsByTier?: number[]           // races a season in each series
}

const STARTER: Layout = {
  rooms: [['bay', 4, 6, 8, 7], ['stores', 12, 9, 4, 4], ['design', 12, 4, 5, 5], ['staff', 4, 2, 5, 4], ['corridor', 9, 2, 3, 4], ['wc', 9, 0, 3, 2]],
  doors: [[7, 12, 'S'], [11, 10, 'E'], [9, 6, 'N'], [8, 3, 'E'], [11, 4, 'E'], [10, 2, 'N'], [14, 9, 'N']],
  windows: [[13, 4, 'N'], [15, 4, 'N'], [5, 2, 'N'], [7, 2, 'N'], [16, 6, 'E']],
  items: [['carbay', 5, 7, 0], ['carbay', 8, 7, 0], ['toolchest', 4, 6, 0], ['matrack', 12, 12, 0], ['partsrack', 14, 12, 0], ['cad', 12, 5, 1], ['cad', 15, 6, 3], ['canteen', 5, 3, 0], ['coffee', 4, 2, 0], ['toilet', 9, 0, 0], ['sink', 11, 0, 0]],
}

/** a rented garage for two karts: fits a 16 x 12 plot */
const GARAGE: Layout = {
  rooms: [['bay', 0, 5, 8, 7], ['stores', 8, 8, 4, 4], ['design', 8, 4, 5, 4], ['staff', 0, 1, 5, 4], ['wc', 5, 2, 3, 3]],
  doors: [[3, 11, 'S'], [7, 9, 'E'], [7, 6, 'E'], [2, 5, 'N'], [6, 5, 'N']],
  windows: [[9, 4, 'N'], [11, 4, 'N'], [1, 1, 'N'], [3, 1, 'N']],
  items: [['carbay', 1, 6, 0], ['carbay', 4, 6, 0], ['toolchest', 0, 5, 0], ['matrack', 8, 11, 0], ['partsrack', 10, 11, 0], ['cad', 10, 4, 0], ['canteen', 1, 2, 0], ['coffee', 0, 1, 0], ['toilet', 5, 2, 0], ['sink', 7, 2, 0]],
}

const GIANT: Layout = {
  rooms: [
    ['bay', 3, 3, 9, 8], ['test', 12, 3, 6, 6], ['design', 18, 3, 7, 6], ['machine', 25, 3, 8, 7], ['clean', 33, 3, 6, 5],
    ['corridor', 12, 9, 13, 2], ['stores', 3, 11, 5, 5], ['model', 8, 11, 5, 5], ['tunnel', 13, 11, 6, 10], ['staff', 33, 14, 6, 6],
    ['raceeng', 19, 11, 6, 5], ['qc', 25, 10, 5, 5], ['sim', 19, 16, 6, 5], ['corridor', 30, 10, 3, 10], ['commercial', 25, 15, 5, 5], ['wc', 33, 8, 4, 3], ['corridor', 33, 11, 6, 3], ['engine', 3, 16, 10, 5],
  ],
  doors: [[7, 10, 'S'], [14, 8, 'S'], [20, 8, 'S'], [26, 9, 'S'], [32, 5, 'E'], [5, 11, 'N'], [10, 11, 'N'], [15, 11, 'N'], [21, 11, 'N'], [29, 12, 'E'], [21, 15, 'S'], [30, 17, 'W'], [32, 16, 'E'], [34, 10, 'S'], [32, 12, 'E'], [16, 20, 'S'], [5, 15, 'S'], [24, 13, 'E'], [3, 6, 'W'], [36, 13, 'S']],
  windows: [[19, 3, 'N'], [21, 3, 'N'], [23, 3, 'N'], [35, 19, 'S'], [37, 19, 'S']],
  items: [
    ['carbay', 4, 4, 0], ['carbay', 7, 4, 0], ['pitrig', 9, 4, 0], ['toolchest', 3, 3, 0], ['dyno', 13, 4, 0], ['rig', 15, 5, 0],
    ['cad', 19, 4, 0], ['cad', 22, 4, 0], ['cad', 19, 7, 2], ['cad', 22, 7, 2], ['cnc', 26, 4, 0], ['cnc', 29, 4, 0], ['autoclave', 26, 7, 0], ['trim', 30, 8, 0],
    ['layup', 34, 4, 0], ['layup', 36, 6, 0], ['matrack', 3, 12, 0], ['matrack', 3, 14, 0], ['partsrack', 6, 14, 0], ['modelbench', 9, 12, 0], ['printer', 12, 15, 0],
    ['tunnel', 14, 12, 0], ['canteen', 34, 15, 0], ['canteen', 37, 17, 0], ['coffee', 33, 19, 0], ['datadesk', 20, 12, 0], ['cmm', 26, 11, 0], ['sim', 20, 17, 0],
    ['commdesk', 26, 16, 0], ['toilet', 33, 8, 0], ['toilet', 34, 8, 0], ['sink', 36, 8, 0], ['enginebench', 4, 17, 0], ['elecbench', 8, 17, 0],
  ],
}

const ZERO: Record<AreaId, number> = { aero: 0, chassis: 0, power: 0, systems: 0 }

export const SCENARIOS: ScenarioDef[] = [
  { id: 'career', name: 'From Karts to the Top', icon: '🏁', tier: 1, rounds: 6, roundsByTier: [6, 6, 7, 8, 9], w: 48, d: 32, gateX: 24, money: 36000, fans: 60,
    car: { aero: 0, chassis: 0, power: 0, systems: 0 }, engine: 0, techs: [], staffSkill: 2,
    staff: {}, layout: null, seasons: 99, promotion: true, fromScratch: true,
    lands: [
      { name: 'Empty lot', w: 16, d: 12, cost: 0, tier: 1, blurb: 'A patch of concrete behind the petrol station.' },
      { name: 'Trading-estate unit', w: 26, d: 18, cost: 32000, tier: 1, blurb: 'A proper workshop with space for a machine shop and an office.' },
      { name: 'Race works', w: 36, d: 24, cost: 180000, tier: 2, blurb: 'A real factory: clean room, test cells, a design floor.' },
      { name: 'Technology campus', w: 46, d: 29, cost: 1400000, tier: 4, blurb: 'Wind tunnel, simulator hall, visitor centre. Everything a world champion needs.' },
    ],
    intro: 'An empty lot, a little money and an idea. The world championship is five ladders up.',
    brief: 'Build a garage and an office, hire an engineer to design a kart and a mechanic to build it, find a driver and enter the county cup. Everything else unlocks as you go.',
    goals: [
      { medal: 'bronze', title: 'Out of the county', text: 'Win promotion to the National Kart Championship', obj: { kind: 'promoted', tier: 2 } },
      { medal: 'silver', title: 'Real racing cars', text: 'Win promotion to GP2', obj: { kind: 'promoted', tier: 4 } },
      { medal: 'gold', title: 'Apex', text: 'Win the Formula Apex world championship', obj: { kind: 'worldChamp' } },
    ] },
  { id: 'arches', name: 'The Lock-Up', icon: '🔧', tier: 3, rounds: 6, w: 30, d: 22, gateX: 14, money: 190000, fans: 300,
    car: { aero: 40, chassis: 60, power: 0, systems: 0 }, engine: 0, techs: [], staffSkill: 2,
    staff: { designer: 1, mechanic: 2, runner: 1 }, layout: STARTER, seasons: 2,
    intro: 'Two second-hand cars, a rented unit and a dream.',
    brief: 'You have a race bay, a tiny design office and not much else. Build a clean room and a machine shop, design your first upgrades and get them onto the cars before the transporter leaves each Friday.',
    goals: [
      { medal: 'bronze', title: 'On the board', text: 'Score 20 points in a season', obj: { kind: 'points', n: 20 } },
      { medal: 'silver', title: 'Proper outfit', text: 'Finish a season in the top 4', obj: { kind: 'champPos', n: 4 } },
      { medal: 'gold', title: 'First champagne', text: 'Win a race', obj: { kind: 'wins', n: 1 } },
    ] },
  { id: 'neighbours', name: 'Noisy Neighbours', icon: '🏘️', tier: 3, rounds: 7, w: 26, d: 20, gateX: 12, money: 420000, fans: 800,
    car: { aero: 120, chassis: 120, power: 0, systems: 0 }, engine: 1, techs: ['powertrain', 'acoustic'], staffSkill: 3,
    staff: { designer: 2, engineer: 1, technician: 1, machinist: 1, mechanic: 2, runner: 1 }, layout: STARTER, noiseLimit: 58, seasons: 2,
    intro: 'The council measured your dyno from the pavement.', needs: 'arches',
    brief: 'You have an engine programme and houses on every side. Anything louder than 58 dB at the fence earns a fine each day. Bury the loud rooms in the middle, use heavy walls, and keep doors off the outside.',
    goals: [
      { medal: 'bronze', title: 'Our own horsepower', text: 'Gain 150 ms from your own powertrain work', obj: { kind: 'level', area: 'power', n: 150 } },
      { medal: 'silver', title: 'Good neighbours', text: 'Run a dyno or tunnel for 4 weeks in a row without a noise fine', obj: { kind: 'quietWeeks', n: 4 } },
      { medal: 'gold', title: 'Quiet champions', text: 'Win the championship', obj: { kind: 'champPos', n: 1 } },
    ] },
  { id: 'opendoors', name: 'Open Doors', icon: '🎟️', tier: 3, rounds: 7, w: 36, d: 24, gateX: 18, money: 300000, fans: 2500,
    car: { aero: 140, chassis: 140, power: 0, systems: 0 }, engine: 1, techs: ['tours'], staffSkill: 3,
    staff: { designer: 2, technician: 1, machinist: 1, mechanic: 2, runner: 1, host: 1 }, layout: STARTER, seasons: 3,
    intro: 'The fans want in. So do the sponsors.', needs: 'arches',
    brief: 'A much-loved little team with no money. Build a visitor route with windows onto the action, a trophy room and a store, and let the fans pay for the car.',
    goals: [
      { medal: 'bronze', title: 'A queue at the door', text: 'Welcome 80 visitors in one week', obj: { kind: 'visitors', n: 80 } },
      { medal: 'silver', title: 'Worth the trip', text: 'Reach a 4-star tour rating with 3 sponsors signed', obj: { kind: 'tourRating', n: 4 } },
      { medal: 'gold', title: 'The people’s team', text: 'Reach 20,000 fans', obj: { kind: 'fans', n: 20000 } },
    ] },
  { id: 'cleansheet', name: 'The Clean Sheet', icon: '📐', tier: 4, rounds: 8, w: 42, d: 28, gateX: 20, money: 1500000, fans: 6000,
    car: { ...ZERO }, engine: 0, techs: ['cad2', 'cutter', 'tours'], staffSkill: 3,
    staff: {}, layout: null, seasons: 2, pre: 21,
    intro: 'An empty field, a full bank account, one winter.', needs: 'arches',
    brief: 'A new entry in GP2 with new rules: every car starts from nothing. There is no building and no staff. Design the whole factory from a bare plot before the first race.',
    goals: [
      { medal: 'bronze', title: 'A real car', text: 'Gain 400 ms in aerodynamics', obj: { kind: 'level', area: 'aero', n: 400 } },
      { medal: 'silver', title: 'Regulars', text: 'Take 3 podiums', obj: { kind: 'podiums', n: 3 } },
      { medal: 'gold', title: 'Right first time', text: 'Win the championship', obj: { kind: 'champPos', n: 1 } },
    ] },
  { id: 'twoseconds', name: 'Two Seconds', icon: '⏱️', tier: 4, rounds: 8, w: 34, d: 24, gateX: 16, money: 600000, fans: 5000,
    car: { aero: 520, chassis: 500, power: 0, systems: 60 }, engine: 1, techs: ['systems', 'rig', 'cutter'], staffSkill: 3,
    staff: { designer: 2, engineer: 1, technician: 2, machinist: 1, mechanic: 3, runner: 1 }, layout: STARTER, seasons: 2,
    intro: 'A quick car that loses every race in the pit lane.', needs: 'arches',
    brief: 'The car is good and the pit stops are a comedy. Mechanics have only so many hours a week: parts to fit, cars to service, stops to drill. Lay the bay out so nothing is wasted.',
    goals: [
      { medal: 'bronze', title: 'No more fumbles', text: 'Average pit stop of 3.2 s or better', obj: { kind: 'pit', n: 3.2 } },
      { medal: 'silver', title: 'Drilled', text: 'Average pit stop of 2.6 s or better', obj: { kind: 'pit', n: 2.6 } },
      { medal: 'gold', title: 'Won in the lane', text: 'Win 3 races', obj: { kind: 'wins', n: 3 } },
    ] },
  { id: 'budgetcap', name: 'The Cap', icon: '🧮', tier: 4, rounds: 8, w: 36, d: 26, gateX: 18, money: 800000, fans: 9000,
    car: { aero: 600, chassis: 560, power: 0, systems: 100 }, engine: 1, techs: ['systems', 'rig', 'cad2', 'cutter', 'tours'], staffSkill: 3,
    staff: { designer: 3, engineer: 2, technician: 2, machinist: 2, mechanic: 3, runner: 2, cleaner: 1 }, layout: STARTER, budgetCap: 420000, seasons: 2,
    intro: 'Everyone gets the same money. Spend yours better.', needs: 'cleansheet',
    brief: 'Development spending — designs and parts — is capped each season. A faulty part is money burnt, an untested design is a gamble. Test everything, inspect everything.',
    goals: [
      { medal: 'bronze', title: 'Within the rules', text: 'Score 80 points in a season', obj: { kind: 'points', n: 80 } },
      { medal: 'silver', title: 'Efficient', text: 'Finish a season in the top 3', obj: { kind: 'champPos', n: 3 } },
      { medal: 'gold', title: 'Cap kings', text: 'Win the championship', obj: { kind: 'champPos', n: 1 } },
    ] },
  { id: 'giant', name: 'Fallen Giant', icon: '🏚️', tier: 5, rounds: 8, w: 46, d: 30, gateX: 22, money: 900000, debt: 6000000, fans: 60000,
    car: { aero: 1100, chassis: 1050, power: 150, systems: 200 }, engine: 0, techs: ['powertrain', 'systems', 'rig', 'cad2', 'cutter', 'tours', 'cfd'], staffSkill: 3,
    staff: { designer: 4, engineer: 3, technician: 3, machinist: 2, mechanic: 4, runner: 1, cleaner: 1, marketer: 1 }, layout: GIANT, seasons: 3,
    intro: 'Seven titles on the wall. Last place on the grid.', needs: 'cleansheet',
    brief: 'A famous team, a badly planned factory and a mountain of debt. The dyno shares a wall with the designers, the clean room opens onto the machine shop, and the canteen is a hike away. Tear it up and put it right.',
    goals: [
      { medal: 'bronze', title: 'Off the back row', text: 'Finish a season in the top 6', obj: { kind: 'champPos', n: 6 } },
      { medal: 'silver', title: 'Paid in full', text: 'Clear the debt', obj: { kind: 'debtFree' } },
      { medal: 'gold', title: 'The giant wakes', text: 'Take 4 podiums', obj: { kind: 'podiums', n: 4 } },
    ] },
  { id: 'worldtitle', name: 'World Title', icon: '👑', tier: 5, rounds: 9, w: 48, d: 32, gateX: 24, money: 4000000, fans: 30000,
    car: { aero: 900, chassis: 900, power: 0, systems: 150 }, engine: 1, techs: ['systems', 'rig', 'cad2', 'cutter', 'tours', 'merch'], staffSkill: 4,
    staff: { designer: 3, engineer: 2, technician: 2, machinist: 2, mechanic: 4, runner: 2, cleaner: 1, marketer: 1, host: 1 }, layout: STARTER, seasons: 4,
    intro: 'Midfield money, championship ambition.', needs: 'cleansheet',
    brief: 'The top of the sport. The leaders gain more than a tenth every race, so you need everything: a tunnel that never stops, your own engine, a pit crew like clockwork.',
    goals: [
      { medal: 'bronze', title: 'Winners', text: 'Win a race', obj: { kind: 'wins', n: 1 } },
      { medal: 'silver', title: 'Contenders', text: 'Finish a season in the top 2', obj: { kind: 'champPos', n: 2 } },
      { medal: 'gold', title: 'Champions of the world', text: 'Win the championship', obj: { kind: 'champPos', n: 1 } },
    ] },
]
export const SCENARIO: Record<string, ScenarioDef> = Object.fromEntries(SCENARIOS.map(s => [s.id, s]))

/* --- progression: what unlocks what ------------------------------ */
export interface MilestoneDef { id: string; title: string; how: string; rooms?: RoomTypeId[]; items?: string[]; feats?: string[]; gives: string }
export const MILESTONES: MilestoneDef[] = [
  { id: 'start', title: 'A plot and a plan', how: 'Found the team', rooms: ['bay', 'design'], items: ['kartstand', 'drawdesk', 'workbench'], gives: 'Race Bay and Design Office' },
  { id: 'car1', title: 'First kart', how: 'Design and build your first kart', rooms: ['machine'], items: ['lathe', 'toolchest'], feats: ['drivers', 'season', 'develop'],
    gives: 'Drivers · series entry · upgrades · Workshop with a Parts Lathe · Tool Chest' },
  { id: 'race1', title: 'First race', how: 'Take part in a race', rooms: ['staff', 'wc'], items: ['coffee', 'tree', 'pine', 'bush', 'flag'], feats: ['sponsors', 'sizeM', 'engine', 'spec_chassis'],
    gives: 'Sponsors · bigger upgrades · engine deals · chassis choices · Canteen and Restroom' },
  { id: 'points1', title: 'First points', how: 'Score a championship point', items: ['cad', 'whiteboard', 'plant', 'cooler', 'testbench', 'vending', 'sofa', 'bistro'], feats: ['cleaner', 'spec_aero'],
    gives: 'Bodywork choices · CAD Desk · Test Bench · cleaners · comforts for your rooms' },
  { id: 'podium1', title: 'First podium', how: 'Finish a race in the top three', rooms: ['locker'], items: ['lockers', 'sign', 'flowerbed', 'obench'], feats: ['car2', 'land', 'partner', 'sizeL', 'spec_engine'],
    gives: 'A second kart · engine choices · bigger premises · partner sponsors · big upgrades · Changing Room' },
  { id: 'win1', title: 'First win', how: 'Win a race', rooms: ['training', 'raceeng'], items: ['pitrig', 'jig', 'fabcell'], feats: ['research', 'slot2', 'raceeng', 'spec_systems'],
    gives: 'Systems choices · Research · Race Engineering · Training Room · Pit-Stop Rig · a second sponsor' },
  { id: 'tier2', title: 'National licence', how: 'Move up to the National Kart Championship', rooms: ['commercial', 'gym'], items: ['cad2'], feats: ['owner', 'slot3', 'marketer', 'research'],
    gives: 'Team-owner deals · a third sponsor · Commercial Office · Gym' },
  { id: 'tier3', title: 'Racing cars', how: 'Move up to Club Formula', rooms: ['clean', 'stores', 'model', 'qc', 'sim', 'corridor'], items: ['carbay', 'extractor', 'partsrack', 'autoclave', 'autoclave_l', 'cnc', 'cnc5', 'trim'], feats: ['factory', 'stores'],
    gives: 'The car factory: Clean Room, machines, Stores, Inspection, Simulator and the people to run them' },
  { id: 'tier4', title: 'Continental', how: 'Move up to GP2', rooms: ['tunnel', 'test', 'engine', 'server', 'hall', 'reception', 'trophy', 'shop', 'lounge'], feats: ['host'],
    gives: 'Wind Tunnel · Test Cell · Powertrain Shop · visitor rooms' },
]
export const MILESTONE: Record<string, MilestoneDef> = Object.fromEntries(MILESTONES.map(m => [m.id, m]))
/** the milestone an item waits for, if it has one of its own */
export const ITEM_NEED: Record<string, string> = Object.fromEntries(MILESTONES.flatMap(m => (m.items ?? []).map(i => [i, m.id])))
export const ROOM_NEED: Record<string, string> = Object.fromEntries(MILESTONES.flatMap(m => (m.rooms ?? []).map(r => [r, m.id])))
/* --- the car spec: a few big choices when a new car is drawn ------- */
export type SpecSlot = 'engine' | 'aero' | 'chassis' | 'systems'
export type TrackKind = 'power' | 'downforce' | 'street' | 'balanced'
export interface SpecOpt { id: string; name: string; feat?: string; pace: Partial<Record<TrackKind, number>>; rel?: number; adjust?: number; crash?: number; tyres?: number; blurb: string }
export interface SpecSlotDef { id: SpecSlot; name: string; kartName: string; icon: string; opts: SpecOpt[] }
export const SPEC_SLOTS: SpecSlotDef[] = [
  { id: 'engine', name: 'Engine', kartName: 'Engine', icon: '🔥', opts: [
    { id: 'basic', name: 'Basic', pace: {}, blurb: 'Plain and honest.' },
    { id: 'power', name: 'Powerful', feat: 'spec_engine', pace: { power: 60, balanced: 20, downforce: 10 }, rel: -0.03, blurb: 'Flies on the straights. Breaks down a little more.' },
    { id: 'durable', name: 'Durable', feat: 'spec_engine', pace: { power: -10, balanced: -5 }, rel: 0.045, blurb: 'A touch slower, but it keeps going.' },
  ] },
  { id: 'aero', name: 'Aerodynamics', kartName: 'Bodywork', icon: '🪽', opts: [
    { id: 'basic', name: 'Basic', pace: {}, blurb: 'Plain and honest.' },
    { id: 'downforce', name: 'High downforce', feat: 'spec_aero', pace: { downforce: 60, street: 20, balanced: 5, power: -30 }, blurb: 'Glued down in fast corners, slow on the straights.' },
    { id: 'lowdrag', name: 'Low drag', feat: 'spec_aero', pace: { power: 55, balanced: 10, downforce: -30, street: -10 }, blurb: 'Slippery on the straights, nervous in fast corners.' },
  ] },
  { id: 'chassis', name: 'Chassis', kartName: 'Chassis', icon: '🛞', opts: [
    { id: 'basic', name: 'Basic', pace: {}, blurb: 'Plain and honest.' },
    { id: 'agile', name: 'Sharp in corners', feat: 'spec_chassis', pace: { street: 60, downforce: 20, balanced: 10, power: -15 }, crash: 0.15, tyres: 0.12, blurb: 'Darts into slow corners. Easier to throw off the road, and hard on its tyres.' },
    { id: 'forgiving', name: 'Forgiving', feat: 'spec_chassis', pace: { balanced: 15, power: 10, street: -5 }, crash: -0.3, tyres: -0.1, blurb: 'Easy to drive at the limit. Fewer crashes, gentle on tyres.' },
  ] },
  { id: 'systems', name: 'Systems', kartName: 'Systems', icon: '⚙️', opts: [
    { id: 'basic', name: 'Basic', pace: {}, blurb: 'Plain and honest.' },
    { id: 'robust', name: 'Bulletproof', feat: 'spec_systems', pace: { balanced: -5, power: -5, downforce: -5, street: -5 }, rel: 0.05, blurb: 'Over-built. Almost never fails.' },
    { id: 'adjust', name: 'Adjustable', feat: 'spec_systems', pace: {}, adjust: 0.4, blurb: 'Tunes to the driver and the circuit: setup work counts for more.' },
  ] },
]
export const SPEC_SLOT: Record<SpecSlot, SpecSlotDef> = Object.fromEntries(SPEC_SLOTS.map(x => [x.id, x])) as Record<SpecSlot, SpecSlotDef>
export const BASIC_SPEC: Record<SpecSlot, string> = { engine: 'basic', aero: 'basic', chassis: 'basic', systems: 'basic' }
export const KIND_NAME: Record<TrackKind, string> = { power: 'fast circuits', downforce: 'flowing circuits', street: 'street circuits', balanced: 'all-round circuits' }

export const BUDGETS = [
  { name: 'Shoestring', mult: 0.6, bonus: -0.1, blurb: 'Cheap, and fewer points land' },
  { name: 'Standard', mult: 1, bonus: 0, blurb: 'The sensible middle' },
  { name: 'Lavish', mult: 1.7, bonus: 0.1, blurb: 'Dear, and more points land' },
]

export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const fmtMoney = (n: number): string => {
  const a = Math.abs(n), s = n < 0 ? '-' : ''
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`
  if (a >= 1e4) return `${s}$${Math.round(a / 1e3)}k`
  return `${s}$${Math.round(a).toLocaleString('en-US')}`
}
