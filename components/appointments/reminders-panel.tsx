"use client"

import Link from "next/link"
import { format, isToday, isTomorrow } from "date-fns"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { X, Bell, AlertCircle, Calendar, Loader2 } from "lucide-react"
import { useAppointments } from "@/lib/hooks/useAppointments"
import { appointmentTypeLabels, compareByStart, getStart } from "@/lib/appointments"

interface RemindersPanelProps {
  onClose: () => void
}

function formatReminderBadge(start: Date): string {
  if (isToday(start)) return `Today, ${format(start, "h:mm a")}`
  if (isTomorrow(start)) return `Tomorrow, ${format(start, "h:mm a")}`
  return format(start, "MMM d, h:mm a")
}

export function RemindersPanel({ onClose }: RemindersPanelProps) {
  const { loading, error, getUpcomingAppointments, refetch } = useAppointments()
  const upcoming = [...getUpcomingAppointments()].sort(compareByStart)

  return (
    <div className="fixed inset-0 z-50 bg-black/50 md:static md:bg-transparent md:z-auto">
      <Card className="absolute right-0 top-16 bottom-0 md:static w-full md:w-80 rounded-none md:rounded-lg shadow-lg md:shadow-md max-h-[calc(100vh-4rem)] md:max-h-none overflow-y-auto">
        <div className="p-4 space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-foreground flex items-center gap-2">
              <Bell className="h-5 w-5" />
              Reminders
            </h3>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close reminders"
              className="md:hidden"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* Reminders List */}
          {loading ? (
            <div className="flex items-center gap-2 py-6 justify-center text-sm text-muted-foreground" role="status">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading upcoming appointments...
            </div>
          ) : error ? (
            <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg space-y-2" role="alert">
              <div className="flex items-start gap-2 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              <Button variant="outline" size="sm" onClick={() => void refetch()} className="w-full bg-transparent">
                Retry
              </Button>
            </div>
          ) : upcoming.length === 0 ? (
            <div className="py-6 text-center space-y-1">
              <Calendar className="h-6 w-6 mx-auto text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">No upcoming appointments</p>
              <p className="text-xs text-muted-foreground">
                Scheduled appointments will appear here in your local time.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {upcoming.map((apt) => {
                const start = getStart(apt)
                const typeLabel = appointmentTypeLabels[apt.type] ?? apt.type
                const subtitle = apt.location
                  ? `${apt.doctor_name} · ${typeLabel} · ${apt.location}`
                  : `${apt.doctor_name} · ${typeLabel}`
                return (
                  <div key={apt.id} className="p-3 bg-muted rounded-lg space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 flex-1 min-w-0">
                        <Bell className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm text-foreground">Upcoming Appointment</p>
                          <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
                        </div>
                      </div>
                      <Badge variant="secondary" className="text-xs flex-shrink-0 whitespace-nowrap">
                        {formatReminderBadge(start)}
                      </Badge>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Footer link */}
          <div className="pt-4 border-t border-border">
            <Button variant="outline" className="w-full text-sm bg-transparent" asChild>
              <Link href="/appointments">View Appointments</Link>
            </Button>
          </div>
        </div>
      </Card>
    </div>
  )
}
