import type { H3Event } from 'h3'
import { getCurrentUser } from './adminHelpers'
import { userHasModule, type ModuleKey } from './modules'
import type { ReportUploadJob, UploadJobKind } from './reportUploadJobs'

/*
 * Upload jobs are read from /api/admin/upload-jobs, which belongs to no
 * module: the notification center follows an admin's own uploads whatever
 * they are (an A-G report needs the reports module, a publication the content
 * module). So the path-based module gate in adminAuth.ts does not apply
 * there, and these rules stand in for it: everyone sees the jobs they
 * started, and other people's only for the kinds whose module they hold.
 */

export const UPLOAD_JOB_KIND_MODULE: Record<UploadJobKind, ModuleKey> = {
  report: 'reports',
  publication: 'content'
}

/** The kinds of upload job whose module the signed-in user holds. */
export function accessibleUploadJobKinds(event: H3Event): UploadJobKind[] {
  return (Object.keys(UPLOAD_JOB_KIND_MODULE) as UploadJobKind[]).filter((kind) =>
    userHasModule(event, UPLOAD_JOB_KIND_MODULE[kind])
  )
}

/** Their own job, or one of a kind whose module they hold. */
export function canAccessUploadJob(
  event: H3Event,
  job: Pick<ReportUploadJob, 'userId' | 'kind'>
): boolean {
  if (job.userId !== null && job.userId === getCurrentUser(event).id) return true
  return userHasModule(event, UPLOAD_JOB_KIND_MODULE[job.kind])
}

/** 403 unless canAccessUploadJob. */
export function requireUploadJobAccess(
  event: H3Event,
  job: Pick<ReportUploadJob, 'userId' | 'kind'>
): void {
  if (canAccessUploadJob(event, job)) return
  throw createError({
    statusCode: 403,
    statusMessage: 'Forbidden',
    message: `You don't have access to the ${UPLOAD_JOB_KIND_MODULE[job.kind]} module`
  })
}
