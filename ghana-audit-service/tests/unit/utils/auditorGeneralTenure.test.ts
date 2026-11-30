import { describe, it, expect } from 'vitest'
import {
  formatTenure,
  isTenureYear,
  tenureRangeProblem,
  tenureYearProblem
} from '../../../utils/auditorGeneralTenure'

describe('isTenureYear', () => {
  it('accepts four-digit year strings only', () => {
    expect(isTenureYear('1910')).toBe(true)
    expect(isTenureYear('2026')).toBe(true)

    expect(isTenureYear('201')).toBe(false)
    expect(isTenureYear('20260')).toBe(false)
    expect(isTenureYear('c. 1910')).toBe(false)
    expect(isTenureYear(' 2026')).toBe(false)
    expect(isTenureYear('')).toBe(false)
    expect(isTenureYear(2026)).toBe(false)
    expect(isTenureYear(null)).toBe(false)
  })
})

describe('tenureYearProblem', () => {
  it('reports a missing year', () => {
    expect(tenureYearProblem('')).toBe('Enter a year')
    expect(tenureYearProblem(null)).toBe('Enter a year')
    expect(tenureYearProblem(undefined)).toBe('Enter a year')
  })

  it('reports anything that is not a four-digit year', () => {
    expect(tenureYearProblem('21')).toMatch(/four-digit year/)
    expect(tenureYearProblem('Present')).toMatch(/four-digit year/)
  })

  it('accepts a year, with or without surrounding spaces', () => {
    expect(tenureYearProblem('2021')).toBeNull()
    expect(tenureYearProblem(' 2021 ')).toBeNull()
  })
})

describe('tenureRangeProblem', () => {
  it('rejects an end year before the start year', () => {
    expect(tenureRangeProblem('2020', '2016')).toMatch(/cannot be before/)
  })

  it('accepts the same year (a tenure that started and ended within one year)', () => {
    expect(tenureRangeProblem('1982', '1982')).toBeNull()
  })

  it('accepts an end year after the start year', () => {
    expect(tenureRangeProblem('2016', '2020')).toBeNull()
  })
})

describe('formatTenure', () => {
  it('formats a completed tenure as the public page shows it', () => {
    expect(formatTenure('2016', '2020')).toBe('2016 - 2020')
  })

  it('shows "Present" for the serving Auditor-General', () => {
    expect(formatTenure('2021')).toBe('2021 - Present')
    expect(formatTenure('2021', null)).toBe('2021 - Present')
  })
})
