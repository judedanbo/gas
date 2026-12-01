import { describe, it, expect } from 'vitest'
import { transformSiteStat, transformSiteStats } from '../../../../server/utils/transformSiteStats'

/**
 * The value rule itself (manual / HR with override / linked) is
 * resolveStatValue in utils/siteStats.ts — see tests/unit/utils/siteStats.test.ts.
 */
const base = {
  id: 1,
  section: 'home' as const,
  statKey: 'home_staff_members',
  label: 'Staff Members',
  suffix: null,
  icon: null,
  displayOrder: 1,
  source: 'hr_api' as const,
  hrMetricKey: 'staff_total',
  linkedStatKey: null,
  manualValue: 2295,
  apiValue: 2310,
  overrideEnabled: false,
  apiSyncedAt: null,
  isActive: true,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01'
}

const totalStaff = {
  ...base,
  id: 2,
  section: 'about_workforce' as const,
  statKey: 'workforce_total_staff',
  label: 'Total Staff',
  displayOrder: 0,
  source: 'linked' as const,
  hrMetricKey: null,
  linkedStatKey: 'home_staff_members',
  manualValue: 2000,
  apiValue: null
}

describe('transformSiteStat', () => {
  it('coerces a null suffix to an empty string (HomeStatsCounter requires a string)', () => {
    expect(transformSiteStat(base).suffix).toBe('')
  })

  it('maps a null icon to undefined', () => {
    expect(transformSiteStat(base).icon).toBeUndefined()
  })

  it('resolves the displayed value via the resolved-value rule', () => {
    expect(transformSiteStat(base).value).toBe(2310)
    expect(transformSiteStat({ ...base, overrideEnabled: true }).value).toBe(2295)
  })

  it('passes through section, statKey and label', () => {
    const dto = transformSiteStat(base)
    expect(dto.section).toBe('home')
    expect(dto.statKey).toBe('home_staff_members')
    expect(dto.label).toBe('Staff Members')
  })

  it('does not leak how the value is produced', () => {
    expect(Object.keys(transformSiteStat(totalStaff)).sort()).toEqual([
      'icon',
      'label',
      'section',
      'statKey',
      'suffix',
      'value'
    ])
  })
})

describe('transformSiteStats', () => {
  it('gives a linked figure the value of the figure it follows, under its own label', () => {
    const [staff, total] = transformSiteStats([base, totalStaff])
    expect(staff.value).toBe(2310)
    expect(total).toMatchObject({
      section: 'about_workforce',
      statKey: 'workforce_total_staff',
      label: 'Total Staff',
      value: 2310
    })
  })

  it('leaves out hidden figures', () => {
    const stats = transformSiteStats([base, { ...totalStaff, isActive: false }])
    expect(stats.map((s) => s.statKey)).toEqual(['home_staff_members'])
  })

  it('still follows a figure that is itself hidden', () => {
    const stats = transformSiteStats([{ ...base, isActive: false }, totalStaff])
    expect(stats).toHaveLength(1)
    expect(stats[0]).toMatchObject({ statKey: 'workforce_total_staff', value: 2310 })
  })

  it('keeps the order it is given', () => {
    const stats = transformSiteStats([totalStaff, base])
    expect(stats.map((s) => s.statKey)).toEqual(['workforce_total_staff', 'home_staff_members'])
  })
})
