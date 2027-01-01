"use client"

import type React from "react"

import { useState } from "react"
import { X, Heart, MessageSquare, Check } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useQuickLog } from "@/lib/hooks/useQuickLog"
import { buildReadings, emptyVitals, worstStatus, type VitalsForm } from "@/lib/quickLog"
import { statusMessages, type VitalStatus } from "@/lib/vitalSigns"

export type QuickLogType = "vitals" | "note"

interface LoggingModalProps {
  onClose: () => void
  actionType: QuickLogType
}

const config = {
  vitals: { title: "Log Vitals", icon: Heart, color: "bg-error" },
  note: { title: "Add Health Note", icon: MessageSquare, color: "bg-accent" },
}

const vitalFields: { key: keyof VitalsForm; label: string; placeholder: string }[] = [
  { key: "heartRate", label: "Heart Rate (bpm)", placeholder: "e.g., 72" },
  { key: "systolic", label: "Systolic BP (mmHg)", placeholder: "e.g., 120" },
  { key: "diastolic", label: "Diastolic BP (mmHg)", placeholder: "e.g., 80" },
  { key: "weight", label: "Weight (kg)", placeholder: "e.g., 68.5" },
]

const inputClass =
  "w-full px-3 py-2 border border-border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"

export function LoggingModal({ onClose, actionType }: LoggingModalProps) {
  const [vitals, setVitals] = useState(emptyVitals)
  const [note, setNote] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedStatus, setSavedStatus] = useState<VitalStatus | null>(null)
  const { saveVitals, saveNote } = useQuickLog()

  const { title, icon: Icon, color } = config[actionType]

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    let status: VitalStatus = "normal"
    let save: () => Promise<void>

    if (actionType === "vitals") {
      const result = buildReadings(vitals)
      if ("error" in result) {
        setError(result.error)
        return
      }
      status = worstStatus(result.readings)
      save = () => saveVitals(result.readings)
    } else {
      const text = note.trim()
      if (!text) {
        setError("Write a note first.")
        return
      }
      save = () => saveNote(text)
    }

    setIsSubmitting(true)
    try {
      await save()
      setSavedStatus(status)
    } catch (err) {
      console.error("Error saving quick log:", err)
      // A failed save must not hide a dangerous reading.
      setError(`Could not save. Please try again.${status === "normal" ? "" : ` ${statusMessages[status]}`}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <Card
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-log-title"
        className="w-full max-w-md animate-in zoom-in-95 slide-in-from-bottom-4 duration-300"
      >
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4 border-b">
          <div className="flex items-center gap-3">
            <div className={`${color} p-2 rounded-lg`}>
              <Icon className="h-5 w-5 text-white" />
            </div>
            <CardTitle id="quick-log-title">{title}</CardTitle>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </CardHeader>

        <CardContent className="pt-6">
          {savedStatus ? (
            <div className="space-y-4" role="status">
              <div className="flex items-center gap-3">
                <Check className="h-6 w-6 text-success" />
                <p className="font-semibold text-foreground">Saved to your health record.</p>
              </div>
              {savedStatus !== "normal" && (
                <p className="font-medium text-destructive">{statusMessages[savedStatus]}</p>
              )}
              <Button className="w-full" onClick={onClose}>
                Done
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {actionType === "vitals" ? (
                vitalFields.map(({ key, label, placeholder }) => (
                  <div key={key} className="space-y-2">
                    <label htmlFor={`quick-log-${key}`} className="text-sm font-medium text-foreground">
                      {label}
                    </label>
                    <input
                      id={`quick-log-${key}`}
                      type="number"
                      step="any"
                      placeholder={placeholder}
                      value={vitals[key]}
                      onChange={(e) => setVitals((prev) => ({ ...prev, [key]: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                ))
              ) : (
                <div className="space-y-2">
                  <label htmlFor="quick-log-note" className="text-sm font-medium text-foreground">
                    Note
                  </label>
                  <textarea
                    id="quick-log-note"
                    placeholder="What would you like to record?"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className={`${inputClass} resize-none`}
                    rows={3}
                  />
                </div>
              )}

              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}

              <div className="flex gap-2 pt-4">
                <Button
                  type="button"
                  onClick={onClose}
                  variant="outline"
                  className="flex-1 bg-transparent"
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className={`flex-1 ${color} text-white hover:opacity-90`}
                >
                  {isSubmitting ? "Saving..." : "Save"}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
