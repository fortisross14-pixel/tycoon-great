/** Contract between the factory game and the race module. The game computes every
 *  entrant's numbers; the race module turns them into a race and plays it back. */

export interface TrackDef {
  id: string
  name: string            // invented circuit name, e.g. "Port Sabre Street Circuit"
  place: string           // invented place, e.g. "Port Sabre"
  kind: 'power' | 'downforce' | 'balanced' | 'street'
  laps: number            // 18..32 (shortened for play)
  lapTime: number         // reference lap, seconds (70..110)
  /** how much each car area matters here; the three sum to 1 */
  weights: { aero: number; chassis: number; power: number }
  overtaking: number      // 0 (processional) .. 1 (easy passing)
  pitLoss: number         // seconds lost driving through the pit lane, excluding the stop itself
  /** closed racing line, points in 0..1 x 0..1 (y down), 40..90 points, start/finish at index 0 */
  path: [number, number][]
}

export interface Entrant {
  id: string              // unique car id
  teamId: string
  teamName: string
  driver: string          // "A. Surname"
  color: string           // team colour, css hex
  isPlayer: boolean
  /** seconds per lap versus the reference lap; negative = faster. Field spread is roughly +-1.5 s */
  lapDelta: number
  /** extra one-lap pace in qualifying, seconds (negative = faster), usually within +-0.3 */
  qualiDelta: number
  /** chance to reach the finish without a mechanical failure, 0..1 (typically 0.80..0.98) */
  reliability: number
  /** chance of a driver error / collision ending or damaging the race, 0..1 (typically 0.03..0.12) */
  crashRisk: number
  /** mean stationary pit-stop time in seconds (2.2 superb .. 5 poor) */
  pitTime: number
  stops: 1 | 2
  /** engine turned up: about 0.15 s/lap faster, reliability chance multiplied by 0.93, crash risk x1.5 */
  push: boolean
  /** tyre wear multiplier from the car's set-up: 1 normal, above 1 harder on tyres */
  tyreWear?: number
}

export interface RaceEvent {
  lap: number
  kind: 'start' | 'overtake' | 'pit' | 'dnf' | 'crash' | 'safetycar' | 'fastest' | 'finish' | 'info'
  carId?: string
  text: string            // one short line, ready to show
  player: boolean         // involves a player car
}

export interface LapFrame {
  lap: number             // 0 = the grid, then 1..laps
  /** car ids in running order; retired cars are left out */
  order: string[]
  /** gap to the leader in seconds, keyed by car id */
  gap: Record<string, number>
  safetyCar: boolean
}

export interface CarResult {
  id: string
  pos: number             // 1-based classification; retired cars are classified after finishers
  grid: number            // 1-based start position
  status: 'finished' | 'mechanical' | 'crash'
  lapsDone: number
  gap: number             // seconds behind the winner (finishers)
  bestLap: number         // seconds
  points: number
  stopsMade: number
  /** the car came back damaged (crash, or a collision it survived) */
  damaged: boolean
}

export interface RaceResult {
  trackId: string
  grid: string[]          // qualifying order, car ids
  qualiTimes: Record<string, number>
  frames: LapFrame[]
  events: RaceEvent[]
  results: CarResult[]    // sorted by pos
  fastestLapId: string
}

export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
