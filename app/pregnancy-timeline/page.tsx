"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { TopNavigation } from "@/components/layout/top-navigation"
import { Sidebar } from "@/components/layout/sidebar"
import { ProgressIndicator } from "@/components/pregnancy-timeline/progress-indicator"
import { TrimesterTabs } from "@/components/pregnancy-timeline/trimester-tabs"
import { TimelineView } from "@/components/pregnancy-timeline/timeline-view"
import { FloatingActionButton } from "@/components/pregnancy-timeline/floating-action-button"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useUserProfile } from "@/lib/hooks/useUserProfile"

export default function PregnancyTimelinePage() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const { profile, loading, getCurrentPregnancyWeek } = useUserProfile()
  const calculatedWeek = getCurrentPregnancyWeek()
  const [browsedWeek, setBrowsedWeek] = useState<number>(calculatedWeek ?? 1)
  const [hasInitialized, setHasInitialized] = useState(false)

  useEffect(() => {
    if (!hasInitialized && calculatedWeek !== null) {
      setBrowsedWeek(Math.max(1, Math.min(40, calculatedWeek)))
      setHasInitialized(true)
    }
  }, [calculatedWeek, hasInitialized])

  return (
    <div className="flex h-screen bg-background">
      <Sidebar open={sidebarOpen} onToggle={setSidebarOpen} />
      <div className="flex-1 flex flex-col overflow-hidden">
        <TopNavigation onMenuClick={() => setSidebarOpen(!sidebarOpen)} />
        <main className="flex-1 overflow-y-auto pb-20 md:pb-0">
          <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 space-y-6">
            {!loading && !profile?.dueDate && (
              <Card className="p-4 border-primary/30 bg-primary/5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-sm text-foreground">
                  Add your due date in Settings to personalize this timeline to your current pregnancy week. You can still browse any week below.
                </p>
                <Button variant="outline" size="sm" asChild className="bg-transparent shrink-0">
                  <Link href="/settings">Set Due Date</Link>
                </Button>
              </Card>
            )}

            {/* Progress Indicator */}
            <ProgressIndicator currentWeek={browsedWeek} />

            {/* Trimester Overview Tabs */}
            <TrimesterTabs currentWeek={browsedWeek} />

            {/* Main Timeline View */}
            <TimelineView currentWeek={browsedWeek} onWeekChange={setBrowsedWeek} />
          </div>
        </main>

        {/* Floating Action Button */}
        <FloatingActionButton currentWeek={browsedWeek} />
      </div>
    </div>
  )
}
