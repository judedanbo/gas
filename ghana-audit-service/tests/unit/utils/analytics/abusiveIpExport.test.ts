import { describe, it, expect } from 'vitest'
import {
  csvCell,
  exportFileName,
  toCsv,
  toPlainList,
  type ExportRow
} from '../../../../server/utils/analytics/abusiveIpExport'

function row(overrides: Partial<ExportRow> = {}): ExportRow {
  return {
    ip: '41.66.10.7',
    uaFamily: 'script',
    score: 135,
    setManually: false,
    reasons: ['scripted_ua:+30', 'fuzz_attempt(3):+50'],
    notes: null,
    lastSeen: new Date('2026-12-01T10:00:00Z'),
    country: 'GH',
    asn: 30986,
    totalRequests: 4211,
    ...overrides
  }
}

describe('analytics/abusiveIpExport', () => {
  it('lists each IP once, sorted, one per line', () => {
    const rows = [row({ ip: '9.9.9.9' }), row(), row({ uaFamily: 'empty' })]
    expect(toPlainList(rows)).toBe('41.66.10.7\n9.9.9.9\n')
    expect(toPlainList([])).toBe('')
  })

  it('writes one CSV row per visitor with why it is listed', () => {
    const csv = toCsv([row({ setManually: true, notes: 'Confirmed scanner' })])
    expect(csv.split('\r\n')).toEqual([
      'ip,ua_family,score,set_manually,reasons,note,last_seen,country,asn,total_requests',
      '41.66.10.7,script,135,yes,scripted_ua:+30; fuzz_attempt(3):+50,Confirmed scanner,2026-12-01T10:00:00.000Z,GH,30986,4211',
      ''
    ])
  })

  it('quotes cells with commas, quotes or line breaks', () => {
    expect(csvCell('a, "b"')).toBe('"a, ""b"""')
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"')
    expect(csvCell(null)).toBe('')
  })

  it('keeps a spreadsheet from running a cell as a formula', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"')
    expect(csvCell('+1')).toBe("'+1")
    expect(csvCell('-2')).toBe("'-2")
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)")
    // Reasons start with a letter, so they pass through untouched.
    expect(csvCell('scripted_ua:+30')).toBe('scripted_ua:+30')
  })

  it('names the file after the day', () => {
    expect(exportFileName('csv', new Date('2026-12-01T23:00:00Z'))).toBe(
      'abusive-ips-2026-12-01.csv'
    )
  })
})
