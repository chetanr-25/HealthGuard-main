import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export type AccessTokenProvider = () => Promise<string | null>

let registeredAccessTokenProvider: AccessTokenProvider | null = null

/**
 * Registers the active Clerk session token getter for the shared client-side Supabase instance.
 * Pass null when signed out so stale session tokens are never reused.
 */
export function setSupabaseAccessTokenProvider(provider: AccessTokenProvider | null): void {
  registeredAccessTokenProvider = provider
}

export async function getRegisteredSupabaseAccessToken(): Promise<string | null> {
  if (!registeredAccessTokenProvider) return null
  return (await registeredAccessTokenProvider()) ?? null
}

/**
 * Creates a browser/client Supabase instance configured with Clerk's Third-Party Auth
 * `accessToken` callback so PostgREST and Realtime requests include the Clerk JWT for RLS.
 */
export function createClerkSupabaseClient(
  accessToken: AccessTokenProvider = getRegisteredSupabaseAccessToken
) {
  return createClient(supabaseUrl, supabaseAnonKey, {
    accessToken,
  })
}

export const supabase = createClerkSupabaseClient()

// Database types
export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string
          clerk_user_id: string
          name: string
          email: string
          due_date: string | null
          blood_type: string | null
          pregnancy_week: number | null
          profile_complete: boolean
          onboarding_completed: boolean
          last_assessment_date: string | null
          pregnancy_number: string | null
          living_children: number | null
          pregnancy_type: 'single' | 'twins' | 'triplets' | null
          high_risk: boolean | null
          obgyn_name: string | null
          hospital_name: string | null
          doctor_phone: string | null
          next_appointment: string | null
          pre_existing_conditions: Record<string, boolean | string> | null
          pregnancy_complications: Record<string, boolean | string> | null
          allergies: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          clerk_user_id: string
          name: string
          email: string
          due_date?: string | null
          blood_type?: string | null
          pregnancy_week?: number | null
          profile_complete?: boolean
          onboarding_completed?: boolean
          last_assessment_date?: string | null
          pregnancy_number?: string | null
          living_children?: number | null
          pregnancy_type?: 'single' | 'twins' | 'triplets' | null
          high_risk?: boolean | null
          obgyn_name?: string | null
          hospital_name?: string | null
          doctor_phone?: string | null
          next_appointment?: string | null
          pre_existing_conditions?: Record<string, boolean | string> | null
          pregnancy_complications?: Record<string, boolean | string> | null
          allergies?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          clerk_user_id?: string
          name?: string
          email?: string
          due_date?: string | null
          blood_type?: string | null
          pregnancy_week?: number | null
          profile_complete?: boolean
          onboarding_completed?: boolean
          last_assessment_date?: string | null
          pregnancy_number?: string | null
          living_children?: number | null
          pregnancy_type?: 'single' | 'twins' | 'triplets' | null
          high_risk?: boolean | null
          obgyn_name?: string | null
          hospital_name?: string | null
          doctor_phone?: string | null
          next_appointment?: string | null
          pre_existing_conditions?: Record<string, boolean | string> | null
          pregnancy_complications?: Record<string, boolean | string> | null
          allergies?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      vital_signs: {
        Row: {
          id: string
          user_id: string
          type: string
          value: number
          diastolic: number | null
          unit: string
          timestamp: string
          status: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          type: string
          value: number
          diastolic?: number | null
          unit: string
          timestamp: string
          status: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          type?: string
          value?: number
          diastolic?: number | null
          unit?: string
          timestamp?: string
          status?: string
          created_at?: string
        }
      }
      medications: {
        Row: {
          id: string
          user_id: string
          name: string
          dosage: string
          frequency: string
          times: string[]
          active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          dosage: string
          frequency: string
          times: string[]
          active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          dosage?: string
          frequency?: string
          times?: string[]
          active?: boolean
          created_at?: string
          updated_at?: string
        }
      }
      medication_logs: {
        Row: {
          id: string
          medication_id: string
          scheduled_time: string
          taken_time: string | null
          status: 'pending' | 'taken' | 'missed'
          created_at: string
        }
        Insert: {
          id?: string
          medication_id: string
          scheduled_time: string
          taken_time?: string | null
          status?: 'pending' | 'taken' | 'missed'
          created_at?: string
        }
        Update: {
          id?: string
          medication_id?: string
          scheduled_time?: string
          taken_time?: string | null
          status?: 'pending' | 'taken' | 'missed'
          created_at?: string
        }
      }
      appointments: {
        Row: {
          id: string
          user_id: string
          doctor_name: string
          date: string
          time: string
          location: string
          type: string
          status: 'scheduled' | 'completed' | 'cancelled'
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          doctor_name: string
          date: string
          time: string
          location: string
          type: string
          status?: 'scheduled' | 'completed' | 'cancelled'
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          doctor_name?: string
          date?: string
          time?: string
          location?: string
          type?: string
          status?: 'scheduled' | 'completed' | 'cancelled'
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      emergency_contacts: {
        Row: {
          id: string
          user_id: string
          name: string
          relationship: string
          phone: string
          priority: 'high' | 'medium' | 'low'
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          relationship: string
          phone: string
          priority?: 'high' | 'medium' | 'low'
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          relationship?: string
          phone?: string
          priority?: 'high' | 'medium' | 'low'
          created_at?: string
          updated_at?: string
        }
      }
      health_records: {
        Row: {
          id: string
          user_id: string
          type: string
          data: any
          uploaded_date: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          type: string
          data: any
          uploaded_date: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          type?: string
          data?: any
          uploaded_date?: string
          created_at?: string
        }
      }
    }
  }
}

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
export type Inserts<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Insert']
export type Updates<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Update']
