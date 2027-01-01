"use client"

import { type ReactNode, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"

interface AppointmentActionDialogProps {
  title: string
  description: string
  closeLabel: string
  actionLabel: string
  destructive?: boolean
  onAction: () => Promise<unknown>
  onClose: () => void
  children?: ReactNode
}

export function AppointmentActionDialog({
  title,
  description,
  closeLabel,
  actionLabel,
  destructive,
  onAction,
  onClose,
  children,
}: AppointmentActionDialogProps) {
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleClose = () => {
    if (!isSaving) onClose()
  }

  const handleAction = async () => {
    setIsSaving(true)
    setError(null)
    try {
      await onAction()
      onClose()
    } catch (error) {
      console.error("Error updating appointment:", error)
      setError("Could not save the change. Please try again.")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={handleClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {children}

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={isSaving}>
            {closeLabel}
          </Button>
          <Button variant={destructive ? "destructive" : "default"} onClick={handleAction} disabled={isSaving}>
            {isSaving ? "Saving..." : actionLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
