import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { AppointmentCard } from "@/components/appointments/appointment-card"
import { type Appointment, getDirectionsUrl } from "@/lib/appointments"
import { useAppointments } from "@/lib/hooks/useAppointments"

const db = vi.hoisted(() => ({ from: vi.fn(), update: vi.fn(), eq: vi.fn(), select: vi.fn(), single: vi.fn() }))

vi.mock("@/lib/hooks/useUser", () => ({
  useUser: () => ({ user: { id: "user-1" }, loading: false, error: null, refetch: () => {} }),
}))
vi.mock("@/lib/hooks/useSupabase", () => ({ useSupabase: () => db }))

const appointment: Appointment = {
  id: "apt-1",
  user_id: "user-1",
  doctor_name: "Dr. Test",
  date: "2999-12-27",
  time: "14:30:00",
  location: "City Clinic, 5th & Main",
  type: "prenatal",
  status: "scheduled",
  notes: null,
  created_at: "",
  updated_at: "",
}

function getHook() {
  let hook!: ReturnType<typeof useAppointments>
  renderToStaticMarkup(
    createElement(() => {
      hook = useAppointments()
      return null
    }),
  )
  return hook
}

const renderCard = (values: Partial<Appointment> = {}) =>
  renderToStaticMarkup(
    createElement(AppointmentCard, {
      appointment: { ...appointment, ...values },
      updateAppointment: vi.fn(),
      cancelAppointment: vi.fn(),
    }),
  )

beforeEach(() => {
  vi.clearAllMocks()
  for (const step of [db.from, db.update, db.eq, db.select]) step.mockReturnValue(db)
  db.single.mockResolvedValue({ data: appointment, error: null })
})

describe("saving appointment changes", () => {
  it("cancels only the chosen appointment", async () => {
    await getHook().cancelAppointment("apt-1")
    expect(db.from).toHaveBeenCalledWith("appointments")
    expect(db.update).toHaveBeenCalledWith({ status: "cancelled" })
    expect(db.eq).toHaveBeenCalledWith("id", "apt-1")
  })

  it("saves the new values and returns the saved row", async () => {
    const values = { date: "2999-12-28", time: "09:00" }
    await expect(getHook().updateAppointment("apt-1", values)).resolves.toEqual(appointment)
    expect(db.update).toHaveBeenCalledWith(values)
  })

  it("passes a failed save on to the dialog", async () => {
    const error = new Error("offline")
    db.single.mockResolvedValue({ data: null, error })
    await expect(getHook().cancelAppointment("apt-1")).rejects.toBe(error)
    await expect(getHook().updateAppointment("apt-1", { notes: "x" })).rejects.toBe(error)
  })
})

describe("appointment card buttons", () => {
  it("offers Reschedule and Cancel for an upcoming appointment", () => {
    const html = renderCard()
    expect(html).toContain("Reschedule")
    expect(html).toContain("Cancel")
    expect(html).not.toContain("Add Notes")
  })

  it.each([
    ["past", { date: "2020-01-01" }],
    ["cancelled", { status: "cancelled" as const }],
  ])("offers only notes for a %s appointment", (_name, values) => {
    const html = renderCard(values)
    expect(html).toContain("Add Notes")
    expect(html).not.toContain("Reschedule")
    expect(renderCard({ ...values, notes: "Bring reports" })).toContain("Edit Notes")
  })

  it("links Directions to a map search for the saved location", () => {
    const url = new URL(getDirectionsUrl(appointment.location))
    expect(url.origin + url.pathname).toBe("https://www.google.com/maps/search/")
    expect(url.searchParams.get("query")).toBe(appointment.location)
    expect(renderCard()).toContain(`href="${url.href.replaceAll("&", "&amp;")}"`)
  })
})
