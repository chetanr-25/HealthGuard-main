"use client"

import { useState } from "react"
import { Calendar } from "@/components/ui/calendar"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { AppointmentCard, type AppointmentActions } from "./appointment-card"
import { type Appointment, getStart, toDateKey } from "@/lib/appointments"

interface CalendarViewProps extends AppointmentActions {
  appointments: Appointment[]
  onAddClick: () => void
}

export function CalendarView({ appointments, onAddClick, ...actions }: CalendarViewProps) {
  const [selectedDate, setSelectedDate] = useState(new Date())
  const [currentMonth, setCurrentMonth] = useState(new Date())

  const appointmentsForDate = appointments.filter((apt) => apt.date === toDateKey(selectedDate))

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Calendar */}
      <Card className="lg:col-span-1 p-4">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-foreground">
              {currentMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </h3>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <Calendar
            mode="single"
            required
            selected={selectedDate}
            onSelect={setSelectedDate}
            month={currentMonth}
            onMonthChange={setCurrentMonth}
            className="[&_[role=gridcell]]:relative"
            modifiers={{ hasAppointment: appointments.map(getStart) }}
            modifiersClassNames={{ hasAppointment: "[&>button]:bg-primary/20 [&>button]:font-bold" }}
          />

          <Button onClick={onAddClick} className="w-full bg-primary hover:bg-primary/90 text-primary-foreground">
            Schedule Appointment
          </Button>
        </div>
      </Card>

      {/* Appointments for Selected Date */}
      <div className="lg:col-span-2 space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-foreground mb-4">
            {selectedDate.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
          </h3>

          {appointmentsForDate.length === 0 ? (
            <Card className="p-8 text-center">
              <p className="text-muted-foreground mb-4">No appointments scheduled for this date</p>
              <Button onClick={onAddClick} variant="outline">
                Schedule First Appointment
              </Button>
            </Card>
          ) : (
            <div className="space-y-4">
              {appointmentsForDate.map((appointment) => (
                <AppointmentCard key={appointment.id} appointment={appointment} {...actions} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
