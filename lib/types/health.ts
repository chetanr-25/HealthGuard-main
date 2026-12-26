import { z } from 'zod'

export const RiskAssessmentSchema = z.object({
  overallRiskScore: z.number().min(0).max(100),
  riskLevel: z.enum(['low', 'moderate', 'high']),
  contributingFactors: z.array(z.string()),
  recommendations: z.array(z.string()),
  explanation: z.string(),
  urgentAction: z.boolean().optional(),
  urgentMessage: z.string().optional(),
})

export type RiskAssessment = z.infer<typeof RiskAssessmentSchema>

export interface HealthDataInput {
  vitals: {
    heartRate?: number
    bloodPressure?: { systolic: number; diastolic?: number | null } // missing on older readings
    weight?: number
    temperature?: number
    lastUpdated: string
  }
  medications: Array<{
    name: string
    dosage: string
    frequency: string
    active: boolean
  }>
  pregnancyInfo: {
    dueDate?: string
    currentWeek?: number
    bloodType?: string
  }
  medicalHistory: {
    conditions: string[]
    allergies: string[]
    previousPregnancies: number
    complications: string[]
  }
  recentSymptoms: string[]
}

export interface AdherencePattern {
  medicationId: string
  medicationName: string
  totalDoses: number
  takenDoses: number
  adherenceRate: number
  averageDelayMinutes: number
  mostMissedTimeSlot: string
  mostMissedDayOfWeek: string
  streakDays: number
  lastTakenDate: string
  patterns: {
    timeSlotCompliance: Record<string, number>
    dayOfWeekCompliance: Record<string, number>
    contextCompliance: Record<string, number>
  }
}

export interface SmartSuggestion {
  id: string
  medicationId: string
  type: 'time_optimization' | 'reminder_timing' | 'dose_scheduling' | 'encouragement'
  title: string
  description: string
  reasoning: string
  action: string
  priority: 'low' | 'medium' | 'high'
  estimatedImprovement: number
  createdAt: string
  status: 'pending' | 'accepted' | 'dismissed'
}

export interface AdherenceInsight {
  medicationId: string
  insight: string
  recommendation: string
  priority: 'low' | 'medium' | 'high'
}
