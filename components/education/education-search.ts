function collectSearchText(value: unknown, parts: string[]): void {
  if (typeof value === "string" || typeof value === "number") {
    parts.push(String(value))
    return
  }

  if (Array.isArray(value)) {
    value.forEach((item) => collectSearchText(item, parts))
    return
  }

  if (value && typeof value === "object") {
    Object.values(value).forEach((item) => collectSearchText(item, parts))
  }
}

export function matchesEducationSearch(query: string, value: unknown): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)

  if (terms.length === 0) {
    return true
  }

  const parts: string[] = []
  collectSearchText(value, parts)
  const searchableText = parts.join(" ").toLowerCase()

  return terms.every((term) => searchableText.includes(term))
}
