import { beforeEach, expect, test, vi } from 'vitest'
import { NextRequest } from 'next/server'

// Columns that exist in database/schema.sql. The fake client rejects any other, as Postgres does.
const COLUMNS: Record<string, string[]> = {
  users: ['id', 'clerk_user_id'],
  medications: ['id', 'user_id', 'name'],
  medication_logs: ['id', 'medication_id', 'scheduled_time', 'taken_time', 'status', 'created_at'],
  smart_suggestions: [
    'id', 'medication_id', 'type', 'title', 'description', 'reasoning', 'action',
    'priority', 'estimated_improvement', 'status', 'created_at',
  ],
}

const db = vi.hoisted(() => ({
  medications: [] as Record<string, unknown>[],
  logs: [] as Record<string, unknown>[],
  logsError: null as { message: string } | null,
}))

vi.mock('@/lib/server/supabaseAdmin', () => ({
  getSupabaseAdminClient: () => ({
    from(table: string) {
      let error: { message: string } | null = table === 'medication_logs' ? db.logsError : null
      const rows =
        table === 'users' ? [{ id: 'user-uuid' }]
        : table === 'medications' ? db.medications
        : table === 'medication_logs' ? db.logs
        : []
      const query = {
        select(columns: string) {
          const unknown = columns.split(',').map((c) => c.trim()).find((c) => !COLUMNS[table].includes(c))
          if (unknown) error = { message: `column ${table}.${unknown} does not exist` }
          return query
        },
        eq: () => query,
        in: () => query,
        gte: () => query,
        order: () => query,
        maybeSingle: async () => ({ data: rows[0] ?? null, error }),
        then: (resolve: (result: unknown) => unknown) => resolve({ data: error ? null : rows, error }),
      }
      return query
    },
  }),
}))

import { createSmartRemindersHandlers } from '../lib/server/smartRemindersHandler'

const HOUR = 60 * 60 * 1000
const at = (offset: number) => new Date(Date.now() + offset).toISOString()

// The default store is kept on purpose, so these tests run the real queries.
const handlers = createSmartRemindersHandlers({
  authenticate: async () => ({ userId: 'clerk_1' }),
  checkRateLimit: async () => ({
    allowed: true, limit: 20, remaining: 19, resetAt: at(60_000), retryAfterSeconds: 60,
  }),
  getGeminiApiKey: () => 'test-key',
  generateSuggestionsFromPatterns: async () => [],
  generateInsightsFromPatterns: () => [],
})

const get = () => handlers.GET()
const post = () =>
  handlers.POST(new NextRequest('http://localhost/api/smart-reminders', { method: 'POST', body: '{}' }))

beforeEach(() => {
  db.medications = [{ id: 'med-1', name: 'Test Vitamin' }]
  db.logs = []
  db.logsError = null
})

test.each([['GET', get], ['POST', post]])('%s succeeds with a medication and no logs', async (_name, call) => {
  const res = await call()
  expect(res.status).toBe(200)
  expect((await res.json()).patterns).toEqual([])
})

test('builds the pattern from status and taken_time', async () => {
  db.logs = [
    { status: 'taken', scheduled_time: at(-5 * HOUR), taken_time: at(-4.5 * HOUR) }, // 30 minutes late
    { status: 'taken', scheduled_time: at(-4 * HOUR), taken_time: null }, // counts, but has no delay
    { status: 'missed', scheduled_time: at(-3 * HOUR), taken_time: null },
    { status: 'pending', scheduled_time: at(-2 * HOUR), taken_time: null }, // overdue
    { status: 'pending', scheduled_time: at(2 * HOUR), taken_time: null }, // not due yet
  ]
  const [pattern] = (await (await get()).json()).patterns
  expect(pattern).toMatchObject({ totalDoses: 4, takenDoses: 2, adherenceRate: 50 })
  expect(pattern.averageDelayMinutes).toBeCloseTo(30, 1)
  expect(pattern.lastTakenDate).toBe(db.logs[0].taken_time)
})

test('returns no pattern when every dose is still to come', async () => {
  db.logs = [{ status: 'pending', scheduled_time: at(HOUR), taken_time: null }]
  expect((await (await get()).json()).patterns).toEqual([])
})

test.each([['GET', get], ['POST', post]])('%s returns a generic 500 when the log query fails', async (_name, call) => {
  db.logsError = { message: 'secret database detail' }
  const res = await call()
  expect(res.status).toBe(500)
  expect(await res.text()).not.toContain('secret')
})
