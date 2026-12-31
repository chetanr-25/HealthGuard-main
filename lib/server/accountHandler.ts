import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  buildRateLimitHeaders,
  consumeRateLimit,
  getRateLimitUnavailableMessage,
  RateLimitUnavailableError,
  type RateLimitResult,
} from '@/lib/server/rateLimit'
import { getSupabaseAdminClient } from '@/lib/server/supabaseAdmin'

const ACCOUNT_EXPORT_RATE_LIMIT = 5
const ACCOUNT_EXPORT_WINDOW_SECONDS = 60
const ACCOUNT_DELETE_RATE_LIMIT = 5
const ACCOUNT_DELETE_WINDOW_SECONDS = 60

const KNOWN_RATE_LIMIT_PREFIXES = [
  'chat',
  'health-risk',
  'smart-reminders',
  'test-ai',
  'test-simple',
  'account-export',
  'account-delete',
] as const

export interface AccountDataExport {
  exportedAt: string
  clerkUserId: string
  data: {
    user: Record<string, unknown> | null
    vital_signs: Record<string, unknown>[]
    medications: Record<string, unknown>[]
    medication_logs: Record<string, unknown>[]
    smart_suggestions: Record<string, unknown>[]
    appointments: Record<string, unknown>[]
    emergency_contacts: Record<string, unknown>[]
    health_records: Record<string, unknown>[]
  }
}

export interface AccountStore {
  exportUserData: (clerkUserId: string) => Promise<AccountDataExport>
  deleteUserData: (clerkUserId: string) => Promise<void>
}

export interface AccountHandlerDeps {
  authenticate: () => Promise<{ userId: string | null }>
  checkRateLimit: (key: string, limit: number, windowSeconds: number) => Promise<RateLimitResult>
  store: AccountStore
  deleteClerkUser: (clerkUserId: string) => Promise<void>
}

function getRateLimitKeysForUser(clerkUserId: string): string[] {
  return KNOWN_RATE_LIMIT_PREFIXES.map((prefix) => `${prefix}:user:${clerkUserId}`)
}

function emptyExport(clerkUserId: string): AccountDataExport {
  return {
    exportedAt: new Date().toISOString(),
    clerkUserId,
    data: {
      user: null,
      vital_signs: [],
      medications: [],
      medication_logs: [],
      smart_suggestions: [],
      appointments: [],
      emergency_contacts: [],
      health_records: [],
    },
  }
}

/**
 * Creates an AccountStore backed by the server-side Supabase client.
 * Every query is strictly scoped to the verified clerkUserId.
 */
export function createSupabaseAccountStore(
  getClient: () => SupabaseClient = getSupabaseAdminClient
): AccountStore {
  return {
    async exportUserData(clerkUserId: string): Promise<AccountDataExport> {
      const supabase = getClient()

      const { data: user, error: userError } = await supabase
        .from('users')
        .select('*')
        .eq('clerk_user_id', clerkUserId)
        .maybeSingle()

      if (userError) throw userError
      if (!user) return emptyExport(clerkUserId)

      const userId = String((user as { id: string }).id)

      const [vitalSignsRes, medicationsRes, appointmentsRes, contactsRes, recordsRes] =
        await Promise.all([
          supabase.from('vital_signs').select('*').eq('user_id', userId),
          supabase.from('medications').select('*').eq('user_id', userId),
          supabase.from('appointments').select('*').eq('user_id', userId),
          supabase.from('emergency_contacts').select('*').eq('user_id', userId),
          supabase.from('health_records').select('*').eq('user_id', userId),
        ])

      if (vitalSignsRes.error) throw vitalSignsRes.error
      if (medicationsRes.error) throw medicationsRes.error
      if (appointmentsRes.error) throw appointmentsRes.error
      if (contactsRes.error) throw contactsRes.error
      if (recordsRes.error) throw recordsRes.error

      const medications = (medicationsRes.data ?? []) as Record<string, unknown>[]
      const medicationIds = medications
        .map((m) => m.id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)

      let medicationLogs: Record<string, unknown>[] = []
      let smartSuggestions: Record<string, unknown>[] = []

      if (medicationIds.length > 0) {
        const [logsRes, suggestionsRes] = await Promise.all([
          supabase.from('medication_logs').select('*').in('medication_id', medicationIds),
          supabase.from('smart_suggestions').select('*').in('medication_id', medicationIds),
        ])

        if (logsRes.error) throw logsRes.error
        if (suggestionsRes.error) throw suggestionsRes.error

        medicationLogs = (logsRes.data ?? []) as Record<string, unknown>[]
        smartSuggestions = (suggestionsRes.data ?? []) as Record<string, unknown>[]
      }

      return {
        exportedAt: new Date().toISOString(),
        clerkUserId,
        data: {
          user: user as Record<string, unknown>,
          vital_signs: (vitalSignsRes.data ?? []) as Record<string, unknown>[],
          medications,
          medication_logs: medicationLogs,
          smart_suggestions: smartSuggestions,
          appointments: (appointmentsRes.data ?? []) as Record<string, unknown>[],
          emergency_contacts: (contactsRes.data ?? []) as Record<string, unknown>[],
          health_records: (recordsRes.data ?? []) as Record<string, unknown>[],
        },
      }
    },

    async deleteUserData(clerkUserId: string): Promise<void> {
      const supabase = getClient()

      const { data: user, error: userError } = await supabase
        .from('users')
        .select('id')
        .eq('clerk_user_id', clerkUserId)
        .maybeSingle()

      if (userError) throw userError

      if (user) {
        const userId = String((user as { id: string }).id)

        // 1. Collect medication IDs so transitive child rows are deleted explicitly
        //    even if a deployed database is missing ON DELETE CASCADE.
        const { data: meds, error: medsLookupError } = await supabase
          .from('medications')
          .select('id')
          .eq('user_id', userId)

        if (medsLookupError) throw medsLookupError

        const medicationIds = (meds ?? [])
          .map((m) => (m as { id?: unknown }).id)
          .filter((id): id is string => typeof id === 'string' && id.length > 0)

        // 2. Delete transitive medication children first.
        if (medicationIds.length > 0) {
          const { error: suggestionsError } = await supabase
            .from('smart_suggestions')
            .delete()
            .in('medication_id', medicationIds)
          if (suggestionsError) throw suggestionsError

          const { error: logsError } = await supabase
            .from('medication_logs')
            .delete()
            .in('medication_id', medicationIds)
          if (logsError) throw logsError
        }

        // 3. Delete direct child tables scoped to users.id.
        const directChildTables = [
          'vital_signs',
          'appointments',
          'emergency_contacts',
          'health_records',
          'medications',
        ] as const

        for (const table of directChildTables) {
          const { error } = await supabase.from(table).delete().eq('user_id', userId)
          if (error) throw error
        }

        // 4. Delete the root users row scoped by both id and clerk_user_id.
        const { error: deleteUserError } = await supabase
          .from('users')
          .delete()
          .eq('id', userId)
          .eq('clerk_user_id', clerkUserId)

        if (deleteUserError) throw deleteUserError
      }

      // 5. Best-effort cleanup of rate_limits rows for this user.
      //    Exact keys avoid LIKE wildcard collisions on underscores in Clerk user IDs.
      try {
        const { error: rateLimitsError } = await supabase
          .from('rate_limits')
          .delete()
          .in('key', getRateLimitKeysForUser(clerkUserId))

        if (rateLimitsError) {
          console.warn('[account-delete] best-effort rate_limits cleanup failed')
        }
      } catch {
        console.warn('[account-delete] best-effort rate_limits cleanup threw')
      }
    },
  }
}

const defaultDeps: AccountHandlerDeps = {
  authenticate: async () => {
    const { auth } = await import('@clerk/nextjs/server')
    const { userId } = await auth()
    return { userId }
  },
  checkRateLimit: (key, limit, windowSeconds) =>
    consumeRateLimit({ key, limit, windowSeconds }),
  store: createSupabaseAccountStore(),
  deleteClerkUser: async (clerkUserId: string) => {
    const { clerkClient } = await import('@clerk/nextjs/server')
    const client = await clerkClient()
    await client.users.deleteUser(clerkUserId)
  },
}

async function authorizeAndRateLimit(
  deps: AccountHandlerDeps,
  scope: 'account-export' | 'account-delete',
  limit: number,
  windowSeconds: number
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
    rateLimit = await deps.checkRateLimit(`${scope}:user:${userId}`, limit, windowSeconds)
  } catch (error) {
    if (error instanceof RateLimitUnavailableError) {
      console.error(`[${scope}] rate limit unavailable:`, error.devHint)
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

export function createAccountHandlers(overrides: Partial<AccountHandlerDeps> = {}) {
  const deps: AccountHandlerDeps = { ...defaultDeps, ...overrides }

  /**
   * GET /api/account/export
   * Strictly ignores any client-supplied userId in query params, route params, or body.
   */
  async function exportAccountData(_request?: Request): Promise<Response> {
    const gate = await authorizeAndRateLimit(
      deps,
      'account-export',
      ACCOUNT_EXPORT_RATE_LIMIT,
      ACCOUNT_EXPORT_WINDOW_SECONDS
    )
    if (!gate.ok) return gate.response

    try {
      const payload = await deps.store.exportUserData(gate.userId)
      const datePart = payload.exportedAt.slice(0, 10)
      const body = JSON.stringify(payload, null, 2)

      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="healthguard-data-export-${datePart}.json"`,
          'Cache-Control': 'no-store',
          ...gate.rateHeaders,
        },
      })
    } catch {
      console.error('[account-export] failed to export user data')
      return NextResponse.json(
        { error: 'Failed to export your data. Please try again.' },
        { status: 500, headers: gate.rateHeaders }
      )
    }
  }

  /**
   * DELETE /api/account
   * Strictly ignores any client-supplied userId in query params, route params, or body.
   * Deletes all user-owned DB rows first; only calls Clerk user deletion after DB deletion succeeds.
   */
  async function deleteAccount(_request?: Request): Promise<Response> {
    const gate = await authorizeAndRateLimit(
      deps,
      'account-delete',
      ACCOUNT_DELETE_RATE_LIMIT,
      ACCOUNT_DELETE_WINDOW_SECONDS
    )
    if (!gate.ok) return gate.response

    try {
      await deps.store.deleteUserData(gate.userId)
    } catch {
      console.error('[account-delete] failed to delete user database records')
      return NextResponse.json(
        { error: 'Failed to delete your account data. Please try again.' },
        { status: 500, headers: gate.rateHeaders }
      )
    }

    try {
      await deps.deleteClerkUser(gate.userId)
    } catch {
      console.error('[account-delete] database rows deleted, but Clerk user deletion failed')
      return NextResponse.json(
        {
          error:
            'Your health data was deleted, but we could not remove your login account. Please contact support.',
        },
        { status: 500, headers: gate.rateHeaders }
      )
    }

    return NextResponse.json({ success: true }, { status: 200, headers: gate.rateHeaders })
  }

  return {
    GET: exportAccountData,
    DELETE: deleteAccount,
  }
}
