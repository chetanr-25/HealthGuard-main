"use client"

import { useState, useMemo } from "react"
import { Droplet, Weight, Heart, AlertCircle, RefreshCw } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { LineChart, Line, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { HealthStatsModal } from "./health-stats-modal"
import { useVitalSigns } from "@/lib/hooks/useVitalSigns"
import {
  buildChartData,
  filterAndSortVitalSigns,
  formatDashboardStatValue,
  getLatestDashboardReading,
  getStatusDisplay,
  type DashboardStatType,
} from "@/lib/healthStats"

export function HealthStatsGrid() {
  const [selectedStat, setSelectedStat] = useState<DashboardStatType | null>(null)

  const { vitalSigns, loading, error, addVitalSign, refetch } = useVitalSigns()

  const latestHeartRate = useMemo(
    () => getLatestDashboardReading(vitalSigns, "heart-rate"),
    [vitalSigns]
  )
  const latestBloodPressure = useMemo(
    () => getLatestDashboardReading(vitalSigns, "blood-pressure"),
    [vitalSigns]
  )
  const latestWeight = useMemo(
    () => getLatestDashboardReading(vitalSigns, "weight"),
    [vitalSigns]
  )

  const heartRateData = useMemo(() => {
    const recent = filterAndSortVitalSigns(vitalSigns, "heart-rate", {
      timeframe: "7d",
      order: "asc",
    }).slice(-7)
    return buildChartData(recent, "weekday").map((point) => ({
      time: point.date,
      value: point.value,
    }))
  }, [vitalSigns])

  const heartRateStatus = loading
    ? { color: "text-muted-foreground", text: "Loading..." }
    : latestHeartRate
      ? getStatusDisplay(latestHeartRate.status)
      : { color: "text-muted-foreground", text: "No readings yet" }

  const bloodPressureStatus = loading
    ? { color: "text-muted-foreground", text: "Loading..." }
    : latestBloodPressure
      ? getStatusDisplay(latestBloodPressure.status)
      : { color: "text-muted-foreground", text: "No readings yet" }

  const weightStatus = loading
    ? { color: "text-muted-foreground", text: "Loading..." }
    : latestWeight
      ? getStatusDisplay(latestWeight.status)
      : { color: "text-muted-foreground", text: "No readings yet" }

  return (
    <>
      {error && !loading && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-4 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Could not load vital signs: {error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refetch()} className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      )}

      {!loading && !error && vitalSigns.length === 0 && (
        <div className="mb-4 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          No vital signs recorded yet. Click any card below to log your first reading.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
        {/* Heart Rate Card */}
        <Card
          onClick={() => setSelectedStat("heart-rate")}
          className="hover:shadow-lg transition-all cursor-pointer hover:border-primary/50 hover:scale-105 duration-200"
        >
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">Heart Rate</CardTitle>
              <Heart className="h-4 w-4 text-error" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <div className="text-2xl font-bold text-foreground">
                  {loading
                    ? "..."
                    : latestHeartRate
                      ? formatDashboardStatValue("heart-rate", latestHeartRate)
                      : "N/A"}
                </div>
                <p className="text-xs text-muted-foreground">bpm</p>
              </div>
              {heartRateData.length > 0 && (
                <div className="h-12">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={heartRateData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <Tooltip />
                      <Line type="monotone" dataKey="value" stroke="#4FD1C5" dot={false} strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className={`text-xs font-medium ${heartRateStatus.color}`}>
                  {heartRateStatus.text}
                </span>
                <span className="text-xs text-muted-foreground">Click to view details</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Blood Pressure Card */}
        <Card
          onClick={() => setSelectedStat("blood-pressure")}
          className="hover:shadow-lg transition-all cursor-pointer hover:border-primary/50 hover:scale-105 duration-200"
        >
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">Blood Pressure</CardTitle>
              <Droplet className="h-4 w-4 text-secondary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <div className="text-2xl font-bold text-foreground">
                  {loading
                    ? "..."
                    : latestBloodPressure
                      ? formatDashboardStatValue("blood-pressure", latestBloodPressure)
                      : "N/A"}
                </div>
                <p className="text-xs text-muted-foreground">mmHg</p>
              </div>
              <div className="flex items-center justify-between">
                <span className={`text-xs font-medium ${bloodPressureStatus.color}`}>
                  {bloodPressureStatus.text}
                </span>
                <span className="text-xs text-muted-foreground">Click to view details</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Weight Card */}
        <Card
          onClick={() => setSelectedStat("weight")}
          className="hover:shadow-lg transition-all cursor-pointer hover:border-primary/50 hover:scale-105 duration-200"
        >
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">Weight</CardTitle>
              <Weight className="h-4 w-4 text-accent" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <div className="text-2xl font-bold text-foreground">
                  {loading
                    ? "..."
                    : latestWeight
                      ? formatDashboardStatValue("weight", latestWeight)
                      : "N/A"}
                </div>
                <p className="text-xs text-muted-foreground">kg</p>
              </div>
              <div className="flex items-center justify-between">
                <span className={`text-xs font-medium ${weightStatus.color}`}>
                  {weightStatus.text}
                </span>
                <span className="text-xs text-muted-foreground">Click to view details</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <HealthStatsModal
        isOpen={selectedStat !== null}
        onClose={() => setSelectedStat(null)}
        statType={selectedStat}
        vitalSigns={vitalSigns}
        loading={loading}
        error={error}
        onAddVitalSign={addVitalSign}
        onRetry={refetch}
      />
    </>
  )
}
