import { describe, expect, it } from 'vitest'
import { getVitalStatus, validateReading } from './vitalSigns'

describe('validateReading', () => {
  it.each([
    ['blood_pressure', 170, 115],
    ['blood_pressure', 118, 76],
    ['heart_rate', 72, undefined],
    ['weight', 68.5, undefined],
    ['temperature', 36.8, undefined],
    ['blood_sugar', 95, undefined],
    ['oxygen_saturation', 98, undefined],
  ] as const)('accepts a possible %s reading (%s, %s)', (type, value, diastolic) => {
    expect(validateReading(type, value, diastolic)).toBeNull()
  })

  // Each limit is inclusive: the limit itself passes, one step past it fails.
  it.each([
    ['heart_rate', 20, 300, 1],
    ['weight', 25, 350, 0.1],
    ['temperature', 25, 45, 0.1],
    ['blood_sugar', 10, 1000, 1],
    ['oxygen_saturation', 30, 100, 1],
  ] as const)('limits %s to %s-%s', (type, min, max, step) => {
    expect(validateReading(type, min)).toBeNull()
    expect(validateReading(type, max)).toBeNull()
    expect(validateReading(type, min - step)).not.toBeNull()
    expect(validateReading(type, max + step)).not.toBeNull()
  })

  it('limits systolic to 40-300 and diastolic to 20-200', () => {
    expect(validateReading('blood_pressure', 40, 20)).toBeNull()
    expect(validateReading('blood_pressure', 300, 200)).toBeNull()
    expect(validateReading('blood_pressure', 39, 20)).not.toBeNull()
    expect(validateReading('blood_pressure', 301, 200)).not.toBeNull()
    expect(validateReading('blood_pressure', 40, 19)).not.toBeNull()
    expect(validateReading('blood_pressure', 300, 201)).not.toBeNull()
  })

  it('needs both blood pressure values, with systolic above diastolic', () => {
    expect(validateReading('blood_pressure', 120)).not.toBeNull()
    expect(validateReading('blood_pressure', 80, 120)).not.toBeNull()
    expect(validateReading('blood_pressure', 100, 100)).not.toBeNull()
  })

  it.each([NaN, Infinity, -1, 0])('rejects %s', (value) => {
    expect(validateReading('heart_rate', value)).not.toBeNull()
  })

  it('rejects a temperature typed in °F', () => {
    expect(validateReading('temperature', 98.6)).not.toBeNull()
  })
})

describe('getVitalStatus', () => {
  it.each([
    [170, 115, 'critical'],
    // Either number alone is enough to raise the status.
    [160, 80, 'critical'],
    [159, 80, 'high'],
    [120, 110, 'critical'],
    [120, 109, 'high'],
    [140, 80, 'high'],
    [139, 80, 'normal'],
    [120, 90, 'high'],
    [120, 89, 'normal'],
    [90, 60, 'normal'],
    [89, 60, 'low'],
    [90, 59, 'low'],
    // A high number wins over a low one.
    [165, 55, 'critical'],
    [145, 55, 'high'],
  ] as const)('blood pressure %s/%s is %s', (systolic, diastolic, status) => {
    expect(getVitalStatus('blood_pressure', systolic, diastolic)).toBe(status)
  })

  it.each([
    ['heart_rate', 49, 'low'],
    ['heart_rate', 50, 'normal'],
    ['heart_rate', 99, 'normal'],
    ['heart_rate', 100, 'high'],
    ['heart_rate', 130, 'high'],
    ['heart_rate', 131, 'critical'],
    ['temperature', 34.9, 'critical'],
    ['temperature', 35, 'low'],
    ['temperature', 35.9, 'low'],
    ['temperature', 36, 'normal'],
    ['temperature', 37.9, 'normal'],
    ['temperature', 38, 'high'],
    ['oxygen_saturation', 94, 'critical'],
    ['oxygen_saturation', 95, 'normal'],
    ['blood_sugar', 72, 'low'],
    ['blood_sugar', 73, 'normal'],
    ['blood_sugar', 139, 'normal'],
    ['blood_sugar', 140, 'high'],
    ['weight', 68.5, 'normal'],
  ] as const)('%s %s is %s', (type, value, status) => {
    expect(getVitalStatus(type, value)).toBe(status)
  })
})
