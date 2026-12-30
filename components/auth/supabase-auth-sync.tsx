"use client"

import { useEffect } from 'react'
import { useAuth } from '@clerk/nextjs'
import { setSupabaseAccessTokenProvider } from '@/lib/supabase'

/**
 * Keeps the shared singleton Supabase client synchronized with the active Clerk session
 * for non-hook callers (e.g., analytics helpers) and clears it on sign-out.
 */
export function SupabaseAuthSync() {
  const { getToken, isSignedIn, userId } = useAuth()

  if (isSignedIn && userId) {
    setSupabaseAccessTokenProvider(async () => (await getToken()) ?? null)
  } else {
    setSupabaseAccessTokenProvider(null)
  }

  useEffect(() => {
    if (isSignedIn && userId) {
      setSupabaseAccessTokenProvider(async () => (await getToken()) ?? null)
    } else {
      setSupabaseAccessTokenProvider(null)
    }
    return () => {
      setSupabaseAccessTokenProvider(null)
    }
  }, [getToken, isSignedIn, userId])

  return null
}
