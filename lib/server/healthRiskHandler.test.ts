import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HealthDataInput } from '../types/health'

const db = vi.hoisted(() => ({ vitals: [] as Record<string, unknown>[], columns: '' }))

// Stands in for Supabase: every filter returns the same query, and awaiting it gives the rows.
vi.mock('@/lib/server/supabaseAdmin', () => ({
  getSupabaseAdminClient: () => ({
    from: (table: string) => {
      const query = {
        select: (columns: string) => {
          if (table === 'vital_signs') db.columns = columns
          return query
        },
        eq: () => query,
        order: () => query,
        limit: async () => ({ data: table === 'vital_signs' ? db.vitals : [] }),
        maybeSingle: async () => ({ data: { id: 'user-1' } }),
      }
      return query
    },
  }),
}))

import { createHealthRiskPostHandler } from './healthRiskHandler'

async function post(vitals: Record<string, unknown>) {
  let sentToAi: HealthDataInput | undefined
  const POST = createHealthRiskPostHandler({
    authenticate: async () => ({ userId: 'clerk-1' }),
    checkRateLimit: async () => ({
      allowed: true,
      limit: 10,
      remaining: 9,
      resetAt: '2026-01-01T00:00:00.000Z',
      retryAfterSeconds: 60,
    }),
    getGeminiApiKey: () => 'test-key',
    assessHealthRisk: async (data) => {
      sentToAi = data
      return { overallRiskScore: 1, riskLevel: 'low', contributingFactors: [], recommendations: [], explanation: 'ok' }
    },
  })
  const response = await POST(
    new NextRequest('http://localhost/api/health-risk-assessment', {
      method: 'POST',
      body: JSON.stringify({
        vitals: { lastUpdated: '2026-01-01T08:00:00.000Z', ...vitals },
        medications: [],
        pregnancyInfo: {},
        medicalHistory: { conditions: [], allergies: [], previousPregnancies: 0, complications: [] },
        recentSymptoms: [],
      }),
    })
  )
  return { status: response.status, sentToAi }
}

describe('health risk handler vitals', () => {
  beforeEach(() => {
    db.vitals = []
  })

  it.each([
    [115, 115],
    [null, null], // older row: must stay missing, not become 0 or an estimate
  ])('sends the stored diastolic value %s to the AI as %s', async (stored, expected) => {
    db.vitals = [{ type: 'blood_pressure', value: 170, diastolic: stored, timestamp: '2026-01-01T08:00:00.000Z' }]
    const { sentToAi } = await post({})
    expect(db.columns).toContain('diastolic')
    expect(sentToAi?.vitals.bloodPressure).toEqual({ systolic: 170, diastolic: expected })
  })

  it.each([
    [{ systolic: 170, diastolic: 115 }, 200],
    [{ systolic: 170, diastolic: null }, 200],
    [{ systolic: 170 }, 200],
    [{ systolic: 170, diastolic: 19 }, 400],
  ])('answers blood pressure %j with %s', async (bloodPressure, status) => {
    expect((await post({ bloodPressure })).status).toBe(status)
  })

  it.each([
    [24.9, 400],
    [25, 200],
    [36.8, 200],
    [45, 200],
    [45.1, 400],
    [98.6, 400], // °F
  ])('answers temperature %s with %s', async (temperature, status) => {
    expect((await post({ temperature })).status).toBe(status)
  })

  it('accepts every heart rate the form accepts', async () => {
    expect((await post({ heartRate: 300 })).status).toBe(200)
  })
})
