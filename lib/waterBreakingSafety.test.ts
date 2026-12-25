import { describe, expect, it } from 'vitest'
import { detectEmergency } from './chatAgent'
import { checkSafety } from './safetyGuardrails'

describe('water-breaking emergency detection', () => {
  it.each([
    'I think my water is breaking.',
    'My water just broke!',
    'My waters have broken.',
    "My water's breaking.",
    'Did my water break?',
    "I'm leaking fluid.",
    'I have a gush of fluid.'
  ])('flags "%s" in both safety checks', message => {
    const safetyCheck = checkSafety(message)

    expect(safetyCheck.isEmergency).toBe(true)
    expect(safetyCheck.riskLevel).toBe('critical')
    expect(detectEmergency(message)).toBe(true)
  })

  it.each([
    'I drink water throughout the day.',
    'My water bottle is leaking.',
    "I'm leaking water from the sink."
  ])('does not flag "%s" as an emergency', message => {
    expect(checkSafety(message).isEmergency).toBe(false)
    expect(detectEmergency(message)).toBe(false)
  })
})
