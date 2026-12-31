"use client"
import { Home, Activity, Zap, Calendar, Clock, Pill, BookOpen, AlertCircle, Settings, ChevronLeft, Menu } from "lucide-react"
import type { ReactElement } from "react"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import Link from "next/link"
import { usePathname } from "next/navigation"

interface SidebarProps {
  open: boolean
  onToggle: (open: boolean) => void
}

const navItems = [
  { icon: Home, label: "Dashboard", href: "/dashboard", tourId: "dashboard" },
  { icon: Activity, label: "Health Monitor", href: "/health-monitoring", tourId: "vitals" },
  { icon: Zap, label: "AI Predictor", href: "/ai-risk-predictor", tourId: "ai-insights" },
  { icon: Calendar, label: "Timeline", href: "/pregnancy-timeline" },
  { icon: Clock, label: "Appointments", href: "/appointments", tourId: "appointments" },
  { icon: Pill, label: "Medications", href: "/medications", tourId: "medications" },
  { icon: BookOpen, label: "Education", href: "/education" },
  { icon: AlertCircle, label: "Emergency", href: "/emergency" },
  { icon: Settings, label: "Settings", href: "/settings" },
]

export function MobileNavigation({ children }: { children: ReactElement }) {
  const pathname = usePathname()

  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Navigation</DialogTitle>
          <DialogDescription>Choose a page in HealthGuard.</DialogDescription>
        </DialogHeader>
        <nav aria-label="Mobile navigation">
          <ul className="space-y-1">
            {navItems.map((item) => (
              <li key={item.label}>
                <DialogClose asChild>
                  <Link
                    href={item.href}
                    aria-current={pathname === item.href ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 focus-visible:outline-2 focus-visible:outline-primary",
                      pathname === item.href ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                    )}
                  >
                    <item.icon aria-hidden="true" className="h-5 w-5 shrink-0" />
                    {item.label}
                  </Link>
                </DialogClose>
              </li>
            ))}
          </ul>
        </nav>
      </DialogContent>
    </Dialog>
  )
}

export function Sidebar({ open, onToggle }: SidebarProps) {
  const pathname = usePathname()

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden md:flex shrink-0 flex-col w-64 bg-card border-r border-border transition-all duration-300",
          !open && "md:w-20",
        )}
      >
        {/* Logo */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-border">
          {open && (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-primary-dark flex items-center justify-center">
                <span className="text-white font-bold text-sm">HG</span>
              </div>
              <span className="font-bold text-foreground">HealthGuard</span>
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onToggle(!open)}
            className="h-8 w-8"
            aria-label="Toggle sidebar"
          >
            <ChevronLeft className={cn("h-4 w-4 transition-transform", !open && "rotate-180")} />
          </Button>
        </div>

        {/* Navigation Items */}
        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto py-4 px-2">
          <ul className="space-y-2">
            {navItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    aria-label={!open ? item.label : undefined}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2 rounded-lg transition-colors hover-lift focus-visible:outline-2 focus-visible:outline-primary",
                      isActive ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted",
                    )}
                    title={!open ? item.label : undefined}
                    data-tour={item.tourId}
                  >
                    <item.icon aria-hidden="true" className="h-5 w-5 flex-shrink-0" />
                    {open && <span className="text-sm font-medium">{item.label}</span>}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      </aside>

      {/* Mobile Bottom Navigation */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-card border-t border-border mobile-safe-area-bottom">
        <nav aria-label="Quick navigation" className="flex justify-around">
          {navItems.slice(0, 4).map((item) => {
            const isActive = pathname === item.href
            return (
              <Link
                key={item.label}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "mobile-nav-item touch-target flex flex-col items-center justify-center w-full py-2 text-xs transition-colors hover-lift",
                  isActive ? "text-primary" : "text-muted-foreground",
                )}
                title={item.label}
                data-tour={item.tourId}
              >
                <item.icon aria-hidden="true" className="h-5 w-5 mb-1" />
                <span className="text-xs">{item.label}</span>
              </Link>
            )
          })}
          <MobileNavigation>
            <button type="button" className="mobile-nav-item touch-target flex w-full flex-col items-center justify-center py-2 text-xs text-muted-foreground">
              <Menu aria-hidden="true" className="mb-1 h-5 w-5" />
              More
            </button>
          </MobileNavigation>
        </nav>
      </div>
    </>
  )
}
