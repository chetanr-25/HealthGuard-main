"use client"

import { useEffect, useState } from "react"
import { DEFAULT_COUNTRY, getEmergencyInfo } from "@/lib/emergencyNumbers"

export function useEmergencyInfo() {
  const [country, setCountry] = useState(DEFAULT_COUNTRY)

  useEffect(() => {
    const updateCountry = () => {
      setCountry(localStorage.getItem("emergency-country") ?? DEFAULT_COUNTRY)
    }

    updateCountry()
    window.addEventListener("storage", updateCountry)
    window.addEventListener("emergency-country-change", updateCountry)

    return () => {
      window.removeEventListener("storage", updateCountry)
      window.removeEventListener("emergency-country-change", updateCountry)
    }
  }, [])

  return { country, ...getEmergencyInfo(country) }
}
