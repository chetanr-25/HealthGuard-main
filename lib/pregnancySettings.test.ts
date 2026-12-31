import { describe, expect, it } from 'vitest'
import {
  calculateGestationalAge,
  createEmptyPregnancyForm,
  isValidIsoDate,
  pregnancyFormToUserUpdate,
  profileToPregnancyForm,
  validateDueDate,
  validatePregnancyForm,
} from '@/lib/pregnancySettings'

const REF_DATE = new Date(2026, 11, 31) // 2026-12-31

describe('isValidIsoDate', () => {
  it('accepts real YYYY-MM-DD dates and rejects invalid ones', () => {
    expect(isValidIsoDate('2027-03-22')).toBe(true)
    expect(isValidIsoDate('2024-02-29')).toBe(true)
    expect(isValidIsoDate('2026-02-31')).toBe(false)
    expect(isValidIsoDate('2026-13-01')).toBe(false)
    expect(isValidIsoDate('31-12-2026')).toBe(false)
    expect(isValidIsoDate('')).toBe(false)
  })
})

describe('validateDueDate', () => {
  it('accepts valid future dates and up to 14 days overdue', () => {
    expect(validateDueDate('2027-03-22', REF_DATE)).toEqual({ valid: true })
    expect(validateDueDate('2026-12-31', REF_DATE)).toEqual({ valid: true })
    expect(validateDueDate('2026-12-17', REF_DATE)).toEqual({ valid: true })
    expect(validateDueDate('2027-10-21', REF_DATE)).toEqual({ valid: true }) // +294 days
  })

  it('rejects missing, malformed, too-past, and >42-week future dates', () => {
    expect(validateDueDate('', REF_DATE).valid).toBe(false)
    expect(validateDueDate('2026-02-31', REF_DATE).valid).toBe(false)
    expect(validateDueDate('2026-12-16', REF_DATE).valid).toBe(false) // -15 days
    expect(validateDueDate('2027-10-22', REF_DATE).valid).toBe(false) // +295 days
  })
})

describe('validatePregnancyForm', () => {
  it('accepts a valid form and catches invalid livingChildren and nextAppointment', () => {
    const validForm = {
      ...createEmptyPregnancyForm(),
      dueDate: '2027-03-22',
      livingChildren: '1',
      nextAppointment: '2027-01-15',
    }
    expect(validatePregnancyForm(validForm, REF_DATE)).toEqual({
      valid: true,
      fieldErrors: {},
    })

    const badForm = {
      ...validForm,
      dueDate: '2025-03-15',
      livingChildren: '-2',
      nextAppointment: '2026-02-30',
    }
    const result = validatePregnancyForm(badForm, REF_DATE)
    expect(result.valid).toBe(false)
    expect(result.fieldErrors.dueDate).toBeDefined()
    expect(result.fieldErrors.livingChildren).toBeDefined()
    expect(result.fieldErrors.nextAppointment).toBeDefined()

    const fractional = { ...validForm, livingChildren: '1.5' }
    expect(validatePregnancyForm(fractional, REF_DATE).fieldErrors.livingChildren).toBeDefined()
  })
})

describe('calculateGestationalAge', () => {
  it('computes exact weeks and days from UTC calendar days', () => {
    // 81 days until due -> 280 - 81 = 199 days -> 28w 3d
    expect(calculateGestationalAge('2027-03-22', REF_DATE)).toEqual({ weeks: 28, days: 3 })
    // Due date today -> 40w 0d
    expect(calculateGestationalAge('2026-12-31', REF_DATE)).toEqual({ weeks: 40, days: 0 })
    // Clamps at 0w 0d and 42w 0d
    expect(calculateGestationalAge('2028-01-01', REF_DATE)).toEqual({ weeks: 0, days: 0 })
    expect(calculateGestationalAge('2026-11-01', REF_DATE)).toEqual({ weeks: 42, days: 0 })
    // Invalid date returns null
    expect(calculateGestationalAge('not-a-date', REF_DATE)).toBeNull()
  })
})

describe('profileToPregnancyForm & pregnancyFormToUserUpdate', () => {
  it('returns clean empty defaults without hardcoded sample data for null/older profiles', () => {
    const empty = profileToPregnancyForm(null)
    expect(empty.dueDate).toBe('')
    expect(empty.obgynName).toBe('')
    expect(empty.hospitalName).toBe('')
    expect(empty.allergies).toBe('')
    expect(empty.pregnancyType).toBe('single')
    expect(empty.highRisk).toBe(false)
  })

  it('hydrates populated profile fields and maps back to Supabase update payload', () => {
    const hydrated = profileToPregnancyForm({
      dueDate: '2027-03-22',
      pregnancyNumber: '2nd',
      livingChildren: 1,
      pregnancyType: 'twins',
      highRisk: true,
      obgynName: 'Dr. Rao',
      hospitalName: 'City Hospital',
      doctorPhone: '+91 90000 00000',
      nextAppointment: '2027-01-12',
      preExistingConditions: { thyroid: true, other: 'Migraine' },
      pregnancyComplications: { csection: true },
      allergies: 'Latex',
    })

    expect(hydrated.dueDate).toBe('2027-03-22')
    expect(hydrated.pregnancyType).toBe('twins')
    expect(hydrated.livingChildren).toBe('1')
    expect(hydrated.preExistingConditions.thyroid).toBe(true)
    expect(hydrated.preExistingConditions.diabetes).toBe(false)
    expect(hydrated.pregnancyComplications.csection).toBe(true)

    const payload = pregnancyFormToUserUpdate(hydrated, REF_DATE)
    expect(payload.due_date).toBe('2027-03-22')
    expect(payload.pregnancy_week).toBe(28)
    expect(payload.profile_complete).toBe(true)
    expect(payload.pregnancy_number).toBe('2nd')
    expect(payload.living_children).toBe(1)
    expect(payload.pregnancy_type).toBe('twins')
    expect(payload.high_risk).toBe(true)
    expect(payload.obgyn_name).toBe('Dr. Rao')
    expect(payload.allergies).toBe('Latex')
  })

  it('converts empty optional inputs to null on update', () => {
    const form = { ...createEmptyPregnancyForm(), dueDate: '2027-03-22' }
    const payload = pregnancyFormToUserUpdate(form, REF_DATE)
    expect(payload.pregnancy_number).toBeNull()
    expect(payload.living_children).toBeNull()
    expect(payload.obgyn_name).toBeNull()
    expect(payload.hospital_name).toBeNull()
    expect(payload.doctor_phone).toBeNull()
    expect(payload.next_appointment).toBeNull()
    expect(payload.allergies).toBeNull()
  })
})
