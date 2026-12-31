"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { matchesEducationSearch } from "./education-search"

function filterNestedLists(root: HTMLElement, searchQuery: string) {
  const containers = root.querySelectorAll<HTMLElement>(".grid, [class*='space-y-']")

  containers.forEach((container) => {
    const items = Array.from(container.children).filter(
      (item): item is HTMLElement => item instanceof HTMLElement,
    )

    if (items.length < 2 || items.some((item) => !item.textContent?.trim())) {
      return
    }

    items.forEach((item) => {
      item.hidden = !matchesEducationSearch(searchQuery, item.textContent ?? "")
    })
  })
}

function filterSections(root: HTMLElement, searchQuery: string): boolean {
  let hasVisibleSection = false

  Array.from(root.children).forEach((section) => {
    if (!(section instanceof HTMLElement)) {
      return
    }

    const matches = matchesEducationSearch(searchQuery, section.textContent ?? "")
    section.hidden = !matches

    if (matches) {
      hasVisibleSection = true
      filterNestedLists(section, searchQuery)
    }
  })

  return hasVisibleSection
}

export function SearchableEducationContent({
  searchQuery,
  children,
}: {
  searchQuery: string
  children: ReactNode
}) {
  const contentRef = useRef<HTMLDivElement>(null)
  const [hasResults, setHasResults] = useState(true)

  useEffect(() => {
    const content = contentRef.current
    const root = content?.firstElementChild

    if (!content || !(root instanceof HTMLElement)) {
      return
    }

    const applySearch = () => {
      setHasResults(filterSections(root, searchQuery))
    }

    applySearch()

    const observer = new MutationObserver(applySearch)
    observer.observe(content, { childList: true, subtree: true })

    return () => observer.disconnect()
  }, [searchQuery])

  return (
    <>
      <div ref={contentRef} className={hasResults ? undefined : "hidden"}>
        {children}
      </div>
      {!hasResults && (
        <Card role="status">
          <CardContent className="py-10 text-center">
            <h3 className="text-lg font-semibold">No results found</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Try a different search term or clear the search to see everything in this tab.
            </p>
          </CardContent>
        </Card>
      )}
    </>
  )
}
