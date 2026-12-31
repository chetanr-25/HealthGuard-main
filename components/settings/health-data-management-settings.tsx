"use client"

import { useState } from "react"
import { Download, Loader2, Trash2, Upload } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { DeleteAccountDialog } from "@/components/settings/delete-account-dialog"

function ComingSoonBadge() {
  return (
    <Badge variant="secondary" className="text-[11px] font-medium">
      Coming soon
    </Badge>
  )
}

function getExportFilename(contentDisposition: string | null): string {
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="([^"]+)"/i)
    if (match?.[1]) return match[1]
  }
  const datePart = new Date().toISOString().slice(0, 10)
  return `healthguard-data-export-${datePart}.json`
}

export function HealthDataManagementSettings() {
  const [isExporting, setIsExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [exportSuccess, setExportSuccess] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)

  const connectedApps = [
    { name: "Google Fit" },
    { name: "Apple Health" },
    { name: "Fitbit" },
  ]

  const handleExport = async () => {
    setIsExporting(true)
    setExportError(null)
    setExportSuccess(false)

    try {
      const response = await fetch("/api/account/export", {
        method: "GET",
      })

      if (!response.ok) {
        let message = "Failed to export your data. Please try again."
        try {
          const data = (await response.json()) as { error?: string }
          if (data?.error) message = data.error
        } catch {
          // Keep generic fallback message if response body is not JSON.
        }
        setExportError(message)
        return
      }

      const blob = await response.blob()
      const filename = getExportFilename(response.headers.get("Content-Disposition"))
      const objectUrl = URL.createObjectURL(blob)

      const link = document.createElement("a")
      link.href = objectUrl
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(objectUrl)

      setExportSuccess(true)
    } catch {
      setExportError("Network error while exporting your data. Please try again.")
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div className="space-y-8">
      {/* Data Overview */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>Data Overview</CardTitle>
          <ComingSoonBadge />
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Live record counts for your vital signs, appointments, medications, and health records
            will appear here in a future update.
          </p>
        </CardContent>
      </Card>

      {/* Data Export */}
      <Card>
        <CardHeader>
          <CardTitle>Data Export</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <h3 className="font-medium mb-1">Export All Data</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Download a JSON copy of your profile, vital signs, medications, medication logs,
              smart suggestions, appointments, emergency contacts, and health records.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium mb-2">Format</label>
                <Select value="json" disabled={false}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="json">JSON</SelectItem>
                    <SelectItem value="csv" disabled>
                      CSV (Coming soon)
                    </SelectItem>
                    <SelectItem value="pdf" disabled>
                      PDF (Coming soon)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-muted-foreground">
                    Date Range
                  </label>
                  <ComingSoonBadge />
                </div>
                <div className="flex gap-2">
                  <input
                    type="date"
                    disabled
                    aria-label="Export start date"
                    className="flex-1 px-3 py-2 border border-border rounded-lg bg-muted/50 text-muted-foreground cursor-not-allowed"
                  />
                  <input
                    type="date"
                    disabled
                    aria-label="Export end date"
                    className="flex-1 px-3 py-2 border border-border rounded-lg bg-muted/50 text-muted-foreground cursor-not-allowed"
                  />
                </div>
              </div>

              {exportError && (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  {exportError}
                </div>
              )}

              {exportSuccess && (
                <div
                  role="status"
                  className="rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success"
                >
                  Your data export download has started.
                </div>
              )}

              <Button
                type="button"
                className="w-full gap-2"
                onClick={handleExport}
                disabled={isExporting}
              >
                {isExporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {isExporting ? "Generating Export..." : "Generate Export"}
              </Button>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">Scheduled exports</span>
                <ComingSoonBadge />
              </div>
              <input type="checkbox" disabled className="w-4 h-4 cursor-not-allowed" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Data Import */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>Data Import</CardTitle>
          <ComingSoonBadge />
        </CardHeader>
        <CardContent className="space-y-3">
          <Button variant="outline" className="w-full gap-2 bg-transparent" disabled>
            <Upload className="h-4 w-4" />
            Import Health Records
          </Button>
          <Button variant="outline" className="w-full bg-transparent" disabled>
            Import from Wearable Device
          </Button>
          <Button variant="outline" className="w-full bg-transparent" disabled>
            Import from Other Health Apps
          </Button>
        </CardContent>
      </Card>

      {/* Cloud Backup */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>Cloud Backup</CardTitle>
          <ComingSoonBadge />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-medium text-muted-foreground">Cloud Backup</span>
            <input type="checkbox" checked={false} readOnly disabled className="w-4 h-4 cursor-not-allowed" />
          </div>

          <Button variant="outline" className="w-full bg-transparent" disabled>
            Backup Now
          </Button>
          <Button variant="outline" className="w-full text-primary bg-transparent" disabled>
            Upgrade Storage
          </Button>

          <div className="border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Auto-sync</span>
              <input type="checkbox" checked={false} readOnly disabled className="w-4 h-4 cursor-not-allowed" />
            </div>
            <div className="mt-3">
              <label className="block text-sm font-medium text-muted-foreground mb-2">
                Sync Frequency
              </label>
              <Select value="real-time" disabled>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="real-time">Real-time</SelectItem>
                  <SelectItem value="hourly">Hourly</SelectItem>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="manual">Manual</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Connected Apps */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>Connected Apps & Services</CardTitle>
          <ComingSoonBadge />
        </CardHeader>
        <CardContent className="space-y-3">
          {connectedApps.map((app) => (
            <div
              key={app.name}
              className="flex items-center justify-between p-3 border border-border rounded-lg"
            >
              <div>
                <p className="font-medium text-sm text-muted-foreground">{app.name}</p>
                <p className="text-xs text-muted-foreground">Not connected</p>
              </div>
              <Button variant="outline" size="sm" disabled>
                Connect
              </Button>
            </div>
          ))}
          <Button variant="outline" className="w-full mt-4 bg-transparent" disabled>
            Connect New App
          </Button>
        </CardContent>
      </Card>

      {/* Data Deletion */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>Data Deletion</CardTitle>
          <ComingSoonBadge />
        </CardHeader>
        <CardContent>
          <Accordion type="single" collapsible className="w-full">
            {["Vitals Data", "Appointment History", "Medication Logs", "AI Analysis History"].map(
              (item) => (
                <AccordionItem key={item} value={item.toLowerCase()}>
                  <AccordionTrigger>{`Delete ${item}`}</AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-3">
                      <p className="text-sm text-muted-foreground">
                        Deleting individual data categories is coming soon. You can delete your
                        entire account below.
                      </p>
                      <Button variant="destructive" className="w-full" disabled>
                        {`Delete ${item}`}
                      </Button>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              )
            )}
          </Accordion>
        </CardContent>
      </Card>

      {/* Account Deletion */}
      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="text-destructive">Delete Account</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Permanently delete your HealthGuard account and all stored health data. This action
            cannot be undone.
          </p>
          <Button
            type="button"
            variant="destructive"
            className="w-full gap-2"
            onClick={() => setDeleteDialogOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            Delete Account
          </Button>
        </CardContent>
      </Card>

      <DeleteAccountDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen} />
    </div>
  )
}
