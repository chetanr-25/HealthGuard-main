"use client"

import { useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { MapPin, Clock, Calendar, MapIcon, Stethoscope, ChevronDown, CheckCircle2, XCircle } from "lucide-react"
import { format } from "date-fns"
import { type Appointment, appointmentTypeLabels, getStart, isUpcoming as checkUpcoming } from "@/lib/appointments"

interface AppointmentCardProps {
  appointment: Appointment
}

export function AppointmentCard({ appointment }: AppointmentCardProps) {
  const [expandChecklist, setExpandChecklist] = useState(false)
  const [checkedItems, setCheckedItems] = useState<string[]>([])

  const start = getStart(appointment)
  const isUpcoming = checkUpcoming(appointment)

  const checklistItems = [
    { id: "questions", label: "Questions to ask doctor" },
    { id: "symptoms", label: "Symptoms to mention" },
    { id: "tests", label: "Tests to request" },
    { id: "documents", label: "Documents to bring" },
  ]

  const toggleChecklistItem = (id: string) => {
    setCheckedItems((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]))
  }

  const statusConfig = {
    scheduled: { color: "bg-primary/10 text-primary border-primary/20", icon: Calendar },
    completed: { color: "bg-muted text-muted-foreground border-border", icon: CheckCircle2 },
    cancelled: { color: "bg-destructive/10 text-destructive border-destructive/20", icon: XCircle },
  }

  const StatusIcon = statusConfig[appointment.status].icon

  return (
    <Card className="p-4 hover:shadow-md transition-shadow animate-slide-up">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 flex-1">
            <Avatar className="h-10 w-10 bg-primary/10">
              <AvatarFallback className="bg-primary/20 text-primary">
                <Stethoscope className="h-5 w-5" />
              </AvatarFallback>
            </Avatar>

            <div className="flex-1 min-w-0">
              <h4 className="font-semibold text-foreground break-words">{appointment.doctor_name}</h4>
              <p className="text-sm text-muted-foreground">{appointmentTypeLabels[appointment.type]}</p>
            </div>
          </div>

          <Badge variant="outline" className={`flex items-center gap-1 capitalize ${statusConfig[appointment.status].color}`}>
            <StatusIcon className="h-3 w-3" />
            {appointment.status}
          </Badge>
        </div>

        {/* Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Calendar className="h-4 w-4 flex-shrink-0" />
            <span>{format(start, "MMM d, yyyy")}</span>
          </div>

          <div className="flex items-center gap-2 text-muted-foreground">
            <Clock className="h-4 w-4 flex-shrink-0" />
            <span>{format(start, "h:mm a")}</span>
          </div>

          <div className="flex items-center gap-2 text-muted-foreground col-span-1 sm:col-span-2">
            <MapPin className="h-4 w-4 flex-shrink-0" />
            <span className="truncate">{appointment.location}</span>
          </div>
        </div>

        {appointment.notes && <p className="text-sm whitespace-pre-wrap break-words">{appointment.notes}</p>}

        {/* Pre-Appointment Checklist */}
        {isUpcoming && (
          <Collapsible open={expandChecklist} onOpenChange={setExpandChecklist}>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" className="w-full justify-between h-auto p-2 text-sm">
                <span>Pre-Appointment Checklist</span>
                <ChevronDown className={`h-4 w-4 transition-transform ${expandChecklist ? "rotate-180" : ""}`} />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-2 mt-2 pt-2 border-t border-border">
              {checklistItems.map((item) => (
                <label key={item.id} className="flex items-center gap-2 cursor-pointer text-sm">
                  <input
                    type="checkbox"
                    checked={checkedItems.includes(item.id)}
                    onChange={() => toggleChecklistItem(item.id)}
                    className="rounded border-border"
                  />
                  <span className={checkedItems.includes(item.id) ? "line-through text-muted-foreground" : ""}>
                    {item.label}
                  </span>
                </label>
              ))}
            </CollapsibleContent>
          </Collapsible>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
          <Button size="sm" variant="outline" className="gap-2 flex-1 sm:flex-none bg-transparent">
            <MapIcon className="h-4 w-4" />
            <span className="hidden sm:inline">Directions</span>
          </Button>

          {isUpcoming && (
            <>
              <Button size="sm" variant="outline" className="flex-1 sm:flex-none bg-transparent">
                Reschedule
              </Button>
              <Button size="sm" variant="outline" className="flex-1 sm:flex-none bg-transparent">
                Cancel
              </Button>
            </>
          )}

          {!isUpcoming && (
            <Button size="sm" variant="outline" className="flex-1 sm:flex-none bg-transparent">
              Add Notes
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}
