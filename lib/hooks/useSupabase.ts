"use client"

import { useMemo } from 'react'
import { useAuth } from '@clerk/nextjs'
import { createClerkSupabaseClient } from '@/lib/supabase'

/**
 * Returns a Supabase client bound to the current Clerk session via `accessToken`
 * so `auth.jwt() ->> 'sub'` resolves for Row Level Security policies.
 */
export function useSupabase() {
  const { getToken } = useAuth()

  return useMemo(
    () => createClerkSupabaseClient(async () => (await getToken()) ?? null),
    [getToken]
  )
}
