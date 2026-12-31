import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { smartReminderAgent } from '@/lib/smartReminderAgent'
import {
  buildRateLimitHeaders,
  consumeRateLimit,
  getRateLimitUnavailableMessage,
  RateLimitUnavailableError,
  type RateLimitResult,
} from '@/lib/server/rateLimit'
import { getSupabaseAdminClient } from '@/lib/server/supabaseAdmin'
import type { AdherenceInsight, AdherencePattern, SmartSuggestion } from '@/lib/types/health'

const MAX_GENERATE_BODY_BYTES = 16_384
const MAX_PATCH_BODY_BYTES = 4_096
const SMART_REMINDERS_RATE_LIMIT = 20
const SMART_REMINDERS_WINDOW_SECONDS = 60

const generateSchema = z.object({
  days: z.number().int().min(1).max(90).optional().default(30),
})

const patchSchema = z.object({
  suggestionId: z.string().trim().min(1).max(128),
  status: z.enum(['accepted', 'dismissed']),
})

export interface SmartRemindersStore {
  getUserMedicationIds: (clerkUserId: string) => Promise<string[]>
  getMedicationPatterns: (clerkUserId: string, days: number) => Promise<AdherencePattern[]>
  getPendingSuggestions: (medicationIds: string[]) => Promise<SmartSuggestion[]>
  saveSuggestions: (suggestions: SmartSuggestion[], allowedMedicationIds: string[]) => Promise<void>
  updateSuggestionStatusForUser: (
    clerkUserId: string,
    suggestionId: string,
    status: 'accepted' | 'dismissed'
  ) => Promise<'updated' | 'not_found' | 'forbidden'>
}

export interface SmartRemindersHandlerDeps {
  authenticate: () => Promise<{ userId: string | null }>
  checkRateLimit: (key: string, limit: number, windowSeconds: number) => Promise<RateLimitResult>
  store: SmartRemindersStore
  generateSuggestionsFromPatterns: (patterns: AdherencePattern[]) => Promise<SmartSuggestion[]>
  generateInsightsFromPatterns: (patterns: AdherencePattern[]) => AdherenceInsight[]
  getGeminiApiKey: () => string | undefined
}

function calculateTimeSlotCompliance(
  logs: Array<{ taken: boolean; scheduled_time: string }>
): Record<string, number> {
  const slots: Record<string, { total: number; taken: number }> = {
    morning: { total: 0, taken: 0 },
    afternoon: { total: 0, taken: 0 },
    evening: { total: 0, taken: 0 },
  }

  for (const log of logs) {
    const hour = new Date(log.scheduled_time).getHours()
    const slot = hour >= 6 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening'
    slots[slot].total += 1
    if (log.taken) slots[slot].taken += 1
  }

  const out: Record<string, number> = {}
  for (const [slot, stats] of Object.entries(slots)) {
    out[slot] = stats.total > 0 ? (stats.taken / stats.total) * 100 : 100
  }
  return out
}

function calculateDayOfWeekCompliance(
  logs: Array<{ taken: boolean; scheduled_time: string }>
): Record<string, number> {
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  const buckets: Record<string, { total: number; taken: number }> = {}
  for (const d of days) buckets[d] = { total: 0, taken: 0 }

  for (const log of logs) {
    const day = days[new Date(log.scheduled_time).getDay()]
    if (!day) continue
    buckets[day].total += 1
    if (log.taken) buckets[day].taken += 1
  }

  const out: Record<string, number> = {}
  for (const [day, stats] of Object.entries(buckets)) {
    out[day] = stats.total > 0 ? (stats.taken / stats.total) * 100 : 100
  }
  return out
}

function calculateContextCompliance(
  logs: Array<{ taken: boolean; scheduled_time: string }>
): Record<string, number> {
  let weekdayTotal = 0
  let weekdayTaken = 0
  let weekendTotal = 0
  let weekendTaken = 0

  for (const log of logs) {
    const day = new Date(log.scheduled_time).getDay()
    const isWeekend = day === 0 || day === 6
    if (isWeekend) {
      weekendTotal += 1
      if (log.taken) weekendTaken += 1
    } else {
      weekdayTotal += 1
      if (log.taken) weekdayTaken += 1
    }
  }

  return {
    weekday: weekdayTotal > 0 ? (weekdayTaken / weekdayTotal) * 100 : 100,
    weekend: weekendTotal > 0 ? (weekendTaken / weekendTotal) * 100 : 100,
  }
}

function calculateStreakDays(logs: Array<{ taken: boolean; taken_at: string | null }>): number {
  const takenLogs = logs
    .filter((log) => log.taken && log.taken_at)
    .sort((a, b) => new Date(b.taken_at!).getTime() - new Date(a.taken_at!).getTime())

  let streak = 0
  const current = new Date()
  current.setHours(0, 0, 0, 0)

  for (const log of takenLogs) {
    const logDate = new Date(log.taken_at!)
    logDate.setHours(0, 0, 0, 0)
    const diffDays = Math.floor((current.getTime() - logDate.getTime()) / (1000 * 60 * 60 * 24))
    if (diffDays === streak) {
      streak += 1
    } else {
      break
    }
  }

  return streak
}

interface MedicationLogRow {
  status: 'pending' | 'taken' | 'missed'
  taken_time: string | null
  scheduled_time: string
}

/** Maps medication_logs rows to the shape used below, leaving out doses that are not due yet. */
function toDoseLogs(rows: MedicationLogRow[], now = Date.now()) {
  return rows
    .filter((row) => row.status !== 'pending' || new Date(row.scheduled_time).getTime() <= now)
    .map((row) => ({
      taken: row.status === 'taken',
      taken_at: row.taken_time,
      scheduled_time: row.scheduled_time,
    }))
}

const defaultStore: SmartRemindersStore = {
  async getUserMedicationIds(clerkUserId) {
    const supabase = getSupabaseAdminClient()
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id')
      .eq('clerk_user_id', clerkUserId)
      .maybeSingle()

    if (userError) throw userError
    if (!user) return []

    const { data: meds, error: medsError } = await supabase
      .from('medications')
      .select('id')
      .eq('user_id', user.id)

    if (medsError) throw medsError
    return (meds ?? []).map((m) => m.id)
  },

  async getMedicationPatterns(clerkUserId, days) {
    const supabase = getSupabaseAdminClient()
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id')
      .eq('clerk_user_id', clerkUserId)
      .maybeSingle()

    if (userError) throw userError
    if (!user) return []

    const { data: meds, error: medsError } = await supabase
      .from('medications')
      .select('id, name')
      .eq('user_id', user.id)

    if (medsError) throw medsError
    if (!meds || meds.length === 0) return []

    const sinceIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
    const patterns: AdherencePattern[] = []

    for (const med of meds) {
      const { data: rows, error: logsError } = await supabase
        .from('medication_logs')
        .select('status, taken_time, scheduled_time, created_at')
        .eq('medication_id', med.id)
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: true })

      if (logsError) throw logsError
      const logs = toDoseLogs(rows ?? [])
      if (logs.length === 0) continue

      const totalDoses = logs.length
      const takenDoses = logs.filter((l) => l.taken).length
      const adherenceRate = (takenDoses / totalDoses) * 100

      const delays = logs
        .filter((l) => l.taken && l.taken_at && l.scheduled_time)
        .map((l) => Math.abs(new Date(l.taken_at!).getTime() - new Date(l.scheduled_time).getTime()) / 60_000)
      const averageDelayMinutes = delays.length > 0 ? delays.reduce((a, b) => a + b, 0) / delays.length : 0

      const timeSlotCompliance = calculateTimeSlotCompliance(logs)
      const dayOfWeekCompliance = calculateDayOfWeekCompliance(logs)
      const contextCompliance = calculateContextCompliance(logs)

      const mostMissedTimeSlot =
        Object.entries(timeSlotCompliance).sort(([, a], [, b]) => a - b)[0]?.[0] || 'unknown'
      const mostMissedDayOfWeek =
        Object.entries(dayOfWeekCompliance).sort(([, a], [, b]) => a - b)[0]?.[0] || 'unknown'

      const lastTakenLog = logs
        .filter((l) => l.taken && l.taken_at)
        .sort((a, b) => new Date(b.taken_at!).getTime() - new Date(a.taken_at!).getTime())[0]

      patterns.push({
        medicationId: med.id,
        medicationName: med.name || 'Unknown',
        totalDoses,
        takenDoses,
        adherenceRate,
        averageDelayMinutes,
        mostMissedTimeSlot,
        mostMissedDayOfWeek,
        streakDays: calculateStreakDays(logs),
        lastTakenDate: lastTakenLog?.taken_at || '',
        patterns: {
          timeSlotCompliance,
          dayOfWeekCompliance,
          contextCompliance,
        },
      })
    }

    return patterns
  },

  async getPendingSuggestions(medicationIds) {
    if (medicationIds.length === 0) return []
    const supabase = getSupabaseAdminClient()
    const { data, error } = await supabase
      .from('smart_suggestions')
      .select('id, medication_id, type, title, description, reasoning, action, priority, estimated_improvement, status, created_at')
      .eq('status', 'pending')
      .in('medication_id', medicationIds)
      .order('created_at', { ascending: false })

    if (error) throw error
    return (data ?? []).map((row) => ({
      id: row.id,
      medicationId: row.medication_id,
      type: row.type,
      title: row.title,
      description: row.description,
      reasoning: row.reasoning,
      action: row.action,
      priority: row.priority,
      estimatedImprovement: row.estimated_improvement,
      status: row.status,
      createdAt: row.created_at,
    }))
  },

  async saveSuggestions(suggestions, allowedMedicationIds) {
    const allowedSet = new Set(allowedMedicationIds)
    const scopedRows = suggestions
      .filter((s) => allowedSet.has(s.medicationId))
      .map((s) => ({
        id: s.id,
        medication_id: s.medicationId,
        type: s.type,
        title: s.title,
        description: s.description,
        reasoning: s.reasoning,
        action: s.action,
        priority: s.priority,
        estimated_improvement: Math.round(s.estimatedImprovement),
        status: s.status,
        created_at: s.createdAt,
      }))

    if (scopedRows.length === 0) return

    const supabase = getSupabaseAdminClient()
    const { error } = await supabase
      .from('smart_suggestions')
      .upsert(scopedRows, { onConflict: 'id' })

    if (error) throw error
  },

  async updateSuggestionStatusForUser(clerkUserId, suggestionId, status) {
    const supabase = getSupabaseAdminClient()
    const { data: suggestion, error: lookupError } = await supabase
      .from('smart_suggestions')
      .select('id, medication_id')
      .eq('id', suggestionId)
      .maybeSingle()

    if (lookupError) throw lookupError
    if (!suggestion) return 'not_found'

    const userMedIds = await defaultStore.getUserMedicationIds(clerkUserId)
    if (!userMedIds.includes(suggestion.medication_id)) {
      return 'forbidden'
    }

    const { error: updateError } = await supabase
      .from('smart_suggestions')
      .update({ status })
      .eq('id', suggestionId)
      .eq('medication_id', suggestion.medication_id)

    if (updateError) throw updateError
    return 'updated'
  },
}

const defaultDeps: SmartRemindersHandlerDeps = {
  authenticate: async () => {
    const { auth } = await import('@clerk/nextjs/server')
    const { userId } = await auth()
    return { userId }
  },
  checkRateLimit: (key, limit, windowSeconds) =>
    consumeRateLimit({ key, limit, windowSeconds }),
  store: defaultStore,
  generateSuggestionsFromPatterns: (patterns) =>
    smartReminderAgent.generateSmartSuggestionsFromPatterns(patterns),
  generateInsightsFromPatterns: (patterns) =>
    smartReminderAgent.generateAdherenceInsightsFromPatterns(patterns),
  getGeminiApiKey: () => process.env.GEMINI_API_KEY,
}

async function authorizeAndRateLimit(
  deps: SmartRemindersHandlerDeps
): Promise<
  | { ok: true; userId: string; rateHeaders: Record<string, string> }
  | { ok: false; response: Response }
> {
  let userId: string | null = null
  try {
    const session = await deps.authenticate()
    userId = session.userId
  } catch {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }

  if (!userId) {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }

  let rateLimit: RateLimitResult
  try {
    rateLimit = await deps.checkRateLimit(
      `smart-reminders:user:${userId}`,
      SMART_REMINDERS_RATE_LIMIT,
      SMART_REMINDERS_WINDOW_SECONDS
    )
  } catch (error) {
    if (error instanceof RateLimitUnavailableError) {
      console.error('[smart-reminders] rate limit unavailable:', error.devHint)
    }
    return {
      ok: false,
      response: NextResponse.json({ error: getRateLimitUnavailableMessage() }, { status: 503 }),
    }
  }

  const rateHeaders = buildRateLimitHeaders(rateLimit)
  if (!rateLimit.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Too many requests. Please wait before trying again.' },
        { status: 429, headers: rateHeaders }
      ),
    }
  }

  return { ok: true, userId, rateHeaders }
}

export function createSmartRemindersHandlers(overrides: Partial<SmartRemindersHandlerDeps> = {}) {
  const deps: SmartRemindersHandlerDeps = { ...defaultDeps, ...overrides }

  async function GET(): Promise<Response> {
    const gate = await authorizeAndRateLimit(deps)
    if (!gate.ok) return gate.response

    try {
      const [medicationIds, patterns] = await Promise.all([
        deps.store.getUserMedicationIds(gate.userId),
        deps.store.getMedicationPatterns(gate.userId, 30),
      ])
      const suggestions = await deps.store.getPendingSuggestions(medicationIds)
      const insights = deps.generateInsightsFromPatterns(patterns)

      return NextResponse.json(
        { suggestions, patterns, insights },
        { headers: gate.rateHeaders }
      )
    } catch {
      return NextResponse.json(
        { error: 'Failed to load smart reminders.' },
        { status: 500, headers: gate.rateHeaders }
      )
    }
  }

  async function POST(request: NextRequest): Promise<Response> {
    const gate = await authorizeAndRateLimit(deps)
    if (!gate.ok) return gate.response

    const contentLengthHeader = request.headers.get('content-length')
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader)
      if (Number.isFinite(contentLength) && contentLength > MAX_GENERATE_BODY_BYTES) {
        return NextResponse.json(
          { error: 'Request payload is too large' },
          { status: 413, headers: gate.rateHeaders }
        )
      }
    }

    let rawBody = ''
    try {
      rawBody = await request.text()
    } catch {
      return NextResponse.json(
        { error: 'Invalid request body' },
        { status: 400, headers: gate.rateHeaders }
      )
    }

    if (Buffer.byteLength(rawBody, 'utf8') > MAX_GENERATE_BODY_BYTES) {
      return NextResponse.json(
        { error: 'Request payload is too large' },
        { status: 413, headers: gate.rateHeaders }
      )
    }

    let parsedJson: unknown = {}
    if (rawBody.trim().length > 0) {
      try {
        parsedJson = JSON.parse(rawBody)
      } catch {
        return NextResponse.json(
          { error: 'Malformed JSON body' },
          { status: 400, headers: gate.rateHeaders }
        )
      }
    }

    const validation = generateSchema.safeParse(parsedJson)
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid request payload' },
        { status: 400, headers: gate.rateHeaders }
      )
    }

    if (!deps.getGeminiApiKey()) {
      return NextResponse.json(
        { error: 'AI service is temporarily unavailable.' },
        { status: 503, headers: gate.rateHeaders }
      )
    }

    try {
      const [medicationIds, patterns] = await Promise.all([
        deps.store.getUserMedicationIds(gate.userId),
        deps.store.getMedicationPatterns(gate.userId, validation.data.days),
      ])

      const [suggestions, insights] = await Promise.all([
        deps.generateSuggestionsFromPatterns(patterns),
        Promise.resolve(deps.generateInsightsFromPatterns(patterns)),
      ])

      await deps.store.saveSuggestions(suggestions, medicationIds)

      return NextResponse.json(
        { suggestions, patterns, insights },
        { headers: gate.rateHeaders }
      )
    } catch {
      return NextResponse.json(
        { error: 'Failed to generate smart reminders.' },
        { status: 500, headers: gate.rateHeaders }
      )
    }
  }

  async function PATCH(request: NextRequest): Promise<Response> {
    const gate = await authorizeAndRateLimit(deps)
    if (!gate.ok) return gate.response

    let rawBody = ''
    try {
      rawBody = await request.text()
    } catch {
      return NextResponse.json(
        { error: 'Invalid request body' },
        { status: 400, headers: gate.rateHeaders }
      )
    }

    if (Buffer.byteLength(rawBody, 'utf8') > MAX_PATCH_BODY_BYTES) {
      return NextResponse.json(
        { error: 'Request payload is too large' },
        { status: 413, headers: gate.rateHeaders }
      )
    }

    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(rawBody)
    } catch {
      return NextResponse.json(
        { error: 'Malformed JSON body' },
        { status: 400, headers: gate.rateHeaders }
      )
    }

    const validation = patchSchema.safeParse(parsedJson)
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid request payload' },
        { status: 400, headers: gate.rateHeaders }
      )
    }

    try {
      const outcome = await deps.store.updateSuggestionStatusForUser(
        gate.userId,
        validation.data.suggestionId,
        validation.data.status
      )

      if (outcome === 'not_found') {
        return NextResponse.json(
          { error: 'Suggestion not found.' },
          { status: 404, headers: gate.rateHeaders }
        )
      }

      if (outcome === 'forbidden') {
        return NextResponse.json(
          { error: 'Forbidden' },
          { status: 403, headers: gate.rateHeaders }
        )
      }

      return NextResponse.json(
        {
          success: true,
          suggestionId: validation.data.suggestionId,
          status: validation.data.status,
        },
        { headers: gate.rateHeaders }
      )
    } catch {
      return NextResponse.json(
        { error: 'Failed to update suggestion.' },
        { status: 500, headers: gate.rateHeaders }
      )
    }
  }

  return { GET, POST, PATCH }
}
