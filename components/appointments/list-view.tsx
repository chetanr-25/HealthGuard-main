"use client"

import { useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Search, ChevronDown } from "lucide-react"
import { AppointmentCard, type AppointmentActions } from "./appointment-card"
import { type Appointment, appointmentTypeLabels, isUpcoming } from "@/lib/appointments"

interface ListViewProps extends AppointmentActions {
  appointments: Appointment[]
  onAddClick: () => void
}

export function ListView({ appointments, onAddClick, ...actions }: ListViewProps) {
  const [searchTerm, setSearchTerm] = useState("")
  const [expandPast, setExpandPast] = useState(false)

  const now = new Date()
  const upcomingAppointments = appointments.filter((apt) => isUpcoming(apt, now))
  const pastAppointments = appointments.filter((apt) => !isUpcoming(apt, now))

  const filteredUpcoming = upcomingAppointments.filter(
    (apt) =>
      apt.doctor_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      appointmentTypeLabels[apt.type].toLowerCase().includes(searchTerm.toLowerCase()),
  )

  return (
    <div className="space-y-6">
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by doctor or type..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Upcoming Appointments */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-foreground">Upcoming Appointments</h3>
          <Badge variant="secondary">{filteredUpcoming.length}</Badge>
        </div>

        {filteredUpcoming.length === 0 ? (
          <Card className="p-8 text-center">
            <p className="text-muted-foreground mb-4">No upcoming appointments</p>
            <Button onClick={onAddClick} variant="outline">
              Schedule Your First Appointment
            </Button>
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredUpcoming.map((appointment) => (
              <AppointmentCard key={appointment.id} appointment={appointment} {...actions} />
            ))}
          </div>
        )}
      </div>

      {/* Past and Cancelled Appointments */}
      {pastAppointments.length > 0 && (
        <Collapsible open={expandPast} onOpenChange={setExpandPast}>
          <CollapsibleTrigger asChild>
            <Button variant="outline" className="w-full justify-between bg-transparent">
              <span className="flex items-center gap-2">
                Past and Cancelled Appointments
                <Badge variant="secondary">{pastAppointments.length}</Badge>
              </span>
              <ChevronDown className={`h-4 w-4 transition-transform ${expandPast ? "rotate-180" : ""}`} />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-4 mt-4">
            {pastAppointments.map((appointment) => (
              <AppointmentCard key={appointment.id} appointment={appointment} {...actions} />
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  )
}
