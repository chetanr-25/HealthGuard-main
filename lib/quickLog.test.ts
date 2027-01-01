import { describe, expect, it } from 'vitest'
import { buildReadings, emptyVitals, worstStatus } from './quickLog'

const NOW = '2026-01-01T10:00:00.000Z'

describe('buildReadings', () => {
  it('makes one row per reading and combines blood pressure', () => {
    const form = { heartRate: '72', systolic: '120', diastolic: '80', weight: '68.5' }
    expect(buildReadings(form, NOW)).toEqual({
      readings: [
        { type: 'heart_rate', value: 72, unit: 'bpm', timestamp: NOW, status: 'normal' },
        { type: 'blood_pressure', value: 120, diastolic: 80, unit: 'mmHg', timestamp: NOW, status: 'normal' },
        { type: 'weight', value: 68.5, unit: 'kg', timestamp: NOW, status: 'normal' },
      ],
    })
  })

  it('skips empty fields', () => {
    const result = buildReadings({ ...emptyVitals, weight: '70' }, NOW)
    expect(result).toMatchObject({ readings: [{ type: 'weight', value: 70 }] })
  })

  it('rejects an empty form', () => {
    expect(buildReadings(emptyVitals)).toEqual({ error: 'Enter at least one reading.' })
  })

  it.each([
    ['systolic only', { ...emptyVitals, systolic: '120' }],
    ['diastolic only', { ...emptyVitals, diastolic: '80' }],
    ['numbers swapped', { ...emptyVitals, systolic: '80', diastolic: '120' }],
  ])('rejects blood pressure with %s', (_name, form) => {
    expect(buildReadings(form)).toMatchObject({ error: expect.stringMatching(/^Blood pressure: /) })
  })

  it('returns no rows at all when one reading is impossible', () => {
    const result = buildReadings({ ...emptyVitals, heartRate: '72', weight: '6850' })
    expect(result).toMatchObject({ error: expect.stringMatching(/^Weight: /) })
    expect(result).not.toHaveProperty('readings')
  })
})

describe('worstStatus', () => {
  it('is not hidden by normal readings', () => {
    const result = buildReadings({ ...emptyVitals, heartRate: '72', systolic: '165', diastolic: '95', weight: '70' })
    if ('error' in result) throw new Error(result.error)
    expect(worstStatus(result.readings)).toBe('critical')
  })

  it.each([
    [['normal'], 'normal'],
    [['low', 'normal'], 'low'],
    [['low', 'high'], 'high'],
    [['critical', 'high'], 'critical'],
  ] as const)('%j gives %s', (statuses, expected) => {
    expect(worstStatus(statuses.map((status) => ({ status })))).toBe(expected)
  })
})
