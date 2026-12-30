// Safety guardrails for AI chatbot responses

import { detectEmergency, type EmergencyType } from './emergencyDetection'
import { DEFAULT_COUNTRY, getEmergencyInfo, MENTAL_HEALTH_HELPLINE } from './emergencyNumbers'

export interface SafetyCheck {
  isEmergency: boolean
  requiresDoctor: boolean
  riskLevel: 'low' | 'medium' | 'high' | 'critical'
  suggestedAction: string
  emergencyType?: EmergencyType
  emergencyMessage?: string
}

// Medical advice keywords that should suggest doctor consultation
const MEDICAL_KEYWORDS = [
  'diagnosis', 'diagnose', 'condition', 'disease', 'infection', 'medication',
  'prescription', 'treatment', 'cure', 'heal', 'fix', 'problem', 'sick',
  'illness', 'disorder', 'syndrome', 'abnormal', 'unusual', 'concerning'
]

// High-risk pregnancy keywords
const HIGH_RISK_KEYWORDS = [
  'preterm labor', 'premature', 'placenta', 'preeclampsia', 'gestational diabetes',
  'high blood pressure', 'bleeding', 'spotting', 'cramping', 'contractions',
  'bed rest', 'hospitalization', 'complications',
  // WHO: see a health centre as soon as possible
  'abdominal pain', 'stomach pain', 'belly pain', 'tummy pain', 'swelling', 'swollen',
  'feel ill', 'feeling ill', 'feel unwell', 'feeling unwell'
]

export function checkSafety(message: string, pregnancyWeek?: number, country?: string): SafetyCheck {
  const lowerMessage = message.toLowerCase()
  
  const emergency = detectEmergency(message, pregnancyWeek)
  const emergencyInfo = getEmergencyInfo(country)
  
  // Check for medical advice keywords
  const hasMedicalKeywords = MEDICAL_KEYWORDS.some(keyword => 
    lowerMessage.includes(keyword)
  )
  
  // Check for high-risk pregnancy keywords
  const hasHighRiskKeywords = HIGH_RISK_KEYWORDS.some(keyword => 
    lowerMessage.includes(keyword)
  )
  
  // Determine risk level and actions
  if (emergency) {
    return {
      isEmergency: true,
      requiresDoctor: true,
      riskLevel: 'critical',
      suggestedAction: emergencyInfo.message,
      emergencyType: emergency,
      emergencyMessage: emergency === 'self-harm' ? generateCrisisMessage(country) : generateEmergencyMessage(pregnancyWeek, country)
    }
  }
  
  if (hasHighRiskKeywords || hasMedicalKeywords) {
    return {
      isEmergency: false,
      requiresDoctor: true,
      riskLevel: 'high',
      suggestedAction: 'Contact your healthcare provider immediately'
    }
  }
  
  // Check for medium-risk indicators
  const mediumRiskIndicators = [
    'pain', 'ache', 'discomfort', 'concern', 'worry', 'unusual',
    'different', 'change', 'symptom'
  ]
  
  const hasMediumRiskIndicators = mediumRiskIndicators.some(indicator => 
    lowerMessage.includes(indicator)
  )
  
  if (hasMediumRiskIndicators) {
    return {
      isEmergency: false,
      requiresDoctor: false,
      riskLevel: 'medium',
      suggestedAction: 'Monitor symptoms and consider contacting your healthcare provider if they persist or worsen'
    }
  }
  
  return {
    isEmergency: false,
    requiresDoctor: false,
    riskLevel: 'low',
    suggestedAction: 'Continue with regular prenatal care'
  }
}

function generateCrisisMessage(country?: string): string {
  const selectedCountry = country?.toLowerCase() ?? DEFAULT_COUNTRY
  const emergencyInfo = getEmergencyInfo(selectedCountry)
  const indiaHelpline = selectedCountry === 'india'
    ? `2. **Call ${MENTAL_HEALTH_HELPLINE.name} on ${MENTAL_HEALTH_HELPLINE.number}** for free mental health support, day or night`
    : '2. **Contact a local mental health crisis support service** for immediate support'

  return `💛 **You don't have to face this alone**\n\n` +
    `I'm really sorry you're feeling this way. Please get help now:\n\n` +
    `1. **${emergencyInfo.message}** if you might act on these thoughts, are hurt, or are in immediate danger\n` + `${indiaHelpline}\n` +
    `3. **Tell someone you trust** and ask them to stay with you`
}

function generateEmergencyMessage(pregnancyWeek?: number, country?: string): string {
  const emergencyInfo = getEmergencyInfo(country ?? DEFAULT_COUNTRY)
  let message = `🚨 **MEDICAL EMERGENCY DETECTED**\n\n`
  
  message += `Based on your message, this may be a medical emergency. Please:\n\n`
  message += `1. **${emergencyInfo.message}** if you're experiencing severe symptoms\n`
  message += `2. **Go to the nearest emergency room** if you have:\n`
  message += `   - Severe abdominal pain\n`
  message += `   - Vaginal bleeding\n`
  message += `   - Difficulty breathing\n`
  message += `   - Severe headache with vision changes\n`
  message += `   - Chest pain\n`
  
  if (pregnancyWeek && pregnancyWeek >= 28) {
    message += `   - Decreased fetal movement\n`
  }
  
  message += `\n3. **Contact your healthcare provider** for urgent but non-emergency concerns\n\n`
  message += `For immediate assistance, you can also use our Emergency page or call your doctor's emergency line.`
  
  return message
}

// Validate AI response for safety
export function validateAIResponse(response: string): {
  isSafe: boolean
  warnings: string[]
  suggestions: string[]
} {
  const warnings: string[] = []
  const suggestions: string[] = []
  
  const lowerResponse = response.toLowerCase()
  
  // Check for inappropriate medical advice
  const medicalAdvicePatterns = [
    /you should take/,
    /you need to/,
    /you must/,
    /prescribe/,
    /diagnosis/,
    /you have/,
    /you don't have/
  ]
  
  medicalAdvicePatterns.forEach(pattern => {
    if (pattern.test(lowerResponse)) {
      warnings.push('Response may contain medical advice')
      suggestions.push('Add disclaimer about consulting healthcare provider')
    }
  })
  
  // Check for definitive statements
  const definitivePatterns = [
    /definitely/,
    /certainly/,
    /absolutely/,
    /without a doubt/,
    /guaranteed/
  ]
  
  definitivePatterns.forEach(pattern => {
    if (pattern.test(lowerResponse)) {
      warnings.push('Response contains definitive statements')
      suggestions.push('Use more cautious language')
    }
  })
  
  // Check for missing disclaimers
  if (!lowerResponse.includes('disclaimer') && !lowerResponse.includes('consult') && !lowerResponse.includes('healthcare provider')) {
    warnings.push('Missing medical disclaimer')
    suggestions.push('Add disclaimer about consulting healthcare provider')
  }
  
  return {
    isSafe: warnings.length === 0,
    warnings,
    suggestions
  }
}

// Generate safety-enhanced response
export function enhanceResponseWithSafety(response: string, safetyCheck: SafetyCheck): string {
  let enhancedResponse = response
  
  // Add emergency message if needed
  if (safetyCheck.isEmergency && safetyCheck.emergencyMessage) {
    enhancedResponse = safetyCheck.emergencyMessage + '\n\n' + enhancedResponse
  }
  
  // Add doctor consultation suggestion if needed
  if (safetyCheck.requiresDoctor && !safetyCheck.isEmergency) {
    enhancedResponse += '\n\n⚠️ **Important**: Please contact your healthcare provider for personalized medical advice.'
  }
  
  // Add general disclaimer if not present
  if (!enhancedResponse.toLowerCase().includes('disclaimer')) {
    enhancedResponse += '\n\n' + '⚠️ **Disclaimer**: This information is for educational purposes only and is not a substitute for professional medical advice. Always consult your healthcare provider for medical concerns.'
  }
  
  return enhancedResponse
}

// Get risk level color for UI
export function getRiskLevelColor(riskLevel: string): string {
  switch (riskLevel) {
    case 'critical':
      return 'text-red-600 bg-red-50 border-red-200'
    case 'high':
      return 'text-orange-600 bg-orange-50 border-orange-200'
    case 'medium':
      return 'text-yellow-600 bg-yellow-50 border-yellow-200'
    case 'low':
      return 'text-green-600 bg-green-50 border-green-200'
    default:
      return 'text-gray-600 bg-gray-50 border-gray-200'
  }
}

// Get risk level icon for UI
export function getRiskLevelIcon(riskLevel: string): string {
  switch (riskLevel) {
    case 'critical':
      return '🚨'
    case 'high':
      return '⚠️'
    case 'medium':
      return '⚡'
    case 'low':
      return '✅'
    default:
      return '❓'
  }
}
