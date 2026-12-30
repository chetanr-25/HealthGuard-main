"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { useUserProfile } from "@/lib/hooks/useUserProfile"
import {
  calculateGestationalAge,
  createEmptyPregnancyForm,
  pregnancyFormToUserUpdate,
  profileToPregnancyForm,
  validatePregnancyForm,
  type PreExistingConditions,
  type PregnancyComplications,
  type PregnancyFormField,
  type PregnancyNumber,
  type PregnancySettingsFormData,
  type PregnancyType,
} from "@/lib/pregnancySettings"

export function PregnancyInformationSettings() {
  const { profile, loading, error: profileError, updateProfile } = useUserProfile()
  const [formData, setFormData] = useState<PregnancySettingsFormData>(() =>
    createEmptyPregnancyForm(),
  )
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<PregnancyFormField, string>>>({})
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    if (profile) {
      setFormData(profileToPregnancyForm(profile))
      setFieldErrors({})
    }
  }, [profile?.id, profile?.updatedAt])

  const clearFeedback = () => {
    setSaveMessage(null)
    setSaveError(null)
  }

  const handleFieldChange = <K extends keyof PregnancySettingsFormData>(
    field: K,
    value: PregnancySettingsFormData[K],
  ) => {
    clearFeedback()
    setFormData((prev) => ({ ...prev, [field]: value }))
    if (field === "dueDate" || field === "livingChildren" || field === "nextAppointment") {
      const errorKey: PregnancyFormField = field
      setFieldErrors((prev) => {
        if (!prev[errorKey]) return prev
        const next = { ...prev }
        delete next[errorKey]
        return next
      })
    }
  }

  const handleConditionChange = <K extends keyof PreExistingConditions>(
    condition: K,
    value: PreExistingConditions[K],
  ) => {
    clearFeedback()
    setFormData((prev) => ({
      ...prev,
      preExistingConditions: { ...prev.preExistingConditions, [condition]: value },
    }))
  }

  const handleComplicationChange = <K extends keyof PregnancyComplications>(
    complication: K,
    value: PregnancyComplications[K],
  ) => {
    clearFeedback()
    setFormData((prev) => ({
      ...prev,
      pregnancyComplications: { ...prev.pregnancyComplications, [complication]: value },
    }))
  }

  const handleSave = async () => {
    clearFeedback()

    const validation = validatePregnancyForm(formData)
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors)
      setSaveError("Please fix the highlighted fields before saving.")
      return
    }

    setFieldErrors({})
    setSaving(true)

    try {
      const updates = pregnancyFormToUserUpdate(formData)
      await updateProfile(updates)
      setSaveMessage(
        "Pregnancy information saved. Your dashboard will now reflect your updated due date.",
      )
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not save your pregnancy information."
      setSaveError(message)
    } finally {
      setSaving(false)
    }
  }

  const gestationalAge = formData.dueDate ? calculateGestationalAge(formData.dueDate) : null

  if (loading) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Loading your pregnancy information...
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-8">
      {profileError && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          Unable to load your saved profile: {profileError}
        </div>
      )}

      {!profile && !profileError && (
        <div
          role="status"
          className="rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground"
        >
          Please sign in to view and save your pregnancy information.
        </div>
      )}

      {/* Pregnancy Details */}
      <Card>
        <CardHeader>
          <CardTitle>Pregnancy Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="due-date" className="block text-sm font-medium mb-2">
                Due Date
              </label>
              <Input
                id="due-date"
                type="date"
                value={formData.dueDate}
                aria-invalid={Boolean(fieldErrors.dueDate)}
                onChange={(e) => handleFieldChange("dueDate", e.target.value)}
              />
              {fieldErrors.dueDate ? (
                <p role="alert" className="text-xs text-destructive mt-1">
                  {fieldErrors.dueDate}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground mt-1">
                  {gestationalAge
                    ? `${gestationalAge.weeks} weeks, ${gestationalAge.days} days pregnant`
                    : "Enter a valid due date to calculate your current week"}
                </p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Pregnancy Number</label>
              <Select
                value={formData.pregnancyNumber}
                onValueChange={(value) =>
                  handleFieldChange("pregnancyNumber", value as PregnancyNumber)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select pregnancy number" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1st">1st Pregnancy</SelectItem>
                  <SelectItem value="2nd">2nd Pregnancy</SelectItem>
                  <SelectItem value="3rd">3rd Pregnancy</SelectItem>
                  <SelectItem value="4th+">4th+ Pregnancy</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label htmlFor="living-children" className="block text-sm font-medium mb-2">
                Living Children
              </label>
              <Input
                id="living-children"
                type="number"
                min={0}
                max={20}
                step={1}
                placeholder="0"
                value={formData.livingChildren}
                aria-invalid={Boolean(fieldErrors.livingChildren)}
                onChange={(e) => handleFieldChange("livingChildren", e.target.value)}
              />
              {fieldErrors.livingChildren && (
                <p role="alert" className="text-xs text-destructive mt-1">
                  {fieldErrors.livingChildren}
                </p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Pregnancy Type</label>
              <Select
                value={formData.pregnancyType}
                onValueChange={(value) =>
                  handleFieldChange("pregnancyType", value as PregnancyType)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="single">Single Baby</SelectItem>
                  <SelectItem value="twins">Twins</SelectItem>
                  <SelectItem value="triplets">Triplets+</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="high-risk"
              checked={formData.highRisk}
              onChange={(e) => handleFieldChange("highRisk", e.target.checked)}
              className="w-4 h-4"
            />
            <label htmlFor="high-risk" className="text-sm font-medium">
              High-risk pregnancy
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Healthcare Provider Information */}
      <Card>
        <CardHeader>
          <CardTitle>Healthcare Provider Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="obgyn-name" className="block text-sm font-medium mb-2">
                Primary OB/GYN Name
              </label>
              <Input
                id="obgyn-name"
                placeholder="e.g., Dr. Sharma"
                value={formData.obgynName}
                onChange={(e) => handleFieldChange("obgynName", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="hospital-name" className="block text-sm font-medium mb-2">
                Hospital/Clinic Name
              </label>
              <Input
                id="hospital-name"
                placeholder="Hospital or clinic name"
                value={formData.hospitalName}
                onChange={(e) => handleFieldChange("hospitalName", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="doctor-phone" className="block text-sm font-medium mb-2">
                Doctor&apos;s Phone Number
              </label>
              <Input
                id="doctor-phone"
                placeholder="+91 ..."
                value={formData.doctorPhone}
                onChange={(e) => handleFieldChange("doctorPhone", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="next-appointment" className="block text-sm font-medium mb-2">
                Next Appointment Date
              </label>
              <Input
                id="next-appointment"
                type="date"
                value={formData.nextAppointment}
                aria-invalid={Boolean(fieldErrors.nextAppointment)}
                onChange={(e) => handleFieldChange("nextAppointment", e.target.value)}
              />
              {fieldErrors.nextAppointment && (
                <p role="alert" className="text-xs text-destructive mt-1">
                  {fieldErrors.nextAppointment}
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Medical History */}
      <Card>
        <CardHeader>
          <CardTitle>Medical History</CardTitle>
        </CardHeader>
        <CardContent>
          <Accordion type="single" collapsible className="w-full">
            {/* Pre-existing Conditions */}
            <AccordionItem value="conditions">
              <AccordionTrigger>Pre-existing Conditions</AccordionTrigger>
              <AccordionContent className="space-y-3">
                {(Object.keys(formData.preExistingConditions) as Array<keyof PreExistingConditions>).map(
                  (key) => {
                    if (key === "other") {
                      return (
                        <div key={key}>
                          <label htmlFor="condition-other" className="block text-sm font-medium mb-2">
                            Other Conditions
                          </label>
                          <Input
                            id="condition-other"
                            value={formData.preExistingConditions.other}
                            onChange={(e) => handleConditionChange("other", e.target.value)}
                            placeholder="Specify other conditions"
                          />
                        </div>
                      )
                    }
                    return (
                      <div key={key} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id={`condition-${key}`}
                          checked={formData.preExistingConditions[key]}
                          onChange={(e) => handleConditionChange(key, e.target.checked)}
                          className="w-4 h-4"
                        />
                        <label htmlFor={`condition-${key}`} className="text-sm capitalize">
                          {key.replace(/([A-Z])/g, " $1").trim()}
                        </label>
                      </div>
                    )
                  },
                )}
              </AccordionContent>
            </AccordionItem>

            {/* Pregnancy Complications */}
            <AccordionItem value="complications">
              <AccordionTrigger>Pregnancy Complications (Current or Past)</AccordionTrigger>
              <AccordionContent className="space-y-3">
                {(Object.keys(formData.pregnancyComplications) as Array<keyof PregnancyComplications>).map(
                  (key) => {
                    if (key === "other") {
                      return (
                        <div key={key}>
                          <label
                            htmlFor="complication-other"
                            className="block text-sm font-medium mb-2"
                          >
                            Other Complications
                          </label>
                          <Input
                            id="complication-other"
                            value={formData.pregnancyComplications.other}
                            onChange={(e) => handleComplicationChange("other", e.target.value)}
                            placeholder="Specify other complications"
                          />
                        </div>
                      )
                    }
                    return (
                      <div key={key} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id={`complication-${key}`}
                          checked={formData.pregnancyComplications[key]}
                          onChange={(e) => handleComplicationChange(key, e.target.checked)}
                          className="w-4 h-4"
                        />
                        <label htmlFor={`complication-${key}`} className="text-sm capitalize">
                          {key.replace(/([A-Z])/g, " $1").trim()}
                        </label>
                      </div>
                    )
                  },
                )}
              </AccordionContent>
            </AccordionItem>

            {/* Allergies */}
            <AccordionItem value="allergies">
              <AccordionTrigger>Allergies</AccordionTrigger>
              <AccordionContent>
                <div>
                  <label htmlFor="allergies-input" className="block text-sm font-medium mb-2">
                    List Allergies (comma-separated)
                  </label>
                  <textarea
                    id="allergies-input"
                    value={formData.allergies}
                    onChange={(e) => handleFieldChange("allergies", e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-lg text-sm"
                    rows={3}
                    placeholder="e.g., Penicillin, Shellfish, Peanuts"
                  />
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </CardContent>
      </Card>

      {saveMessage && (
        <div
          role="status"
          className="rounded-lg border border-green-500/40 bg-green-500/10 px-4 py-3 text-sm text-green-700 dark:text-green-400"
        >
          {saveMessage}
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {saveError}
        </div>
      )}

      <Button
        type="button"
        className="w-full"
        onClick={handleSave}
        disabled={saving || loading || !profile}
      >
        {saving ? "Saving..." : "Save Changes"}
      </Button>
    </div>
  )
}
