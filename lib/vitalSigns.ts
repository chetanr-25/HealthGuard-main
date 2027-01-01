export type VitalType =
  | 'blood_pressure'
  | 'heart_rate'
  | 'weight'
  | 'temperature'
  | 'blood_sugar'
  | 'oxygen_saturation'

export type VitalStatus = 'normal' | 'high' | 'low' | 'critical'

/** What to tell the user after logging a reading. */
export const statusMessages: Record<VitalStatus, string> = {
  normal: 'Reading saved.',
  low: 'This reading is low. Tell your doctor or midwife about it.',
  high: 'This reading is high. Tell your doctor or midwife about it.',
  critical: 'This reading is critical. Contact your maternity unit or emergency services now.'
}

// Wide limits that only catch typos and wrong units (e.g. °F). They are not health thresholds.
const POSSIBLE: Record<VitalType, { min: number; max: number }> = {
  blood_pressure: { min: 40, max: 300 }, // systolic
  heart_rate: { min: 20, max: 300 },
  weight: { min: 25, max: 350 },
  temperature: { min: 25, max: 45 },
  blood_sugar: { min: 10, max: 1000 },
  oxygen_saturation: { min: 30, max: 100 },
}
const POSSIBLE_DIASTOLIC = { min: 20, max: 200 }

/** Returns an error message for an impossible reading, or null if it can be saved. */
export function validateReading(type: VitalType, value: number, diastolic?: number): string | null {
  const { min, max } = POSSIBLE[type]
  // Written as !(in range) so NaN is rejected too.
  if (!(value >= min && value <= max)) return `Enter a value between ${min} and ${max}.`

  if (type === 'blood_pressure') {
    const { min: low, max: high } = POSSIBLE_DIASTOLIC
    if (diastolic === undefined || !(diastolic >= low && diastolic <= high)) {
      return `Enter a diastolic value between ${low} and ${high}.`
    }
    if (diastolic >= value) return 'Systolic must be higher than diastolic.'
  }
  return null
}

/**
 * Status for a validated reading, using pregnancy thresholds where a source gives them.
 *
 * - Blood pressure, high: NICE NG133, https://www.nice.org.uk/guidance/ng133/chapter/Terms-used-in-this-guideline
 *   High is 140/90 or more. Severe is "over" 160/110; we count 160 and 110 as severe too, to be cautious.
 * - Blood pressure, low (general adult): https://www.nhs.uk/conditions/low-blood-pressure-hypotension/
 * - Fast heart rate and temperature under 36: NICE NG255, table 1, https://www.nice.org.uk/guidance/ng255
 * - Slow heart rate: CRICO OB Guideline 30,
 *   https://www.rmf.harvard.edu/Risk-Prevention-and-Education/Guidelines-and-Algorithms-Catalog-Page/Guidelines-Algorithms/2026/OB-Guideline-Files/Guideline30-MEWS
 * - Fever and hypothermia (general adult): https://www.nhs.uk/conditions/fever-in-adults/ and
 *   https://www.nhs.uk/conditions/hypothermia/
 * - Oxygen, 94% or less in pregnancy needs urgent care: NHS England letter C1394,
 *   https://www.england.nhs.uk/wp-content/uploads/2021/09/C1394-oximetry-letter-resources-to-support-care-of-pregnant-women-who-test-positive-for-covid19.pdf
 * - Blood sugar: NICE NG3 1.3.5-1.3.6 (pregnancy with diabetes), https://www.nice.org.uk/guidance/ng3/chapter/Recommendations
 */
export function getVitalStatus(type: VitalType, value: number, diastolic?: number): VitalStatus {
  switch (type) {
    case 'blood_pressure': {
      const lower = diastolic ?? NaN // comparisons with NaN are false, so only systolic counts
      if (value >= 160 || lower >= 110) return 'critical'
      if (value >= 140 || lower >= 90) return 'high'
      if (value < 90 || lower < 60) return 'low'
      return 'normal'
    }
    case 'heart_rate':
      if (value > 130) return 'critical'
      if (value >= 100) return 'high'
      if (value < 50) return 'low'
      return 'normal'
    case 'temperature':
      if (value < 35) return 'critical'
      if (value < 36) return 'low'
      if (value >= 38) return 'high'
      return 'normal'
    case 'oxygen_saturation':
      return value < 95 ? 'critical' : 'normal'
    case 'blood_sugar':
      // mg/dL = mmol/L x 18: 4 is 72 and 7.8 (1 hour after a meal) is 140. The form does not ask
      // about meals, so the lower fasting target (5.3, or 95) cannot be checked.
      if (value >= 140) return 'high'
      if (value <= 72) return 'low'
      return 'normal'
    case 'weight':
      return 'normal' // one weight cannot be judged alone, but the column needs a status
  }
}
