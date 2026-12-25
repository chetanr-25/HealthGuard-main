import { getSupabaseAdminClient, SupabaseAdminConfigError } from './supabaseAdmin'

export class RateLimitUnavailableError extends Error {
  readonly devHint: string

  constructor(message: string, devHint: string) {
    super(message)
    this.name = 'RateLimitUnavailableError'
    this.devHint = devHint
  }
}

export interface RateLimitRpcRow {
  allowed: boolean
  remaining: number
  reset_at: string
  current_count: number
}

export interface RateLimitRpcClient {
  rpc: (
    fn: string,
    params: Record<string, unknown>
  ) => PromiseLike<{ data: RateLimitRpcRow[] | RateLimitRpcRow | null; error: { message?: string; code?: string } | null }>
}

export interface ConsumeRateLimitOptions {
  key: string
  limit: number
  windowSeconds: number
  client?: RateLimitRpcClient
  nowMs?: number
}

export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  resetAt: string
  retryAfterSeconds: number
}

/**
 * Atomically consumes one unit from a scoped rate-limit bucket in Supabase.
 * Fails closed by throwing RateLimitUnavailableError when storage is misconfigured or unreachable.
 */
export async function consumeRateLimit(options: ConsumeRateLimitOptions): Promise<RateLimitResult> {
  const { key, limit, windowSeconds, nowMs = Date.now() } = options

  let client: RateLimitRpcClient
  try {
    client = options.client ?? getSupabaseAdminClient()
  } catch (error) {
    if (error instanceof SupabaseAdminConfigError) {
      throw new RateLimitUnavailableError(
        'Rate limiting service is unavailable.',
        'Missing SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL. Set SUPABASE_SERVICE_ROLE_KEY in .env.local and apply database/migration_add_rate_limits.sql.'
      )
    }
    throw new RateLimitUnavailableError(
      'Rate limiting service is unavailable.',
      'Failed to initialize Supabase admin client for rate limiting.'
    )
  }

  let rpcResponse: { data: RateLimitRpcRow[] | RateLimitRpcRow | null; error: { message?: string; code?: string } | null }
  try {
    rpcResponse = await client.rpc('consume_rate_limit', {
      p_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    })
  } catch {
    throw new RateLimitUnavailableError(
      'Rate limiting service is unavailable.',
      'Failed to reach Supabase RPC consume_rate_limit. Ensure database/migration_add_rate_limits.sql is applied.'
    )
  }

  if (rpcResponse.error || !rpcResponse.data) {
    throw new RateLimitUnavailableError(
      'Rate limiting service is unavailable.',
      'Supabase RPC consume_rate_limit returned an error. Ensure database/migration_add_rate_limits.sql is applied.'
    )
  }

  const row = Array.isArray(rpcResponse.data) ? rpcResponse.data[0] : rpcResponse.data
  if (!row || typeof row.allowed !== 'boolean' || typeof row.remaining !== 'number' || !row.reset_at) {
    throw new RateLimitUnavailableError(
      'Rate limiting service is unavailable.',
      'Unexpected response shape from consume_rate_limit RPC.'
    )
  }

  const resetAtMs = Date.parse(row.reset_at)
  const retryAfterSeconds = Number.isFinite(resetAtMs)
    ? Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000))
    : windowSeconds

  return {
    allowed: row.allowed,
    limit,
    remaining: Math.max(0, row.remaining),
    resetAt: row.reset_at,
    retryAfterSeconds,
  }
}

export function buildRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': result.resetAt,
  }

  if (!result.allowed) {
    headers['Retry-After'] = String(result.retryAfterSeconds)
  }

  return headers
}

export function getRateLimitUnavailableMessage(): string {
  if (process.env.NODE_ENV === 'development') {
    return 'Rate limit storage is unavailable. Ensure SUPABASE_SERVICE_ROLE_KEY is set and database/migration_add_rate_limits.sql has been applied.'
  }
  return 'Service temporarily unavailable. Please try again shortly.'
}
