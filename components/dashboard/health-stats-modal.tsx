"use client"

import { useEffect, useMemo, useState } from "react"
import { X, Download, TrendingUp, AlertCircle, RefreshCw } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { LineChart, Line, CartesianGrid, Tooltip, ResponsiveContainer, XAxis, YAxis } from "recharts"
import type { Inserts } from "@/lib/supabase"
import { getVitalStatus, validateReading, type VitalStatus } from "@/lib/vitalSigns"
import {
  buildChartData,
  buildVitalSignsCsv,
  DASHBOARD_STAT_CONFIG,
  filterAndSortVitalSigns,
  formatDashboardStatValue,
  getLatestDashboardReading,
  type DashboardStatType,
  type SortOrder,
  type TimeframeFilter,
  type VitalSignRecord,
} from "@/lib/healthStats"

interface HealthStatsModalProps {
  isOpen: boolean
  onClose: () => void
  statType: DashboardStatType | null
  vitalSigns: VitalSignRecord[]
  loading?: boolean
  error?: string | null
  onAddVitalSign?: (vitalSign: Omit<Inserts<"vital_signs">, "user_id">) => Promise<unknown>
  onRetry?: () => void
}

const STATUS_GUIDANCE: Record<VitalStatus, string> = {
  normal: "Reading saved.",
  low: "This reading is low. Tell your doctor or midwife about it.",
  high: "This reading is high. Tell your doctor or midwife about it.",
  critical: "This reading is critical. Contact your maternity unit or emergency services now.",
}

const TIMEFRAME_OPTIONS: { value: TimeframeFilter; label: string }[] = [
  { value: "7d", label: "7 Days" },
  { value: "30d", label: "30 Days" },
  { value: "all", label: "All Time" },
]

export function HealthStatsModal({
  isOpen,
  onClose,
  statType,
  vitalSigns,
  loading = false,
  error = null,
  onAddVitalSign,
  onRetry,
}: HealthStatsModalProps) {
  const [timeframe, setTimeframe] = useState<TimeframeFilter>("30d")
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc")
  const [logValue, setLogValue] = useState("")
  const [logDiastolic, setLogDiastolic] = useState("")
  const [isLogging, setIsLogging] = useState(false)
  const [logError, setLogError] = useState<string | null>(null)
  const [logNotice, setLogNotice] = useState<{ message: string; status: VitalStatus } | null>(null)

  useEffect(() => {
    setLogValue("")
    setLogDiastolic("")
    setLogError(null)
    setLogNotice(null)
  }, [isOpen, statType])

  const config = statType ? DASHBOARD_STAT_CONFIG[statType] : null
  const isBloodPressure = statType === "blood-pressure"

  const filteredReadings = useMemo(() => {
    if (!statType) return []
    return filterAndSortVitalSigns(vitalSigns, statType, {
      timeframe,
      order: sortOrder,
    })
  }, [vitalSigns, statType, timeframe, sortOrder])

  const chartData = useMemo(() => buildChartData(filteredReadings, "month-day"), [filteredReadings])

  const latestReading = useMemo(() => {
    if (!statType) return undefined
    return getLatestDashboardReading(vitalSigns, statType)
  }, [vitalSigns, statType])

  const currentDisplay = latestReading && statType
    ? formatDashboardStatValue(statType, latestReading)
    : "N/A"

  const handleLogData = async () => {
    if (!statType || !config || !onAddVitalSign) return

    const value = parseFloat(logValue)
    const diastolic = isBloodPressure ? parseFloat(logDiastolic) : undefined

    const validationError = validateReading(config.vitalType, value, diastolic)
    setLogError(validationError)
    setLogNotice(null)
    if (validationError) return

    const status = getVitalStatus(config.vitalType, value, diastolic)
    try {
      setIsLogging(true)
      await onAddVitalSign({
        type: config.vitalType,
        value,
        diastolic: isBloodPressure ? diastolic : null,
        unit: config.unit,
        timestamp: new Date().toISOString(),
        status,
      })
      setLogValue("")
      setLogDiastolic("")
      setLogNotice({ message: STATUS_GUIDANCE[status], status })
    } catch {
      setLogError(
        `Could not save reading. Please try again.${
          status === "normal" ? "" : ` ${STATUS_GUIDANCE[status]}`
        }`
      )
    } finally {
      setIsLogging(false)
    }
  }

  const handleExport = () => {
    if (!statType || !config || filteredReadings.length === 0) return
    const csv = buildVitalSignsCsv(filteredReadings, statType)
    if (!csv) return

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${config.title.toLowerCase().replace(/\s+/g, "-")}-history-${timeframe}.csv`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  if (!isOpen || !statType || !config) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <Card className="w-full max-w-2xl max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-200">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4 border-b">
          <CardTitle>{config.title} - History</CardTitle>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </CardHeader>

        <CardContent className="space-y-6 pt-6">
          {/* Current Stats */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-primary/5 rounded-lg border border-primary/20">
              <p className="text-sm text-muted-foreground mb-1">Latest Reading</p>
              <p className="text-2xl font-bold text-foreground">
                {loading ? "..." : currentDisplay}{" "}
                <span className="text-sm text-muted-foreground">{config.unit}</span>
              </p>
            </div>
            <div className="p-4 bg-success/5 rounded-lg border border-success/20">
              <p className="text-sm text-muted-foreground mb-1">Reference Range</p>
              <p className="text-lg font-semibold text-success">{config.normalRange}</p>
            </div>
          </div>

          {/* Trend Chart & Filters */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="font-semibold flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Saved Readings Trend
              </h3>
              <div className="flex items-center gap-2">
                <div className="flex rounded-md border border-border overflow-hidden">
                  {TIMEFRAME_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setTimeframe(option.value)}
                      className={`px-2.5 py-1 text-xs font-medium transition-colors ${
                        timeframe === option.value
                          ? "bg-primary text-primary-foreground"
                          : "bg-background text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))}
                  className="h-7 px-2.5 text-xs"
                >
                  {sortOrder === "asc" ? "Oldest first" : "Newest first"}
                </Button>
              </div>
            </div>

            {loading ? (
              <div className="h-64 bg-muted/30 rounded-lg p-4 flex items-center justify-center text-sm text-muted-foreground">
                Loading saved readings...
              </div>
            ) : error && chartData.length === 0 ? (
              <div className="h-64 bg-destructive/5 border border-destructive/30 rounded-lg p-4 flex flex-col items-center justify-center gap-3 text-center">
                <div className="flex items-center gap-2 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4" />
                  <span>Could not load readings: {error}</span>
                </div>
                {onRetry && (
                  <Button variant="outline" size="sm" onClick={onRetry} className="gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </Button>
                )}
              </div>
            ) : chartData.length === 0 ? (
              <div className="h-64 bg-muted/30 rounded-lg p-4 flex flex-col items-center justify-center text-center">
                <p className="text-sm font-medium text-foreground">No readings recorded for this period</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Log a new {config.title.toLowerCase()} reading below or switch the timeframe filter.
                </p>
              </div>
            ) : (
              <div className="h-64 bg-muted/30 rounded-lg p-4">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="value"
                      name={isBloodPressure ? "Systolic" : config.title}
                      stroke="#4FD1C5"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    {isBloodPressure && (
                      <Line
                        type="monotone"
                        dataKey="diastolic"
                        name="Diastolic"
                        stroke="#6366F1"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                        connectNulls={false}
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Log New Data Form */}
          {onAddVitalSign && (
            <div className="space-y-3 p-4 bg-accent/5 rounded-lg border border-accent/20">
              <h3 className="font-semibold">Log New Data</h3>
              <div className="flex flex-wrap gap-2">
                <input
                  type="number"
                  step="any"
                  placeholder={isBloodPressure ? "Systolic (mmHg)" : `Enter ${config.title.toLowerCase()} (${config.unit})`}
                  value={logValue}
                  onChange={(e) => setLogValue(e.target.value)}
                  className="flex-1 min-w-[140px] px-3 py-2 border border-border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
                {isBloodPressure && (
                  <input
                    type="number"
                    step="any"
                    placeholder="Diastolic (mmHg)"
                    value={logDiastolic}
                    onChange={(e) => setLogDiastolic(e.target.value)}
                    className="flex-1 min-w-[140px] px-3 py-2 border border-border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                )}
                <Button
                  type="button"
                  onClick={() => void handleLogData()}
                  disabled={!logValue || (isBloodPressure && !logDiastolic) || isLogging}
                  className="bg-primary hover:bg-primary/90 text-white"
                >
                  {isLogging ? "Saving..." : "Log"}
                </Button>
              </div>
              {logError && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {logError}
                </p>
              )}
              {logNotice && (
                <p
                  role="status"
                  className={`text-xs font-medium ${
                    logNotice.status === "normal" ? "text-success" : "text-destructive"
                  }`}
                >
                  {logNotice.message}
                </p>
              )}
            </div>
          )}

          {/* Export Button */}
          <Button
            type="button"
            onClick={handleExport}
            disabled={loading || filteredReadings.length === 0}
            variant="outline"
            className="w-full gap-2 bg-transparent"
          >
            <Download className="h-4 w-4" />
            Export Data as CSV
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
