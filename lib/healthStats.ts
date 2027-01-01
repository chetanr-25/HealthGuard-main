import type { Tables } from '@/lib/supabase'
import type { VitalType } from '@/lib/vitalSigns'

export type VitalSignRecord = Tables<'vital_signs'>
export type DashboardStatType = 'heart-rate' | 'blood-pressure' | 'weight'
export type TimeframeFilter = '7d' | '30d' | 'all'
export type SortOrder = 'asc' | 'desc'

export interface StatConfig {
  title: string
  unit: string
  normalRange: string
  vitalType: VitalType
}

export const DASHBOARD_STAT_CONFIG: Record<DashboardStatType, StatConfig> = {
  'heart-rate': {
    title: 'Heart Rate',
    unit: 'bpm',
    normalRange: '50-99 bpm',
    vitalType: 'heart_rate',
  },
  'blood-pressure': {
    title: 'Blood Pressure',
    unit: 'mmHg',
    normalRange: '90/60 - 139/89',
    vitalType: 'blood_pressure',
  },
  weight: {
    title: 'Weight',
    unit: 'kg',
    normalRange: 'Track trend',
    vitalType: 'weight',
  },
}

export interface HealthChartPoint {
  id: string
  date: string
  timestamp: string
  value: number
  diastolic: number | null
  unit: string
  status: string
}

export interface FilterVitalSignsOptions {
  timeframe?: TimeframeFilter
  order?: SortOrder
  now?: Date
}

const MS_PER_DAY = 24 * 60 * 60 * 1000

/**
 * Filters vital signs by dashboard stat type and timeframe, then sorts deterministically by timestamp.
 * Both the trend chart and CSV export consume this exact output so they always stay in sync.
 */
export function filterAndSortVitalSigns(
  vitalSigns: VitalSignRecord[],
  statType: DashboardStatType,
  options: FilterVitalSignsOptions = {}
): VitalSignRecord[] {
  const { timeframe = '30d', order = 'asc', now = new Date() } = options
  const targetType = DASHBOARD_STAT_CONFIG[statType].vitalType

  const cutoffMs =
    timeframe === 'all'
      ? Number.NEGATIVE_INFINITY
      : now.getTime() - (timeframe === '7d' ? 7 : 30) * MS_PER_DAY

  const filtered = vitalSigns.filter((reading) => {
    if (reading.type !== targetType) return false
    const parsedTime = Date.parse(reading.timestamp)
    if (Number.isNaN(parsedTime)) return false
    return parsedTime >= cutoffMs
  })

  return filtered.sort((a, b) => {
    const diff = Date.parse(a.timestamp) - Date.parse(b.timestamp)
    if (diff !== 0) {
      return order === 'asc' ? diff : -diff
    }
    return order === 'asc' ? a.id.localeCompare(b.id) : b.id.localeCompare(a.id)
  })
}

/**
 * Returns the most recent valid reading for a dashboard stat type.
 */
export function getLatestDashboardReading(
  vitalSigns: VitalSignRecord[],
  statType: DashboardStatType
): VitalSignRecord | undefined {
  const ordered = filterAndSortVitalSigns(vitalSigns, statType, {
    timeframe: 'all',
    order: 'desc',
  })
  return ordered[0]
}

export function formatBloodPressureValue(
  value: number,
  diastolic: number | null | undefined
): string {
  return `${value}/${diastolic ?? '—'}`
}

export function formatDashboardStatValue(
  statType: DashboardStatType,
  reading: Pick<VitalSignRecord, 'value' | 'diastolic'>
): string {
  if (statType === 'blood-pressure') {
    return formatBloodPressureValue(reading.value, reading.diastolic)
  }
  return String(reading.value)
}

/**
 * Formats an ISO timestamp in UTC so chart labels and CSV exports are deterministic across timezones.
 */
export function formatShortDate(
  timestamp: string,
  format: 'month-day' | 'weekday' = 'month-day'
): string {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return ''
  if (format === 'weekday') {
    return date.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

/**
 * Maps filtered/ordered vital sign readings into Recharts-ready points.
 */
export function buildChartData(
  readings: VitalSignRecord[],
  dateFormat: 'month-day' | 'weekday' = 'month-day'
): HealthChartPoint[] {
  return readings.map((reading) => ({
    id: reading.id,
    date: formatShortDate(reading.timestamp, dateFormat),
    timestamp: reading.timestamp,
    value: reading.value,
    diastolic: reading.diastolic ?? null,
    unit: reading.unit,
    status: reading.status,
  }))
}

export function escapeCsvCell(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return ''
  let str = String(raw)
  // Neutralize spreadsheet formula injection for string values
  if (typeof raw === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Builds a CSV string from the exact filtered & ordered readings shown in the chart.
 * Handles `diastolic: null` cleanly as an empty cell.
 */
export function buildVitalSignsCsv(
  readings: VitalSignRecord[],
  statType: DashboardStatType
): string {
  if (readings.length === 0) return ''

  const headers =
    statType === 'blood-pressure'
      ? ['Date', 'Timestamp', 'Systolic', 'Diastolic', 'Unit', 'Status']
      : ['Date', 'Timestamp', 'Value', 'Unit', 'Status']

  const rows = readings.map((reading) => {
    const dateLabel = formatShortDate(reading.timestamp, 'month-day')
    const baseCells =
      statType === 'blood-pressure'
        ? [
            dateLabel,
            reading.timestamp,
            reading.value,
            reading.diastolic ?? '',
            reading.unit,
            reading.status,
          ]
        : [dateLabel, reading.timestamp, reading.value, reading.unit, reading.status]

    return baseCells.map(escapeCsvCell).join(',')
  })

  return [headers.join(','), ...rows].join('\n')
}

export function getStatusDisplay(status: string): { color: string; text: string } {
  switch (status) {
    case 'normal':
      return { color: 'text-success', text: 'Normal' }
    case 'elevated':
      return { color: 'text-warning', text: 'Elevated' }
    case 'high':
      return { color: 'text-error', text: 'High' }
    case 'low':
      return { color: 'text-warning', text: 'Low' }
    case 'critical':
      return { color: 'text-error', text: 'Critical' }
    default:
      return { color: 'text-muted-foreground', text: 'Unknown' }
  }
}
