"use client"

import { useUser } from '@/lib/hooks/useUser'
import { useSupabase } from '@/lib/hooks/useSupabase'
import { toDateKey } from '@/lib/appointments'
import type { VitalReading } from '@/lib/quickLog'

/**
 * Saves from the dashboard quick log. Both functions throw if nothing was saved.
 *
 * This does not use useVitalSigns: the stats grid on the same page already does, and a second copy
 * would share its realtime channel and close it for the grid too when it unmounts.
 */
export function useQuickLog() {
  const { user } = useUser()
  const supabase = useSupabase()

  const saveVitals = async (readings: VitalReading[]) => {
    if (!user) throw new Error('User not loaded')
    // One insert, so either every reading is saved or none is.
    const { error } = await supabase
      .from('vital_signs')
      .insert(readings.map((reading) => ({ ...reading, user_id: user.id })))
    if (error) throw error
  }

  const saveNote = async (note: string) => {
    if (!user) throw new Error('User not loaded')
    const { error } = await supabase
      .from('health_records')
      .insert([{ user_id: user.id, type: 'note', data: { note }, uploaded_date: toDateKey(new Date()) }])
    if (error) throw error
  }

  return { saveVitals, saveNote }
}
