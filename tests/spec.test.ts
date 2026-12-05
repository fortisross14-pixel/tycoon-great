import { describe, expect, it } from 'vitest'
import * as team from '../src/sim/team'

describe('car spec', () => {
  it('starts basic, unlocks choices, and suits some circuits more than others', () => {
    const s = team.newGame('career', 7)
    expect(team.setSpec(s, 'engine', 'power')).toBe('Not unlocked yet')
    expect(team.setSpec(s, 'engine', 'basic')).toBeNull()
    s.unlocks.push('race1', 'points1', 'podium1', 'win1')
    expect(team.setSpec(s, 'engine', 'power')).toBeNull()
    expect(team.setSpec(s, 'aero', 'lowdrag')).toBeNull()
    expect(team.specFit(s, 'power')).toBeGreaterThan(80)
    expect(team.specFit(s, 'downforce')).toBeLessThan(0)
    expect(team.setSpec(s, 'systems', 'robust')).toBeNull()
    expect(team.specSum(s, 'rel')).toBeGreaterThan(0)
  })
  it('locks once the car is built', () => {
    const s = team.newGame('career', 7)
    s.cars[0].built = true
    expect(team.specOpen(s)).toBe(false)
    expect(team.setSpec(s, 'engine', 'basic')).not.toBeNull()
  })
})
