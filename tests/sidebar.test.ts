import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { Sidebar } from "@/components/layout/sidebar"

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
}))

describe("sidebar navigation", () => {
  it("labels collapsed links and identifies the current page", () => {
    const html = renderToStaticMarkup(createElement(Sidebar, { open: false, onToggle: () => {} }))
    expect(html).toContain('aria-label="Dashboard"')
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('href="/dashboard"')
  })

  it("provides a mobile menu alongside quick navigation", () => {
    const html = renderToStaticMarkup(createElement(Sidebar, { open: true, onToggle: () => {} }))
    expect(html).toContain('aria-label="Quick navigation"')
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).toContain(">More<")
  })
})
