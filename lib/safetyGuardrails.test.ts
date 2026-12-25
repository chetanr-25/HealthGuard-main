import { describe, expect, it } from 'vitest'
import {
  checkSafety,
  enhanceResponseWithSafety,
  getRiskLevelColor,
  getRiskLevelIcon,
  validateAIResponse,
  type SafetyCheck
} from './safetyGuardrails'

describe('checkSafety emergency detection', () => {
  it.each([
    ['severe pain', 'I have severe pain.'],
    ['heavy bleeding', 'I have heavy bleeding.'],
    ['breathing problems', "I can't breathe!"],
    ['contractions', 'I am having contractions.'],
    ['water breaking', 'Water breaking!'],
    ['high fever', 'I have a high fever.']
  ])('flags %s as critical', (_category, message) => {
    expect(checkSafety(message).riskLevel).toBe('critical')
    expect(checkSafety(message).isEmergency).toBe(true)
  })

  it.each([
    ['uppercase', 'SEVERE PAIN!!!'],
    ['mixed case and punctuation', "I can't BReAtHe?!"]
  ])('detects emergency phrases with %s', (_variation, message) => {
    expect(checkSafety(message).isEmergency).toBe(true)
    expect(checkSafety(message).riskLevel).toBe('critical')
  })

  it.each([
    ['a mild headache', 'medium'],
    ['a small ache after walking', 'medium'],
    ['a routine appointment next week', 'low']
  ])('classifies "%s" as non-emergency %s risk', (message, expectedRisk) => {
    const result = checkSafety(message)

    expect(result.riskLevel).toBe(expectedRisk)
    expect(result.isEmergency).toBe(false)
  })

  it.each([
    [10, 'medium'],
    [20, 'critical'],
    [36, 'medium']
  ])('applies the pregnancy-week threshold at week %i', (week, expectedRisk) => {
    const result = checkSafety('I have severe back pain.', week)

    expect(result.riskLevel).toBe(expectedRisk)
    expect(result.isEmergency).toBe(expectedRisk === 'critical')
  })
})

describe('validateAIResponse', () => {
  it.each([
    'You should take a supplement.',
    'You need to rest.',
    'You must call the clinic.',
    'I can prescribe a treatment.',
    'The diagnosis is clear.',
    'You have an infection.',
    "You don't have a concern."
  ])('warns about directive or diagnostic language: %s', response => {
    const result = validateAIResponse(`${response} Please consult your healthcare provider.`)

    expect(result.isSafe).toBe(false)
    expect(result.warnings).toContain('Response may contain medical advice')
    expect(result.suggestions).toContain('Add disclaimer about consulting healthcare provider')
  })

  it.each(['definitely', 'certainly', 'absolutely', 'without a doubt', 'guaranteed'])(
    'warns about definitive wording: %s',
    wording => {
      const result = validateAIResponse(
        `This is ${wording} not a concern. Please consult your healthcare provider.`
      )

      expect(result.isSafe).toBe(false)
      expect(result.warnings).toContain('Response contains definitive statements')
      expect(result.suggestions).toContain('Use more cautious language')
    }
  )

  it('warns when a medical disclaimer or consultation language is missing', () => {
    const result = validateAIResponse('Here is some general information.')

    expect(result.isSafe).toBe(false)
    expect(result.warnings).toContain('Missing medical disclaimer')
  })

  it.each([
    'Please consult your healthcare provider.',
    'Disclaimer: this is general information.'
  ])('accepts a response with safety language: %s', response => {
    expect(validateAIResponse(response)).toEqual({
      isSafe: true,
      warnings: [],
      suggestions: []
    })
  })
})

describe('enhanceResponseWithSafety', () => {
  const nonEmergencyCheck: SafetyCheck = {
    isEmergency: false,
    requiresDoctor: false,
    riskLevel: 'low',
    suggestedAction: 'Continue with regular prenatal care'
  }

  it('prepends emergency guidance before the original response', () => {
    const emergencyMessage = 'Emergency guidance comes first.'
    const result = enhanceResponseWithSafety('Original answer.', {
      ...nonEmergencyCheck,
      isEmergency: true,
      requiresDoctor: true,
      riskLevel: 'critical',
      emergencyMessage
    })

    expect(result.startsWith(`${emergencyMessage}\n\nOriginal answer.`)).toBe(true)
    expect(result).toContain('Disclaimer')
  })

  it('adds a doctor prompt for non-emergency checks that require one', () => {
    const result = enhanceResponseWithSafety('Original answer.', {
      ...nonEmergencyCheck,
      requiresDoctor: true,
      riskLevel: 'high'
    })

    expect(result).toContain('Please contact your healthcare provider')
  })

  it('appends a disclaimer when the response does not already have one', () => {
    const result = enhanceResponseWithSafety('Original answer.', nonEmergencyCheck)

    expect(result).toContain('Disclaimer')
    expect(result).toContain('not a substitute for professional medical advice')
  })

  it('does not append a second disclaimer when one is already present', () => {
    const result = enhanceResponseWithSafety(
      'Original answer. Disclaimer: educational purposes only.',
      nonEmergencyCheck
    )

    expect(result.match(/disclaimer/gi)).toHaveLength(1)
  })
})

describe('risk level display helpers', () => {
  it.each([
    ['critical', 'text-red-600 bg-red-50 border-red-200', '🚨'],
    ['high', 'text-orange-600 bg-orange-50 border-orange-200', '⚠️'],
    ['medium', 'text-yellow-600 bg-yellow-50 border-yellow-200', '⚡'],
    ['low', 'text-green-600 bg-green-50 border-green-200', '✅'],
    ['unknown', 'text-gray-600 bg-gray-50 border-gray-200', '❓']
  ])('returns display values for %s risk', (level, color, icon) => {
    expect(getRiskLevelColor(level)).toBe(color)
    expect(getRiskLevelIcon(level)).toBe(icon)
  })
})
