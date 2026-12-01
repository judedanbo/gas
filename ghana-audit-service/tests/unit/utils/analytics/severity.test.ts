import { describe, it, expect } from 'vitest'
import {
  isSeverity,
  severitiesAtLeast,
  severityFromRank,
  severityRankSql
} from '../../../../server/utils/analytics/severity'

describe('analytics/severity', () => {
  it('ranks critical above warning above info, unlike the text itself', () => {
    // The reason this module exists: alphabetical order puts critical first.
    expect(['info', 'warning', 'critical'].sort()).toEqual(['critical', 'info', 'warning'])

    const sql = severityRankSql('ai.severity')
    expect(sql).toBe("CASE ai.severity WHEN 'critical' THEN 3 WHEN 'warning' THEN 2 ELSE 1 END")
  })

  it('maps a rank back to its severity, including mysql2 strings', () => {
    expect(severityFromRank(3)).toBe('critical')
    expect(severityFromRank('2')).toBe('warning')
    expect(severityFromRank(1)).toBe('info')
    expect(severityFromRank(null)).toBe('info')
    expect(severityFromRank('nonsense')).toBe('info')
  })

  it('lists a severity and everything worse', () => {
    expect(severitiesAtLeast('info')).toEqual(['info', 'warning', 'critical'])
    expect(severitiesAtLeast('warning')).toEqual(['warning', 'critical'])
    expect(severitiesAtLeast('critical')).toEqual(['critical'])
  })

  it('recognises only the three severities', () => {
    expect(isSeverity('warning')).toBe(true)
    expect(isSeverity('Warning')).toBe(false)
    expect(isSeverity('')).toBe(false)
    expect(isSeverity(['critical'])).toBe(false)
    expect(isSeverity(undefined)).toBe(false)
  })
})
