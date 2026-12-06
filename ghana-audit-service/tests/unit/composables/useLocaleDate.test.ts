import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useLocaleDate } from '~/composables/useLocaleDate'

// Mock useI18n (auto-imported in the composable)
vi.stubGlobal('useI18n', () => ({ locale: ref('en') }))

describe('useLocaleDate', () => {
  describe('formatDate (UTC-safe)', () => {
    it('formats a date-only string on its own calendar day', () => {
      const { formatDate } = useLocaleDate()
      // "YYYY-MM-DD" parses as UTC midnight; without a UTC timeZone this
      // renders as the previous day in zones west of UTC and breaks
      // SSR/client hydration on ISR-cached pages.
      expect(formatDate('2024-01-01')).toBe('1 Jan 2024')
      expect(formatDate('2024-12-31')).toBe('31 Dec 2024')
    })

    it('formats in UTC regardless of the host timezone', () => {
      const { formatDate } = useLocaleDate()
      // 23:30 UTC is already the next day in zones east of UTC+0:30.
      expect(formatDate('2024-06-30T23:30:00Z')).toBe('30 Jun 2024')
    })

    it('passes timeZone UTC to Intl formatting', () => {
      const spy = vi.spyOn(Date.prototype, 'toLocaleDateString')
      const { formatDate } = useLocaleDate()
      formatDate('2024-01-01')
      expect(spy).toHaveBeenCalledWith('en-GB', expect.objectContaining({ timeZone: 'UTC' }))
      spy.mockRestore()
    })

    it('lets callers override the timezone explicitly', () => {
      const { formatDate } = useLocaleDate()
      expect(
        formatDate('2024-01-01T00:30:00Z', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: 'America/New_York'
        })
      ).toBe('31 Dec 2023')
    })

    it('returns an empty string for invalid dates', () => {
      const { formatDate } = useLocaleDate()
      expect(formatDate('not-a-date')).toBe('')
      expect(formatDate('')).toBe('')
    })
  })

  describe('format variants', () => {
    it('formatDateLong spells out the month', () => {
      const { formatDateLong } = useLocaleDate()
      expect(formatDateLong('2024-12-15')).toBe('15 December 2024')
    })

    it('formatDateShort abbreviates the month', () => {
      const { formatDateShort } = useLocaleDate()
      expect(formatDateShort('2024-12-15')).toBe('15 Dec 2024')
    })

    it('formatDateNumeric renders dd/mm/yyyy', () => {
      const { formatDateNumeric } = useLocaleDate()
      expect(formatDateNumeric('2024-12-15')).toBe('15/12/2024')
    })
  })

  describe('formatDateRange', () => {
    it('prints the start date alone when there is no end date', () => {
      const { formatDateRange } = useLocaleDate()
      expect(formatDateRange('2027-02-18')).toBe('18 Feb 2027')
      expect(formatDateRange('2027-02-18', undefined, 'long')).toBe('18 February 2027')
      expect(formatDateRange('2027-02-18', null)).toBe('18 Feb 2027')
      expect(formatDateRange('2027-02-18', '')).toBe('18 Feb 2027')
    })

    it('prints one date when it ends the day it starts', () => {
      const { formatDateRange } = useLocaleDate()
      // What the events API sends for 18 Feb 09:00 - 16:00: the day, twice.
      expect(formatDateRange('2027-02-18', '2027-02-18')).toBe('18 Feb 2027')
      expect(formatDateRange('2027-02-18', '2027-02-18', 'long')).toBe('18 February 2027')
      expect(formatDateRange('2027-02-18T09:00:00Z', '2027-02-18T16:00:00Z', 'long')).toBe(
        '18 February 2027'
      )
    })

    it('prints the day span and the month once for several days in one month', () => {
      const { formatDateRange } = useLocaleDate()
      expect(formatDateRange('2027-02-18', '2027-02-20')).toBe('18 - 20 Feb 2027')
      expect(formatDateRange('2027-02-18', '2027-02-20', 'long')).toBe('18 - 20 February 2027')
    })

    it('prints both dates in full across months and years', () => {
      const { formatDateRange } = useLocaleDate()
      expect(formatDateRange('2027-02-27', '2027-03-02')).toBe('27 Feb 2027 - 2 Mar 2027')
      expect(formatDateRange('2026-12-30', '2027-01-02', 'long')).toBe(
        '30 December 2026 - 2 January 2027'
      )
      // Same day of the month is not the same day.
      expect(formatDateRange('2027-02-18', '2027-03-18')).toBe('18 Feb 2027 - 18 Mar 2027')
      expect(formatDateRange('2026-02-18', '2027-02-18')).toBe('18 Feb 2026 - 18 Feb 2027')
    })

    it('ignores an end date it cannot read', () => {
      const { formatDateRange } = useLocaleDate()
      expect(formatDateRange('2027-02-18', 'not-a-date')).toBe('18 Feb 2027')
    })

    it('prints both dates in full where the month is written before the day', () => {
      // As Akan's short dates are; en-US stands in because every ICU build has it.
      const format = Date.prototype.toLocaleDateString
      const spy = vi.spyOn(Date.prototype, 'toLocaleDateString')
      spy.mockImplementation(function (this: Date, _locale, options) {
        return format.call(this, 'en-US', options)
      })
      const { formatDateRange } = useLocaleDate()
      expect(formatDateRange('2027-02-18', '2027-02-20')).toBe('Feb 18, 2027 - Feb 20, 2027')
      expect(formatDateRange('2027-02-18', '2027-02-18')).toBe('Feb 18, 2027')
      spy.mockRestore()
    })
  })
})
