"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Calendar, Clock, MapPin, FileText } from "lucide-react"
import { type Appointment, appointmentTypeLabels } from "@/lib/appointments"
import type { Inserts } from "@/lib/supabase"

interface AddAppointmentModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: (values: Omit<Inserts<"appointments">, "user_id">) => Promise<unknown>
  /** The appointment to reschedule. Leave out to add a new one. */
  appointment?: Appointment
}

const emptyForm = { doctor: "", date: "", time: "", location: "", type: "", notes: "" }

const toForm = ({ doctor_name, date, time, location, type, notes }: Appointment): typeof emptyForm => ({
  doctor: doctor_name,
  date,
  time: time.slice(0, 5), // "14:30:00" would make the time input show seconds
  location,
  type,
  notes: notes ?? "",
})

export function AddAppointmentModal({ open, onOpenChange, onSave, appointment }: AddAppointmentModalProps) {
  const [form, setForm] = useState(() => (appointment ? toForm(appointment) : emptyForm))
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const setField = (field: keyof typeof emptyForm, value: string) => setForm((prev) => ({ ...prev, [field]: value }))

  const doctor_name = form.doctor.trim()
  const location = form.location.trim()
  const isFormValid = doctor_name && form.date && form.time && location && form.type

  const handleOpenChange = (nextOpen: boolean) => {
    if (isSubmitting) return
    setError(null)
    onOpenChange(nextOpen)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isFormValid || isSubmitting) return

    setIsSubmitting(true)
    setError(null)
    try {
      await onSave({
        doctor_name,
        date: form.date,
        time: form.time,
        location,
        type: form.type,
        notes: form.notes.trim() || null,
      })
      setForm(emptyForm)
      onOpenChange(false)
    } catch (error) {
      console.error("Error saving appointment:", error)
      setError("Could not save the appointment. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{appointment ? "Reschedule Appointment" : "Schedule New Appointment"}</DialogTitle>
          <DialogDescription>
            {appointment ? "Update the details of your appointment" : "Fill in the details to book your appointment"}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Doctor */}
          <div className="space-y-2">
            <Label htmlFor="doctor">Doctor</Label>
            <Input
              id="doctor"
              placeholder="Doctor's name"
              value={form.doctor}
              onChange={(e) => setField("doctor", e.target.value)}
              required
            />
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="date" className="flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                Date
              </Label>
              <Input
                id="date"
                type="date"
                value={form.date}
                onChange={(e) => setField("date", e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="time" className="flex items-center gap-2">
                <Clock className="h-4 w-4" />
                Time
              </Label>
              <Input
                id="time"
                type="time"
                value={form.time}
                onChange={(e) => setField("time", e.target.value)}
                required
              />
            </div>
          </div>

          {/* Location & Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="location" className="flex items-center gap-2">
                <MapPin className="h-4 w-4" />
                Location
              </Label>
              <Input
                id="location"
                placeholder="Clinic or hospital"
                value={form.location}
                onChange={(e) => setField("location", e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="type">Appointment Type</Label>
              <Select value={form.type} onValueChange={(type) => setField("type", type)}>
                <SelectTrigger id="type" className="w-full">
                  <SelectValue placeholder="Select type..." />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(appointmentTypeLabels).map(([type, label]) => (
                    <SelectItem key={type} value={type}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label htmlFor="notes" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Notes (Optional)
            </Label>
            <Textarea
              id="notes"
              placeholder="Add any notes or questions for your appointment..."
              value={form.notes}
              onChange={(e) => setField("notes", e.target.value)}
              className="min-h-24"
            />
          </div>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          {/* Actions */}
          <div className="flex gap-3 pt-4 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isSubmitting}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!isFormValid || isSubmitting}
              className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {appointment
                ? isSubmitting ? "Saving..." : "Save Changes"
                : isSubmitting ? "Scheduling..." : "Schedule Appointment"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
