import { beforeEach, describe, expect, it, vi } from 'vitest'

const generateContent = vi.hoisted(() => vi.fn())

vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel() {
      return { generateContent }
    }
  },
}))

import { healthRiskAgent, type HealthDataInput } from './aiAgent'

async function promptFor(vitals: Partial<HealthDataInput['vitals']>) {
  await healthRiskAgent.assessHealthRisk({
    vitals: { lastUpdated: '2026-01-01T08:00:00.000Z', ...vitals },
    medications: [],
    pregnancyInfo: {},
    medicalHistory: { conditions: [], allergies: [], previousPregnancies: 0, complications: [] },
    recentSymptoms: [],
  })
  return generateContent.mock.calls[0][0].contents[0].parts[0].text as string
}

describe('health risk prompt', () => {
  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key')
    generateContent.mockReset()
    generateContent.mockResolvedValue({
      response: {
        text: () =>
          JSON.stringify({
            overallRiskScore: 10,
            riskLevel: 'low',
            contributingFactors: [],
            recommendations: [],
            explanation: 'ok',
          }),
      },
    })
  })

  it('sends both blood pressure values as entered', async () => {
    const prompt = await promptFor({ bloodPressure: { systolic: 170, diastolic: 115 } })
    expect(prompt).toContain('Blood Pressure: 170/115 mmHg')
  })

  it('says the diastolic value is missing on older readings instead of guessing it', async () => {
    const prompt = await promptFor({ bloodPressure: { systolic: 170, diastolic: null } })
    expect(prompt).toContain('Blood Pressure: 170 systolic (diastolic not recorded) mmHg')
  })

  it('labels weight in kg and temperature in °C', async () => {
    const prompt = await promptFor({ weight: 68.5, temperature: 36.8 })
    expect(prompt).toContain('Weight: 68.5 kg')
    expect(prompt).toContain('Temperature: 36.8°C')
    expect(prompt).not.toMatch(/lbs|°F/)
  })
})
