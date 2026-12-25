import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { NextRequest } from 'next/server'
import { test } from 'vitest'
import { createHealthRiskPostHandler } from '../lib/server/healthRiskHandler'
import {
  createSmartRemindersHandlers,
  type SmartRemindersStore,
} from '../lib/server/smartRemindersHandler'
import { RateLimitUnavailableError, type RateLimitResult } from '../lib/server/rateLimit'
import type { AdherencePattern, RiskAssessment, SmartSuggestion } from '../lib/types/health'

function makeJsonRequest(url: string, method: 'GET' | 'POST' | 'PATCH', body?: string) {
  return new NextRequest(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body,
  })
}

function allowedRateLimit(limit = 10, remaining = 9): RateLimitResult {
  return {
    allowed: true,
    limit,
    remaining,
    resetAt: new Date(Date.now() + 60_000).toISOString(),
    retryAfterSeconds: 60,
  }
}

const sampleHealthPayload = {
  vitals: {
    heartRate: 82,
    bloodPressure: { systolic: 118, diastolic: 76 },
    weight: 145,
    temperature: 98.6,
    lastUpdated: '2026-12-25T10:00:00.000Z',
  },
  medications: [
    { name: 'Prenatal Vitamin', dosage: '1 tablet', frequency: 'once_daily', active: true },
  ],
  pregnancyInfo: {
    currentWeek: 24,
    bloodType: 'O+',
  },
  medicalHistory: {
    conditions: [],
    allergies: [],
    previousPregnancies: 0,
    complications: [],
  },
  recentSymptoms: ['mild fatigue'],
}

const sampleAssessment: RiskAssessment = {
  overallRiskScore: 18,
  riskLevel: 'low',
  contributingFactors: ['Mild fatigue in second trimester'],
  recommendations: ['Stay hydrated', 'Continue prenatal vitamins', 'Consult your healthcare provider for routine checkups'],
  explanation: 'Your vitals are within normal ranges. Always consult your healthcare provider for medical advice.',
  urgentAction: false,
}

const samplePattern: AdherencePattern = {
  medicationId: 'med_1',
  medicationName: 'Prenatal Vitamin',
  totalDoses: 10,
  takenDoses: 7,
  adherenceRate: 70,
  averageDelayMinutes: 25,
  mostMissedTimeSlot: 'evening',
  mostMissedDayOfWeek: 'sunday',
  streakDays: 3,
  lastTakenDate: '2026-12-25T08:00:00.000Z',
  patterns: {
    timeSlotCompliance: { morning: 90, afternoon: 80, evening: 50 },
    dayOfWeekCompliance: { sunday: 50, monday: 90 },
    contextCompliance: { weekday: 80, weekend: 55 },
  },
}

const sampleSuggestion: SmartSuggestion = {
  id: 'sug_1',
  medicationId: 'med_1',
  type: 'time_optimization',
  title: 'Optimize evening dosing',
  description: 'Consider moving evening dose earlier.',
  reasoning: 'Evening adherence is lower.',
  action: 'Move reminder to 6:00 PM',
  priority: 'medium',
  estimatedImprovement: 15,
  createdAt: '2026-12-25T10:00:00.000Z',
  status: 'pending',
}

function createFakeStore(overrides: Partial<SmartRemindersStore> = {}): SmartRemindersStore {
  return {
    getUserMedicationIds: async () => ['med_1'],
    getMedicationPatterns: async () => [samplePattern],
    getPendingSuggestions: async () => [sampleSuggestion],
    saveSuggestions: async () => {},
    updateSuggestionStatusForUser: async () => 'updated',
    ...overrides,
  }
}

test('POST /api/health-risk-assessment returns 401 when unauthenticated', async () => {
  let agentCalled = false
  const POST = createHealthRiskPostHandler({
    authenticate: async () => ({ userId: null }),
    assessHealthRisk: async () => {
      agentCalled = true
      return sampleAssessment
    },
  })

  const res = await POST(
    makeJsonRequest('http://localhost/api/health-risk-assessment', 'POST', JSON.stringify(sampleHealthPayload))
  )
  assert.equal(res.status, 401)
  assert.equal(agentCalled, false)
})

test('POST /api/health-risk-assessment validates payloads (400/413)', async () => {
  const POST = createHealthRiskPostHandler({
    authenticate: async () => ({ userId: 'user_1' }),
    checkRateLimit: async () => allowedRateLimit(),
    getGeminiApiKey: () => 'test-key',
  })

  const malformed = await POST(makeJsonRequest('http://localhost/api/health-risk-assessment', 'POST', '{bad'))
  assert.equal(malformed.status, 400)

  const invalidVitals = await POST(
    makeJsonRequest(
      'http://localhost/api/health-risk-assessment',
      'POST',
      JSON.stringify({
        ...sampleHealthPayload,
        vitals: { ...sampleHealthPayload.vitals, heartRate: 999 },
      })
    )
  )
  assert.equal(invalidVitals.status, 400)

  const oversized = await POST(
    makeJsonRequest(
      'http://localhost/api/health-risk-assessment',
      'POST',
      JSON.stringify({
        ...sampleHealthPayload,
        recentSymptoms: Array.from({ length: 400 }, () => 'symptom-'.repeat(15)),
      })
    )
  )
  assert.equal(oversized.status, 413)
})

test('POST /api/health-risk-assessment returns 429 with Retry-After and 503 on Supabase outage in production', async () => {
  const rateLimitedPost = createHealthRiskPostHandler({
    authenticate: async () => ({ userId: 'user_1' }),
    checkRateLimit: async () => ({
      allowed: false,
      limit: 10,
      remaining: 0,
      resetAt: new Date(Date.now() + 45_000).toISOString(),
      retryAfterSeconds: 45,
    }),
    getGeminiApiKey: () => 'test-key',
  })

  const res429 = await rateLimitedPost(
    makeJsonRequest('http://localhost/api/health-risk-assessment', 'POST', JSON.stringify(sampleHealthPayload))
  )
  assert.equal(res429.status, 429)
  assert.equal(res429.headers.get('Retry-After'), '45')

  const env = process.env as Record<string, string | undefined>
  const prevEnv = env.NODE_ENV
  env.NODE_ENV = 'production'
  try {
    const outagedPost = createHealthRiskPostHandler({
      authenticate: async () => ({ userId: 'user_1' }),
      checkRateLimit: async () => {
        throw new RateLimitUnavailableError('Rate limiting service is unavailable.', 'supabase timeout')
      },
      getGeminiApiKey: () => 'test-key',
    })

    const res503 = await outagedPost(
      makeJsonRequest('http://localhost/api/health-risk-assessment', 'POST', JSON.stringify(sampleHealthPayload))
    )
    assert.equal(res503.status, 503)
    const body = await res503.json()
    assert.equal(body.error.includes('supabase timeout'), false)
  } finally {
    env.NODE_ENV = prevEnv
  }
})

test('POST /api/health-risk-assessment uses authenticated userId, returns assessment, and sanitizes provider errors', async () => {
  let enrichedForUser = ''
  const POST = createHealthRiskPostHandler({
    authenticate: async () => ({ userId: 'clerk_auth_user_99' }),
    checkRateLimit: async (key) => {
      assert.equal(key, 'health-risk:user:clerk_auth_user_99')
      return allowedRateLimit(10, 8)
    },
    enrichHealthData: async (clerkUserId, data) => {
      enrichedForUser = clerkUserId
      return data
    },
    assessHealthRisk: async () => sampleAssessment,
    getGeminiApiKey: () => 'test-key',
  })

  const res = await POST(
    makeJsonRequest(
      'http://localhost/api/health-risk-assessment',
      'POST',
      JSON.stringify({ ...sampleHealthPayload, userId: 'spoofed_other_user' })
    )
  )
  assert.equal(res.status, 200)
  assert.equal(enrichedForUser, 'clerk_auth_user_99')
  assert.equal(res.headers.get('X-RateLimit-Remaining'), '8')
  const json = await res.json()
  assert.equal(json.assessment.riskLevel, 'low')
  assert.equal(json.assessment.overallRiskScore, 18)

  const failingPost = createHealthRiskPostHandler({
    authenticate: async () => ({ userId: 'clerk_auth_user_99' }),
    checkRateLimit: async () => allowedRateLimit(),
    getGeminiApiKey: () => 'AIzaSuperSecretKey',
    assessHealthRisk: async () => {
      throw new Error('Gemini error with AIzaSuperSecretKey and patient vitals BP 150/95')
    },
  })

  const errRes = await failingPost(
    makeJsonRequest('http://localhost/api/health-risk-assessment', 'POST', JSON.stringify(sampleHealthPayload))
  )
  assert.equal(errRes.status, 500)
  const errText = await errRes.text()
  assert.equal(errText.includes('AIzaSuperSecretKey'), false)
  assert.equal(errText.includes('150/95'), false)
})

test('GET/POST/PATCH /api/smart-reminders enforce Clerk auth (401) and rate limits (429/503)', async () => {
  const unauth = createSmartRemindersHandlers({
    authenticate: async () => ({ userId: null }),
  })
  assert.equal((await unauth.GET()).status, 401)
  assert.equal((await unauth.POST(makeJsonRequest('http://localhost/api/smart-reminders', 'POST', '{}'))).status, 401)
  assert.equal(
    (await unauth.PATCH(makeJsonRequest('http://localhost/api/smart-reminders', 'PATCH', JSON.stringify({ suggestionId: 's1', status: 'accepted' })))).status,
    401
  )

  const limited = createSmartRemindersHandlers({
    authenticate: async () => ({ userId: 'user_1' }),
    checkRateLimit: async () => ({
      allowed: false,
      limit: 20,
      remaining: 0,
      resetAt: new Date(Date.now() + 25_000).toISOString(),
      retryAfterSeconds: 25,
    }),
  })
  const res429 = await limited.GET()
  assert.equal(res429.status, 429)
  assert.equal(res429.headers.get('Retry-After'), '25')

  const env = process.env as Record<string, string | undefined>
  const prevEnv = env.NODE_ENV
  env.NODE_ENV = 'production'
  try {
    const outaged = createSmartRemindersHandlers({
      authenticate: async () => ({ userId: 'user_1' }),
      checkRateLimit: async () => {
        throw new RateLimitUnavailableError('Rate limiting service is unavailable.', 'db down')
      },
    })
    const res503 = await outaged.POST(makeJsonRequest('http://localhost/api/smart-reminders', 'POST', '{}'))
    assert.equal(res503.status, 503)
  } finally {
    env.NODE_ENV = prevEnv
  }
})

test('/api/smart-reminders enforces validation, user-data isolation, and sanitized errors', async () => {
  let savedAllowedIds: string[] = []
  const handlers = createSmartRemindersHandlers({
    authenticate: async () => ({ userId: 'user_A' }),
    checkRateLimit: async (key) => {
      assert.equal(key, 'smart-reminders:user:user_A')
      return allowedRateLimit(20, 19)
    },
    getGeminiApiKey: () => 'test-key',
    store: createFakeStore({
      getUserMedicationIds: async () => ['med_owned_by_A'],
      saveSuggestions: async (_suggestions, allowedIds) => {
        savedAllowedIds = allowedIds
      },
      updateSuggestionStatusForUser: async (userId, suggestionId) => {
        assert.equal(userId, 'user_A')
        if (suggestionId === 'sug_owned_by_B') return 'forbidden'
        if (suggestionId === 'sug_missing') return 'not_found'
        return 'updated'
      },
    }),
    generateSuggestionsFromPatterns: async () => [sampleSuggestion],
    generateInsightsFromPatterns: () => [
      { medicationId: 'overall', insight: 'Good adherence', recommendation: 'Keep going', priority: 'low' },
    ],
  })

  const getRes = await handlers.GET()
  assert.equal(getRes.status, 200)
  const getData = await getRes.json()
  assert.equal(getData.suggestions.length, 1)
  assert.equal(getData.patterns.length, 1)
  assert.equal(getData.insights.length, 1)

  const badDays = await handlers.POST(
    makeJsonRequest('http://localhost/api/smart-reminders', 'POST', JSON.stringify({ days: 500 }))
  )
  assert.equal(badDays.status, 400)

  const postRes = await handlers.POST(
    makeJsonRequest('http://localhost/api/smart-reminders', 'POST', JSON.stringify({ days: 30 }))
  )
  assert.equal(postRes.status, 200)
  assert.deepEqual(savedAllowedIds, ['med_owned_by_A'])

  const badPatch = await handlers.PATCH(
    makeJsonRequest('http://localhost/api/smart-reminders', 'PATCH', JSON.stringify({ suggestionId: 's1', status: 'deleted' }))
  )
  assert.equal(badPatch.status, 400)

  const forbiddenPatch = await handlers.PATCH(
    makeJsonRequest('http://localhost/api/smart-reminders', 'PATCH', JSON.stringify({ suggestionId: 'sug_owned_by_B', status: 'accepted' }))
  )
  assert.equal(forbiddenPatch.status, 403)

  const missingPatch = await handlers.PATCH(
    makeJsonRequest('http://localhost/api/smart-reminders', 'PATCH', JSON.stringify({ suggestionId: 'sug_missing', status: 'dismissed' }))
  )
  assert.equal(missingPatch.status, 404)

  const okPatch = await handlers.PATCH(
    makeJsonRequest('http://localhost/api/smart-reminders', 'PATCH', JSON.stringify({ suggestionId: 'sug_owned_by_A', status: 'accepted' }))
  )
  assert.equal(okPatch.status, 200)

  const errorHandlers = createSmartRemindersHandlers({
    authenticate: async () => ({ userId: 'user_A' }),
    checkRateLimit: async () => allowedRateLimit(),
    getGeminiApiKey: () => 'test-key',
    store: createFakeStore({
      getPendingSuggestions: async () => {
        throw new Error('sensitive postgres error with clerk_user_id')
      },
    }),
  })
  const errRes = await errorHandlers.GET()
  assert.equal(errRes.status, 500)
  const errBody = await errRes.text()
  assert.equal(errBody.includes('sensitive postgres error'), false)
})

test('client hooks no longer import aiAgent or smartReminderAgent directly', () => {
  const healthHookSource = readFileSync(
    resolve(process.cwd(), 'lib/hooks/useHealthRiskAssessment.ts'),
    'utf8'
  )
  const remindersHookSource = readFileSync(
    resolve(process.cwd(), 'lib/hooks/useSmartReminders.ts'),
    'utf8'
  )

  assert.equal(healthHookSource.includes('@/lib/aiAgent'), false)
  assert.equal(healthHookSource.includes('healthRiskAgent'), false)
  assert.equal(healthHookSource.includes("fetch('/api/health-risk-assessment'"), true)

  assert.equal(remindersHookSource.includes('smartReminderAgent'), false)
  assert.equal(remindersHookSource.includes('medicationAnalytics'), false)
  assert.equal(remindersHookSource.includes("fetch('/api/smart-reminders'"), true)
})
