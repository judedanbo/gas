import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  linkSavedPublicationToUploadJob,
  linkSavedReportToUploadJob,
  resolveUploadJobForSave
} from '~/server/utils/reportUploadLink'
import {
  applyUploadJobToTarget,
  findUploadJobByFileUrl,
  getUploadJob,
  linkUploadJobToTarget,
  type ReportUploadJob
} from '~/server/utils/reportUploadJobs'

// Per CLAUDE.md: vi.mock factories must use `function` declarations (hoisted).
vi.mock('~/server/utils/reportUploadJobs', async () => {
  const actual = await vi.importActual<typeof import('~/server/utils/reportUploadJobs')>(
    '~/server/utils/reportUploadJobs'
  )
  return {
    ...actual,
    getUploadJob: vi.fn(),
    findUploadJobByFileUrl: vi.fn(),
    linkUploadJobToTarget: vi.fn(),
    applyUploadJobToTarget: vi.fn(async () => undefined)
  }
})

const PUBLICATION_URL = '/uploads/publications/20261130-b.pdf'
const REPORT_URL = '/pdf/reports/20261130-r.pdf'
const JOB_ID = '11111111-1111-4111-8111-111111111111'

function job(overrides: Partial<ReportUploadJob> = {}): ReportUploadJob {
  return {
    id: JOB_ID,
    kind: 'publication',
    fileUrl: PUBLICATION_URL,
    status: 'completed',
    finalSize: 4000,
    thumbnailUrl: '/uploads/thumbnails/b.jpg',
    optimizationStatus: 'success',
    optimizationResult: null,
    completedAt: new Date(),
    updatedAt: new Date(),
    interruptedAt: null,
    attempts: 1,
    ...overrides
  } as ReportUploadJob
}

beforeEach(() => {
  vi.mocked(getUploadJob).mockReset()
  vi.mocked(findUploadJobByFileUrl).mockReset()
  vi.mocked(linkUploadJobToTarget).mockReset()
  vi.mocked(applyUploadJobToTarget).mockClear()
})

describe('resolveUploadJobForSave', () => {
  it('hands a publication save the cover and the optimized size of its finished upload', async () => {
    vi.mocked(getUploadJob).mockResolvedValue(job())

    expect(await resolveUploadJobForSave(JOB_ID, PUBLICATION_URL, 'publication')).toMatchObject({
      pending: false,
      thumbnailUrl: '/uploads/thumbnails/b.jpg',
      finalSize: 4000
    })
  })

  it('reports a running upload as pending, with no size yet', async () => {
    vi.mocked(getUploadJob).mockResolvedValue(
      job({ status: 'optimizing', finalSize: null, completedAt: null })
    )

    expect(await resolveUploadJobForSave(JOB_ID, PUBLICATION_URL, 'publication')).toMatchObject({
      pending: true,
      finalSize: null
    })
  })

  it('finds the job by file when the form sent no id', async () => {
    vi.mocked(findUploadJobByFileUrl).mockResolvedValue(job())

    const inputs = await resolveUploadJobForSave(null, PUBLICATION_URL, 'publication')

    expect(findUploadJobByFileUrl).toHaveBeenCalledWith(PUBLICATION_URL)
    expect(inputs.finalSize).toBe(4000)
  })

  it('never takes outputs from a job of another kind', async () => {
    // A report save handed the id of a publication upload.
    vi.mocked(getUploadJob).mockResolvedValue(job())
    expect(await resolveUploadJobForSave(JOB_ID, PUBLICATION_URL, 'report')).toMatchObject({
      pending: false,
      thumbnailUrl: null,
      finalSize: null
    })
    // …and a publication's file is not looked up as a report's.
    expect(findUploadJobByFileUrl).not.toHaveBeenCalled()
  })

  it('ignores files that did not come from an upload job, and saves without a file', async () => {
    const none = { pending: false, thumbnailUrl: null, finalSize: null }
    expect(
      await resolveUploadJobForSave(null, 'https://audit.gov.gh/old/file.pdf', 'publication')
    ).toMatchObject(none)
    expect(await resolveUploadJobForSave(null, null, 'publication')).toMatchObject(none)
    expect(findUploadJobByFileUrl).not.toHaveBeenCalled()
  })
})

describe('linking a saved row to its upload job', () => {
  it('links a publication and applies a job that already finished', async () => {
    const linked = job({ publicationId: 9 })
    vi.mocked(linkUploadJobToTarget).mockResolvedValue(linked)

    await linkSavedPublicationToUploadJob(JOB_ID, 9, PUBLICATION_URL)

    expect(linkUploadJobToTarget).toHaveBeenCalledWith(JOB_ID, 'publication', 9, PUBLICATION_URL)
    expect(applyUploadJobToTarget).toHaveBeenCalledWith(linked)
  })

  it('leaves a job that is still running to patch the row itself', async () => {
    vi.mocked(linkUploadJobToTarget).mockResolvedValue(job({ status: 'optimizing' }))

    await linkSavedPublicationToUploadJob(JOB_ID, 9, PUBLICATION_URL)

    expect(applyUploadJobToTarget).not.toHaveBeenCalled()
  })

  it('links a report as a report', async () => {
    vi.mocked(findUploadJobByFileUrl).mockResolvedValue(
      job({ kind: 'report', fileUrl: REPORT_URL })
    )
    vi.mocked(linkUploadJobToTarget).mockResolvedValue(undefined)

    await linkSavedReportToUploadJob(null, 42, REPORT_URL)

    expect(linkUploadJobToTarget).toHaveBeenCalledWith(JOB_ID, 'report', 42, REPORT_URL)
    expect(applyUploadJobToTarget).not.toHaveBeenCalled()
  })
})
