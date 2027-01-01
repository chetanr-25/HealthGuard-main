import { describe, expect, it } from 'vitest'
import {
  buildChartData,
  buildVitalSignsCsv,
  escapeCsvCell,
  filterAndSortVitalSigns,
  formatBloodPressureValue,
  formatDashboardStatValue,
  formatShortDate,
  getLatestDashboardReading,
  getStatusDisplay,
  type VitalSignRecord,
} from './healthStats'

const NOW = new Date('2026-06-30T12:00:00.000Z')

const SYNTHETIC_READINGS: VitalSignRecord[] = [
  {
    id: 'hr-3',
    user_id: 'user-1',
    type: 'heart_rate',
    value: 78,
    diastolic: null,
    unit: 'bpm',
    timestamp: '2026-06-28T09:00:00.000Z',
    status: 'normal',
    created_at: '2026-06-28T09:00:00.000Z',
  },
  {
    id: 'hr-1',
    user_id: 'user-1',
    type: 'heart_rate',
    value: 72,
    diastolic: null,
    unit: 'bpm',
    timestamp: '2026-05-15T09:00:00.000Z', // older than 30d
    status: 'normal',
    created_at: '2026-05-15T09:00:00.000Z',
  },
  {
    id: 'hr-2',
    user_id: 'user-1',
    type: 'heart_rate',
    value: 84,
    diastolic: null,
    unit: 'bpm',
    timestamp: '2026-06-20T09:00:00.000Z',
    status: 'normal',
    created_at: '2026-06-20T09:00:00.000Z',
  },
  {
    id: 'bp-1',
    user_id: 'user-1',
    type: 'blood_pressure',
    value: 118,
    diastolic: 76,
    unit: 'mmHg',
    timestamp: '2026-06-25T08:00:00.000Z',
    status: 'normal',
    created_at: '2026-06-25T08:00:00.000Z',
  },
  {
    id: 'bp-2',
    user_id: 'user-1',
    type: 'blood_pressure',
    value: 132,
    diastolic: null, // legacy/incomplete reading without diastolic
    unit: 'mmHg',
    timestamp: '2026-06-29T08:00:00.000Z',
    status: 'normal',
    created_at: '2026-06-29T08:00:00.000Z',
  },
  {
    id: 'w-1',
    user_id: 'user-1',
    type: 'weight',
    value: 68.4,
    diastolic: null,
    unit: 'kg',
    timestamp: '2026-06-27T07:30:00.000Z',
    status: 'normal',
    created_at: '2026-06-27T07:30:00.000Z',
  },
  {
    id: 'o2-1',
    user_id: 'user-1',
    type: 'oxygen_saturation',
    value: 98,
    diastolic: null,
    unit: '%',
    timestamp: '2026-06-29T10:00:00.000Z',
    status: 'normal',
    created_at: '2026-06-29T10:00:00.000Z',
  },
]

describe('filterAndSortVitalSigns', () => {
  it('filters by stat type and 30d timeframe and sorts chronologically ascending by default', () => {
    const result = filterAndSortVitalSigns(SYNTHETIC_READINGS, 'heart-rate', {
      timeframe: '30d',
      order: 'asc',
      now: NOW,
    })

    expect(result.map((r) => r.id)).toEqual(['hr-2', 'hr-3'])
    expect(result.map((r) => r.value)).toEqual([84, 78])
  })

  it('respects 7d and all timeframe filters and descending order', () => {
    const last7d = filterAndSortVitalSigns(SYNTHETIC_READINGS, 'heart-rate', {
      timeframe: '7d',
      order: 'asc',
      now: NOW,
    })
    expect(last7d.map((r) => r.id)).toEqual(['hr-3'])

    const allDesc = filterAndSortVitalSigns(SYNTHETIC_READINGS, 'heart-rate', {
      timeframe: 'all',
      order: 'desc',
      now: NOW,
    })
    expect(allDesc.map((r) => r.id)).toEqual(['hr-3', 'hr-2', 'hr-1'])
  })

  it('ignores readings with invalid timestamps', () => {
    const withInvalid: VitalSignRecord[] = [
      ...SYNTHETIC_READINGS,
      {
        id: 'hr-bad',
        user_id: 'user-1',
        type: 'heart_rate',
        value: 90,
        diastolic: null,
        unit: 'bpm',
        timestamp: 'not-a-date',
        status: 'normal',
        created_at: '2026-06-29T00:00:00.000Z',
      },
    ]

    const result = filterAndSortVitalSigns(withInvalid, 'heart-rate', {
      timeframe: 'all',
      now: NOW,
    })
    expect(result.find((r) => r.id === 'hr-bad')).toBeUndefined()
  })
})

describe('buildChartData and buildVitalSignsCsv parity', () => {
  it('produces matching chart points and CSV rows for heart rate', () => {
    const filtered = filterAndSortVitalSigns(SYNTHETIC_READINGS, 'heart-rate', {
      timeframe: '30d',
      order: 'asc',
      now: NOW,
    })
    const chart = buildChartData(filtered)
    const csv = buildVitalSignsCsv(filtered, 'heart-rate')

    expect(chart).toEqual([
      {
        id: 'hr-2',
        date: 'Jun 20',
        timestamp: '2026-06-20T09:00:00.000Z',
        value: 84,
        diastolic: null,
        unit: 'bpm',
        status: 'normal',
      },
      {
        id: 'hr-3',
        date: 'Jun 28',
        timestamp: '2026-06-28T09:00:00.000Z',
        value: 78,
        diastolic: null,
        unit: 'bpm',
        status: 'normal',
      },
    ])

    expect(csv).toBe(
      [
        'Date,Timestamp,Value,Unit,Status',
        'Jun 20,2026-06-20T09:00:00.000Z,84,bpm,normal',
        'Jun 28,2026-06-28T09:00:00.000Z,78,bpm,normal',
      ].join('\n')
    )
  })

  it('handles diastolic: null cleanly in both chart data and CSV export', () => {
    const filtered = filterAndSortVitalSigns(SYNTHETIC_READINGS, 'blood-pressure', {
      timeframe: '30d',
      order: 'asc',
      now: NOW,
    })
    const chart = buildChartData(filtered)
    const csv = buildVitalSignsCsv(filtered, 'blood-pressure')

    expect(chart.map((p) => ({ value: p.value, diastolic: p.diastolic }))).toEqual([
      { value: 118, diastolic: 76 },
      { value: 132, diastolic: null },
    ])

    expect(csv).toBe(
      [
        'Date,Timestamp,Systolic,Diastolic,Unit,Status',
        'Jun 25,2026-06-25T08:00:00.000Z,118,76,mmHg,normal',
        'Jun 29,2026-06-29T08:00:00.000Z,132,,mmHg,normal',
      ].join('\n')
    )
    expect(csv).not.toContain('null')
    expect(csv).not.toContain('undefined')
  })

  it('returns an empty CSV string when there are no matching readings', () => {
    expect(buildVitalSignsCsv([], 'weight')).toBe('')
  })
})

describe('formatting and latest reading helpers', () => {
  it('picks the latest reading regardless of input array order', () => {
    const latest = getLatestDashboardReading(SYNTHETIC_READINGS, 'heart-rate')
    expect(latest?.id).toBe('hr-3')
    expect(latest?.value).toBe(78)
  })

  it('formats blood pressure with null diastolic using an em dash', () => {
    expect(formatBloodPressureValue(120, 80)).toBe('120/80')
    expect(formatBloodPressureValue(132, null)).toBe('132/—')
    expect(formatDashboardStatValue('blood-pressure', { value: 132, diastolic: null })).toBe('132/—')
    expect(formatDashboardStatValue('weight', { value: 68.4, diastolic: null })).toBe('68.4')
  })

  it('formats short dates deterministically in UTC and returns empty string for invalid timestamps', () => {
    expect(formatShortDate('2026-06-30T23:30:00.000Z', 'month-day')).toBe('Jun 30')
    expect(formatShortDate('2026-06-30T23:30:00.000Z', 'weekday')).toBe('Tue')
    expect(formatShortDate('not-a-date')).toBe('')
  })

  it('maps all vital sign statuses to display styles and text', () => {
    expect(getStatusDisplay('normal')).toEqual({ color: 'text-success', text: 'Normal' })
    expect(getStatusDisplay('elevated')).toEqual({ color: 'text-warning', text: 'Elevated' })
    expect(getStatusDisplay('high')).toEqual({ color: 'text-error', text: 'High' })
    expect(getStatusDisplay('low')).toEqual({ color: 'text-warning', text: 'Low' })
    expect(getStatusDisplay('critical')).toEqual({ color: 'text-error', text: 'Critical' })
    expect(getStatusDisplay('unexpected')).toEqual({ color: 'text-muted-foreground', text: 'Unknown' })
    expect(getStatusDisplay('')).toEqual({ color: 'text-muted-foreground', text: 'Unknown' })
  })
})

describe('escapeCsvCell', () => {
  it('handles nullish and numeric values without formula prefixing', () => {
    expect(escapeCsvCell(null)).toBe('')
    expect(escapeCsvCell(undefined)).toBe('')
    expect(escapeCsvCell(72)).toBe('72')
    expect(escapeCsvCell(-5)).toBe('-5')
  })

  it('neutralizes spreadsheet formula injection prefixes (=, +, -, @, \\t, \\r)', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)")
    expect(escapeCsvCell('+1+1')).toBe("'+1+1")
    expect(escapeCsvCell('-1+1')).toBe("'-1+1")
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(escapeCsvCell('\tcmd')).toBe("'\tcmd")
    expect(escapeCsvCell('\rcmd')).toBe('"\'\rcmd"')
  })

  it('applies RFC-4180 quoting for commas, double quotes, and newlines', () => {
    expect(escapeCsvCell('beats, min')).toBe('"beats, min"')
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""')
    expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"')
    expect(escapeCsvCell('line1\r\nline2')).toBe('"line1\r\nline2"')
    expect(escapeCsvCell('=cmd,"arg"')).toBe('"\'=cmd,""arg"""')
  })

  it('escapes formula-like or quoted fields inside buildVitalSignsCsv', () => {
    const trickyReading: VitalSignRecord = {
      id: 'hr-tricky',
      user_id: 'user-1',
      type: 'heart_rate',
      value: 80,
      diastolic: null,
      unit: 'beats, "min"',
      timestamp: '2026-06-29T09:00:00.000Z',
      status: '=HYPERLINK("http://evil")',
      created_at: '2026-06-29T09:00:00.000Z',
    }
    const csv = buildVitalSignsCsv([trickyReading], 'heart-rate')
    expect(csv).toBe(
      [
        'Date,Timestamp,Value,Unit,Status',
        'Jun 29,2026-06-29T09:00:00.000Z,80,"beats, ""min""","\'=HYPERLINK(""http://evil"")"',
      ].join('\n')
    )
  })
})
