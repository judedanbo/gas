import { describe, it, expect } from 'vitest'
import { moduleForAdminPage } from '../../../composables/useAdminAuth'

describe('moduleForAdminPage', () => {
  it('gates the home carousel and site statistics pages on the content module', () => {
    expect(moduleForAdminPage('/admin/carousel')).toBe('content')
    expect(moduleForAdminPage('/admin/site-stats')).toBe('content')
    expect(moduleForAdminPage('/admin/site-stats/3/edit')).toBe('content')
  })

  it('gates the "The Service" page editor on the organization module', () => {
    expect(moduleForAdminPage('/admin/the-service')).toBe('organization')
  })

  it('gates the serving and past Auditors-General pages on the organization module', () => {
    expect(moduleForAdminPage('/admin/auditor-general')).toBe('organization')
    expect(moduleForAdminPage('/admin/past-auditors-general')).toBe('organization')
    expect(moduleForAdminPage('/admin/past-auditors-general/create')).toBe('organization')
    expect(moduleForAdminPage('/admin/past-auditors-general/4/edit')).toBe('organization')
  })

  it('gates the seasonal theme page on the content module', () => {
    expect(moduleForAdminPage('/admin/seasonal-theme')).toBe('content')
  })

  it('leaves the dashboard, profile and users pages un-gated', () => {
    expect(moduleForAdminPage('/admin')).toBeNull()
    expect(moduleForAdminPage('/admin/profile')).toBeNull()
    expect(moduleForAdminPage('/admin/users')).toBeNull()
  })
})
