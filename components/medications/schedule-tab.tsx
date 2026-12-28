"use client"

import { Card, CardContent } from "@/components/ui/card"
import { useMedications } from "@/lib/hooks/useMedications"
import { useUser } from "@/lib/hooks/useUser"

const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const DAILY = ["once_daily", "twice_daily", "three_times_daily", "four_times_daily"]

export function ScheduleTab() {
  const { error: userError } = useUser()
  const { medications, loading, error } = useMedications()

  if (userError || error) {
    return <p role="alert" className="text-destructive">Couldn't load your medications. Please try again.</p>
  }
  if (loading) return <p role="status">Loading schedule...</p>

  const active = medications.filter((m) => m.active)
  if (active.length === 0) return <p>No medications yet. Add one to see your schedule.</p>

  const daily = active
    .filter((m) => DAILY.includes(m.frequency))
    .flatMap((m) => m.times.map((time) => ({ id: m.id, name: m.name, time })))
    .sort((a, b) => a.time.localeCompare(b.time))
  const other = active.filter((m) => !DAILY.includes(m.frequency))

  return (
    <div className="space-y-4">
      {daily.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3">
          {weekDays.map((day) => (
            <Card key={day}>
              <CardContent className="p-4 space-y-2">
                <h3 className="font-semibold">{day}</h3>
                {daily.map((d) => (
                  <div key={`${d.id}-${d.time}`} className="p-2 rounded-md bg-primary/10 text-primary text-xs">
                    <p className="font-medium">{d.name}</p>
                    <p>{d.time}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {other.length > 0 && (
        <p className="text-sm">Weekly, monthly or as needed: {other.map((m) => m.name).join(", ")}</p>
      )}
    </div>
  )
}