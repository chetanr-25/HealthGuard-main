"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Heart, Droplet, Weight, Thermometer, Activity } from "lucide-react"
import { useVitalSigns } from "@/lib/hooks/useVitalSigns"
import { getVitalStatus, validateReading, type VitalStatus, type VitalType } from "@/lib/vitalSigns"

const vitalSignTypes: { value: VitalType; label: string; icon: typeof Heart; unit: string }[] = [
  { value: 'heart_rate', label: 'Heart Rate', icon: Heart, unit: 'bpm' },
  { value: 'blood_pressure', label: 'Blood Pressure', icon: Droplet, unit: 'mmHg' },
  { value: 'weight', label: 'Weight', icon: Weight, unit: 'kg' },
  { value: 'temperature', label: 'Temperature', icon: Thermometer, unit: '°C' },
  { value: 'blood_sugar', label: 'Blood Sugar', icon: Activity, unit: 'mg/dL' },
  { value: 'oxygen_saturation', label: 'Oxygen Saturation', icon: Activity, unit: '%' }
]

const statusMessages: Record<VitalStatus, string> = {
  normal: 'Reading saved.',
  low: 'This reading is low. Tell your doctor or midwife about it.',
  high: 'This reading is high. Tell your doctor or midwife about it.',
  critical: 'This reading is critical. Contact your maternity unit or emergency services now.'
}

const emptyForm = { type: '' as VitalType | '', value: '', diastolic: '' }

export function LogVitalSignModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<{ reading: string; status: VitalStatus } | null>(null)
  const [formData, setFormData] = useState(emptyForm)

  const { addVitalSign } = useVitalSigns()

  const selectedType = vitalSignTypes.find(type => type.value === formData.type)
  const isBloodPressure = formData.type === 'blood_pressure'

  const handleClose = () => {
    setFormData(emptyForm)
    setError(null)
    setSaved(null)
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedType) return

    const { value: type, unit } = selectedType
    const value = parseFloat(formData.value)
    const diastolic = isBloodPressure ? parseFloat(formData.diastolic) : undefined

    const problem = validateReading(type, value, diastolic)
    setError(problem)
    if (problem) return

    const status = getVitalStatus(type, value, diastolic)
    try {
      setLoading(true)
      await addVitalSign({ type, value, diastolic, unit, timestamp: new Date().toISOString(), status })
      setSaved({ reading: `${isBloodPressure ? `${value}/${diastolic}` : value} ${unit}`, status })
    } catch (error) {
      console.error('Error adding vital sign:', error)
      // A failed save must not hide a dangerous reading.
      setError(`Could not save. Please try again.${status === 'normal' ? '' : ` ${statusMessages[status]}`}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !loading && handleClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Log Vital Sign</DialogTitle>
          <DialogDescription className="sr-only">Save a new health reading</DialogDescription>
        </DialogHeader>
        {saved ? (
          <div className="space-y-4" role="status">
            <p className="text-2xl font-bold">{saved.reading}</p>
            <p className={saved.status === 'normal' ? undefined : 'font-medium text-destructive'}>
              {statusMessages[saved.status]}
            </p>
            <Button className="w-full" onClick={handleClose}>Done</Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="type">Vital Sign Type</Label>
              <Select
                value={formData.type}
                onValueChange={(type) => {
                  setFormData({ ...emptyForm, type: type as VitalType })
                  setError(null)
                }}
              >
                <SelectTrigger id="type" className="w-full">
                  <SelectValue placeholder="Select vital sign type" />
                </SelectTrigger>
                <SelectContent>
                  {vitalSignTypes.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      <div className="flex items-center gap-2">
                        <type.icon className="h-4 w-4" />
                        {type.label}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedType && (
              <div className={isBloodPressure ? 'grid grid-cols-2 gap-4' : undefined}>
                <div className="space-y-2">
                  <Label htmlFor="value">
                    {isBloodPressure ? 'Systolic' : selectedType.label} ({selectedType.unit})
                  </Label>
                  <Input
                    id="value"
                    type="number"
                    step="any"
                    value={formData.value}
                    onChange={(e) => setFormData(prev => ({ ...prev, value: e.target.value }))}
                    placeholder={isBloodPressure ? 'Top number' : undefined}
                    required
                  />
                </div>
                {isBloodPressure && (
                  <div className="space-y-2">
                    <Label htmlFor="diastolic">Diastolic ({selectedType.unit})</Label>
                    <Input
                      id="diastolic"
                      type="number"
                      step="any"
                      value={formData.diastolic}
                      onChange={(e) => setFormData(prev => ({ ...prev, diastolic: e.target.value }))}
                      placeholder="Bottom number"
                      required
                    />
                  </div>
                )}
              </div>
            )}

            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={handleClose} disabled={loading}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading || !selectedType}>
                {loading ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
