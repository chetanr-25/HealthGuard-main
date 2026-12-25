"use client"

import { useState, useEffect, useCallback } from 'react'
import { useUser } from '@clerk/nextjs'
import type { AdherenceInsight, AdherencePattern, SmartSuggestion } from '@/lib/types/health'

export interface SmartReminderState {
  suggestions: SmartSuggestion[]
  patterns: AdherencePattern[]
  insights: AdherenceInsight[]
  loading: boolean
  error: string | null
  lastUpdated: Date | null
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  if (response.status === 401) {
    return 'Please sign in to view smart medication reminders.'
  }
  if (response.status === 429) {
    const retryAfter = response.headers.get('Retry-After')
    return retryAfter
      ? `Too many requests. Please wait ${retryAfter} seconds before trying again.`
      : 'Too many requests. Please wait a moment before trying again.'
  }
  try {
    const data = await response.json()
    if (typeof data?.error === 'string' && data.error.length > 0) {
      return data.error
    }
  } catch {
    // Ignore non-JSON error body
  }
  return fallback
}

export function useSmartReminders() {
  const { user } = useUser()
  const [state, setState] = useState<SmartReminderState>({
    suggestions: [],
    patterns: [],
    insights: [],
    loading: false,
    error: null,
    lastUpdated: null,
  })

  // Generate new suggestions via authenticated server endpoint
  const generateSuggestions = useCallback(async () => {
    if (!user?.id) return

    setState((prev) => ({ ...prev, loading: true, error: null }))

    try {
      const response = await fetch('/api/smart-reminders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ days: 30 }),
      })

      if (!response.ok) {
        throw new Error(await readErrorMessage(response, 'Failed to generate suggestions'))
      }

      const data = await response.json()
      setState((prev) => ({
        ...prev,
        suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
        patterns: Array.isArray(data.patterns) ? data.patterns : [],
        insights: Array.isArray(data.insights) ? data.insights : [],
        loading: false,
        lastUpdated: new Date(),
      }))
    } catch (error) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: error instanceof Error ? error.message : 'Failed to generate suggestions',
      }))
    }
  }, [user?.id])

  // Load existing suggestions via authenticated server endpoint
  const loadSuggestions = useCallback(async () => {
    if (!user?.id) return

    setState((prev) => ({ ...prev, loading: true, error: null }))

    try {
      const response = await fetch('/api/smart-reminders', {
        method: 'GET',
      })

      if (!response.ok) {
        throw new Error(await readErrorMessage(response, 'Failed to load suggestions'))
      }

      const data = await response.json()
      setState((prev) => ({
        ...prev,
        suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
        patterns: Array.isArray(data.patterns) ? data.patterns : [],
        insights: Array.isArray(data.insights) ? data.insights : [],
        loading: false,
        lastUpdated: new Date(),
      }))
    } catch (error) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: error instanceof Error ? error.message : 'Failed to load suggestions',
      }))
    }
  }, [user?.id])

  // Accept a suggestion
  const acceptSuggestion = useCallback(
    async (suggestionId: string) => {
      try {
        const response = await fetch('/api/smart-reminders', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ suggestionId, status: 'accepted' }),
        })

        if (!response.ok) {
          throw new Error(await readErrorMessage(response, 'Failed to accept suggestion'))
        }

        setState((prev) => ({
          ...prev,
          suggestions: prev.suggestions.filter((s) => s.id !== suggestionId),
        }))

        setTimeout(() => {
          generateSuggestions()
        }, 1000)
      } catch (error) {
        setState((prev) => ({
          ...prev,
          error: error instanceof Error ? error.message : 'Failed to accept suggestion',
        }))
      }
    },
    [generateSuggestions]
  )

  // Dismiss a suggestion
  const dismissSuggestion = useCallback(async (suggestionId: string) => {
    try {
      const response = await fetch('/api/smart-reminders', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ suggestionId, status: 'dismissed' }),
      })

      if (!response.ok) {
        throw new Error(await readErrorMessage(response, 'Failed to dismiss suggestion'))
      }

      setState((prev) => ({
        ...prev,
        suggestions: prev.suggestions.filter((s) => s.id !== suggestionId),
      }))
    } catch (error) {
      setState((prev) => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Failed to dismiss suggestion',
      }))
    }
  }, [])

  // Get adherence summary
  const getAdherenceSummary = useCallback(() => {
    if (state.patterns.length === 0) {
      return {
        overallAdherence: 0,
        totalMedications: 0,
        averageStreak: 0,
        needsAttention: 0,
      }
    }

    const overallAdherence =
      state.patterns.reduce((sum, p) => sum + p.adherenceRate, 0) / state.patterns.length
    const averageStreak =
      state.patterns.reduce((sum, p) => sum + p.streakDays, 0) / state.patterns.length
    const needsAttention = state.patterns.filter((p) => p.adherenceRate < 80).length

    return {
      overallAdherence,
      totalMedications: state.patterns.length,
      averageStreak,
      needsAttention,
    }
  }, [state.patterns])

  // Get suggestions by priority
  const getSuggestionsByPriority = useCallback(
    (priority: 'high' | 'medium' | 'low') => {
      return state.suggestions.filter((s) => s.priority === priority)
    },
    [state.suggestions]
  )

  // Get suggestions by type
  const getSuggestionsByType = useCallback(
    (type: SmartSuggestion['type']) => {
      return state.suggestions.filter((s) => s.type === type)
    },
    [state.suggestions]
  )

  // Check if suggestions are stale (older than 7 days)
  const areSuggestionsStale = useCallback(() => {
    if (!state.lastUpdated) return true
    const daysSinceUpdate = (Date.now() - state.lastUpdated.getTime()) / (1000 * 60 * 60 * 24)
    return daysSinceUpdate > 7
  }, [state.lastUpdated])

  // Auto-refresh suggestions if stale
  useEffect(() => {
    if (user?.id && (state.suggestions.length === 0 || areSuggestionsStale())) {
      loadSuggestions()
    }
  }, [user?.id, state.suggestions.length, areSuggestionsStale, loadSuggestions])

  return {
    ...state,
    generateSuggestions,
    loadSuggestions,
    acceptSuggestion,
    dismissSuggestion,
    getAdherenceSummary,
    getSuggestionsByPriority,
    getSuggestionsByType,
    areSuggestionsStale,
  }
}
