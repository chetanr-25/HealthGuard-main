import type { Updates } from '@/lib/supabase'

export type PregnancyNumber = '' | '1st' | '2nd' | '3rd' | '4th+'
export type PregnancyType = 'single' | 'twins' | 'triplets'

export interface PreExistingConditions {
  diabetes: boolean
  hypertension: boolean
  thyroid: boolean
  pcos: boolean
  anemia: boolean
  asthma: boolean
  other: string
}

export interface PregnancyComplications {
  gestationalDiabetes: boolean
  preeclampsia: boolean
  miscarriage: boolean
  csection: boolean
  pretermBirth: boolean
  other: string
}

export interface PregnancySettingsFormData {
  dueDate: string
  pregnancyNumber: PregnancyNumber
  livingChildren: string
  pregnancyType: PregnancyType
  highRisk: boolean
  obgynName: string
  hospitalName: string
  doctorPhone: string
  nextAppointment: string
  preExistingConditions: PreExistingConditions
  pregnancyComplications: PregnancyComplications
  allergies: string
}

export interface PregnancyProfileSource {
  dueDate?: string | null
  pregnancyNumber?: string | null
  livingChildren?: number | null
  pregnancyType?: string | null
  highRisk?: boolean | null
  obgynName?: string | null
  hospitalName?: string | null
  doctorPhone?: string | null
  nextAppointment?: string | null
  preExistingConditions?: Partial<PreExistingConditions> | null
  pregnancyComplications?: Partial<PregnancyComplications> | null
  allergies?: string | null
}

export interface ValidationResult {
  valid: boolean
  error?: string
}

export type PregnancyFormField = 'dueDate' | 'livingChildren' | 'nextAppointment'

export interface FormValidationResult {
  valid: boolean
  fieldErrors: Partial<Record<PregnancyFormField, string>>
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const MS_PER_DAY = 86_400_000
const FULL_TERM_DAYS = 280
const MAX_GESTATION_DAYS = 294 // 42 weeks
const MAX_OVERDUE_DAYS = 14 // 2 weeks past due
const MAX_LIVING_CHILDREN = 20

const VALID_PREGNANCY_NUMBERS = new Set<PregnancyNumber>(['', '1st', '2nd', '3rd', '4th+'])
const VALID_PREGNANCY_TYPES = new Set<PregnancyType>(['single', 'twins', 'triplets'])

export function createEmptyPreExistingConditions(): PreExistingConditions {
  return {
    diabetes: false,
    hypertension: false,
    thyroid: false,
    pcos: false,
    anemia: false,
    asthma: false,
    other: '',
  }
}

export function createEmptyPregnancyComplications(): PregnancyComplications {
  return {
    gestationalDiabetes: false,
    preeclampsia: false,
    miscarriage: false,
    csection: false,
    pretermBirth: false,
    other: '',
  }
}

export function createEmptyPregnancyForm(): PregnancySettingsFormData {
  return {
    dueDate: '',
    pregnancyNumber: '',
    livingChildren: '',
    pregnancyType: 'single',
    highRisk: false,
    obgynName: '',
    hospitalName: '',
    doctorPhone: '',
    nextAppointment: '',
    preExistingConditions: createEmptyPreExistingConditions(),
    pregnancyComplications: createEmptyPregnancyComplications(),
    allergies: '',
  }
}

function toUtcDayMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day)
}

function parseIsoDateToUtcMs(value: string): number | null {
  const match = ISO_DATE_RE.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const utcMs = toUtcDayMs(year, month, day)
  const check = new Date(utcMs)
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null
  }
  return utcMs
}

function getTodayUtcMs(referenceDate: Date = new Date()): number {
  return toUtcDayMs(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + 1,
    referenceDate.getDate(),
  )
}

export function isValidIsoDate(dateStr: string): boolean {
  if (typeof dateStr !== 'string') return false
  return parseIsoDateToUtcMs(dateStr.trim()) !== null
}

export function getDaysUntilDate(dateStr: string, referenceDate: Date = new Date()): number | null {
  if (typeof dateStr !== 'string') return null
  const targetUtcMs = parseIsoDateToUtcMs(dateStr.trim())
  if (targetUtcMs === null) return null
  const todayUtcMs = getTodayUtcMs(referenceDate)
  return Math.round((targetUtcMs - todayUtcMs) / MS_PER_DAY)
}

export function validateDueDate(dueDate: string, referenceDate: Date = new Date()): ValidationResult {
  const trimmed = typeof dueDate === 'string' ? dueDate.trim() : ''
  if (!trimmed) {
    return { valid: false, error: 'Please enter your due date.' }
  }

  const daysUntilDue = getDaysUntilDate(trimmed, referenceDate)
  if (daysUntilDue === null) {
    return { valid: false, error: 'Please enter a valid due date (YYYY-MM-DD).' }
  }

  if (daysUntilDue < -MAX_OVERDUE_DAYS) {
    return { valid: false, error: 'Due date cannot be more than 2 weeks in the past.' }
  }

  if (daysUntilDue > MAX_GESTATION_DAYS) {
    return { valid: false, error: 'Due date must be within 42 weeks from today.' }
  }

  return { valid: true }
}

export function validatePregnancyForm(
  form: PregnancySettingsFormData,
  referenceDate: Date = new Date(),
): FormValidationResult {
  const fieldErrors: Partial<Record<PregnancyFormField, string>> = {}

  const dueCheck = validateDueDate(form.dueDate, referenceDate)
  if (!dueCheck.valid && dueCheck.error) {
    fieldErrors.dueDate = dueCheck.error
  }

  const childrenRaw = form.livingChildren.trim()
  if (childrenRaw !== '') {
    if (!/^\d+$/.test(childrenRaw)) {
      fieldErrors.livingChildren = 'Please enter a whole number of 0 or more.'
    } else {
      const parsed = Number(childrenRaw)
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_LIVING_CHILDREN) {
        fieldErrors.livingChildren = `Please enter a number between 0 and ${MAX_LIVING_CHILDREN}.`
      }
    }
  }

  const nextAppt = form.nextAppointment.trim()
  if (nextAppt !== '' && !isValidIsoDate(nextAppt)) {
    fieldErrors.nextAppointment = 'Please enter a valid appointment date (YYYY-MM-DD).'
  }

  return {
    valid: Object.keys(fieldErrors).length === 0,
    fieldErrors,
  }
}

export function calculateGestationalAge(
  dueDate: string,
  referenceDate: Date = new Date(),
): { weeks: number; days: number } | null {
  const daysUntilDue = getDaysUntilDate(dueDate, referenceDate)
  if (daysUntilDue === null) return null

  const daysPregnant = Math.max(0, Math.min(MAX_GESTATION_DAYS, FULL_TERM_DAYS - daysUntilDue))
  return {
    weeks: Math.floor(daysPregnant / 7),
    days: daysPregnant % 7,
  }
}

export function normalizePreExistingConditions(
  raw?: Partial<PreExistingConditions> | null,
): PreExistingConditions {
  return {
    diabetes: Boolean(raw?.diabetes),
    hypertension: Boolean(raw?.hypertension),
    thyroid: Boolean(raw?.thyroid),
    pcos: Boolean(raw?.pcos),
    anemia: Boolean(raw?.anemia),
    asthma: Boolean(raw?.asthma),
    other: typeof raw?.other === 'string' ? raw.other.trim() : '',
  }
}

export function normalizePregnancyComplications(
  raw?: Partial<PregnancyComplications> | null,
): PregnancyComplications {
  return {
    gestationalDiabetes: Boolean(raw?.gestationalDiabetes),
    preeclampsia: Boolean(raw?.preeclampsia),
    miscarriage: Boolean(raw?.miscarriage),
    csection: Boolean(raw?.csection),
    pretermBirth: Boolean(raw?.pretermBirth),
    other: typeof raw?.other === 'string' ? raw.other.trim() : '',
  }
}

export function profileToPregnancyForm(
  profile: PregnancyProfileSource | null | undefined,
): PregnancySettingsFormData {
  if (!profile) {
    return createEmptyPregnancyForm()
  }

  const pregnancyNumber =
    typeof profile.pregnancyNumber === 'string' &&
    VALID_PREGNANCY_NUMBERS.has(profile.pregnancyNumber as PregnancyNumber)
      ? (profile.pregnancyNumber as PregnancyNumber)
      : ''

  const pregnancyType =
    typeof profile.pregnancyType === 'string' &&
    VALID_PREGNANCY_TYPES.has(profile.pregnancyType as PregnancyType)
      ? (profile.pregnancyType as PregnancyType)
      : 'single'

  return {
    dueDate: typeof profile.dueDate === 'string' ? profile.dueDate : '',
    pregnancyNumber,
    livingChildren:
      typeof profile.livingChildren === 'number' && Number.isFinite(profile.livingChildren)
        ? String(profile.livingChildren)
        : '',
    pregnancyType,
    highRisk: Boolean(profile.highRisk),
    obgynName: typeof profile.obgynName === 'string' ? profile.obgynName : '',
    hospitalName: typeof profile.hospitalName === 'string' ? profile.hospitalName : '',
    doctorPhone: typeof profile.doctorPhone === 'string' ? profile.doctorPhone : '',
    nextAppointment: typeof profile.nextAppointment === 'string' ? profile.nextAppointment : '',
    preExistingConditions: normalizePreExistingConditions(profile.preExistingConditions),
    pregnancyComplications: normalizePregnancyComplications(profile.pregnancyComplications),
    allergies: typeof profile.allergies === 'string' ? profile.allergies : '',
  }
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

export function pregnancyFormToUserUpdate(
  form: PregnancySettingsFormData,
  referenceDate: Date = new Date(),
): Partial<Updates<'users'>> {
  const dueDate = form.dueDate.trim()
  const gestationalAge = calculateGestationalAge(dueDate, referenceDate)
  const childrenRaw = form.livingChildren.trim()
  const nextAppt = form.nextAppointment.trim()

  return {
    due_date: dueDate,
    pregnancy_week: gestationalAge ? gestationalAge.weeks : 0,
    profile_complete: true,
    pregnancy_number: emptyToNull(form.pregnancyNumber),
    living_children: childrenRaw === '' ? null : Number(childrenRaw),
    pregnancy_type: form.pregnancyType,
    high_risk: Boolean(form.highRisk),
    obgyn_name: emptyToNull(form.obgynName),
    hospital_name: emptyToNull(form.hospitalName),
    doctor_phone: emptyToNull(form.doctorPhone),
    next_appointment: nextAppt !== '' && isValidIsoDate(nextAppt) ? nextAppt : null,
    pre_existing_conditions: { ...normalizePreExistingConditions(form.preExistingConditions) },
    pregnancy_complications: { ...normalizePregnancyComplications(form.pregnancyComplications) },
    allergies: emptyToNull(form.allergies),
  }
}
