import { describe, it, expect, vi } from 'vitest'
import type { H3Event } from 'h3'
import {
  accessibleUploadJobKinds,
  canAccessUploadJob,
  requireUploadJobAccess
} from '~/server/utils/uploadJobAccess'

vi.stubGlobal('createError', (input: object) => Object.assign(new Error('h3'), input))

function event(user: { id: number; role: string; modules?: string[] }): H3Event {
  return { context: { auth: { user } } } as unknown as H3Event
}

const reportEditor = event({ id: 1, role: 'editor', modules: ['reports'] })
const contentEditor = event({ id: 2, role: 'editor', modules: ['content'] })
const careersEditor = event({ id: 3, role: 'editor', modules: ['careers'] })
const admin = event({ id: 4, role: 'admin', modules: [] })

describe('upload job access', () => {
  it('maps each kind of upload to the module that owns it', () => {
    expect(accessibleUploadJobKinds(reportEditor)).toEqual(['report'])
    expect(accessibleUploadJobKinds(contentEditor)).toEqual(['publication'])
    expect(accessibleUploadJobKinds(careersEditor)).toEqual([])
    // Admins implicitly hold every module.
    expect(accessibleUploadJobKinds(admin)).toEqual(['report', 'publication'])
  })

  it("lets a user follow their own upload whatever it is, and others' only within their modules", () => {
    const theirReport = { userId: 9, kind: 'report' as const }
    const theirPublication = { userId: 9, kind: 'publication' as const }

    expect(canAccessUploadJob(reportEditor, theirReport)).toBe(true)
    expect(canAccessUploadJob(reportEditor, theirPublication)).toBe(false)
    expect(canAccessUploadJob(contentEditor, theirPublication)).toBe(true)
    expect(canAccessUploadJob(contentEditor, theirReport)).toBe(false)
    expect(canAccessUploadJob(admin, theirReport)).toBe(true)

    // Started through the un-gated upload endpoint: still theirs to follow.
    expect(canAccessUploadJob(careersEditor, { userId: 3, kind: 'publication' })).toBe(true)
    // A job whose uploader was deleted belongs to nobody in particular.
    expect(canAccessUploadJob(careersEditor, { userId: null, kind: 'publication' })).toBe(false)
  })

  it('answers 403 for a job outside the caller’s reach', () => {
    expect(() => requireUploadJobAccess(reportEditor, { userId: 9, kind: 'report' })).not.toThrow()
    expect(() =>
      requireUploadJobAccess(reportEditor, { userId: 9, kind: 'publication' })
    ).toThrowError(expect.objectContaining({ statusCode: 403 }))
  })
})
