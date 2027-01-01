import { format } from 'date-fns'
import type { Tables } from '@/lib/supabase'

export type Appointment = Tables<'appointments'>

// Keys must match the CHECK on appointments.type in database/schema.sql.
export const appointmentTypeLabels: Record<string, string> = {
  prenatal: 'Prenatal checkup',
  ultrasound: 'Ultrasound',
  blood_test: 'Blood test',
  consultation: 'Consultation',
  emergency: 'Emergency',
  follow_up: 'Follow-up',
}

/** The start as a local Date. Without a time, "2026-12-27" would be read as UTC and could shift a day. */
export const getStart = ({ date, time }: Pick<Appointment, 'date' | 'time'>) => new Date(`${date}T${time}`)

/** A local calendar day as YYYY-MM-DD, the same format as appointments.date. */
export const toDateKey = (date: Date) => format(date, 'yyyy-MM-dd')

export const compareByStart = (a: Appointment, b: Appointment) => getStart(a).getTime() - getStart(b).getTime()

export const getDirectionsUrl = (location: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`

export const isUpcoming = (appointment: Appointment, now = new Date()) =>
  appointment.status === 'scheduled' && getStart(appointment) >= now
