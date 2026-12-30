import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, test, vi } from 'vitest'

describe('Clerk-Supabase session integration (#12)', () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const originalAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  beforeEach(() => {
    vi.resetModules()
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test-key'
  })

  afterEach(() => {
    vi.restoreAllMocks()
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl

    if (originalAnonKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalAnonKey

    if (originalServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY
    else process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey
  })

  test('createClerkSupabaseClient forwards the Clerk JWT via accessToken on requests', async () => {
    const authHeaders: string[] = []
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers)
      authHeaders.push(headers.get('Authorization') ?? '')
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const { createClerkSupabaseClient } = await import('@/lib/supabase')

    let currentToken: string | null = 'clerk-jwt-user-a'
    const client = createClerkSupabaseClient(async () => currentToken)

    await client.from('users').select('*')
    assert.equal(authHeaders[0], 'Bearer clerk-jwt-user-a')

    // Signed-out or expired token falls back cleanly without reusing user A's JWT.
    currentToken = null
    await client.from('users').select('*')
    assert.equal(authHeaders[1], 'Bearer anon-test-key')
  })

  test('shared supabase client tracks registered Clerk token provider and clears on sign-out', async () => {
    const {
      supabase,
      setSupabaseAccessTokenProvider,
      getRegisteredSupabaseAccessToken,
    } = await import('@/lib/supabase')

    assert.equal(await getRegisteredSupabaseAccessToken(), null)

    setSupabaseAccessTokenProvider(async () => 'clerk-session-token-123')
    assert.equal(await getRegisteredSupabaseAccessToken(), 'clerk-session-token-123')
    assert.ok(supabase)

    setSupabaseAccessTokenProvider(null)
    assert.equal(await getRegisteredSupabaseAccessToken(), null)
  })

  test('seedDemoData uses server-only SUPABASE_SERVICE_ROLE_KEY and fails closed without it', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    const { seedDemoData } = await import('@/scripts/seed-demo-data')
    const { SupabaseAdminConfigError } = await import('@/lib/server/supabaseAdmin')

    await assert.rejects(() => seedDemoData(), SupabaseAdminConfigError)
  })

  test('database/schema.sql enables RLS on every table including smart_suggestions', () => {
    const schema = readFileSync(join(process.cwd(), 'database', 'schema.sql'), 'utf8')
    const createdTables = [...schema.matchAll(/CREATE TABLE IF NOT EXISTS\s+([a-z_]+)/gi)].map(
      (m) => m[1]
    )
    assert.ok(createdTables.includes('smart_suggestions'))

    for (const table of createdTables) {
      const rlsRegex = new RegExp(`ALTER TABLE\\s+${table}\\s+ENABLE ROW LEVEL SECURITY\\s*;`, 'i')
      assert.match(schema, rlsRegex, `Missing ENABLE ROW LEVEL SECURITY for table ${table}`)
    }
  })
})
