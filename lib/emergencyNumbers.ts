// Emergency numbers for medical emergencies.
// Official sources:
// India: https://www.mha.gov.in/scheme/dial-112-emergency-response-support-system-erss
// United States: https://www.911.gov/
// United Kingdom: https://www.gov.uk/guidance/999-and-112-the-uks-national-emergency-numbers
// Canada: https://crtc.gc.ca/eng/phone/911/index.htm
// Australia: https://www.acma.gov.au/emergency-calls
// New Zealand: https://www.police.govt.nz/call-111
// France, Germany, Italy, Spain: https://digital-strategy.ec.europa.eu/en/policies/112

export const DEFAULT_COUNTRY = 'india'

export const emergencyNumbers = {
  india: { name: 'India', number: '112' },
  usa: { name: 'United States', number: '911' },
  uk: { name: 'United Kingdom', number: '999 / 112', dialNumber: '999' },
  canada: { name: 'Canada', number: '911' },
  australia: { name: 'Australia', number: '000' },
  newzealand: { name: 'New Zealand', number: '111' },
  france: { name: 'France', number: '112' },
  germany: { name: 'Germany', number: '112' },
  italy: { name: 'Italy', number: '112' },
  spain: { name: 'Spain', number: '112' },
} as const

export type EmergencyCountry = keyof typeof emergencyNumbers

export function getEmergencyInfo(country?: string) {
  const key = country?.toLowerCase() as EmergencyCountry
  const entry = key && emergencyNumbers[key]

  if (!entry) {
    return {
      country: 'your area',
      number: null,
      displayNumber: null,
      message: 'Contact your local emergency services immediately.',
    }
  }

  return {
    country: entry.name,
    number: 'dialNumber' in entry ? entry.dialNumber : entry.number,
    displayNumber: entry.number,
    message: `Call ${entry.number} immediately.`,
  }
}

export const EMERGENCY_NUMBER = emergencyNumbers.india.number

// Tele-MANAS is an India-specific mental health helpline.
export const MENTAL_HEALTH_HELPLINE = {
  name: 'Tele-MANAS',
  number: '14416',
}
