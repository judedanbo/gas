/**
 * Years in office for the serving and past Auditors-General, as shown on
 * /about/past-auditors-general ("2016 - 2020", "2021 - Present"). Stored as
 * four-digit strings so the list can be ordered by them. Shared by the admin
 * forms and the server-side validation so both give the same answers.
 */

const TENURE_YEAR_PATTERN = /^\d{4}$/

export function isTenureYear(value: unknown): value is string {
  return typeof value === 'string' && TENURE_YEAR_PATTERN.test(value)
}

/** Why a year can't be saved, or null when it can. An empty value is "missing". */
export function tenureYearProblem(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return 'Enter a year'
  return isTenureYear(String(value).trim()) ? null : 'Enter a four-digit year, e.g. 2021'
}

/** Why a start/end pair can't be saved, or null. Assumes both are valid years. */
export function tenureRangeProblem(start: string, end: string): string | null {
  return Number(end) < Number(start) ? 'The end year cannot be before the start year' : null
}

/** "2016 - 2020", or "2021 - Present" for the serving Auditor-General. */
export function formatTenure(start: string, end?: string | null): string {
  return `${start} - ${end || 'Present'}`
}
