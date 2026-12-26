import { readFileSync } from 'node:fs'
import { format } from 'date-fns'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type Appointment, appointmentTypeLabels, compareByStart, getStart, isUpcoming, toDateKey } from './appointments'

const make = (values: Partial<Appointment> = {}): Appointment => ({
  id: '1',
  user_id: 'user-1',
  doctor_name: 'Dr. Test',
  date: '2026-12-27',
  time: '14:30:00',
  location: 'Test Clinic',
  type: 'prenatal',
  status: 'scheduled',
  notes: null,
  created_at: '',
  updated_at: '',
  ...values,
})

afterEach(() => vi.unstubAllEnvs())

describe('appointment types', () => {
  it('match the types allowed by the database', () => {
    const table = readFileSync('database/schema.sql', 'utf8').split('EXISTS appointments (')[1]
    const allowed = table.match(/CHECK \(type IN \((.*?)\)\)/)![1].match(/\w+/g)
    expect(Object.keys(appointmentTypeLabels)).toEqual(allowed)
  })
})

describe.each(['America/Los_Angeles', 'UTC', 'Asia/Kolkata', 'Pacific/Auckland'])('dates in %s', (timeZone) => {
  it('keep the saved day and time', () => {
    vi.stubEnv('TZ', timeZone)
    expect(format(getStart(make()), 'yyyy-MM-dd h:mm a')).toBe('2026-12-27 2:30 PM')
  })

  it('turn a picked day into the same YYYY-MM-DD, even near midnight', () => {
    vi.stubEnv('TZ', timeZone)
    expect(toDateKey(new Date(2026, 11, 27, 0, 0))).toBe('2026-12-27')
    expect(toDateKey(new Date(2026, 11, 27, 23, 59))).toBe('2026-12-27')
  })
})

describe('getStart', () => {
  it.each([
    ['09:00:00', '9:00 AM'],
    ['09:00', '9:00 AM'],
    ['00:15:00', '12:15 AM'],
    ['12:00:00', '12:00 PM'],
  ])('reads %s as %s', (time, expected) => {
    expect(format(getStart(make({ time })), 'h:mm a')).toBe(expected)
  })
})

describe('compareByStart', () => {
  it('sorts by date, then by time', () => {
    const late = make({ id: 'late', time: '15:00:00' })
    const early = make({ id: 'early', time: '09:00:00' })
    const dayBefore = make({ id: 'dayBefore', date: '2026-12-26', time: '18:00:00' })
    expect([late, early, dayBefore].sort(compareByStart).map((apt) => apt.id)).toEqual(['dayBefore', 'early', 'late'])
  })
})

describe('isUpcoming', () => {
  it.each([
    ['later today', { time: '14:31:00' }, true],
    ['starting now', {}, true],
    ['earlier today', { time: '14:29:00' }, false],
    ['tomorrow morning', { date: '2026-12-28', time: '08:00:00' }, true],
    ['yesterday evening', { date: '2026-12-26', time: '20:00:00' }, false],
    ['cancelled tomorrow', { date: '2026-12-28', status: 'cancelled' as const }, false],
    ['completed tomorrow', { date: '2026-12-28', status: 'completed' as const }, false],
  ])('%s: %s -> %s', (_name, values, expected) => {
    const now = new Date(2026, 11, 27, 14, 30)
    expect(isUpcoming(make(values), now)).toBe(expected)
  })
})
