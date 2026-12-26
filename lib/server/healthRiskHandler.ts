import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { healthRiskAgent } from '@/lib/aiAgent'
import {
  buildRateLimitHeaders,
  consumeRateLimit,
  getRateLimitUnavailableMessage,
  RateLimitUnavailableError,
  type RateLimitResult,
} from '@/lib/server/rateLimit'
import { getSupabaseAdminClient } from '@/lib/server/supabaseAdmin'
import type { HealthDataInput, RiskAssessment } from '@/lib/types/health'

const MAX_BODY_BYTES = 32_768
const HEALTH_RISK_RATE_LIMIT = 10
const HEALTH_RISK_WINDOW_SECONDS = 60

const healthDataSchema = z.object({
  vitals: z.object({
    heartRate: z.number().min(20).max(300).optional(),
    bloodPressure: z
      .object({
        systolic: z.number().min(40).max(300),
        diastolic: z.number().min(20).max(200).nullish(), // missing on older readings
      })
      .optional(),
    weight: z.number().min(20).max(1000).optional(),
    temperature: z.number().min(25).max(45).optional(), // °C
    lastUpdated: z.string().trim().min(1).max(64),
  }),
  medications: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        dosage: z.string().trim().min(1).max(120),
        frequency: z.string().trim().min(1).max(64),
        active: z.boolean(),
      })
    )
    .max(50),
  pregnancyInfo: z.object({
    dueDate: z.string().trim().max(64).optional(),
    currentWeek: z.number().int().min(0).max(42).optional(),
    bloodType: z.string().trim().max(16).optional(),
  }),
  medicalHistory: z.object({
    conditions: z.array(z.string().trim().min(1).max(120)).max(30),
    allergies: z.array(z.string().trim().min(1).max(120)).max(30),
    previousPregnancies: z.number().int().min(0).max(30),
    complications: z.array(z.string().trim().min(1).max(120)).max(30),
  }),
  recentSymptoms: z.array(z.string().trim().min(1).max(120)).max(30),
})

export interface HealthRiskHandlerDeps {
  authenticate: () => Promise<{ userId: string | null }>
  checkRateLimit: (key: string, limit: number, windowSeconds: number) => Promise<RateLimitResult>
  enrichHealthData: (clerkUserId: string, clientData: HealthDataInput) => Promise<HealthDataInput>
  assessHealthRisk: (healthData: HealthDataInput) => Promise<RiskAssessment>
  getGeminiApiKey: () => string | undefined
}

async function defaultEnrichHealthData(
  clerkUserId: string,
  clientData: HealthDataInput
): Promise<HealthDataInput> {
  try {
    const supabase = getSupabaseAdminClient()
    const { data: user } = await supabase
      .from('users')
      .select('id, due_date, blood_type, pregnancy_week')
      .eq('clerk_user_id', clerkUserId)
      .maybeSingle()

    if (!user) {
      return clientData
    }

    const [{ data: vitals }, { data: medications }] = await Promise.all([
      supabase
        .from('vital_signs')
        .select('type, value, diastolic, timestamp')
        .eq('user_id', user.id)
        .order('timestamp', { ascending: false })
        .limit(20),
      supabase
        .from('medications')
        .select('name, dosage, frequency, active')
        .eq('user_id', user.id)
        .limit(50),
    ])

    const latestByType = new Map<string, { value: number; diastolic: number | null; timestamp: string }>()
    for (const row of vitals ?? []) {
      if (!latestByType.has(row.type)) {
        latestByType.set(row.type, {
          value: Number(row.value),
          diastolic: row.diastolic == null ? null : Number(row.diastolic), // Number(null) is 0
          timestamp: row.timestamp,
        })
      }
    }

    const dbBp = latestByType.get('blood_pressure')
    return {
      ...clientData,
      vitals: {
        heartRate: latestByType.get('heart_rate')?.value ?? clientData.vitals.heartRate,
        bloodPressure: dbBp
          ? { systolic: dbBp.value, diastolic: dbBp.diastolic }
          : clientData.vitals.bloodPressure,
        weight: latestByType.get('weight')?.value ?? clientData.vitals.weight,
        temperature: latestByType.get('temperature')?.value ?? clientData.vitals.temperature,
        lastUpdated: latestByType.get('heart_rate')?.timestamp ?? clientData.vitals.lastUpdated,
      },
      medications:
        medications && medications.length > 0
          ? medications.map((m) => ({
              name: m.name,
              dosage: m.dosage,
              frequency: m.frequency,
              active: Boolean(m.active),
            }))
          : clientData.medications,
      pregnancyInfo: {
        dueDate: user.due_date ?? clientData.pregnancyInfo.dueDate,
        currentWeek: user.pregnancy_week ?? clientData.pregnancyInfo.currentWeek,
        bloodType: user.blood_type ?? clientData.pregnancyInfo.bloodType,
      },
    }
  } catch {
    return clientData
  }
}

const defaultDeps: HealthRiskHandlerDeps = {
  authenticate: async () => {
    const { auth } = await import('@clerk/nextjs/server')
    const { userId } = await auth()
    return { userId }
  },
  checkRateLimit: (key, limit, windowSeconds) =>
    consumeRateLimit({ key, limit, windowSeconds }),
  enrichHealthData: defaultEnrichHealthData,
  assessHealthRisk: (healthData) => healthRiskAgent.assessHealthRisk(healthData),
  getGeminiApiKey: () => process.env.GEMINI_API_KEY,
}

export function createHealthRiskPostHandler(overrides: Partial<HealthRiskHandlerDeps> = {}) {
  const deps: HealthRiskHandlerDeps = { ...defaultDeps, ...overrides }

  return async function POST(request: NextRequest): Promise<Response> {
    let userId: string | null = null
    try {
      const session = await deps.authenticate()
      userId = session.userId
    } catch {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const contentLengthHeader = request.headers.get('content-length')
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader)
      if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
        return NextResponse.json({ error: 'Request payload is too large' }, { status: 413 })
      }
    }

    let rawBody: string
    try {
      rawBody = await request.text()
    } catch {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }

    if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
      return NextResponse.json({ error: 'Request payload is too large' }, { status: 413 })
    }

    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(rawBody)
    } catch {
      return NextResponse.json({ error: 'Malformed JSON body' }, { status: 400 })
    }

    const validation = healthDataSchema.safeParse(parsedJson)
    if (!validation.success) {
      return NextResponse.json({ error: 'Invalid health data payload' }, { status: 400 })
    }

    let rateLimit: RateLimitResult
    try {
      rateLimit = await deps.checkRateLimit(
        `health-risk:user:${userId}`,
        HEALTH_RISK_RATE_LIMIT,
        HEALTH_RISK_WINDOW_SECONDS
      )
    } catch (error) {
      if (error instanceof RateLimitUnavailableError) {
        console.error('[health-risk-assessment] rate limit unavailable:', error.devHint)
      }
      return NextResponse.json({ error: getRateLimitUnavailableMessage() }, { status: 503 })
    }

    const rateHeaders = buildRateLimitHeaders(rateLimit)
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait before trying again.' },
        { status: 429, headers: rateHeaders }
      )
    }

    if (!deps.getGeminiApiKey()) {
      return NextResponse.json(
        { error: 'AI service is temporarily unavailable.' },
        { status: 503, headers: rateHeaders }
      )
    }

    try {
      const enrichedData = await deps.enrichHealthData(userId, validation.data)
      const assessment = await deps.assessHealthRisk(enrichedData)
      return NextResponse.json({ assessment }, { headers: rateHeaders })
    } catch {
      return NextResponse.json(
        { error: 'Failed to assess health risk. Please try again.' },
        { status: 500, headers: rateHeaders }
      )
    }
  }
}
