import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export class SupabaseAdminConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SupabaseAdminConfigError'
  }
}

let cachedClient: SupabaseClient | null = null

/**
 * Returns a server-only Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * Never import this module from client components or browser hooks.
 */
export function getSupabaseAdminClient(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    throw new SupabaseAdminConfigError(
      'Missing NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL) or SUPABASE_SERVICE_ROLE_KEY for server-side Supabase access.'
    )
  }

  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  }

  return cachedClient
}
