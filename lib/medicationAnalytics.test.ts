import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { fromMock } = vi.hoisted(() => ({
  fromMock: vi.fn(),
}))

vi.mock('./supabase', () => ({
  supabase: {
    from: fromMock,
  },
}))

import { medicationAnalytics, type MedicationLog } from './medicationAnalytics'

function makeLog(overrides: Partial<MedicationLog> = {}): MedicationLog {
  return {
    id: 'log-1',
    medication_id: 'med-1',
    scheduled_time: '2026-12-28T08:00:00',
    taken_at: '2026-12-28T08:15:00',
    taken: true,
    created_at: '2026-12-28T08:15:00Z',
    ...overrides,
  }
}

function mockQueries(opts: {
  logs?: MedicationLog[] | null
  logsError?: Error | null
  medicationName?: string | null
  medications?: Array<{ id: string }> | null
  medsError?: Error | null
}) {
  fromMock.mockImplementation((table: string) => {
    if (table === 'medication_logs') {
      return {
        select: () => ({
          eq: () => ({
            gte: () => ({
              order: async () => ({
                data: opts.logs ?? null,
                error: opts.logsError ?? null,
              }),
            }),
          }),
        }),
      }
    }
    if (table === 'medications') {
      return {
        select: (cols: string) => ({
          eq: () =>
            cols === 'name'
              ? {
                  single: async () => ({
                    data: opts.medicationName ? { name: opts.medicationName } : null,
                    error: null,
                  }),
                }
              : Promise.resolve({
                  data: opts.medications ?? null,
                  error: opts.medsError ?? null,
                }),
        }),
      }
    }
    throw new Error(`Unexpected table: ${table}`)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-30T12:00:00'))
  fromMock.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('medicationAnalytics.analyzeMedicationPatterns', () => {
  it('computes adherence, average delay, slot/day/context compliance, and streak', async () => {
    const logs: MedicationLog[] = [
      // Monday Dec 28: morning taken (+10 min delay)
      makeLog({
        id: '1',
        scheduled_time: '2026-12-28T08:00:00',
        taken_at: '2026-12-28T08:10:00',
        taken: true,
      }),
      // Tuesday Dec 29: afternoon taken (+20 min delay)
      makeLog({
        id: '2',
        scheduled_time: '2026-12-29T14:00:00',
        taken_at: '2026-12-29T14:20:00',
        taken: true,
      }),
      // Saturday Dec 26: evening missed (breaks streak before Dec 28? No, Dec 29 & Dec 28 are taken)
      makeLog({
        id: '3',
        scheduled_time: '2026-12-26T20:00:00',
        taken_at: '',
        taken: false,
      }),
      // Wednesday Dec 30 (today): afternoon not yet taken (does not break streak)
      makeLog({
        id: '4',
        scheduled_time: '2026-12-30T14:00:00',
        taken_at: '',
        taken: false,
      }),
    ]

    mockQueries({ logs, medicationName: 'Prenatal Vitamin' })

    const pattern = await medicationAnalytics.analyzeMedicationPatterns('med-1', 30)

    expect(pattern.medicationId).toBe('med-1')
    expect(pattern.medicationName).toBe('Prenatal Vitamin')
    expect(pattern.totalDoses).toBe(4)
    expect(pattern.takenDoses).toBe(2)
    expect(pattern.adherenceRate).toBe(50)
    expect(pattern.averageDelayMinutes).toBe(15)
    expect(pattern.streakDays).toBe(2)
    expect(pattern.lastTakenDate).toBe('2026-12-29T14:20:00')
    expect(pattern.patterns.timeSlotCompliance).toEqual({
      morning: 100,
      afternoon: 50,
      evening: 0,
    })
    expect(pattern.patterns.contextCompliance.weekday).toBeCloseTo((2 / 3) * 100, 5)
    expect(pattern.patterns.contextCompliance.weekend).toBe(0)
    expect(pattern.patterns.contextCompliance.home).toBe(50)
    expect(pattern.patterns.contextCompliance.away).toBe(0)
    expect(pattern.mostMissedTimeSlot).toBe('evening')
  })

  it('falls back to Unknown when medication name is missing and handles all-missed logs', async () => {
    const logs: MedicationLog[] = [
      makeLog({
        id: '1',
        scheduled_time: '2026-12-29T09:00:00',
        taken_at: '',
        taken: false,
      }),
    ]
    mockQueries({ logs, medicationName: null })

    const pattern = await medicationAnalytics.analyzeMedicationPatterns('med-2')
    expect(pattern.medicationName).toBe('Unknown')
    expect(pattern.adherenceRate).toBe(0)
    expect(pattern.averageDelayMinutes).toBe(0)
    expect(pattern.streakDays).toBe(0)
    expect(pattern.lastTakenDate).toBe('')
  })

  it('throws when no medication logs exist or when Supabase returns an error', async () => {
    mockQueries({ logs: [] })
    await expect(medicationAnalytics.analyzeMedicationPatterns('med-empty')).rejects.toThrow(
      'No medication logs found',
    )

    mockQueries({ logsError: new Error('db unavailable') })
    await expect(medicationAnalytics.analyzeMedicationPatterns('med-err')).rejects.toThrow(
      'db unavailable',
    )
  })
})

describe('medicationAnalytics.getAllMedicationPatterns', () => {
  it('returns an empty list when the user has no medications', async () => {
    mockQueries({ medications: [] })
    expect(await medicationAnalytics.getAllMedicationPatterns('user-1')).toEqual([])
  })

  it('propagates errors from the medications lookup', async () => {
    mockQueries({ medsError: new Error('lookup failed') })
    await expect(medicationAnalytics.getAllMedicationPatterns('user-1')).rejects.toThrow(
      'lookup failed',
    )
  })

  it('aggregates patterns for each user medication', async () => {
    mockQueries({
      medications: [{ id: 'med-1' }],
      medicationName: 'Iron',
      logs: [makeLog({ id: '1', medication_id: 'med-1' })],
    })
    const results = await medicationAnalytics.getAllMedicationPatterns('user-1', 14)
    expect(results).toHaveLength(1)
    expect(results[0].medicationName).toBe('Iron')
    expect(results[0].adherenceRate).toBe(100)
  })
})
