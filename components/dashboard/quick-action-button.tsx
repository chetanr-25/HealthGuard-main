"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Plus, X, Heart, MessageSquare, Phone } from "lucide-react"
import { LoggingModal, type QuickLogType } from "./logging-modal"

export function QuickActionButton() {
  const [expanded, setExpanded] = useState(false)
  const [selectedAction, setSelectedAction] = useState<QuickLogType | null>(null)
  const router = useRouter()

  // Baby kicks are left out until the database has a table for them.
  const actions = [
    { icon: Heart, label: "Log Vitals", color: "bg-error", onClick: () => setSelectedAction("vitals") },
    { icon: MessageSquare, label: "Add Note", color: "bg-accent", onClick: () => setSelectedAction("note") },
    { icon: Phone, label: "Emergency", color: "bg-secondary", onClick: () => router.push("/emergency") },
  ]

  return (
    <>
      <div className="fixed bottom-8 right-8 z-30 md:bottom-12 md:right-12">
        {/* Expanded Actions */}
        {expanded && (
          <div className="absolute bottom-20 right-0 space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-200">
            {actions.map((action) => (
              <button
                key={action.label}
                onClick={() => {
                  setExpanded(false)
                  action.onClick()
                }}
                className={`${action.color} text-white rounded-full p-4 shadow-lg hover:shadow-xl transition-all hover:scale-110 flex items-center gap-3 whitespace-nowrap`}
                title={action.label}
                aria-label={action.label}
              >
                <action.icon className="h-5 w-5" />
                <span className="text-sm font-medium hidden sm:inline">{action.label}</span>
              </button>
            ))}
          </div>
        )}

        {/* Main Button */}
        <button
          onClick={() => setExpanded(!expanded)}
          className={`${
            expanded ? "bg-muted-foreground" : "bg-primary"
          } text-white rounded-full p-4 shadow-lg hover:shadow-xl transition-all hover:scale-110 flex items-center justify-center animate-in fade-in duration-300`}
          aria-label="Quick actions"
        >
          {expanded ? <X className="h-6 w-6" /> : <Plus className="h-6 w-6" />}
        </button>
      </div>

      {selectedAction && <LoggingModal actionType={selectedAction} onClose={() => setSelectedAction(null)} />}
    </>
  )
}
