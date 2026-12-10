import { describe, expect, it } from 'vitest'
import { ACTIVITY_COLORS, STAGE_COLORS, STAGE_IDS, STATUS_COLORS, STATUS_IDS } from './stages'

describe('stage and status colours (§5.1)', () => {
  it('gives every stage its stage token', () => {
    expect(STAGE_IDS.map((s) => STAGE_COLORS[s].bg)).toEqual([
      'var(--stage-new)',
      'var(--stage-qualified)',
      'var(--stage-proposal)',
      'var(--stage-negotiation)',
      'var(--stage-won)',
      'var(--stage-lost)',
    ])
  })
  it('uses the strong (white) text only on Cerulean, and the Lost text on Lost', () => {
    expect(STAGE_IDS.filter((s) => STAGE_COLORS[s].fg === 'var(--on-fill-strong)')).toEqual(['negotiation'])
    expect(STAGE_COLORS.lost.fg).toBe('var(--lost-text)')
    expect(STAGE_IDS.filter((s) => STAGE_COLORS[s].fg === 'var(--on-fill)')).toEqual([
      'new',
      'qualified',
      'proposal',
      'won',
    ])
  })
  it('keeps Raspberry out of the stage colours', () => {
    expect(Object.values(STAGE_COLORS).map((c) => c.bg)).not.toContain('var(--alert)')
  })
  it('colours statuses: Lead Cerulean, Qualified Marigold, Customer Sea Green', () => {
    expect(STATUS_IDS.map((s) => STATUS_COLORS[s].bg)).toEqual(['var(--info)', 'var(--secondary)', 'var(--primary)'])
  })
  it('colours activity types from the tokens', () => {
    expect(Object.values(ACTIVITY_COLORS).every((c) => c.bg.startsWith('var(--') && c.fg.startsWith('var(--'))).toBe(
      true,
    )
  })
})
