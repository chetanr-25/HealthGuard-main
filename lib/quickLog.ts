import { getVitalStatus, validateReading, type VitalStatus, type VitalType } from '@/lib/vitalSigns'

export interface VitalsForm {
  heartRate: string
  systolic: string
  diastolic: string
  weight: string
}

export interface VitalReading {
  type: VitalType
  value: number
  diastolic?: number
  unit: string
  timestamp: string
  status: VitalStatus
}

export const emptyVitals: VitalsForm = { heartRate: '', systolic: '', diastolic: '', weight: '' }

const SEVERITY: VitalStatus[] = ['normal', 'low', 'high', 'critical']

/** Turns the filled-in fields into vital_signs rows, or returns the first problem found. */
export function buildReadings(
  form: VitalsForm,
  timestamp = new Date().toISOString()
): { readings: VitalReading[] } | { error: string } {
  const filled: { type: VitalType; label: string; unit: string; value: number; diastolic?: number }[] = []

  if (form.heartRate) {
    filled.push({ type: 'heart_rate', label: 'Heart rate', unit: 'bpm', value: Number(form.heartRate) })
  }
  // Half a blood pressure still goes through validation, so the missing number is reported.
  if (form.systolic || form.diastolic) {
    filled.push({
      type: 'blood_pressure',
      label: 'Blood pressure',
      unit: 'mmHg',
      value: parseFloat(form.systolic),
      diastolic: parseFloat(form.diastolic),
    })
  }
  if (form.weight) {
    filled.push({ type: 'weight', label: 'Weight', unit: 'kg', value: Number(form.weight) })
  }

  if (filled.length === 0) return { error: 'Enter at least one reading.' }

  for (const { type, label, value, diastolic } of filled) {
    const problem = validateReading(type, value, diastolic)
    if (problem) return { error: `${label}: ${problem}` }
  }

  return {
    readings: filled.map(({ label: _label, ...reading }) => ({
      ...reading,
      timestamp,
      status: getVitalStatus(reading.type, reading.value, reading.diastolic),
    })),
  }
}

/** The most serious status, so that one bad reading is never hidden by normal ones. */
export function worstStatus(readings: Pick<VitalReading, 'status'>[]): VitalStatus {
  return readings.reduce<VitalStatus>(
    (worst, { status }) => (SEVERITY.indexOf(status) > SEVERITY.indexOf(worst) ? status : worst),
    'normal'
  )
}
