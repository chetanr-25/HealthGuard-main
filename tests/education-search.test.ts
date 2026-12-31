import { describe, expect, it } from "vitest"
import { matchesEducationSearch } from "../components/education/education-search"

describe("matchesEducationSearch", () => {
  it("matches everything when the search is empty", () => {
    expect(matchesEducationSearch("", "Nutrition basics")).toBe(true)
    expect(matchesEducationSearch("   ", "Nutrition basics")).toBe(true)
  })

  it("matches text without caring about case", () => {
    expect(matchesEducationSearch("IRON", "Iron rich foods")).toBe(true)
  })

  it("requires every search term to be present", () => {
    expect(matchesEducationSearch("baby sleep", "Safe sleep for your baby")).toBe(true)
    expect(matchesEducationSearch("baby feeding", "Safe sleep for your baby")).toBe(false)
  })

  it("searches nested values", () => {
    const content = {
      title: "First trimester",
      developments: ["Heart begins to beat", "Brain and spinal cord form"],
    }

    expect(matchesEducationSearch("heart", content)).toBe(true)
    expect(matchesEducationSearch("vaccination", content)).toBe(false)
  })
})
