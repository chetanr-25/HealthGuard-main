import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { NextRequest } from 'next/server'
import { test } from 'vitest'
import {
  createAccountHandlers,
  createSupabaseAccountStore,
} from '../lib/server/accountHandler'
import { RateLimitUnavailableError, type RateLimitResult } from '../lib/server/rateLimit'

type Row = Record<string, unknown>

interface FakeDb {
  users: Row[]
  vital_signs: Row[]
  medications: Row[]
  medication_logs: Row[]
  smart_suggestions: Row[]
  appointments: Row[]
  emergency_contacts: Row[]
  health_records: Row[]
  rate_limits: Row[]
}

function allowedRateLimit(limit = 5, remaining = 4): RateLimitResult {
  return {
    allowed: true,
    limit,
    remaining,
    resetAt: new Date(Date.now() + 60_000).toISOString(),
    retryAfterSeconds: 60,
  }
}

function seedTwoUsersDb(): FakeDb {
  return {
    users: [
      { id: 'uuid_A', clerk_user_id: 'user_A', name: 'Alice', email: 'alice@example.com' },
      { id: 'uuid_B', clerk_user_id: 'user_B', name: 'Bob', email: 'bob@example.com' },
    ],
    vital_signs: [
      { id: 'vs_A1', user_id: 'uuid_A', type: 'heart_rate', value: 78, unit: 'bpm' },
      { id: 'vs_B1', user_id: 'uuid_B', type: 'heart_rate', value: 92, unit: 'bpm' },
    ],
    medications: [
      { id: 'med_A1', user_id: 'uuid_A', name: 'Prenatal A' },
      { id: 'med_B1', user_id: 'uuid_B', name: 'Prenatal B' },
    ],
    medication_logs: [
      { id: 'log_A1', medication_id: 'med_A1', status: 'taken' },
      { id: 'log_B1', medication_id: 'med_B1', status: 'missed' },
    ],
    smart_suggestions: [
      { id: 'sug_A1', medication_id: 'med_A1', title: 'Alice reminder' },
      { id: 'sug_B1', medication_id: 'med_B1', title: 'Bob reminder' },
    ],
    appointments: [
      { id: 'apt_A1', user_id: 'uuid_A', doctor_name: 'Dr. A' },
      { id: 'apt_B1', user_id: 'uuid_B', doctor_name: 'Dr. B' },
    ],
    emergency_contacts: [
      { id: 'ec_A1', user_id: 'uuid_A', name: 'Alice Contact' },
      { id: 'ec_B1', user_id: 'uuid_B', name: 'Bob Contact' },
    ],
    health_records: [
      { id: 'hr_A1', user_id: 'uuid_A', type: 'lab_result', data: { note: 'A' } },
      { id: 'hr_B1', user_id: 'uuid_B', type: 'lab_result', data: { note: 'B' } },
    ],
    rate_limits: [
      { key: 'chat:user:user_A', count: 2 },
      { key: 'account-delete:user:user_A', count: 1 },
      { key: 'chat:user:user_B', count: 4 },
      { key: 'chat:user:userXA', count: 3 },
    ],
  }
}

interface FakeClientOptions {
  failDeleteTable?: keyof FakeDb
  failDeleteError?: Error
}

function createFakeSupabaseClient(db: FakeDb, options: FakeClientOptions = {}) {
  const events: string[] = []

  const client = {
    from(tableName: keyof FakeDb) {
      const filters: Array<(row: Row) => boolean> = []
      let mode: 'select' | 'delete' = 'select'

      const execute = async () => {
        const rows = db[tableName]
        if (mode === 'delete') {
          events.push(`delete:${tableName}`)
          if (options.failDeleteTable === tableName) {
            return {
              data: null,
              error: options.failDeleteError ?? new Error(`DB error deleting ${tableName}`),
            }
          }
          db[tableName] = rows.filter((row) => !filters.every((fn) => fn(row)))
          return { data: null, error: null }
        }

        const matched = rows.filter((row) => filters.every((fn) => fn(row))).map((r) => ({ ...r }))
        return { data: matched, error: null }
      }

      const builder = {
        select(_columns?: string) {
          mode = 'select'
          return builder
        },
        delete() {
          mode = 'delete'
          return builder
        },
        eq(column: string, value: unknown) {
          filters.push((row) => row[column] === value)
          return builder
        },
        in(column: string, values: unknown[]) {
          const allowed = new Set(values)
          filters.push((row) => allowed.has(row[column]))
          return builder
        },
        async maybeSingle() {
          const result = await execute()
          if (result.error) return { data: null, error: result.error }
          const arr = result.data ?? []
          return { data: arr[0] ?? null, error: null }
        },
        then<TResult1 = Awaited<ReturnType<typeof execute>>, TResult2 = never>(
          onfulfilled?: ((value: Awaited<ReturnType<typeof execute>>) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return execute().then(onfulfilled, onrejected)
        },
      }

      return builder
    },
  }

  return {
    client: client as unknown as SupabaseClient,
    events,
  }
}

test('GET /api/account/export and DELETE /api/account return 401 when unauthenticated', async () => {
  let storeCalled = false
  let clerkDeleteCalled = false

  const handlers = createAccountHandlers({
    authenticate: async () => ({ userId: null }),
    store: {
      exportUserData: async () => {
        storeCalled = true
        throw new Error('should not run')
      },
      deleteUserData: async () => {
        storeCalled = true
        throw new Error('should not run')
      },
    },
    deleteClerkUser: async () => {
      clerkDeleteCalled = true
    },
  })

  const exportRes = await handlers.GET(
    new NextRequest('http://localhost/api/account/export?userId=user_B', { method: 'GET' })
  )
  assert.equal(exportRes.status, 401)

  const deleteRes = await handlers.DELETE(
    new NextRequest('http://localhost/api/account?userId=user_B', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'user_B' }),
    })
  )
  assert.equal(deleteRes.status, 401)
  assert.equal(storeCalled, false)
  assert.equal(clerkDeleteCalled, false)

  const throwingAuth = createAccountHandlers({
    authenticate: async () => {
      throw new Error('clerk failure')
    },
  })
  assert.equal((await throwingAuth.GET()).status, 401)
  assert.equal((await throwingAuth.DELETE()).status, 401)
})

test('export and delete enforce rate limits (429/503)', async () => {
  const limited = createAccountHandlers({
    authenticate: async () => ({ userId: 'user_A' }),
    checkRateLimit: async () => ({
      allowed: false,
      limit: 5,
      remaining: 0,
      resetAt: new Date(Date.now() + 30_000).toISOString(),
      retryAfterSeconds: 30,
    }),
  })

  const export429 = await limited.GET()
  assert.equal(export429.status, 429)
  assert.equal(export429.headers.get('Retry-After'), '30')

  const delete429 = await limited.DELETE()
  assert.equal(delete429.status, 429)
  assert.equal(delete429.headers.get('Retry-After'), '30')

  const env = process.env as Record<string, string | undefined>
  const prevEnv = env.NODE_ENV
  env.NODE_ENV = 'production'
  try {
    const outaged = createAccountHandlers({
      authenticate: async () => ({ userId: 'user_A' }),
      checkRateLimit: async () => {
        throw new RateLimitUnavailableError('Rate limiting unavailable.', 'secret db detail')
      },
    })
    const res503 = await outaged.GET()
    assert.equal(res503.status, 503)
    const body = await res503.text()
    assert.equal(body.includes('secret db detail'), false)
  } finally {
    env.NODE_ENV = prevEnv
  }
})

test('GET /api/account/export isolates User A data even when userId=user_B is supplied', async () => {
  const db = seedTwoUsersDb()
  const { client } = createFakeSupabaseClient(db)
  const store = createSupabaseAccountStore(() => client)

  const handlers = createAccountHandlers({
    authenticate: async () => ({ userId: 'user_A' }),
    checkRateLimit: async (key) => {
      assert.equal(key, 'account-export:user:user_A')
      return allowedRateLimit(5, 4)
    },
    store,
  })

  const res = await handlers.GET(
    new NextRequest('http://localhost/api/account/export?userId=user_B', { method: 'GET' })
  )

  assert.equal(res.status, 200)
  assert.match(res.headers.get('Content-Type') ?? '', /application\/json/)
  assert.match(res.headers.get('Content-Disposition') ?? '', /^attachment; filename="healthguard-data-export-\d{4}-\d{2}-\d{2}\.json"$/)
  assert.equal(res.headers.get('Cache-Control'), 'no-store')
  assert.equal(res.headers.get('X-RateLimit-Remaining'), '4')

  const rawText = await res.text()
  assert.equal(rawText.includes('user_B'), false)
  assert.equal(rawText.includes('uuid_B'), false)
  assert.equal(rawText.includes('bob@example.com'), false)
  assert.equal(rawText.includes('Bob'), false)
  assert.equal(rawText.includes('rate_limits'), false)

  const payload = JSON.parse(rawText)
  assert.equal(payload.clerkUserId, 'user_A')
  assert.equal(payload.data.user.id, 'uuid_A')
  assert.deepEqual(payload.data.vital_signs.map((r: Row) => r.id), ['vs_A1'])
  assert.deepEqual(payload.data.medications.map((r: Row) => r.id), ['med_A1'])
  assert.deepEqual(payload.data.medication_logs.map((r: Row) => r.id), ['log_A1'])
  assert.deepEqual(payload.data.smart_suggestions.map((r: Row) => r.id), ['sug_A1'])
  assert.deepEqual(payload.data.appointments.map((r: Row) => r.id), ['apt_A1'])
  assert.deepEqual(payload.data.emergency_contacts.map((r: Row) => r.id), ['ec_A1'])
  assert.deepEqual(payload.data.health_records.map((r: Row) => r.id), ['hr_A1'])
  assert.equal('rate_limits' in payload.data, false)
})

test('DELETE /api/account deletes only User A rows in dependency order, then deletes Clerk user_A', async () => {
  const db = seedTwoUsersDb()
  const { client, events } = createFakeSupabaseClient(db)
  const store = createSupabaseAccountStore(() => client)
  const deletedClerkUsers: string[] = []

  const handlers = createAccountHandlers({
    authenticate: async () => ({ userId: 'user_A' }),
    checkRateLimit: async (key) => {
      assert.equal(key, 'account-delete:user:user_A')
      return allowedRateLimit(5, 4)
    },
    store,
    deleteClerkUser: async (clerkUserId) => {
      events.push(`clerk:delete:${clerkUserId}`)
      deletedClerkUsers.push(clerkUserId)
    },
  })

  const res = await handlers.DELETE(
    new NextRequest('http://localhost/api/account?userId=user_B', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'user_B' }),
    })
  )

  assert.equal(res.status, 200)
  const body = await res.json()
  assert.equal(body.success, true)

  // Verify Clerk delete ran for exact authenticated user AFTER all DB deletions.
  assert.deepEqual(deletedClerkUsers, ['user_A'])
  const clerkIdx = events.indexOf('clerk:delete:user_A')
  assert.ok(events.indexOf('delete:smart_suggestions') < events.indexOf('delete:medications'))
  assert.ok(events.indexOf('delete:medication_logs') < events.indexOf('delete:medications'))
  assert.ok(events.indexOf('delete:medications') < events.indexOf('delete:users'))
  assert.ok(events.indexOf('delete:users') < events.indexOf('delete:rate_limits'))
  assert.ok(events.indexOf('delete:rate_limits') < clerkIdx)

  // User A rows are completely gone.
  assert.deepEqual(db.users.map((r) => r.clerk_user_id), ['user_B'])
  assert.deepEqual(db.vital_signs.map((r) => r.id), ['vs_B1'])
  assert.deepEqual(db.medications.map((r) => r.id), ['med_B1'])
  assert.deepEqual(db.medication_logs.map((r) => r.id), ['log_B1'])
  assert.deepEqual(db.smart_suggestions.map((r) => r.id), ['sug_B1'])
  assert.deepEqual(db.appointments.map((r) => r.id), ['apt_B1'])
  assert.deepEqual(db.emergency_contacts.map((r) => r.id), ['ec_B1'])
  assert.deepEqual(db.health_records.map((r) => r.id), ['hr_B1'])

  // User B and wildcard-neighbor rate_limits keys stay intact.
  assert.deepEqual(
    db.rate_limits.map((r) => r.key),
    ['chat:user:user_B', 'chat:user:userXA']
  )
})

test('DELETE /api/account continues and deletes Clerk user when best-effort rate_limits cleanup fails', async () => {
  const db = seedTwoUsersDb()
  const { client } = createFakeSupabaseClient(db, {
    failDeleteTable: 'rate_limits',
    failDeleteError: new Error('rate_limits transient error'),
  })
  const store = createSupabaseAccountStore(() => client)
  const deletedClerkUsers: string[] = []

  const handlers = createAccountHandlers({
    authenticate: async () => ({ userId: 'user_A' }),
    checkRateLimit: async () => allowedRateLimit(),
    store,
    deleteClerkUser: async (id) => {
      deletedClerkUsers.push(id)
    },
  })

  const res = await handlers.DELETE()
  assert.equal(res.status, 200)
  assert.deepEqual(deletedClerkUsers, ['user_A'])
  assert.deepEqual(db.users.map((r) => r.clerk_user_id), ['user_B'])
})

test('DELETE /api/account does NOT call Clerk delete if DB deletion fails', async () => {
  const db = seedTwoUsersDb()
  const { client } = createFakeSupabaseClient(db, {
    failDeleteTable: 'appointments',
    failDeleteError: new Error('sensitive postgres failure for clerk_user_id user_A'),
  })
  const store = createSupabaseAccountStore(() => client)
  let clerkDeleteCalled = false

  const handlers = createAccountHandlers({
    authenticate: async () => ({ userId: 'user_A' }),
    checkRateLimit: async () => allowedRateLimit(),
    store,
    deleteClerkUser: async () => {
      clerkDeleteCalled = true
    },
  })

  const res = await handlers.DELETE()
  assert.equal(res.status, 500)
  assert.equal(clerkDeleteCalled, false)
  const errText = await res.text()
  assert.equal(errText.includes('sensitive postgres failure'), false)
  assert.equal(errText.includes('user_A'), false)
})

test('export handles missing users row and delete still removes Clerk user', async () => {
  const db = seedTwoUsersDb()
  const { client } = createFakeSupabaseClient(db)
  const store = createSupabaseAccountStore(() => client)
  const deletedClerkUsers: string[] = []

  const handlers = createAccountHandlers({
    authenticate: async () => ({ userId: 'user_NO_DB_ROW' }),
    checkRateLimit: async () => allowedRateLimit(),
    store,
    deleteClerkUser: async (id) => {
      deletedClerkUsers.push(id)
    },
  })

  const exportRes = await handlers.GET()
  assert.equal(exportRes.status, 200)
  const exportPayload = await exportRes.json()
  assert.equal(exportPayload.clerkUserId, 'user_NO_DB_ROW')
  assert.equal(exportPayload.data.user, null)
  assert.deepEqual(exportPayload.data.medications, [])

  const deleteRes = await handlers.DELETE()
  assert.equal(deleteRes.status, 200)
  assert.deepEqual(deletedClerkUsers, ['user_NO_DB_ROW'])
  assert.equal(db.users.length, 2)
})

test('settings UI wires export and shared DeleteAccountDialog and disables unimplemented controls', () => {
  const healthDataSrc = readFileSync(
    resolve(process.cwd(), 'components/settings/health-data-management-settings.tsx'),
    'utf8'
  )
  const privacySrc = readFileSync(
    resolve(process.cwd(), 'components/settings/privacy-security-settings.tsx'),
    'utf8'
  )
  const profileSrc = readFileSync(
    resolve(process.cwd(), 'components/settings/profile-account-settings.tsx'),
    'utf8'
  )
  const dialogSrc = readFileSync(
    resolve(process.cwd(), 'components/settings/delete-account-dialog.tsx'),
    'utf8'
  )

  assert.equal(healthDataSrc.includes('/api/account/export'), true)
  assert.equal(healthDataSrc.includes('DeleteAccountDialog'), true)
  assert.equal(healthDataSrc.includes('ComingSoonBadge'), true)
  assert.equal(profileSrc.includes('DeleteAccountDialog'), true)
  assert.equal(dialogSrc.includes('/api/account'), true)
  assert.equal(dialogSrc.includes('method: "DELETE"'), true)
  assert.equal(privacySrc.includes('End-to-end encryption'), false)
  assert.equal(privacySrc.includes('ComingSoonBadge'), true)
})

